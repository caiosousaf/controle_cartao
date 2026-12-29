export interface Card {
  id?: string;
  nome?: string;
  usuario_id?: string;
  data_criacao?: string;
  data_desativacao?: string;
  /** Próxima fatura em aberto, calculada no aparelho. */
  fatura_aberta?: { nome?: string; data_vencimento?: string; total: number };
}

export interface CardResponse {
  dados: Card[];
  prox?: boolean;
  total?: number;
}