import axios from 'axios';
import { getToken } from '../offline/session';

export const baseURL = import.meta.env.VITE_API_URL || 'https://controle-cartao.fly.dev';

// Só a sincronização (src/offline) e o login falam com o servidor.
// As telas leem e gravam no banco local.
const api = axios.create({
  baseURL,
  timeout: 40000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = token;
  return config;
});

export type Failure = 'network' | 'unavailable' | 'auth' | 'rejected';

export interface ApiFailure {
  kind: Failure;
  message: string;
  /** O pedido pode ter sido gravado mesmo com o erro. */
  uncertain: boolean;
}

// O servidor responde 400 também quando perde o banco no meio do pedido.
const DATABASE_LOST = /dial tcp|bad connection|connection re|broken pipe|i\/o timeout|\bEOF\b|too many (clients|connections)|connection slots|shutting down/i;

export function describeFailure(error: unknown): ApiFailure {
  if (!axios.isAxiosError(error)) {
    return { kind: 'unavailable', message: error instanceof Error ? error.message : String(error), uncertain: true };
  }
  if (!error.response) {
    return { kind: 'network', message: 'Sem conexão com o servidor', uncertain: true };
  }
  const { status, data } = error.response;
  const message = typeof data?.error === 'string' ? data.error : `Erro ${status}`;
  if (status === 401) return { kind: 'auth', message: 'Sessão expirada', uncertain: false };
  if (status === 503 && data?.codigo === 'banco_indisponivel') {
    return { kind: 'unavailable', message, uncertain: false };
  }
  if (status >= 500 || status === 408 || status === 429 || DATABASE_LOST.test(message)) {
    return { kind: 'unavailable', message: 'O banco de dados está fora do ar', uncertain: true };
  }
  return { kind: 'rejected', message, uncertain: false };
}

export default api;
