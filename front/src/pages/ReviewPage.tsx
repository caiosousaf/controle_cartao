import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Inbox, Settings } from 'lucide-react';
import QuickPurchase from '../components/purchases/QuickPurchase';
import { usePendingCaptures } from '../components/captures/usePendingCaptures';
import { CaptureSuggestion } from '../offline/captures';
import { notifyData } from '../offline/sync';
import { cardService } from '../services/cardService';
import { captureService } from '../services/captureService';
import { Card } from '../types/card';
import { formatMoney } from '../utils/format';

const when = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

const ReviewPage: React.FC = () => {
  const { captures, error } = usePendingCaptures();
  const [cards, setCards] = useState<Card[]>([]);
  const [open, setOpen] = useState<CaptureSuggestion | null>(null);
  const [discarding, setDiscarding] = useState<string | null>(null);

  useEffect(() => {
    cardService.getCards(1000).then((page) => setCards(page.dados)).catch(() => undefined);
  }, []);

  const discard = async (capture: CaptureSuggestion) => {
    const id = capture.ids[0];
    if (discarding !== id) return setDiscarding(id);
    await captureService.resolve(capture);
    notifyData();
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">Para revisar</h1>
        <Link
          to="/capture"
          className="inline-flex items-center px-3 py-2 text-sm font-medium rounded-xl text-gray-700 dark:text-gray-200 border border-gray-300 dark:border-gray-600"
        >
          <Settings className="h-4 w-4 mr-2" />
          Configurar
        </Link>
      </div>

      {error && (
        <p role="alert" className="p-4 rounded-xl text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-900/20">
          Não foi possível mostrar as compras capturadas. Elas continuam guardadas.
        </p>
      )}

      {!error && captures?.length === 0 && (
        <div className="flex flex-col items-center p-8 text-center bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
          <Inbox className="h-12 w-12 text-gray-400 mb-3" />
          <p className="font-medium text-gray-900 dark:text-white">Nada para revisar</p>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
            As compras que o celular capturar das notificações aparecem aqui.
          </p>
        </div>
      )}

      <ul className="space-y-4">
        {captures?.map((capture) => {
          const card = cards.find((c) => c.id === capture.cardId);
          return (
            <li
              key={capture.ids[0]}
              className="p-4 space-y-3 bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-gray-900 dark:text-white break-words">
                    {capture.name ?? 'Loja não identificada'}
                  </p>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    {card?.nome ?? 'Cartão não identificado'}, {when(capture.source.data_criacao)}
                  </p>
                </div>
                <p className="text-lg font-bold whitespace-nowrap text-gray-900 dark:text-white">
                  {capture.cents ? formatMoney(capture.cents / 100) : 'Sem valor'}
                </p>
              </div>
              {capture.declined && (
                <p className="flex items-center text-sm text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="h-4 w-4 mr-1.5 flex-shrink-0" />
                  Parece uma compra recusada ou estornada
                </p>
              )}
              {capture.source.texto && (
                <p className="text-sm text-gray-600 dark:text-gray-400 whitespace-pre-line break-words">
                  {capture.source.texto}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setOpen(capture)}
                  className="px-4 py-2.5 text-sm font-semibold rounded-xl text-white bg-blue-600 hover:bg-blue-700"
                >
                  Revisar e lançar
                </button>
                <button
                  onClick={() => discard(capture)}
                  className="px-4 py-2.5 text-sm font-medium rounded-xl text-red-700 dark:text-red-300 border border-gray-300 dark:border-gray-600"
                >
                  {discarding === capture.ids[0] ? 'Toque de novo para descartar' : 'Descartar'}
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {open && (
        <QuickPurchase
          key={open.ids[0]}
          capture={open}
          onClose={() => setOpen(null)}
          onSaved={() => {
            setOpen(null);
            notifyData();
          }}
        />
      )}
    </div>
  );
};

export default ReviewPage;
