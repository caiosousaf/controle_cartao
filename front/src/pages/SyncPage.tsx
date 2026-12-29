import React, { useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, UploadCloud, Download, RefreshCw, Smartphone } from 'lucide-react';
import { getInstallPrompt, isInstalled, onInstallPrompt } from '../offline/install';
import { discard, getView, retryFailed, sync } from '../offline/sync';
import { useSyncStatus } from '../offline/useOffline';
import { useAuth } from '../context/AuthContext';
import { today } from '../utils/format';

const box = 'bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-5';
const title = 'text-lg font-semibold text-gray-900 dark:text-white';
const muted = 'text-sm text-gray-600 dark:text-gray-400';
const primary =
  'inline-flex items-center justify-center px-4 py-3 text-sm font-semibold rounded-xl text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60';
const secondary =
  'inline-flex items-center justify-center px-4 py-2.5 text-sm font-medium rounded-xl text-gray-700 dark:text-gray-200 border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700';

const when = (iso?: string) =>
  iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'nunca';

const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent);

const SyncPage: React.FC = () => {
  const { syncing, problem, message, pending, failed, syncedAt } = useSyncStatus();
  const { needsLogin } = useAuth();
  const installPrompt = useSyncExternalStore(onInstallPrompt, getInstallPrompt);
  const [discarding, setDiscarding] = useState<string | null>(null);

  const exportData = async () => {
    const blob = new Blob([JSON.stringify(await getView(), null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `controle-cartao-${today()}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">Sincronização</h1>

      <section className={`${box} space-y-4`}>
        <div>
          <p className={title}>
            {syncing ? 'Sincronizando…' : problem ? message : 'Tudo certo com o servidor'}
          </p>
          <p className={muted}>Dados do servidor atualizados em: {when(syncedAt)}</p>
          <p className={`${muted} mt-1`}>
            O que você lança é enviado na hora. Mudanças feitas em outro aparelho chegam de hora em hora, ou ao tocar em
            Sincronizar agora.
          </p>
          {problem && problem !== 'auth' && (
            <p className={`${muted} mt-2`}>
              Pode continuar usando normalmente. O que você lançar fica guardado no aparelho e é enviado depois.
            </p>
          )}
        </div>
        {needsLogin ? (
          <Link to="/login" className={primary}>Entrar novamente</Link>
        ) : (
          <button onClick={() => sync()} disabled={syncing} className={primary}>
            <RefreshCw className={`h-4 w-4 mr-2 ${syncing ? 'animate-spin' : ''}`} />
            Sincronizar agora
          </button>
        )}
      </section>

      {failed.length > 0 && (
        <section className={box}>
          <h2 className={`${title} flex items-center mb-1`}>
            <AlertTriangle className="h-5 w-5 mr-2 text-red-600 dark:text-red-400" />
            Recusados pelo servidor
          </h2>
          <ul className="divide-y divide-gray-200 dark:divide-gray-700">
            {failed.map((op) => (
              <li key={op.id} className="py-4 space-y-3">
                <div>
                  <p className="font-medium text-gray-900 dark:text-white">{op.label}</p>
                  <p className="text-sm text-red-700 dark:text-red-300">{op.error}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => retryFailed(op.id)} className={secondary}>Tentar de novo</button>
                  <button
                    onClick={() => (discarding === op.id ? discard(op.id) : setDiscarding(op.id))}
                    className={`${secondary} !text-red-700 dark:!text-red-300`}
                  >
                    {discarding === op.id ? 'Toque de novo para descartar' : 'Descartar'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {pending.length > 0 && (
        <section className={box}>
          <h2 className={`${title} flex items-center mb-1`}>
            <UploadCloud className="h-5 w-5 mr-2 text-amber-600 dark:text-amber-400" />
            Aguardando envio ({pending.length})
          </h2>
          <ul className="divide-y divide-gray-200 dark:divide-gray-700">
            {pending.map((op) => (
              <li key={op.id} className="py-3">
                <p className="font-medium text-gray-900 dark:text-white">{op.label}</p>
                <p className={muted}>{when(op.createdAt)}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!isInstalled() && (
        <section className={`${box} space-y-3`}>
          <h2 className={`${title} flex items-center`}>
            <Smartphone className="h-5 w-5 mr-2 text-blue-600 dark:text-blue-400" />
            Instalar no celular
          </h2>
          {installPrompt ? (
            <button onClick={() => installPrompt.prompt()} className={primary}>Instalar app</button>
          ) : (
            <p className={muted}>
              {isApple
                ? 'No Safari, toque em Compartilhar e depois em "Adicionar à Tela de Início".'
                : 'No Chrome do celular, abra o menu de três pontos e toque em "Adicionar à tela inicial" ou "Instalar app".'}
            </p>
          )}
        </section>
      )}

      <section className={`${box} space-y-3`}>
        <h2 className={title}>Cópia de segurança</h2>
        <p className={muted}>Baixa um arquivo com todos os cartões, faturas e compras deste aparelho.</p>
        <button onClick={exportData} className={secondary}>
          <Download className="h-4 w-4 mr-2" />
          Baixar cópia
        </button>
      </section>
    </div>
  );
};

export default SyncPage;
