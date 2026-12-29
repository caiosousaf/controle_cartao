import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Minus, Plus, X } from 'lucide-react';
import { Card } from '../../types/card';
import { Category } from '../../types/category';
import { Invoice } from '../../types/invoice';
import { CaptureSuggestion, rememberCard } from '../../offline/captures';
import { captureService } from '../../services/captureService';
import { cardService } from '../../services/cardService';
import { categoryService } from '../../services/categoryService';
import { invoiceService } from '../../services/invoiceService';
import { purchaseService } from '../../services/purchaseService';
import { errorMessage, formatDay, formatMoney, today } from '../../utils/format';

interface QuickPurchaseProps {
  /** Compra capturada de uma notificação, para conferir e confirmar. */
  capture?: CaptureSuggestion;
  onClose: () => void;
  onSaved: (message: string) => void;
}

const LAST_CARD = 'ultimoCartao';
const LAST_CATEGORY = 'ultimaCategoria';
const NEW_INVOICE = 'nova';

const label = 'block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5';
const field =
  'block w-full rounded-xl border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:border-blue-500 focus:ring-blue-500';

/** Lançamento em poucos toques, com cartão, categoria e fatura já sugeridos. */
const QuickPurchase: React.FC<QuickPurchaseProps> = ({ capture, onClose, onSaved }) => {
  const [cards, setCards] = useState<Card[] | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);

  const [cents, setCents] = useState(() =>
    capture?.cents ? Math.round(capture.cents / capture.installments) : 0
  );
  const [name, setName] = useState(capture?.name ?? '');
  const [cardId, setCardId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [installments, setInstallments] = useState(capture?.installments ?? 1);
  const [current, setCurrent] = useState(1);
  const [date, setDate] = useState(() => capture?.date ?? today());
  const [chosenInvoice, setChosenInvoice] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [place, setPlace] = useState(capture?.store ?? '');
  const [description, setDescription] = useState('');
  const [showMore, setShowMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const [cardPage, categoryPage] = await Promise.all([
        cardService.getCards(1000),
        categoryService.getCategories(1000, 0, false, true),
      ]);
      setCards(cardPage.dados);
      setCategories(categoryPage.dados);
      const pick = (items: { id?: string }[], key: string) =>
        items.find((i) => i.id === localStorage.getItem(key))?.id;
      if (capture) {
        // Sem certeza, fica em branco: um palpite errado passaria despercebido na revisão.
        setCardId(capture.cardId ?? '');
        setCategoryId(capture.categoryId ?? '');
      } else {
        setCardId(pick(cardPage.dados, LAST_CARD) ?? cardPage.dados[0]?.id ?? '');
        setCategoryId(pick(categoryPage.dados, LAST_CATEGORY) ?? '');
      }
    })().catch((err) => {
      setCards([]);
      setError(errorMessage(err, 'Erro ao carregar seus cartões'));
    });
    // Só ao abrir: o formulário é recriado para cada captura.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!cardId) return;
    setChosenInvoice('');
    let current = true;
    // `true` = pendentes, como na API.
    invoiceService.getInvoicesByCardId(cardId, 1000, 0, false, true).then((page) => {
      if (current) setInvoices(page.dados);
    });
    return () => {
      current = false;
    };
  }, [cardId]);

  const available = useMemo(
    () => invoices.filter((i) => (i.data_vencimento ?? '').slice(0, 10) >= date),
    [invoices, date]
  );
  const invoiceId =
    chosenInvoice === NEW_INVOICE || available.some((i) => i.id === chosenInvoice)
      ? chosenInvoice
      : available[0]?.id ?? NEW_INVOICE;

  const changeInstallments = (count: number) => {
    // A notificação traz o total: enquanto ele não for editado, divide pelas parcelas.
    if (capture?.cents && cents === Math.round(capture.cents / installments)) {
      setCents(Math.round(capture.cents / count));
    }
    setInstallments(count);
    setCurrent((value) => Math.min(value, count));
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!cents) return setError('Informe o valor');
    if (!name.trim()) return setError('Informe o que foi comprado');
    if (!cardId) return setError('Escolha o cartão');
    if (!categoryId) return setError('Escolha a categoria');
    if (!date) return setError('Informe a data da compra');
    if (current > installments) return setError('A parcela atual não pode ser maior que o total de parcelas');
    if (invoiceId === NEW_INVOICE && !dueDate) return setError('Informe o vencimento da fatura');
    if (invoiceId === NEW_INVOICE && dueDate < date) return setError('O vencimento precisa ser depois da compra');

    setSaving(true);
    setError(null);
    try {
      const target = invoiceId === NEW_INVOICE ? await invoiceService.createInvoice(cardId, dueDate) : invoiceId;
      await purchaseService.createPurchase(target, {
        nome: name.trim(),
        descricao: description.trim(),
        local_compra: place.trim(),
        categoria_id: categoryId,
        valor_parcela: cents / 100,
        parcela_atual: current,
        quantidade_parcelas: installments,
        data_compra: date,
      });
      if (capture) {
        rememberCard(capture.cardKeys, cardId);
        await captureService.resolve(capture);
      }
      localStorage.setItem(LAST_CARD, cardId);
      localStorage.setItem(LAST_CATEGORY, categoryId);
      onSaved(`${name.trim()} lançada: ${formatMoney(cents / 100)}${installments > 1 ? ` em ${installments}x` : ''}`);
    } catch (err) {
      setError(errorMessage(err, 'Erro ao lançar a compra'));
      setSaving(false);
    }
  };

  const step = 'p-3 rounded-xl border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 disabled:opacity-40';

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center" onClick={onClose}>
      <form
        onSubmit={save}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={capture ? 'Revisar compra' : 'Lançar compra'}
        className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col bg-gray-50 dark:bg-gray-900 rounded-t-3xl sm:rounded-3xl shadow-2xl"
      >
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">{capture ? 'Revisar compra' : 'Lançar compra'}</h2>
          <button type="button" onClick={onClose} aria-label="Fechar" className="p-2 -mr-2 text-gray-500">
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 pb-4 space-y-5">
          {cards?.length === 0 && !error && (
            <p className="text-sm text-gray-600 dark:text-gray-400">Cadastre um cartão na tela inicial primeiro.</p>
          )}

          {capture?.source.texto && (
            <p className="whitespace-pre-line rounded-xl bg-blue-50 dark:bg-blue-900/20 px-4 py-3 text-sm text-gray-700 dark:text-gray-300">
              {capture.source.texto}
            </p>
          )}

          <div>
            <label htmlFor="qp-valor" className={label}>
              {installments > 1 ? 'Valor de cada parcela' : 'Valor'}
            </label>
            <input
              id="qp-valor"
              inputMode="numeric"
              autoComplete="off"
              autoFocus={!capture}
              value={formatMoney(cents / 100)}
              onChange={(e) => setCents(Number(e.target.value.replace(/\D/g, '').slice(-9)))}
              className={`${field} !text-3xl font-bold py-3`}
            />
            {installments > 1 && cents > 0 && (
              <p className="mt-1.5 text-sm text-gray-600 dark:text-gray-400">
                {installments}x de {formatMoney(cents / 100)}, total {formatMoney((cents * installments) / 100)}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="qp-nome" className={label}>O que foi</label>
            <input id="qp-nome" value={name} onChange={(e) => setName(e.target.value)} placeholder="Mercado, gasolina…" className={field} />
          </div>

          {!!cards?.length && (
            <div>
              <span className={label}>Cartão</span>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Cartão">
                {cards.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    role="radio"
                    aria-checked={card.id === cardId}
                    onClick={() => setCardId(card.id!)}
                    className={`px-4 py-2.5 rounded-xl text-sm font-medium border ${
                      card.id === cardId
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-800'
                    }`}
                  >
                    {card.nome}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="qp-categoria" className={label}>Categoria</label>
              <select id="qp-categoria" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={field}>
                <option value="">Escolher</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.nome}</option>
                ))}
              </select>
            </div>
            <div>
              <span className={label}>Parcelas</span>
              <div className="flex items-center justify-between gap-1">
                <button type="button" aria-label="Menos parcelas" className={step} disabled={installments <= 1}
                  onClick={() => changeInstallments(installments - 1)}>
                  <Minus className="h-4 w-4" />
                </button>
                <span className="text-lg font-bold text-gray-900 dark:text-white">{installments}x</span>
                <button type="button" aria-label="Mais parcelas" className={step} onClick={() => changeInstallments(installments + 1)}>
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="qp-data" className={label}>Data</label>
              <input id="qp-data" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={field} />
            </div>
            <div>
              <label htmlFor="qp-fatura" className={label}>{installments > 1 ? 'Primeira fatura vence' : 'Fatura vence'}</label>
              <select id="qp-fatura" value={invoiceId} onChange={(e) => setChosenInvoice(e.target.value)} className={field}>
                {available.map((i) => (
                  <option key={i.id} value={i.id}>{formatDay(i.data_vencimento).slice(0, 5)}, {i.nome}</option>
                ))}
                <option value={NEW_INVOICE}>Nova fatura</option>
              </select>
            </div>
          </div>

          {invoiceId === NEW_INVOICE && (
            <div>
              <label htmlFor="qp-vencimento" className={label}>Vencimento da nova fatura</label>
              <input id="qp-vencimento" type="date" min={date} value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={field} />
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowMore(!showMore)}
            aria-expanded={showMore}
            className="inline-flex items-center text-sm font-medium text-blue-600 dark:text-blue-400"
          >
            Mais detalhes
            <ChevronDown className={`h-4 w-4 ml-1 transition-transform ${showMore ? 'rotate-180' : ''}`} />
          </button>
          {showMore && (
            <div className="space-y-4">
              <div>
                <label htmlFor="qp-local" className={label}>Local</label>
                <input id="qp-local" value={place} onChange={(e) => setPlace(e.target.value)} className={field} />
              </div>
              <div>
                <label htmlFor="qp-descricao" className={label}>Descrição</label>
                <input id="qp-descricao" value={description} onChange={(e) => setDescription(e.target.value)} className={field} />
              </div>
              {installments > 1 && (
                <div>
                  <label htmlFor="qp-atual" className={label}>Começar da parcela</label>
                  <select id="qp-atual" value={current} onChange={(e) => setCurrent(Number(e.target.value))} className={field}>
                    {Array.from({ length: installments }, (_, i) => (
                      <option key={i} value={i + 1}>{i + 1} de {installments}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-gray-200 dark:border-gray-800">
          {error && <p role="alert" className="mb-3 text-sm text-red-700 dark:text-red-300">{error}</p>}
          <button
            type="submit"
            disabled={saving || !cards?.length}
            className="w-full py-3.5 rounded-xl text-white font-semibold bg-blue-600 hover:bg-blue-700 disabled:opacity-60"
          >
            Lançar {cents > 0 ? formatMoney((cents * (installments - current + 1)) / 100) : 'compra'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default QuickPurchase;
