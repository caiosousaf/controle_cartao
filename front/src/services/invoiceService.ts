import { Invoice, InvoiceResponse } from '../types/invoice';
import { day, localId, monthKey, PAID } from '../offline/domain';
import { enqueue, getView, resolveId } from '../offline/sync';
import { Snapshot } from '../offline/types';
import { formatDay } from '../utils/format';
import { paginate } from './paginate';

const withTotal = (view: Snapshot, invoice: Invoice): Invoice => ({
  ...invoice,
  total: view.purchases.reduce((sum, p) => (p.fatura_id === invoice.id ? sum + (p.valor_parcela ?? 0) : sum), 0),
});

export const invoiceService = {
  /** Atenção: como na API, `pago: true` traz as pendentes e `pago: false` as pagas. */
  getInvoicesByCardId: async (
    cardId: string,
    limit = 10,
    offset = 0,
    getTotal = false,
    pago?: boolean
  ): Promise<InvoiceResponse> => {
    const view = await getView();
    const id = await resolveId(cardId);
    const filtered = view.invoices
      .filter((i) => i.fatura_cartao_id === id && (pago === undefined || (i.status !== PAID) === pago))
      // Em aberto primeiro, da que vence antes para a última; depois as pagas, da mais recente para trás.
      .sort((a, b) => {
        const paid = Number(a.status === PAID) - Number(b.status === PAID);
        const order = day(a.data_vencimento).localeCompare(day(b.data_vencimento));
        return paid || (a.status === PAID ? -order : order);
      });
    const page = paginate(filtered, limit, offset, getTotal);
    return { ...page, dados: page.dados.map((i) => withTotal(view, i)) };
  },

  getInvoice: async (invoiceId: string): Promise<Invoice | null> => {
    const view = await getView();
    const id = await resolveId(invoiceId);
    const invoice = view.invoices.find((i) => i.id === id);
    return invoice ? withTotal(view, invoice) : null;
  },

  createInvoice: async (cardId: string, dueDate: string): Promise<string> => {
    const view = await getView();
    const id = await resolveId(cardId);
    const exists = view.invoices.some(
      (i) => i.fatura_cartao_id === id && monthKey(i.data_vencimento) === monthKey(dueDate)
    );
    if (exists) throw new Error('Já existe uma fatura deste cartão para o mês escolhido');
    const card = view.cards.find((c) => c.id === id);
    const opId = await enqueue(
      { type: 'createInvoice', data: { cardId: id, dueDate } },
      `Nova fatura de ${card?.nome ?? 'cartão'}, vence ${formatDay(dueDate)}`
    );
    return localId(opId);
  },

  payInvoice: async (invoiceId: string): Promise<void> => {
    const invoice = await invoiceService.getInvoice(invoiceId);
    if (!invoice?.id) throw new Error('Fatura não encontrada');
    if (invoice.status === PAID) throw new Error('Esta fatura já está paga');
    await enqueue(
      { type: 'payInvoice', data: { id: invoice.id } },
      `Fatura paga: ${invoice.nome} de ${invoice.nome_cartao}`
    );
  },
};
