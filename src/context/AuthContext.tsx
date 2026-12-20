import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

const RETURN_TO_KEY = 'sp_return_to';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  isAdmin: boolean;
  adminLoading: boolean;
  signInWithGoogle: (returnTo?: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminLoading, setAdminLoading] = useState(false);

  useEffect(() => {
    let active = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setUser(data.session?.user ?? null);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const nextUser = session?.user ?? null;
      // Keep the same user object while the user id is unchanged so token refresh
      // events (e.g. after switching tabs) do not re-trigger data-loading effects
      // and wipe in-progress form edits.
      setUser((prev) => (prev?.id === nextUser?.id ? prev : nextUser));
      setLoading(false);
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let active = true;
    const userId = user?.id;
    if (!userId) {
      setIsAdmin(false);
      setAdminLoading(false);
      return undefined;
    }
    setAdminLoading(true);
    void (async () => {
      try {
        const { data, error } = await supabase.rpc('is_admin');
        if (!active) return;
        setIsAdmin(!error && data === true);
      } catch {
        if (active) setIsAdmin(false);
      } finally {
        if (active) setAdminLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [user?.id]);

  const signInWithGoogle = useCallback(async (returnTo?: string) => {
    try {
      if (returnTo) sessionStorage.setItem(RETURN_TO_KEY, returnTo);
      else sessionStorage.removeItem(RETURN_TO_KEY);
    } catch {
      // sessionStorage may be unavailable; callback still defaults to home.
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) throw error;
  }, []);

  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, loading, isAdmin, adminLoading, signInWithGoogle, signOut }),
    [user, loading, isAdmin, adminLoading, signInWithGoogle, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

export function consumeReturnTo(): string | null {
  try {
    const value = sessionStorage.getItem(RETURN_TO_KEY);
    if (value) sessionStorage.removeItem(RETURN_TO_KEY);
    return value;
  } catch {
    return null;
  }
}
