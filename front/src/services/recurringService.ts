import api from './api';
import { RecurringPurchaseResponse, ExpenseEstimateResponse } from '../types/recurring';
import { estimateExpenses } from '../offline/domain';
import { enqueue, getView, runOnline } from '../offline/sync';
import { RecurringInput } from '../offline/types';
import { errorMessage, today } from '../utils/format';
import { paginate } from './paginate';

const nameOf = async (id: string) => (await getView()).recurring.find((r) => r.id === id)?.nome ?? '';

export const recurringService = {
  getRecurringPurchases: async (limit = 10, offset = 0, getTotal = false): Promise<RecurringPurchaseResponse> => {
    const { recurring } = await getView();
    return paginate(recurring, limit, offset, getTotal);
  },

  createRecurringPurchase: async (data: RecurringInput): Promise<void> => {
    await enqueue({ type: 'createRecurring', data: { purchase: data } }, `Nova compra recorrente: ${data.nome}`);
  },

  /** Lança todas as recorrentes na fatura do mês. Feito pelo servidor, então precisa de conexão. */
  registerRecurringPurchases: async (): Promise<void> => {
    try {
      await runOnline(() => api.post('/cadastros/compras/recorrente'));
    } catch (error) {
      const message = errorMessage(error, 'Erro ao registrar compras recorrentes');
      throw new Error(
        message.includes('no rows')
          ? 'Não há fatura em aberto do "Cartão Geral" vencendo neste mês, ou as recorrentes já foram registradas nela.'
          : message
      );
    }
  },

  updateRecurringPurchase: async (id: string, data: RecurringInput): Promise<void> => {
    await enqueue({ type: 'updateRecurring', data: { id, purchase: data } }, `Compra recorrente editada: ${data.nome}`);
  },

  deactivateRecurringPurchase: async (id: string): Promise<void> => {
    const label = `Compra recorrente desativada: ${await nameOf(id)}`;
    await enqueue({ type: 'setRecurringActive', data: { id, active: false } }, label);
  },

  reactivateRecurringPurchase: async (id: string): Promise<void> => {
    const label = `Compra recorrente reativada: ${await nameOf(id)}`;
    await enqueue({ type: 'setRecurringActive', data: { id, active: true } }, label);
  },

  removeRecurringPurchase: async (id: string): Promise<void> => {
    const label = `Compra recorrente removida: ${await nameOf(id)}`;
    await enqueue({ type: 'deleteRecurring', data: { id } }, label);
  },

  getEstimate: async (meses = 3): Promise<ExpenseEstimateResponse> => ({
    dados: estimateExpenses(await getView(), meses, today()),
  }),
};
