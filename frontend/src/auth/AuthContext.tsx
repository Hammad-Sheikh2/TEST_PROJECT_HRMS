import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, clearToken, getToken, setToken, SIGNED_OUT_EVENT } from '../api/client';
import type { AuthUser, LoginResponse, MeResponse } from '../api/types';

interface AuthValue {
  /** The signed-in account and its linked employee record, or null when signed out. */
  profile: MeResponse | null;
  user: AuthUser | null;
  /** True until a stored session has been checked on page load. */
  loading: boolean;
  signIn: (identifier: string, password: string) => Promise<void>;
  signOut: () => void;
  /** Stores the new token after a password change, because the old one is revoked. */
  replaceToken: (accessToken: string) => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);

  // Restore the session from a stored token when the page loads
  useEffect(() => {
    let cancelled = false;
    async function restore() {
      if (!getToken()) {
        setLoading(false);
        return;
      }
      try {
        const me = await api<MeResponse>('/auth/me');
        if (!cancelled) {
          setProfile(me);
        }
      } catch {
        clearToken();
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    void restore();
    return () => {
      cancelled = true;
    };
  }, []);

  // Any rejected token (expired, revoked, or account deactivated) ends the session
  useEffect(() => {
    const onSignedOut = () => setProfile(null);
    window.addEventListener(SIGNED_OUT_EVENT, onSignedOut);
    return () => window.removeEventListener(SIGNED_OUT_EVENT, onSignedOut);
  }, []);

  const loadProfile = useCallback(async () => {
    const me = await api<MeResponse>('/auth/me');
    setProfile(me);
  }, []);

  const signIn = useCallback(
    async (identifier: string, password: string) => {
      const result = await api<LoginResponse>('/auth/login', { method: 'POST', body: { identifier, password } });
      setToken(result.accessToken);
      await loadProfile();
    },
    [loadProfile],
  );

  const signOut = useCallback(() => {
    clearToken();
    setProfile(null);
  }, []);

  const replaceToken = useCallback(
    async (accessToken: string) => {
      setToken(accessToken);
      await loadProfile();
    },
    [loadProfile],
  );

  const value = useMemo<AuthValue>(
    () => ({ profile, user: profile?.user ?? null, loading, signIn, signOut, replaceToken }),
    [profile, loading, signIn, signOut, replaceToken],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return value;
}
