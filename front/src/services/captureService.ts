import api, { baseURL } from './api';
import { CaptureSuggestion, suggestCaptures } from '../offline/captures';
import { enqueue, getIdMap, getView, runOnline } from '../offline/sync';
import { formatMoney } from '../utils/format';

export const captureUrl = `${baseURL}/capturas`;

const describe = (s: CaptureSuggestion) =>
  [s.name ?? 'sem nome', s.cents ? formatMoney(s.cents / 100) : ''].filter(Boolean).join(', ');

export const captureService = {
  getPending: async (): Promise<CaptureSuggestion[]> => suggestCaptures(await getView(), await getIdMap()),

  /** Tira da lista, depois de lançar ou descartar. */
  resolve: async (suggestion: CaptureSuggestion): Promise<void> => {
    await enqueue({ type: 'resolveCaptures', data: { ids: suggestion.ids } }, `Captura revisada: ${describe(suggestion)}`);
  },

  createToken: async (): Promise<string> => {
    let token = '';
    try {
      await runOnline(async () => {
        token = (await api.post<{ token: string }>('/cadastros/capturas/token')).data.token;
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (/t_captura|does not exist|Erro 404/.test(message)) {
        throw new Error('A captura ainda não foi ativada no servidor: rode server/migrations/001_capturas.sql no banco e publique a API nova.');
      }
      throw error;
    }
    return token;
  },

  removeToken: () => runOnline(() => api.delete('/cadastros/capturas/token')),

  /** Envia uma captura de exemplo pelo mesmo caminho da automação. */
  sendTest: async (token: string): Promise<void> => {
    const response = await fetch(`${captureUrl}?origem=Teste`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'text/plain' },
      body: 'Compra aprovada\nCompra de R$ 1,00 aprovada em PADARIA TESTE',
    });
    if (!response.ok) throw new Error('O servidor não aceitou o teste. Tente de novo em alguns minutos.');
  },
};
