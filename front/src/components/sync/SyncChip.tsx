import React from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, CloudOff, LogIn, RefreshCw } from 'lucide-react';
import { useSyncStatus } from '../../offline/useOffline';

const SyncChip: React.FC = () => {
  const { syncing, problem, pending, failed } = useSyncStatus();
  const waiting = pending.length;

  let Icon = CheckCircle2;
  let text = 'Sincronizado';
  let color = 'text-green-700 dark:text-green-400 bg-green-50 dark:bg-green-900/20';
  if (failed.length > 0) {
    Icon = AlertTriangle;
    text = failed.length === 1 ? '1 recusado' : `${failed.length} recusados`;
    color = 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-900/30';
  } else if (problem === 'auth') {
    Icon = LogIn;
    text = 'Entrar de novo';
    color = 'text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/30';
  } else if (syncing) {
    Icon = RefreshCw;
    text = 'Sincronizando';
    color = 'text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/30';
  } else if (problem || waiting > 0) {
    Icon = CloudOff;
    text = waiting > 0 ? `${waiting} a enviar` : 'Offline';
    color = 'text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/30';
  }

  return (
    <Link to="/sync" className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold ${color}`}>
      <Icon className={`h-4 w-4 ${syncing && Icon === RefreshCw ? 'animate-spin' : ''}`} />
      {text}
    </Link>
  );
};

export default SyncChip;
