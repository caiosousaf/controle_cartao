/**
 * Regras do servidor (Go) reproduzidas no aparelho, para que uma compra lançada
 * sem conexão apareça exatamente como vai ficar depois de sincronizada.
 * Só funções puras: recebem uma cópia dos dados e devolvem outra.
 */
import { Invoice } from '../types/invoice';
import { Purchase } from '../types/purchase';
import { ExpenseEstimate } from '../types/recurring';
import { LocalState, Op, Snapshot } from './types';

export const PAID = 'Pago';

const MONTHS = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const LOCAL_ID = /^local-([0-9a-f]{8}-[0-9a-f-]{27})/;

export const localId = (opId: string, suffix = '') => `local-${opId}${suffix}`;
/** Operação que criou um registro ainda sem id definitivo. */
export const localOpId = (id?: string) => (id && LOCAL_ID.exec(id)?.[1]) || undefined;

export const day = (date?: string) => (date || '').slice(0, 10);
export const monthKey = (date?: string) => day(date).slice(0, 7);
export const monthName = (date: string) => MONTHS[Number(day(date).slice(5, 7)) - 1];

/** Soma um mês como o Postgres faz: 31/01 vira 28/02. */
export function nextMonth(date: string): string {
  const [y, m, d] = day(date).split('-').map(Number);
  const year = m === 12 ? y + 1 : y;
  const month = m === 12 ? 1 : m + 1;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

const isoDate = (date: string) => `${day(date)}T00:00:00Z`;

/** Troca ids provisórios pelos definitivos em toda a operação. */
export function resolveIds<T>(value: T, idMap: Record<string, string>): T {
  return JSON.parse(JSON.stringify(value), (_k, v) =>
    typeof v === 'string' && Object.prototype.hasOwnProperty.call(idMap, v) ? idMap[v] : v
  );
}

/** Ids das operações de que esta depende (as que criaram os registros provisórios que ela cita). */
export function dependencies(op: Op): string[] {
  const found = new Set<string>();
  JSON.parse(JSON.stringify(op.data), (_k, v) => {
    const match = typeof v === 'string' && LOCAL_ID.exec(v);
    if (match) found.add(match[1]);
    return v;
  });
  return [...found];
}

const inSamePurchase = (base: Snapshot, id: string, all: boolean) => {
  const target = base.purchases.find((p) => p.id === id);
  // Compras recorrentes não têm agrupamento: o servidor sempre altera só a própria.
  const group = all && target && !target.recorrente ? target.agrupamento_id : undefined;
  return (p: Purchase) => p.id === id || (!!group && p.agrupamento_id === group);
};

export function applyOp(base: Snapshot, op: Op): Snapshot {
  switch (op.type) {
    case 'createPurchase': {
      const { invoiceId, purchase } = op.data;
      const first = base.invoices.find((i) => i.id === invoiceId);
      if (!first) return base;
      const invoices = [...base.invoices];
      const purchases = [...base.purchases];
      const category = base.categories.find((c) => c.id === purchase.categoria_id);
      let due = day(first.data_vencimento);
      for (let i = 0; i <= purchase.quantidade_parcelas - purchase.parcela_atual; i++) {
        if (i > 0) due = nextMonth(due);
        let invoice =
          i === 0
            ? first
            : invoices.find(
                (f) => f.fatura_cartao_id === first.fatura_cartao_id && monthKey(f.data_vencimento) === monthKey(due)
              );
        if (!invoice) {
          invoice = {
            id: localId(op.id, `-f${i}`),
            nome: monthName(due),
            fatura_cartao_id: first.fatura_cartao_id,
            nome_cartao: first.nome_cartao,
            status: 'Em Aberto',
            data_criacao: op.createdAt,
            data_vencimento: isoDate(due),
          };
          invoices.push(invoice);
        }
        purchases.push({
          ...purchase,
          id: localId(op.id, `-c${i}`),
          agrupamento_id: localId(op.id, '-g'),
          parcela_atual: purchase.parcela_atual + i,
          fatura_id: invoice.id,
          nome_fatura: invoice.nome,
          categoria_nome: category?.nome,
          data_compra: isoDate(purchase.data_compra),
          data_criacao: op.createdAt,
          recorrente: false,
        });
      }
      return { ...base, invoices, purchases };
    }

    case 'updatePurchase': {
      const { id, all, changes } = op.data;
      const matches = inSamePurchase(base, id, all);
      const category = base.categories.find((c) => c.id === changes.categoria_id);
      return {
        ...base,
        purchases: base.purchases.map((p) =>
          matches(p)
            ? {
                ...p,
                ...changes,
                descricao: changes.descricao,
                local_compra: changes.local_compra,
                categoria_nome: category?.nome ?? p.categoria_nome,
                data_compra: changes.data_compra ? isoDate(changes.data_compra) : p.data_compra,
              }
            : p
        ),
      };
    }

    case 'deletePurchase': {
      const matches = inSamePurchase(base, op.data.id, op.data.all);
      return { ...base, purchases: base.purchases.filter((p) => !matches(p)) };
    }

    case 'anticipate': {
      const { invoiceId, groupId, installments } = op.data;
      const invoice = base.invoices.find((i) => i.id === invoiceId);
      return {
        ...base,
        purchases: base.purchases.map((p) =>
          p.agrupamento_id === groupId && installments.includes(p.parcela_atual ?? -1)
            ? { ...p, fatura_id: invoiceId, nome_fatura: invoice?.nome }
            : p
        ),
      };
    }

    case 'createInvoice': {
      const { cardId, dueDate } = op.data;
      const invoice: Invoice = {
        id: localId(op.id),
        nome: monthName(dueDate),
        fatura_cartao_id: cardId,
        nome_cartao: base.cards.find((c) => c.id === cardId)?.nome,
        status: 'Em Aberto',
        data_criacao: op.createdAt,
        data_vencimento: isoDate(dueDate),
      };
      return { ...base, invoices: [...base.invoices, invoice] };
    }

    case 'payInvoice':
      return {
        ...base,
        invoices: base.invoices.map((i) => (i.id === op.data.id ? { ...i, status: PAID } : i)),
      };

    case 'createCard':
      return {
        ...base,
        cards: [...base.cards, { id: localId(op.id), nome: op.data.nome, data_criacao: op.createdAt }],
      };

    case 'createCategory':
      return {
        ...base,
        categories: [...base.categories, { id: localId(op.id), nome: op.data.nome, data_criacao: op.createdAt }],
      };

    case 'updateCategory':
      return {
        ...base,
        categories: base.categories.map((c) => (c.id === op.data.id ? { ...c, nome: op.data.nome } : c)),
        purchases: base.purchases.map((p) =>
          p.categoria_id === op.data.id ? { ...p, categoria_nome: op.data.nome } : p
        ),
      };

    case 'setCategoryActive':
      return {
        ...base,
        categories: base.categories.map((c) =>
          c.id === op.data.id ? { ...c, data_desativacao: op.data.active ? undefined : op.createdAt } : c
        ),
      };

    case 'createRecurring':
      return {
        ...base,
        recurring: [
          ...base.recurring,
          { ...op.data.purchase, id: localId(op.id), ativo: true, data_criacao: op.createdAt },
        ],
      };

    case 'updateRecurring':
      return {
        ...base,
        recurring: base.recurring.map((r) =>
          r.id === op.data.id
            ? {
                ...r,
                ...op.data.purchase,
                descricao: op.data.purchase.descricao,
                local_compra: op.data.purchase.local_compra,
              }
            : r
        ),
      };

    case 'setRecurringActive':
      return {
        ...base,
        recurring: base.recurring.map((r) => (r.id === op.data.id ? { ...r, ativo: op.data.active } : r)),
      };

    case 'resolveCaptures':
      return { ...base, captures: base.captures?.filter((c) => !op.data.ids.includes(c.id)) };

    case 'deleteRecurring':
      return { ...base, recurring: base.recurring.filter((r) => r.id !== op.data.id) };
  }
}

/** O que a pessoa vê: cópia do servidor + o que ela já fez e ainda não voltou de lá. */
export function buildView(state: LocalState): Snapshot {
  return [...state.confirmed.map((c) => c.op), ...state.queue].reduce(
    (view, op) => applyOp(view, { ...op, data: resolveIds(op.data, state.idMap) } as Op),
    state.base
  );
}

const sameMoney = (a?: number, b?: number) => Math.abs((a ?? 0) - (b ?? 0)) < 0.005;

/**
 * Registros do servidor que correspondem a uma operação de criação.
 * Cada item é um conjunto de ids (uma compra parcelada gera vários).
 */
export function findMatches(base: Snapshot, op: Op): string[][] {
  switch (op.type) {
    case 'createPurchase': {
      const { invoiceId, purchase: input } = op.data;
      return base.purchases
        .filter(
          (p) =>
            p.fatura_id === invoiceId &&
            p.nome === input.nome &&
            p.categoria_id === input.categoria_id &&
            p.parcela_atual === input.parcela_atual &&
            p.quantidade_parcelas === input.quantidade_parcelas &&
            day(p.data_compra) === day(input.data_compra) &&
            sameMoney(p.valor_parcela, input.valor_parcela)
        )
        .map((p) =>
          p.agrupamento_id
            ? base.purchases.filter((x) => x.agrupamento_id === p.agrupamento_id).map((x) => x.id!)
            : [p.id!]
        );
    }
    case 'createInvoice':
      return base.invoices
        .filter(
          (i) => i.fatura_cartao_id === op.data.cardId && monthKey(i.data_vencimento) === monthKey(op.data.dueDate)
        )
        .map((i) => [i.id!]);
    case 'createCard':
      return base.cards.filter((c) => c.nome === op.data.nome).map((c) => [c.id!]);
    case 'createCategory':
      return base.categories.filter((c) => c.nome === op.data.nome).map((c) => [c.id!]);
    case 'createRecurring': {
      const input = op.data.purchase;
      return base.recurring
        .filter(
          (r) =>
            r.nome === input.nome &&
            r.compra_categoria_id === input.compra_categoria_id &&
            sameMoney(r.valor_parcela, input.valor_parcela)
        )
        .map((r) => [r.id!]);
    }
    default:
      return [];
  }
}

/** Para alterações e remoções: o servidor já está como a operação pede? */
export function alreadyDone(base: Snapshot, op: Op): boolean {
  switch (op.type) {
    case 'deletePurchase':
      return !base.purchases.some((p) => p.id === op.data.id);
    case 'payInvoice':
      return base.invoices.some((i) => i.id === op.data.id && i.status === PAID);
    case 'setCategoryActive':
      return base.categories.some((c) => c.id === op.data.id && !c.data_desativacao === op.data.active);
    case 'setRecurringActive':
      return base.recurring.some((r) => r.id === op.data.id && !!r.ativo === op.data.active);
    case 'resolveCaptures':
      return !base.captures?.some((c) => op.data.ids.includes(c.id));
    case 'deleteRecurring':
      return !base.recurring.some((r) => r.id === op.data.id);
    case 'anticipate': {
      const { groupId, invoiceId, installments } = op.data;
      return installments.every((n) =>
        base.purchases.some((p) => p.agrupamento_id === groupId && p.parcela_atual === n && p.fatura_id === invoiceId)
      );
    }
    default:
      return false;
  }
}

/** Descobre os ids definitivos dos registros que uma operação confirmada criou. */
export function mapCreatedIds(base: Snapshot, op: Op, realId?: string): Record<string, string> {
  if (op.type === 'createPurchase') {
    const created = base.purchases.find((p) => p.id === realId);
    if (!created) return {};
    const map: Record<string, string> = {};
    for (const p of base.purchases) {
      if (p.id !== realId && (!created.agrupamento_id || p.agrupamento_id !== created.agrupamento_id)) continue;
      const i = (p.parcela_atual ?? 1) - op.data.purchase.parcela_atual;
      map[localId(op.id, `-c${i}`)] = p.id!;
      map[localId(op.id, `-f${i}`)] = p.fatura_id!;
      if (p.agrupamento_id) map[localId(op.id, '-g')] = p.agrupamento_id;
    }
    return map;
  }
  if (realId) return { [localId(op.id)]: realId };
  // O servidor não devolve o id de uma compra recorrente nova.
  const match = findMatches(base, op).find((ids) => !op.matchesBefore?.includes(ids[0]));
  return match ? { [localId(op.id)]: match[0] } : {};
}

/** Mesma conta de ObterPrevisaoGastos no servidor. */
export function estimateExpenses(base: Snapshot, months: number, today: string): ExpenseEstimate[] {
  const window: string[] = [];
  let cursor = `${monthKey(today)}-01`;
  for (let i = 0; i < months; i++) {
    window.push(monthKey(cursor));
    cursor = nextMonth(cursor);
  }
  const totals = new Map<string, number>();
  const add = (key: string, value: number) => totals.set(key, (totals.get(key) ?? 0) + value);
  const dueOf = new Map(base.invoices.map((i) => [i.id, monthKey(i.data_vencimento)]));
  for (const p of base.purchases) {
    const due = dueOf.get(p.fatura_id);
    if (!due) continue;
    if (!p.recorrente) {
      if (window.includes(due)) add(due, p.valor_parcela ?? 0);
    } else if (due === window[0]) {
      window.forEach((key) => add(key, p.valor_parcela ?? 0));
    }
  }
  return window
    .filter((key) => totals.has(key))
    .map((key) => ({ mes_ano: `${key.slice(5)}/${key.slice(0, 4)}`, valor: totals.get(key)! }));
}
