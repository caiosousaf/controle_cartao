const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export const formatMoney = (value = 0) => brl.format(value);

/** Datas do servidor vêm à meia-noite UTC: formata sem converter o fuso. */
export const formatDay = (date?: string) => {
  const [y, m, d] = (date || '').slice(0, 10).split('-');
  return d ? `${d}/${m}/${y}` : '';
};

/** Hoje no fuso do aparelho, em AAAA-MM-DD. */
export const today = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};

export const errorMessage = (error: unknown, fallback: string) =>
  error instanceof Error && error.message ? error.message : fallback;
