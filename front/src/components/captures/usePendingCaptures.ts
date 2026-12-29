import { useCallback, useEffect, useState } from 'react';
import { CaptureSuggestion } from '../../offline/captures';
import { useDataRefresh } from '../../offline/useOffline';
import { captureService } from '../../services/captureService';

export function usePendingCaptures() {
  const [captures, setCaptures] = useState<CaptureSuggestion[] | null>(null);

  const [error, setError] = useState(false);

  const reload = useCallback(async () => {
    try {
      setCaptures(await captureService.getPending());
      setError(false);
    } catch (err) {
      console.error('Error loading captures:', err);
      setError(true);
    }
  }, []);

  useEffect(() => void reload(), [reload]);
  useDataRefresh(reload);

  return { captures, error, reload };
}
