import { useCallback, useEffect, useState } from 'react';
import { CaptureSuggestion } from '../../offline/captures';
import { useDataRefresh } from '../../offline/useOffline';
import { captureService } from '../../services/captureService';

export function usePendingCaptures() {
  const [captures, setCaptures] = useState<CaptureSuggestion[] | null>(null);

  const reload = useCallback(async () => {
    try {
      setCaptures(await captureService.getPending());
    } catch (err) {
      console.error('Error loading captures:', err);
      setCaptures((current) => current ?? []);
    }
  }, []);

  useEffect(() => void reload(), [reload]);
  useDataRefresh(reload);

  return { captures, reload };
}
