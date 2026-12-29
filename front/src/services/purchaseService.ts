import { PurchaseResponse, TotalPurchaseResponse } from '../types/purchase';
import { day, monthKey, PAID } from '../offline/domain';
import { enqueue, getView, resolveId } from '../offline/sync';
import { PurchaseInput, PurchaseUpdate } from '../offline/types';
import { formatMoney } from '../utils/format';
import { paginate } from './paginate';

const describe = async (id: string) => {
  const { purchases } = await getView();
  return purchases.find((p) => p.id === id)?.nome ?? '';
};

export const purchaseService = {
  getPurchasesByInvoiceId: async (
    invoiceId: string,
    limit = 10,
    offset = 0,
    getTotal = false
  ): Promise<PurchaseResponse> => {
    const { purchases } = await getView();
    const id = await resolveId(invoiceId);
    const filtered = purchases
      .filter((p) => p.fatura_id === id)
      .sort(
        (a, b) =>
          day(b.data_compra).localeCompare(day(a.data_compra)) ||
          (b.data_criacao ?? '').localeCompare(a.data_criacao ?? '')
      );
    return paginate(filtered, limit, offset, getTotal);
  },

  /** Atenção: como na API, `pago: true` soma as pendentes e `pago: false` as pagas. */
  getTotalPurchases: async (
    dataEspecifica?: string,
    ultimaParcela?: boolean,
    pago?: boolean,
    categoria_id?: string
  ): Promise<TotalPurchaseResponse> => {
    if (ultimaParcela !== undefined && !dataEspecifica) {
      throw new Error('Informe o mês/ano para filtrar pela última parcela');
    }
    const { purchases, invoices } = await getView();
    const byId = new Map(invoices.map((i) => [i.id, i]));
    const month = dataEspecifica && `${dataEspecifica.slice(3)}-${dataEspecifica.slice(0, 2)}`;
    const total = purchases.reduce((sum, p) => {
      const invoice = byId.get(p.fatura_id);
      const matches =
        !!invoice &&
        (!month || monthKey(invoice.data_vencimento) === month) &&
        (ultimaParcela === undefined || (p.parcela_atual === p.quantidade_parcelas) === ultimaParcela) &&
        (pago === undefined || (invoice.status !== PAID) === pago) &&
        (!categoria_id || p.categoria_id === categoria_id);
      return matches ? sum + (p.valor_parcela ?? 0) : sum;
    }, 0);
    return { total: formatMoney(total) };
  },

  createPurchase: async (invoiceId: string, data: PurchaseInput): Promise<void> => {
    const { invoices } = await getView();
    const id = await resolveId(invoiceId);
    const invoice = invoices.find((i) => i.id === id);
    if (!invoice) throw new Error('Fatura não encontrada');
    if (day(invoice.data_vencimento) < data.data_compra) {
      throw new Error('A data da compra não pode ser depois do vencimento da fatura');
    }
    const { nome, descricao, local_compra, categoria_id, valor_parcela, parcela_atual, quantidade_parcelas, data_compra } = data;
    const installments = quantidade_parcelas > 1 ? ` em ${quantidade_parcelas}x` : '';
    await enqueue(
      {
        type: 'createPurchase',
        data: {
          invoiceId: id,
          purchase: { nome, descricao, local_compra, categoria_id, valor_parcela, parcela_atual, quantidade_parcelas, data_compra },
        },
      },
      `Nova compra: ${nome}, ${formatMoney(valor_parcela)}${installments}`
    );
  },

  updatePurchase: async (purchaseId: string, updateAllInstallments: boolean, data: PurchaseUpdate): Promise<void> => {
    await enqueue(
      { type: 'updatePurchase', data: { id: purchaseId, all: updateAllInstallments, changes: data } },
      `Compra editada: ${data.nome ?? (await describe(purchaseId))}`
    );
  },

  deletePurchase: async (purchaseId: string, removeAllInstallments: boolean): Promise<void> => {
    const label = `Compra removida: ${await describe(purchaseId)}`;
    await enqueue({ type: 'deletePurchase', data: { id: purchaseId, all: removeAllInstallments } }, label);
  },

  getAvailableInstallments: async (invoiceId: string, purchaseGroupId: string): Promise<number[]> => {
    const { purchases, invoices } = await getView();
    const id = await resolveId(invoiceId);
    const dueOf = new Map(invoices.map((i) => [i.id, day(i.data_vencimento)]));
    const target = dueOf.get(id) ?? '';
    return purchases
      .filter((p) => p.agrupamento_id === purchaseGroupId && (dueOf.get(p.fatura_id) ?? '') > target)
      .map((p) => p.parcela_atual!)
      .sort((a, b) => a - b);
  },

  anticipateInstallments: async (invoiceId: string, parcelas: number[], identificadorCompra: string): Promise<void> => {
    const { purchases } = await getView();
    const name = purchases.find((p) => p.agrupamento_id === identificadorCompra)?.nome ?? '';
    await enqueue(
      {
        type: 'anticipate',
        data: { invoiceId: await resolveId(invoiceId), groupId: identificadorCompra, installments: parcelas },
      },
      `Parcelas antecipadas: ${name}`
    );
  },
};
