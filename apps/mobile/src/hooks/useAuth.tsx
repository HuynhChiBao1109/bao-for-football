import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { setUnauthorizedHandler } from '../lib/apiClient';
import { queryClient } from '../lib/queryClient';
import { readStoredSession, writeStoredSession } from '../lib/storage';
import type { Session } from '../types';

type AuthContextValue = {
  session: Session | null;
  setSession: (session: Session | null) => void;
  token: string;
  isAdmin: boolean;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function loadSession(): Session | null {
  try {
    const raw = readStoredSession();
    const parsed = raw ? (JSON.parse(raw) as Session) : null;
    return parsed?.token ? parsed : null;
  } catch {
    return null;
  }
}

/** Storage must be hydrated (lib/storage) before this provider mounts. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSessionState] = useState<Session | null>(loadSession);

  const setSession = useCallback((next: Session | null) => {
    writeStoredSession(next ? JSON.stringify(next) : null);
    if (!next) queryClient.clear();
    setSessionState(next);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => setSession(null));
    return () => setUnauthorizedHandler(null);
  }, [setSession]);

  const value = useMemo(
    () => ({
      session,
      setSession,
      token: session?.token ?? '',
      isAdmin: Boolean(session?.user?.isAdmin),
    }),
    [session, setSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
