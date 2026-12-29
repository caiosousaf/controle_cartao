/** Compra que o celular capturou de uma notificação e ainda não foi revisada. */
export interface Capture {
  id: string;
  origem?: string;
  texto?: string;
  valor?: string;
  loja?: string;
  cartao?: string;
  data_criacao: string;
}
