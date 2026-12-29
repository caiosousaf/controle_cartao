/**
 * Transforma o texto de uma notificação em uma sugestão de compra.
 * O texto varia por banco e muda sem aviso: na dúvida, deixa o campo vazio para a pessoa preencher.
 */
import { Capture } from '../types/capture';
import { Card } from '../types/card';
import { day } from './domain';
import { Snapshot } from './types';

export interface ParsedCapture {
  /** Valor total em centavos. */
  cents?: number;
  store?: string;
  installments: number;
  /** Final do cartão. */
  lastDigits?: string;
  /** Nome do cartão, quando a notificação traz. */
  cardName?: string;
  declined: boolean;
}

export interface CaptureSuggestion extends ParsedCapture {
  /** Todos os avisos da mesma compra (ex.: Wallet e banco). */
  ids: string[];
  source: Capture;
  date: string;
  cardId?: string;
  /** Pistas do cartão, para lembrar da escolha na próxima vez. */
  cardKeys: string[];
  name?: string;
  categoryId?: string;
}

// A API devolve null para campos vazios, e não só ausentes.
const plain = (text?: string | null) =>
  (text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** "1.234,56", "1,234.56", "12,5", "R$ 30" -> centavos */
export function parseMoney(text?: string): number | undefined {
  const raw = text?.match(/\d[\d.,]*/)?.[0].replace(/[.,]+$/, '');
  if (!raw) return undefined;
  const decimal = raw.match(/[.,](\d{1,2})$/);
  const whole = (decimal ? raw.slice(0, -decimal[0].length) : raw).replace(/\D/g, '');
  const cents = Number(whole || 0) * 100 + Number((decimal?.[1] ?? '').padEnd(2, '0') || 0);
  return cents > 0 ? cents : undefined;
}

const FOREIGN = /(US\$|U\$|USD|EUR|€|£)/i;
const BRL = /(?:^|[^A-Za-z])R\$\s*(\d[\d.,]*)/;
const DECLINED = /(negad|recusad|nao aprovad|nao autorizad|nao foi (aprovad|autorizad|realizad)|cancelad|estornad|estorno|reembols)/;
const INSTALLMENTS = /\b(\d{1,2})\s*x\b|\bem (\d{1,2}) (?:parcelas|vezes)\b/i;
// "10x de R$ 50,00" informa a parcela; "R$ 500,00 em 10x" informa o total.
const PER_INSTALLMENT = /\b\d{1,2}\s*x\s*(?:de|no valor de)\s*R\$/i;
const LAST_DIGITS = /(?:final|terminad[oa] em|\*{2,}|•{2,}|·{2,}|\.{2,}|x{4})\s*(\d{4})\b/i;
// O nome da loja vem depois de "em", "no", "na"... e termina onde começa outra informação.
const STORE =
  /(?:\s|^)(?:no estabelecimento|na loja|em|no|na)\s+(?!\d{1,2}\s*x\b)(?!\d{1,2} (?:parcelas|vezes)\b)(?!R\$)(?!valor\b)(?!cart[ãa]o\b)(?!seu\b)(?!cr[ée]dito\b)(?!d[ée]bito\b)(?!\d{2}\/\d{2})(.+?)(?=\s*(?:,|;|!|\n|$|\.(?:\s|$)|\s(?:foi|com|para|no valor|no cart[ãa]o|em \d|[àa]s \d|dia \d|via|aprovad|final|(?:de )?(?:R|US|U)\$|\d{2}\/\d{2})))/gi;
const GENERIC_TITLE =
  /(compra|pagamento|transacao|aprovad|cartao|credito|debito|wallet|carteira|google|banco|notificacao|nubank|itau|inter\b|bradesco|santander|c6|caixa|r\$)/;

// Samsung Wallet: o título é o cartão, e o texto é só "LOJA R$ 7,50".
const STORE_AND_VALUE = /^(.+?)\s+R\$\s*\d[\d.,]*$/;
const SENTENCE = /(compra|pagamento|transacao|aprovad|fatura|limite|saldo|cartao|credito|debito)/;

function parseWalletLine(text: string): { store: string; cardName?: string } | undefined {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const last = lines[lines.length - 1] ?? '';
  const store = last.match(STORE_AND_VALUE)?.[1];
  if (!store || lines.length > 2 || SENTENCE.test(plain(store))) return undefined;
  return { store, cardName: lines.length === 2 ? lines[0] : undefined };
}

/** "MP*QUENTINHA" -> "QUENTINHA": o prefixo é da maquininha, não da loja. */
const withoutAcquirer = (store?: string) => store?.replace(/^[A-Z0-9]{2,6}\s?\*\s?(?=\S{2})/i, '');

export function parseCapture(capture: Capture): ParsedCapture {
  const text = capture.texto ?? '';
  const installmentsMatch = text.match(INSTALLMENTS);
  const installments = Math.max(1, Number(installmentsMatch?.[1] ?? installmentsMatch?.[2] ?? 1));

  let cents: number | undefined;
  if (capture.valor && !FOREIGN.test(capture.valor)) cents = parseMoney(capture.valor);
  if (!cents && !capture.valor) {
    cents = parseMoney(text.match(BRL)?.[1]);
    if (cents && PER_INSTALLMENT.test(text)) cents *= installments;
  }

  const wallet = parseWalletLine(text);
  let store = capture.loja?.trim() || wallet?.store;
  if (!store) {
    store = [...text.matchAll(STORE)].map((m) => m[1].trim()).find((s) => s.length > 1);
  }
  if (!store && cents) {
    // Google Wallet: o título é a loja, e o texto traz valor e cartão.
    const title = text.split('\n')[0].trim();
    if (text.includes('\n') && title && !GENERIC_TITLE.test(plain(title))) store = title;
  }

  return {
    cents,
    store: store || undefined,
    installments,
    lastDigits: `${text}\n${capture.cartao ?? ''}`.match(LAST_DIGITS)?.[1],
    cardName: capture.cartao || wallet?.cardName,
    declined: DECLINED.test(plain(text)),
  };
}

const RULES = 'cartoesReconhecidos';

function loadRules(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(RULES) ?? '{}');
  } catch {
    return {};
  }
}

/** Da próxima vez que aparecer a mesma pista, sugere o mesmo cartão. */
export function rememberCard(keys: string[], cardId: string) {
  const rules = loadRules();
  // Só a pista mais específica: um mesmo banco pode ter vários cartões.
  if (keys[0]) rules[keys[0]] = cardId;
  localStorage.setItem(RULES, JSON.stringify(rules));
}

function cardKeys(capture: Capture, lastDigits?: string, cardName = capture.cartao): string[] {
  const keys: string[] = [];
  if (lastDigits) keys.push(`final:${lastDigits}`);
  if (cardName) keys.push(`nome:${plain(cardName)}`);
  if (capture.origem) keys.push(`origem:${plain(capture.origem)}`);
  return keys;
}

function findCard(captures: Capture[], keys: string[], cards: Card[], idMap: Record<string, string>) {
  const rules = loadRules();
  for (const key of keys) {
    const id = idMap[rules[key]] ?? rules[key];
    if (cards.some((c) => c.id === id)) return id;
  }
  // Sem escolha anterior: procura o nome do cartão cadastrado no que veio da notificação.
  const clues = captures.map((c) => plain(`${c.cartao ?? ''} ${c.origem ?? ''} ${c.texto ?? ''}`));
  const named = cards.filter((c) => {
    const name = plain(c.nome);
    return name.length > 2 && clues.some((clue) => ` ${clue} `.includes(` ${name} `));
  });
  if (named.length === 1) return named[0].id;
  return cards.length === 1 ? cards[0].id : undefined;
}

const SAME_PURCHASE_MS = 5 * 60_000;

/** Junta os avisos da mesma compra vindos de apps diferentes. */
function group(captures: Capture[]): Capture[][] {
  const groups: { items: Capture[]; parsed: ParsedCapture }[] = [];
  const ordered = [...captures].sort((a, b) => a.data_criacao.localeCompare(b.data_criacao));
  for (const capture of ordered) {
    const parsed = parseCapture(capture);
    const twin = groups.find(
      (g) =>
        parsed.cents !== undefined &&
        g.parsed.cents === parsed.cents &&
        g.parsed.declined === parsed.declined &&
        Date.parse(capture.data_criacao) - Date.parse(g.items[0].data_criacao) <= SAME_PURCHASE_MS &&
        // Dois avisos do mesmo app são duas compras. Só junta apps diferentes.
        !!capture.origem &&
        g.items.every((i) => !!i.origem && plain(i.origem) !== plain(capture.origem)) &&
        // Finais de cartão diferentes também são compras diferentes.
        !(parsed.lastDigits && g.parsed.lastDigits && parsed.lastDigits !== g.parsed.lastDigits)
    );
    if (twin) twin.items.push(capture);
    else groups.push({ items: [capture], parsed });
  }
  return groups.map((g) => g.items).reverse();
}

const localDay = (iso: string) => {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};

export function suggestCaptures(view: Snapshot, idMap: Record<string, string>): CaptureSuggestion[] {
  return group(view.captures ?? []).map((items) => {
    const parsed = items.map(parseCapture);
    const merged: ParsedCapture = {
      cents: parsed[0].cents,
      store: parsed.find((p) => p.store)?.store,
      installments: Math.max(...parsed.map((p) => p.installments)),
      lastDigits: parsed.find((p) => p.lastDigits)?.lastDigits,
      cardName: parsed.find((p) => p.cardName)?.cardName,
      declined: parsed[0].declined,
    };
    const keys = [...new Set(items.flatMap((c, i) => cardKeys(c, merged.lastDigits, parsed[i].cardName)))];

    // A última compra na mesma loja ensina o nome e a categoria.
    const store = plain(merged.store);
    const previous = store
      ? view.purchases
          .filter((p) => plain(p.local_compra) === store || plain(p.nome) === store)
          .sort((a, b) => day(b.data_compra).localeCompare(day(a.data_compra)))[0]
      : undefined;
    const category = view.categories.find((c) => c.id === previous?.categoria_id && !c.data_desativacao);

    return {
      ...merged,
      ids: items.map((c) => c.id),
      source: items[0],
      date: localDay(items[0].data_criacao),
      cardKeys: keys,
      cardId: findCard(items, keys, view.cards, idMap),
      name: previous?.nome ?? withoutAcquirer(merged.store),
      categoryId: category?.id,
    };
  });
}
