/**
 * O token vale só para falar com o servidor. Quem está usando o aparelho é
 * lembrado à parte, para o app abrir mesmo com o token vencido ou sem internet.
 */
const TOKEN = 'authToken';
const USER = 'usuarioId';

function userIdFrom(token: string): string | null {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(payload)).jti ?? null;
  } catch {
    return null;
  }
}

export const getToken = () => localStorage.getItem(TOKEN);

export function getUserId(): string | null {
  const saved = localStorage.getItem(USER);
  if (saved) return saved;
  // Quem já estava logado no site antes desta versão só tem o token.
  const token = getToken();
  const id = token && userIdFrom(token);
  if (id) localStorage.setItem(USER, id);
  return id || null;
}

export function startSession(token: string) {
  const id = userIdFrom(token);
  if (!id) throw new Error('Token inválido');
  localStorage.setItem(TOKEN, token);
  localStorage.setItem(USER, id);
}

export const expireToken = () => localStorage.removeItem(TOKEN);

export function endSession() {
  localStorage.removeItem(TOKEN);
  localStorage.removeItem(USER);
}
