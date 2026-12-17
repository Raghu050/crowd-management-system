import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  authApi,
  clearStoredAuth,
  decodeJwtPayload,
  getStoredToken,
  getStoredUser,
  registerUnauthorizedHandler,
  setStoredAuth,
} from '../services/api';
import { clearPrivateSessionCaches } from '../services/dataCache';
import { prefetchInitialSession } from '../services/prefetch';

const AuthContext = createContext(null);

function isTokenValid(token) {
  if (!token) return false;
  const payload = decodeJwtPayload(token);
  if (!payload) return true; // non-JWT opaque token fallback
  if (!payload.exp) return true;
  return payload.exp * 1000 > Date.now() + 5000;
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => {
    const existing = getStoredToken();
    if (existing && isTokenValid(existing)) {
      return existing;
    }
    clearStoredAuth();
    return null;
  });

  const [user, setUser] = useState(() => {
    const existing = getStoredToken();
    if (existing && isTokenValid(existing)) {
      return getStoredUser() || decodeJwtPayload(existing);
    }
    return null;
  });

  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const logout = useCallback(() => {
    clearStoredAuth();
    clearPrivateSessionCaches();
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(logout);
    return () => registerUnauthorizedHandler(null);
  }, [logout]);

  const login = useCallback(async (email, password) => {
    setIsLoggingIn(true);
    try {
      const data = await authApi.login(email.trim(), password);
      const jwt = data?.token || data?.accessToken || data?.jwt;
      if (!jwt) {
        throw new Error('Authentication succeeded without a valid access token.');
      }
      const claims = decodeJwtPayload(jwt) || {};
      const userProfile = {
        email: claims.email || email.trim(),
        name: claims.name || email.trim().split('@')[0],
        role: claims.role || 'user',
      };
      setStoredAuth(jwt, userProfile);
      setToken(jwt);
      setUser(userProfile);
      // Warm sites + default overview + entries immediately while routing
      prefetchInitialSession();
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err?.message || 'Invalid credentials. Please try again.',
      };
    } finally {
      setIsLoggingIn(false);
    }
  }, []);

  const value = useMemo(
    () => ({
      token,
      user,
      isAuthenticated: Boolean(token),
      isLoggingIn,
      login,
      logout,
    }),
    [token, user, isLoggingIn, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
