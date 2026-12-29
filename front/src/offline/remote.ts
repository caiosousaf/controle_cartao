/** Tudo o que fala com a API: baixar a cópia completa e enviar uma alteração. */
import api, { describeFailure } from '../services/api';
import { Capture } from '../types/capture';
import { Card } from '../types/card';
import { Category } from '../types/category';
import { Invoice } from '../types/invoice';
import { Purchase } from '../types/purchase';
import { RecurringPurchase } from '../types/recurring';
import { User } from '../types/user';
import { Op, Snapshot } from './types';

const PAGE = 5000;
// O plano gratuito da Aiven aceita poucas conexões, e a API abre uma por pedido.
const PARALLEL = 3;

interface Page<T> {
  dados?: T[];
  prox?: boolean;
}

async function fetchAll<T>(url: string, params: Record<string, string> = {}): Promise<T[]> {
  const all: T[] = [];
  for (;;) {
    const { data } = await api.get<Page<T>>(url, { params: { ...params, limit: PAGE, offset: all.length } });
    // Em caso de falha a API pode responder 200 sem corpo. Aceitar isso como
    // "lista vazia" apagaria os dados do aparelho.
    if (typeof data !== 'object' || data === null || typeof data.prox !== 'boolean') {
      throw new Error('Resposta incompleta do servidor');
    }
    all.push(...(data.dados ?? []));
    if (!data.prox) return all;
  }
}

async function mapLimited<A, B>(items: A[], task: (item: A) => Promise<B>): Promise<B[]> {
  const results: B[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(PARALLEL, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await task(items[index]);
      }
    })
  );
  return results;
}

/** A captura é opcional: sem a tabela ou com a API antiga, o resto continua sincronizando. */
export async function fetchCaptures(): Promise<Capture[]> {
  try {
    const { data } = await api.get<{ dados?: Capture[] }>('/cadastros/capturas');
    return Array.isArray(data?.dados) ? data.dados : [];
  } catch (error) {
    if (describeFailure(error).kind === 'rejected') return [];
    throw error;
  }
}

export async function download(previous: Snapshot): Promise<Snapshot> {
  // O primeiro pedido vai sozinho: ele acorda a API e revela se o banco está no ar.
  const user = (await api.get<User>('/cadastros/usuario')).data;
  if (!user || typeof user !== 'object') throw new Error('Resposta incompleta do servidor');

  const cards = await fetchAll<Card>('/cadastros/cartoes');
  const [active, inactive, recurring] = await mapLimited(
    [
      () => fetchAll<Category>('/cadastros/categorias', { ativo: 'true' }),
      () => fetchAll<Category>('/cadastros/categorias', { ativo: 'false' }),
      () => fetchAll<RecurringPurchase>('/cadastros/compras/recorrente'),
    ] as (() => Promise<Category[] & RecurringPurchase[]>)[],
    (load) => load()
  );
  const invoices = (
    await mapLimited(cards, (card) =>
      fetchAll<Invoice>(`/cadastros/cartao/${card.id}/faturas`, { order: 'data_vencimento' })
    )
  ).flat();
  // A API não preenche `recorrente`. O registro mensal é o único que grava
  // compras com 0 parcelas e sem agrupamento.
  const purchases = (await fetchAll<Purchase>('/cadastros/compras')).map((p) => ({
    ...p,
    recorrente: p.recorrente ?? (p.quantidade_parcelas === 0 && !p.agrupamento_id),
  }));

  // Compras de cartões desativados continuam nos totais, mas as faturas deles não são listadas.
  const known = new Set(invoices.map((i) => i.id));
  const missing = [...new Set(purchases.map((p) => p.fatura_id!))].filter((id) => !known.has(id));
  const cached = new Map(previous.invoices.map((i) => [i.id, i]));
  invoices.push(
    ...(await mapLimited(
      missing,
      async (id) => cached.get(id) ?? (await api.get<Invoice>(`/cadastros/fatura/${id}`)).data
    ))
  );

  const captures = await fetchCaptures();

  return { cards, invoices, purchases, categories: [...active, ...inactive], recurring, user, captures };
}

/** Envia uma alteração. Devolve o id criado, quando houver. */
export async function send(op: Op): Promise<string | undefined> {
  switch (op.type) {
    case 'createPurchase': {
      const { invoiceId, purchase } = op.data;
      return (await api.post(`/cadastros/fatura/${invoiceId}/compras`, { ...purchase, fatura_id: invoiceId })).data;
    }
    case 'updatePurchase':
      await api.put(`/cadastros/compra/${op.data.id}/${op.data.all}`, op.data.changes);
      return;
    case 'deletePurchase':
      await api.delete(`/cadastros/compra/${op.data.id}/${op.data.all}`);
      return;
    case 'anticipate':
      await api.put(`/cadastros/fatura/${op.data.invoiceId}/compras/antecipar`, {
        parcelas: op.data.installments,
        identificador_compra: op.data.groupId,
      });
      return;
    case 'createInvoice':
      return (await api.post(`/cadastros/cartao/${op.data.cardId}/faturas`, { data_vencimento: op.data.dueDate })).data;
    case 'payInvoice':
      await api.put(`/cadastros/fatura/${op.data.id}/status`, { status: 'Pago' });
      return;
    case 'createCard':
      return (await api.post('/cadastros/cartoes', { nome: op.data.nome })).data;
    case 'createCategory':
      return (await api.post('/cadastros/categorias', { nome: op.data.nome })).data;
    case 'updateCategory':
      await api.put(`/cadastros/categoria/${op.data.id}`, { nome: op.data.nome });
      return;
    case 'setCategoryActive':
      if (op.data.active) await api.put(`/cadastros/categoria/${op.data.id}/reativar`);
      else await api.delete(`/cadastros/categoria/${op.data.id}/remover`);
      return;
    case 'createRecurring':
      await api.post('/cadastros/compras/recorrente/cadastro', op.data.purchase);
      return;
    case 'updateRecurring':
      await api.put(`/cadastros/compras/recorrente/${op.data.id}`, op.data.purchase);
      return;
    case 'setRecurringActive':
      await api.put(`/cadastros/compras/recorrente/${op.data.id}/${op.data.active ? 'reativar' : 'desativar'}`);
      return;
    case 'resolveCaptures':
      for (const id of op.data.ids) await api.put(`/cadastros/captura/${id}/resolver`);
      return;
    case 'deleteRecurring':
      await api.delete(`/cadastros/compras/recorrente/${op.data.id}/remover`);
      return;
  }
}
