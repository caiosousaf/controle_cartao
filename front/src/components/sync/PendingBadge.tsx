import React from 'react';
import { UploadCloud } from 'lucide-react';
import { localOpId } from '../../offline/domain';
import { useSyncStatus } from '../../offline/useOffline';

/** Marca o que ainda só existe neste aparelho. */
const PendingBadge: React.FC<{ id?: string }> = ({ id }) => {
  const { pending, failed } = useSyncStatus();
  const opId = localOpId(id);
  const waiting = !!opId && [...pending, ...failed].some((op) => op.id === opId);

  return waiting ? (
    <span className="inline-flex items-center px-3 py-1 rounded-lg text-xs font-medium bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 shadow-sm">
      <UploadCloud className="h-3 w-3 mr-1.5" />
      Aguardando envio
    </span>
  ) : null;
};

export default PendingBadge;
