import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiRequest, setOnSessionExpired } from '../api/client';
import {
  clearSessionStorage,
  getStoredTokens,
  getStoredUser,
  saveStoredUser,
  saveTokens,
} from './storage';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState(null);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const clearSession = useCallback(async () => {
    await clearSessionStorage();
    queryClient.clear();
    setUser(null);
    setMustChangePassword(false);
  }, [queryClient]);

  useEffect(() => {
    setOnSessionExpired(() => {
      clearSession();
    });
    return () => setOnSessionExpired(null);
  }, [clearSession]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [{ accessToken }, storedUser] = await Promise.all([
          getStoredTokens(),
          getStoredUser(),
        ]);
        if (mounted && accessToken && storedUser) {
          setUser(storedUser);
          setMustChangePassword(Boolean(storedUser.mustChangePassword));
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const login = useCallback(async (identifier, password) => {
    const data = await apiRequest('/auth/login', {
      method: 'POST',
      body: { identifier: identifier.trim(), password, client: 'app' },
      skipAuthRefresh: true,
    });

    if (data.user?.role === 'admin') {
      throw new Error('Please use the Admin Web portal.');
    }

    await saveTokens({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
    });
    await saveStoredUser(data.user);

    const forceChange =
      Boolean(data.user?.mustChangePassword) || data.code === 'MUST_CHANGE_PASSWORD';
    setUser(data.user);
    setMustChangePassword(forceChange);
    return { user: data.user, mustChangePassword: forceChange };
  }, []);

  const changePassword = useCallback(
    async (currentPassword, newPassword) => {
      await apiRequest('/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
        skipAuthRefresh: true,
      });

      if (user) {
        const updatedUser = { ...user, mustChangePassword: false };
        await saveStoredUser(updatedUser);
        setUser(updatedUser);
      }
      setMustChangePassword(false);
    },
    [user]
  );

  const logout = useCallback(async () => {
    try {
      const { refreshToken } = await getStoredTokens();
      if (refreshToken) {
        await apiRequest('/auth/logout', {
          method: 'POST',
          body: { refreshToken, client: 'app' },
          skipAuthRefresh: true,
        });
      }
    } catch {
      // Clear local session regardless of network errors
    } finally {
      await clearSession();
    }
  }, [clearSession]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        mustChangePassword,
        login,
        changePassword,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
