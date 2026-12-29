/**
 * Coração do modo offline.
 *
 * - As telas leem de `getView()`, que é sempre local.
 * - Toda alteração entra em uma fila com `enqueue()` e aparece na hora.
 * - `sync()` envia a fila na ordem e depois baixa uma cópia nova do servidor.
 */
import { describeFailure, Failure } from '../services/api';
import {
  alreadyDone, buildView, dependencies, findMatches, mapCreatedIds, resolveIds,
} from './domain';
import { download, send } from './remote';
import { expireToken, getToken, getUserId } from './session';
import { deleteState, loadState, saveState, withLock } from './storage';
import { LocalState, Op, OpBody, Snapshot } from './types';

export interface SyncStatus {
  syncing: boolean;
  problem: Exclude<Failure, 'rejected'> | null;
  message: string;
  pending: Op[];
  failed: Op[];
  syncedAt?: string;
}

const NO_STATUS: SyncStatus = { syncing: false, problem: null, message: '', pending: [], failed: [] };

let status: SyncStatus = NO_STATUS;
const statusListeners = new Set<() => void>();
const dataListeners = new Set<() => void>();
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('controle-cartao');

export const getStatus = () => status;

export const onStatus = (listener: () => void) => {
  statusListeners.add(listener);
  return () => void statusListeners.delete(listener);
};

/** Avisa quando os dados mudam por fora da tela atual (sincronização ou outra aba). */
export const onData = (listener: () => void) => {
  dataListeners.add(listener);
  return () => void dataListeners.delete(listener);
};

function setStatus(change: Partial<SyncStatus>) {
  status = { ...status, ...change };
  statusListeners.forEach((l) => l());
}

function reflect(state: LocalState) {
  setStatus({
    pending: state.queue.filter((op) => !op.error),
    failed: state.queue.filter((op) => op.error),
    syncedAt: state.syncedAt,
  });
}

function requireUser(): string {
  const id = getUserId();
  if (!id) throw new Error('Faça login para continuar');
  return id;
}

async function mutate(userId: string, change: (state: LocalState) => LocalState): Promise<LocalState> {
  return withLock('state', async () => {
    if (getUserId() !== userId) throw new Error('Sessão encerrada');
    const next = change(await loadState(userId));
    await saveState(userId, next);
    reflect(next);
    channel?.postMessage('changed');
    return next;
  });
}

export const notifyData = () => dataListeners.forEach((l) => l());

/** Dados para as telas. Só espera a rede na primeiríssima vez. */
export async function getView(): Promise<Snapshot> {
  const userId = requireUser();
  let state = await loadState(userId);
  if (!state.syncedAt) {
    await sync();
    state = await loadState(userId);
    if (!state.syncedAt) throw new Error(status.message || 'Ainda não foi possível baixar seus dados');
  }
  return buildView(state);
}

/** Traduz um id provisório (de um link antigo, por exemplo) para o definitivo. */
export async function resolveId(id: string): Promise<string> {
  return (await loadState(requireUser())).idMap[id] ?? id;
}

export const getIdMap = async () => (await loadState(requireUser())).idMap;

export async function enqueue(body: OpBody, label: string): Promise<string> {
  const op = { ...body, id: crypto.randomUUID(), createdAt: new Date().toISOString(), label } as Op;
  await mutate(requireUser(), (state) => ({ ...state, queue: [...state.queue, op] }));
  retryDelay = FIRST_RETRY;
  void sync();
  return op.id;
}

const editOp = (state: LocalState, id: string, change: Partial<Op>): LocalState => ({
  ...state,
  queue: state.queue.map((op) => (op.id === id ? ({ ...op, ...change } as Op) : op)),
});

async function pull(userId: string) {
  const base = await download((await loadState(userId)).base);
  let changed = false;
  await mutate(userId, (state) => {
    const idMap = { ...state.idMap };
    for (const { op, realId } of state.confirmed) {
      Object.assign(idMap, mapCreatedIds(base, { ...op, data: resolveIds(op.data, idMap) } as Op, realId));
    }
    changed = state.confirmed.length > 0 || JSON.stringify(state.base) !== JSON.stringify(base);
    // Ids antigos só servem para links abertos: guarda os mais recentes.
    const recent = Object.fromEntries(Object.entries(idMap).slice(-2000));
    return { ...state, base, idMap: recent, confirmed: [], syncedAt: new Date().toISOString() };
  });
  if (changed) notifyData();
}

const confirm = (userId: string, op: Op, realId?: string) =>
  mutate(userId, (state) => ({
    ...state,
    queue: state.queue.filter((o) => o.id !== op.id),
    confirmed: [...state.confirmed, { op: { ...op, error: undefined }, realId }],
  }));

const reject = (userId: string, op: Op, error: string) =>
  mutate(userId, (state) => editOp(state, op.id, { error, uncertain: false }));

/** Próxima operação que pode ser enviada: nem recusada, nem dependente de uma recusada. */
function nextOp(queue: Op[]): Op | undefined {
  const blocked = new Set<string>();
  for (const op of queue) {
    if (op.error || dependencies(op).some((id) => blocked.has(id))) blocked.add(op.id);
    else return op;
  }
}

const resolved = (state: LocalState, op: Op) => ({ ...op, data: resolveIds(op.data, state.idMap) }) as Op;

/** Depois de um envio sem resposta: confere na cópia nova se a alteração foi gravada. */
async function settleUncertain(userId: string, op: Op): Promise<boolean> {
  const state = await loadState(userId);
  const target = resolved(state, op);
  if (alreadyDone(state.base, target)) {
    await confirm(userId, op);
    return true;
  }
  const match = findMatches(state.base, target).find((ids) => !ids.some((id) => op.matchesBefore?.includes(id)));
  if (!match) return false;
  if (op.type === 'createPurchase') {
    const { parcela_atual, quantidade_parcelas } = op.data.purchase;
    const expected = quantidade_parcelas - parcela_atual + 1;
    if (match.length < expected) {
      await reject(
        userId, op,
        `O servidor caiu no meio e gravou só ${match.length} de ${expected} parcelas. Apague a compra incompleta na fatura e depois toque em Tentar de novo.`
      );
      return true;
    }
  }
  await confirm(userId, op, match[0]);
  return true;
}

async function push(userId: string) {
  for (;;) {
    let state = await loadState(userId);
    const op = nextOp(state.queue);
    if (!op) return;

    const pendingIds = () => dependencies(resolved(state, op)).length > 0;
    if (op.uncertain || pendingIds()) {
      await pull(userId);
      if (op.uncertain && (await settleUncertain(userId, op))) continue;
      state = await loadState(userId);
      if (pendingIds()) {
        await reject(userId, op, 'Depende de um registro que não existe mais no servidor.');
        continue;
      }
    }

    const target = resolved(state, op);
    const matchesBefore = [
      ...findMatches(state.base, target).flat(),
      ...state.confirmed.flatMap((c) => (c.realId ? [c.realId] : [])),
    ];
    // Gravado antes de enviar: se o app fechar no meio, a próxima vez confere em vez de duplicar.
    await mutate(userId, (s) => editOp(s, op.id, { uncertain: true, matchesBefore }));
    try {
      await confirm(userId, { ...op, matchesBefore }, await send(target));
    } catch (error) {
      const failure = describeFailure(error);
      if (failure.kind !== 'rejected') {
        if (!failure.uncertain) await mutate(userId, (s) => editOp(s, op.id, { uncertain: false }));
        throw error;
      }
      // Recusado porque já foi feito por outro caminho (ex.: compra apagada pelo site)?
      await pull(userId);
      const { base } = await loadState(userId);
      // A fatura do mês já foi criada pelo site: usa a que existe.
      const existing = op.type === 'createInvoice' ? findMatches(base, target)[0] : undefined;
      if (existing || alreadyDone(base, target)) await confirm(userId, op, existing?.[0]);
      else {
        const gone = failure.message.includes('no rows');
        await reject(userId, op, gone ? 'O registro não existe mais no servidor.' : failure.message);
      }
    }
  }
}

async function cycle() {
  const userId = getUserId();
  if (!userId) return;
  if (!getToken()) {
    setStatus({ problem: 'auth', message: 'Entre novamente para sincronizar' });
    return;
  }
  setStatus({ syncing: true });
  try {
    await withLock('sync', async () => {
      await push(userId);
      await pull(userId);
    });
    setStatus({ problem: null, message: '' });
    retryDelay = FIRST_RETRY;
  } catch (error) {
    if (getUserId() !== userId) return;
    const failure = describeFailure(error);
    if (failure.kind === 'auth') expireToken();
    setStatus({
      problem: failure.kind === 'rejected' ? 'unavailable' : failure.kind,
      message: failure.kind === 'auth' ? 'Entre novamente para sincronizar' : failure.message,
    });
  } finally {
    setStatus({ syncing: false });
  }
}

let running: Promise<void> | null = null;
let again = false;

export function sync(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      await cycle();
    } while (again && !status.problem);
  })().finally(() => {
    running = null;
    lastAttempt = Date.now();
  });
  return running;
}

/** Para as poucas ações que só fazem sentido no servidor. */
export async function runOnline(action: () => Promise<unknown>) {
  await sync();
  if (status.problem) throw new Error(`${status.message}. Esta ação precisa de conexão.`);
  try {
    await action();
  } catch (error) {
    const failure = describeFailure(error);
    if (failure.kind === 'auth') {
      expireToken();
      setStatus({ problem: 'auth', message: 'Entre novamente para sincronizar' });
    }
    throw new Error(failure.message);
  }
  await sync();
}

export async function retryFailed(id: string) {
  await mutate(requireUser(), (state) => editOp(state, id, { error: undefined }));
  void sync();
}

/** Desiste de uma alteração e das que dependem dela. */
export async function discard(id: string) {
  await mutate(requireUser(), (state) => {
    const gone = new Set([id]);
    for (const op of state.queue) if (dependencies(op).some((d) => gone.has(d))) gone.add(op.id);
    return { ...state, queue: state.queue.filter((op) => !gone.has(op.id)) };
  });
  notifyData();
}

export async function clearLocalData(userId: string) {
  await withLock('state', () => deleteState(userId));
  status = NO_STATUS;
  setStatus({});
}

const FIRST_RETRY = 30_000;
const MAX_RETRY = 5 * 60_000;
const REFRESH = 5 * 60_000;
let retryDelay = FIRST_RETRY;
let lastAttempt = 0;

/** Liga a sincronização automática. Devolve a função que desliga. */
export function startAutoSync(): () => void {
  const userId = getUserId();
  if (!userId) return () => undefined;
  // Pede ao navegador para não apagar o banco local quando faltar espaço.
  void navigator.storage?.persist?.();
  void loadState(userId).then(reflect).catch(() => undefined);
  void sync();

  const now = () => {
    retryDelay = FIRST_RETRY;
    void sync();
  };
  const onVisible = () => {
    if (document.visibilityState === 'visible' && Date.now() - lastAttempt > 15_000) now();
  };
  const onChannel = () => {
    void loadState(userId).then((state) => {
      reflect(state);
      notifyData();
    });
  };
  const timer = setInterval(() => {
    if (document.visibilityState !== 'visible' || running || status.problem === 'auth') return;
    const waiting = !!status.problem || status.pending.length > 0;
    if (Date.now() - lastAttempt < (waiting ? retryDelay : REFRESH)) return;
    if (waiting) retryDelay = Math.min(retryDelay * 2, MAX_RETRY);
    void sync();
  }, 5_000);

  window.addEventListener('online', now);
  document.addEventListener('visibilitychange', onVisible);
  channel?.addEventListener('message', onChannel);
  return () => {
    clearInterval(timer);
    window.removeEventListener('online', now);
    document.removeEventListener('visibilitychange', onVisible);
    channel?.removeEventListener('message', onChannel);
  };
}
