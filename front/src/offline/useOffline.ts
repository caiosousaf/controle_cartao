import { useEffect, useRef, useSyncExternalStore } from 'react';
import { getStatus, onData, onStatus } from './sync';

export const useSyncStatus = () => useSyncExternalStore(onStatus, getStatus);

/** Recarrega a tela quando a sincronização traz novidades. */
export function useDataRefresh(refresh: () => void) {
  const latest = useRef(refresh);
  latest.current = refresh;
  useEffect(() => onData(() => latest.current()), []);
}
