import api, { describeFailure } from './api';
import { endSession, startSession } from '../offline/session';

interface LoginCredentials {
  email: string;
  senha: string;
}

export const authService = {
  login: async (credentials: LoginCredentials): Promise<void> => {
    try {
      const response = await api.post<{ token: string }>('/usuarios/login', credentials);
      startSession(response.data.token);
    } catch (error) {
      const failure = describeFailure(error);
      throw new Error(
        failure.kind === 'network'
          ? 'Sem conexão com o servidor. Verifique a internet e tente de novo.'
          : failure.kind === 'unavailable'
          ? 'O banco de dados está fora do ar. Tente de novo em alguns minutos.'
          : 'Falha na autenticação. Verifique seu email e senha.'
      );
    }
  },

  logout: endSession,
};
