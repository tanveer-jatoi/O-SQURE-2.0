import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, refreshAccessToken, setAccessToken } from '../lib/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    refreshAccessToken()
      .then((data) => {
        if (!mounted) return;
        if (data?.user && data.user.role === 'admin') {
          setUser(data.user);
        } else {
          setAccessToken(null);
          setUser(null);
        }
      })
      .finally(() => {
        if (mounted) setIsLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const login = useCallback(async (email, password) => {
    const data = await apiFetch('/auth/login', {
      method: 'POST',
      body: { identifier: email, password, client: 'web' },
      skipAuthRefresh: true,
    });

    if (data.user?.role !== 'admin') {
      await apiFetch('/auth/logout', { method: 'POST', skipAuthRefresh: true }).catch(() => {});
      setAccessToken(null);
      throw new Error('Admin access only.');
    }

    setAccessToken(data.accessToken);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    await apiFetch('/auth/logout', { method: 'POST', skipAuthRefresh: true }).catch(() => {});
    setAccessToken(null);
    setUser(null);
  }, []);

  const hasPermission = useCallback(
    (section) => {
      if (!user) return false;
      if (!section) return true;
      const perms = user.permissions || [];
      return perms.includes('*') || perms.includes(section);
    },
    [user]
  );

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout, hasPermission }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
