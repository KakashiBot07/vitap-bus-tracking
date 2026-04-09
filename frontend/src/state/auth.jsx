import React, { createContext, useContext, useMemo, useState } from 'react';
import { decodeJwt } from '../lib/jwt.js';

const STORAGE_KEY = 'vitap_bus_token';
const USER_KEY = 'vitap_bus_user';

const AuthCtx = createContext(null);

function safeJsonParse(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [token, setTokenState] = useState(() => localStorage.getItem(STORAGE_KEY) || '');
  const [user, setUserState] = useState(() => {
    const stored = safeJsonParse(localStorage.getItem(USER_KEY));
    if (stored) return stored;
    const t = localStorage.getItem(STORAGE_KEY) || '';
    const payload = decodeJwt(t);
    if (!payload) return null;
    return { email: payload.email || null, role: payload.role || null, id: payload.sub || null };
  });

  const setToken = (newToken, newUser) => {
    if (!newToken) {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(USER_KEY);
      setTokenState('');
      setUserState(null);
      return;
    }
    localStorage.setItem(STORAGE_KEY, newToken);
    const payload = decodeJwt(newToken);
    const mergedUser = newUser || (payload ? { email: payload.email || null, role: payload.role || null, id: payload.sub || null } : null);
    if (mergedUser) localStorage.setItem(USER_KEY, JSON.stringify(mergedUser));
    setTokenState(newToken);
    setUserState(mergedUser);
  };

  const logout = () => setToken('');

  const value = useMemo(() => ({ token, user, setToken, logout }), [token, user]);

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

