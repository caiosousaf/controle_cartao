/** Mesmo formato de resposta das listagens da API. */
export function paginate<T>(items: T[], limit: number, offset: number, getTotal: boolean) {
  if (getTotal) return { dados: [], total: items.length };
  const dados = items.slice(offset, offset + limit);
  return { dados, prox: offset + dados.length < items.length };
}
