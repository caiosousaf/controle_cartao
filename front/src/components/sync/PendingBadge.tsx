import React from 'react';
import { UploadCloud } from 'lucide-react';
import { isLocalId } from '../../offline/domain';

/** Marca o que ainda só existe neste aparelho. */
const PendingBadge: React.FC<{ id?: string }> = ({ id }) =>
  isLocalId(id) ? (
    <span className="inline-flex items-center px-3 py-1 rounded-lg text-xs font-medium bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 shadow-sm">
      <UploadCloud className="h-3 w-3 mr-1.5" />
      Aguardando envio
    </span>
  ) : null;

export default PendingBadge;
