import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthContext } from '@/context/authContextObject';
import {
  fetchStaffProfile,
  getActiveSessionStaff,
  signInStaff,
  signOutStaff,
} from '@/services/authService';
import { isSupabaseConfigured, supabase } from '@/services/supabase';

/**
 * Provides Supabase staff authentication state and role helpers across the app.
 */
export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [staff, setStaff] = useState(null);
  const [loading, setLoading] = useState(isSupabaseConfigured && Boolean(supabase));
  const [authError, setAuthError] = useState(null);

  const loadCurrentStaff = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      return;
    }

    try {
      const result = await getActiveSessionStaff();
      setSession(result.session);
      setUser(result.user);
      setStaff(result.staff);
      setAuthError(null);
    } catch (error) {
      setSession(null);
      setUser(null);
      setStaff(null);
      setAuthError(error instanceof Error ? error.message : 'Unable to verify staff session.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      return undefined;
    }

    let mounted = true;

    getActiveSessionStaff()
      .then((result) => {
        if (!mounted) return;
        setSession(result.session);
        setUser(result.user);
        setStaff(result.staff);
        setAuthError(null);
      })
      .catch((error) => {
        if (!mounted) return;
        setSession(null);
        setUser(null);
        setStaff(null);
        setAuthError(error instanceof Error ? error.message : 'Unable to verify staff session.');
      })
      .finally(() => {
        if (mounted) {
          setLoading(false);
        }
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!mounted) return;

      if (!nextSession?.user) {
        setSession(null);
        setUser(null);
        setStaff(null);
        setLoading(false);
        return;
      }

      try {
        const nextStaff = await fetchStaffProfile(nextSession.user.id);
        if (!mounted) return;
        setSession(nextSession);
        setUser(nextSession.user);
        setStaff(nextStaff);
        setAuthError(null);
      } catch (error) {
        if (!mounted) return;
        await supabase.auth.signOut();
        setSession(null);
        setUser(null);
        setStaff(null);
        setAuthError(
          error instanceof Error ? error.message : 'Unauthorized staff account.'
        );
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async ({ email, password }) => {
    setAuthError(null);
    const result = await signInStaff({ email, password });
    setSession(result.session);
    setUser(result.user);
    setStaff(result.staff);
    return result;
  }, []);

  const signOut = useCallback(async () => {
    await signOutStaff();
    setSession(null);
    setUser(null);
    setStaff(null);
    setAuthError(null);
  }, []);

  const value = useMemo(
    () => ({
      session,
      user,
      staff,
      role: staff?.role ?? null,
      isAuthenticated: Boolean(user && staff),
      isAdmin: staff?.role === 'admin',
      isScanner: staff?.role === 'scanner' || staff?.role === 'admin',
      loading,
      authError,
      signIn,
      signOut,
      refreshStaff: loadCurrentStaff,
    }),
    [session, user, staff, loading, authError, signIn, signOut, loadCurrentStaff]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
