import React, { createContext, useState, useContext, ReactNode, useEffect } from 'react';
import { authService } from '../services/authService';
import { getToken, getUserId } from '../offline/session';
import { clearLocalData, startAutoSync, sync } from '../offline/sync';
import { useSyncStatus } from '../offline/useOffline';
import { errorMessage } from '../utils/format';

interface AuthContextType {
  /** Há alguém usando este aparelho, mesmo que o token tenha vencido. */
  isAuthenticated: boolean;
  /** O token venceu: os dados continuam disponíveis, mas não sincronizam. */
  needsLogin: boolean;
  isLoading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [userId, setUserId] = useState<string | null>(getUserId);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { problem } = useSyncStatus();

  useEffect(() => {
    if (userId) return startAutoSync();
  }, [userId]);

  const login = async (email: string, password: string) => {
    setIsLoading(true);
    setError(null);

    try {
      await authService.login({ email, senha: password });
      setUserId(getUserId());
      void sync();
    } catch (err) {
      setError(errorMessage(err, 'Falha na autenticação. Verifique seu email e senha.'));
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    const id = userId;
    authService.logout();
    setUserId(null);
    if (id) await clearLocalData(id);
  };

  const value = {
    isAuthenticated: !!userId,
    needsLogin: !!userId && (problem === 'auth' || !getToken()),
    isLoading,
    error,
    login,
    logout,
    clearError: () => setError(null),
  };

  // Trocar de usuário recria as telas, para não misturar dados.
  return (
    <AuthContext.Provider value={value}>
      <React.Fragment key={userId ?? 'anonimo'}>{children}</React.Fragment>
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
