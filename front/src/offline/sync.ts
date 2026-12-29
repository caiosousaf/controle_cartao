/**
 * Coração do modo offline.
 *
 * - As telas leem de `getView()`, que é sempre local.
 * - Toda alteração entra em uma fila com `enqueue()` e aparece na hora.
 * - `sendQueue()` envia só a fila, um pedido por alteração. É o que roda depois de cada lançamento.
 * - `sync()` envia a fila e baixa uma cópia completa. Roda no máximo de hora em hora, ou quando a pessoa pede.
 */
import { describeFailure, Failure } from '../services/api';
import {
  alreadyDone, buildView, dependencies, findMatches, mapCreatedIds, resolveIds,
} from './domain';
import { download, fetchCaptures, send } from './remote';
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
  void sendQueue();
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

async function cycle(full: boolean) {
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
      if (full) await pull(userId);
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
/** A cópia completa já está sendo baixada: outro pedido igual aproveita a mesma. */
let copying = false;
/** Pedido feito com outro em andamento: roda em seguida, uma vez só. */
let next: 'none' | 'queue' | 'full' = 'none';

function start(full: boolean): Promise<void> {
  if (running) {
    if (full && !copying) next = 'full';
    else if (next === 'none') next = 'queue';
    return running;
  }
  running = (async () => {
    let wantFull = full;
    for (;;) {
      next = 'none';
      copying = wantFull;
      await cycle(wantFull);
      // O `as` é porque `next` pode ter mudado durante a espera.
      const wanted = next as 'none' | 'queue' | 'full';
      if (wanted === 'none' || status.problem) return;
      wantFull = wanted === 'full';
    }
  })().finally(() => {
    running = null;
    copying = false;
    lastAttempt = Date.now();
  });
  return running;
}

/** Envia a fila e baixa a cópia completa. */
export const sync = () => start(true);

/** Envia só o que está na fila. */
export const sendQueue = () => start(false);

/**
 * Busca só as compras capturadas das notificações: um pedido, em silêncio.
 * Se falhar, não incomoda: tenta na próxima vez que o app for aberto.
 */
export async function refreshCaptures(): Promise<void> {
  const userId = getUserId();
  if (!userId || !getToken() || running || Date.now() - lastCaptures < CAPTURES_EVERY) return;
  lastCaptures = Date.now();
  try {
    await withLock('sync', async () => {
      const captures = await fetchCaptures();
      let changed = false;
      await mutate(userId, (state) => {
        changed = JSON.stringify(state.base.captures ?? []) !== JSON.stringify(captures);
        return changed ? { ...state, base: { ...state.base, captures } } : state;
      });
      if (changed) notifyData();
    });
  } catch (error) {
    if (describeFailure(error).kind === 'auth' && getUserId() === userId) {
      expireToken();
      setStatus({ problem: 'auth', message: 'Entre novamente para sincronizar' });
    }
  }
}

/** Para as poucas ações que só fazem sentido no servidor. */
export async function runOnline(action: () => Promise<unknown>) {
  await sendQueue();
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
  // Uma cópia iniciada antes da ação não teria o resultado dela.
  await running;
  await sync();
}

export async function retryFailed(id: string) {
  await mutate(requireUser(), (state) => editOp(state, id, { error: undefined }));
  void sendQueue();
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

const MINUTE = 60_000;
const FIRST_RETRY = MINUTE;
const MAX_RETRY = 15 * MINUTE;
/** Idade a partir da qual vale baixar tudo de novo ao abrir o app. */
const FULL_COPY_EVERY = 60 * MINUTE;
const CAPTURES_EVERY = MINUTE;
let retryDelay = FIRST_RETRY;
let lastAttempt = 0;
let lastCaptures = 0;

/** O mínimo necessário ao abrir o app ou voltar para ele. */
async function catchUp(userId: string) {
  const state = await loadState(userId);
  reflect(state);
  retryDelay = FIRST_RETRY;
  const age = state.syncedAt ? Date.now() - Date.parse(state.syncedAt) : Infinity;
  if (age > FULL_COPY_EVERY || age < 0) return sync();
  if (state.queue.some((op) => !op.error)) await sendQueue();
  await refreshCaptures();
}

/** Liga a sincronização automática. Devolve a função que desliga. */
export function startAutoSync(): () => void {
  const userId = getUserId();
  if (!userId) return () => undefined;
  // Pede ao navegador para não apagar o banco local quando faltar espaço.
  void navigator.storage?.persist?.();

  const open = () => void catchUp(userId).catch(() => undefined);
  open();

  const onOnline = () => {
    if (status.pending.length > 0 || !status.syncedAt) open();
  };
  const onVisible = () => {
    if (document.visibilityState === 'visible') open();
  };
  const onChannel = () => {
    void loadState(userId).then((state) => {
      reflect(state);
      notifyData();
    });
  };
  // Só insiste quando há algo esperando para ser enviado.
  const timer = setInterval(() => {
    if (document.visibilityState !== 'visible' || running || status.problem === 'auth') return;
    if (status.pending.length === 0 || Date.now() - lastAttempt < retryDelay) return;
    retryDelay = Math.min(retryDelay * 2, MAX_RETRY);
    void sendQueue();
  }, 10_000);

  window.addEventListener('online', onOnline);
  document.addEventListener('visibilitychange', onVisible);
  channel?.addEventListener('message', onChannel);
  return () => {
    clearInterval(timer);
    window.removeEventListener('online', onOnline);
    document.removeEventListener('visibilitychange', onVisible);
    channel?.removeEventListener('message', onChannel);
  };
}
