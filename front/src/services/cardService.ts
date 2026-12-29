import { Card, CardResponse } from '../types/card';
import { day, PAID } from '../offline/domain';
import { enqueue, getView, resolveId } from '../offline/sync';
import { paginate } from './paginate';

export const cardService = {
  getCards: async (limit = 10, offset = 0, getTotal = false): Promise<CardResponse> => {
    const { cards, invoices, purchases } = await getView();
    // Cada cartão leva a próxima fatura em aberto, para mostrar o total na tela inicial.
    const withInvoice = cards.map((card): Card => {
      const open = invoices
        .filter((i) => i.fatura_cartao_id === card.id && i.status !== PAID)
        .sort((a, b) => day(a.data_vencimento).localeCompare(day(b.data_vencimento)))[0];
      if (!open) return card;
      const total = purchases.reduce((sum, p) => (p.fatura_id === open.id ? sum + (p.valor_parcela ?? 0) : sum), 0);
      return { ...card, fatura_aberta: { nome: open.nome, data_vencimento: open.data_vencimento, total } };
    });
    return paginate(withInvoice, limit, offset, getTotal);
  },

  getCard: async (cardId: string): Promise<Card | null> => {
    const { cards } = await getView();
    const id = await resolveId(cardId);
    return cards.find((c) => c.id === id) ?? null;
  },

  createCard: async (nome: string): Promise<void> => {
    await enqueue({ type: 'createCard', data: { nome } }, `Novo cartão: ${nome}`);
  },
};
