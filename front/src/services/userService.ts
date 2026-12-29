import api from './api';
import { UserResponse, UpdateUserData } from '../types/user';
import { getView, runOnline } from '../offline/sync';

export const userService = {
  getUser: async (): Promise<UserResponse> => (await getView()).user ?? {},

  // Trocar senha não pode ficar na fila: a senha ficaria guardada no aparelho.
  updateUser: (data: UpdateUserData): Promise<void> =>
    runOnline(() => api.put('/cadastros/usuarios/alterar/senha', data)),
};
