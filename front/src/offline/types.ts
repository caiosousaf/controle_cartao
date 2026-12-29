import { Capture } from '../types/capture';
import { Card } from '../types/card';
import { Category } from '../types/category';
import { Invoice } from '../types/invoice';
import { Purchase } from '../types/purchase';
import { RecurringPurchase } from '../types/recurring';
import { User } from '../types/user';

/** Cópia fiel do que está no servidor. Nunca é alterada localmente. */
export interface Snapshot {
  cards: Card[];
  invoices: Invoice[];
  purchases: Purchase[];
  categories: Category[];
  recurring: RecurringPurchase[];
  user: User | null;
  /** Ausente em cópias salvas por versões anteriores do app. */
  captures?: Capture[];
}

export interface PurchaseInput {
  nome: string;
  descricao?: string;
  local_compra?: string;
  categoria_id: string;
  valor_parcela: number;
  parcela_atual: number;
  quantidade_parcelas: number;
  data_compra: string;
}

export interface PurchaseUpdate {
  nome?: string;
  descricao?: string;
  local_compra?: string;
  categoria_id?: string;
  valor_parcela?: number;
  data_compra?: string;
}

export interface RecurringInput {
  nome: string;
  descricao?: string;
  compra_categoria_id: string;
  local_compra?: string;
  valor_parcela: number;
}

export type OpBody =
  | { type: 'createPurchase'; data: { invoiceId: string; purchase: PurchaseInput } }
  | { type: 'updatePurchase'; data: { id: string; all: boolean; changes: PurchaseUpdate } }
  | { type: 'deletePurchase'; data: { id: string; all: boolean } }
  | { type: 'anticipate'; data: { invoiceId: string; groupId: string; installments: number[] } }
  | { type: 'createInvoice'; data: { cardId: string; dueDate: string } }
  | { type: 'payInvoice'; data: { id: string } }
  | { type: 'createCard'; data: { nome: string } }
  | { type: 'createCategory'; data: { nome: string } }
  | { type: 'updateCategory'; data: { id: string; nome: string } }
  | { type: 'setCategoryActive'; data: { id: string; active: boolean } }
  | { type: 'createRecurring'; data: { purchase: RecurringInput } }
  | { type: 'updateRecurring'; data: { id: string; purchase: RecurringInput } }
  | { type: 'setRecurringActive'; data: { id: string; active: boolean } }
  | { type: 'deleteRecurring'; data: { id: string } }
  | { type: 'resolveCaptures'; data: { ids: string[] } };

/** Uma alteração feita no aparelho, na ordem em que aconteceu. */
export type Op = OpBody & {
  id: string;
  createdAt: string;
  /** Descrição pronta para a tela de sincronização. */
  label: string;
  /** Já houve uma tentativa de envio sem resposta: pode ou não ter sido gravada. */
  uncertain?: boolean;
  /** Registros iguais que já existiam antes da primeira tentativa. */
  matchesBefore?: string[];
  /** Motivo da recusa pelo servidor. */
  error?: string;
};

export interface LocalState {
  base: Snapshot;
  /** Alterações que ainda não chegaram ao servidor. */
  queue: Op[];
  /** Enviadas, mas ainda não refletidas em `base` (falta baixar a cópia nova). */
  confirmed: { op: Op; realId?: string }[];
  /** id provisório -> id do servidor */
  idMap: Record<string, string>;
  syncedAt?: string;
}

export const emptyState = (): LocalState => ({
  base: { cards: [], invoices: [], purchases: [], categories: [], recurring: [], user: null },
  queue: [],
  confirmed: [],
  idMap: {},
});
