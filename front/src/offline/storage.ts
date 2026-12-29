/** Banco local do aparelho (IndexedDB) e travas entre abas. */
import { emptyState, LocalState } from './types';

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (!opening) {
    opening = new Promise((resolve, reject) => {
      const request = indexedDB.open('controle-cartao', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('state');
      request.onsuccess = () => {
        // O iOS às vezes derruba a conexão com o app em segundo plano: reabre na próxima leitura.
        request.result.onclose = () => (opening = null);
        resolve(request.result);
      };
      request.onerror = () => {
        opening = null;
        reject(request.error);
      };
    });
  }
  return opening;
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('state', mode);
    const request = action(tx.objectStore('state'));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

export const loadState = async (userId: string): Promise<LocalState> =>
  (await run<LocalState | undefined>('readonly', (s) => s.get(userId))) ?? emptyState();

export const saveState = (userId: string, state: LocalState) => run('readwrite', (s) => s.put(state, userId));

export const deleteState = (userId: string) => run('readwrite', (s) => s.delete(userId));

const chains = new Map<string, Promise<unknown>>();

/** Executa uma tarefa por vez, inclusive com o app aberto em mais de uma aba. */
export function withLock<T>(name: string, task: () => Promise<T>): Promise<T> {
  if (navigator.locks) return navigator.locks.request(`cartao:${name}`, task) as Promise<T>;
  const next = (chains.get(name) ?? Promise.resolve()).then(task, task);
  chains.set(name, next.catch(() => undefined));
  return next;
}
