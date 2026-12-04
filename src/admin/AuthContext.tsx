import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { Profile } from '../lib/types';

interface AuthState {
  loading: boolean;
  session: Session | null;
  profile: Profile | null; // null = signed in but not an admin
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);

  useEffect(() => {
    let cancelled = false;
    let loadedUserId: string | null | undefined; // undefined = not checked yet

    async function load(s: Session | null) {
      setSession(s);
      const uid = s?.user.id ?? null;
      // Same person as before (e.g. returning to the tab, token refresh):
      // keep everything on screen, do not show "Loading…".
      if (uid === loadedUserId) return;
      loadedUserId = uid;
      if (!s) {
        setProfile(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      const { data } = await supabase.from('profiles').select('*').eq('id', s.user.id).maybeSingle();
      if (!cancelled && loadedUserId === uid) {
        setProfile((data as Profile) ?? null);
        setLoading(false);
      }
    }
    supabase.auth.getSession().then(({ data }) => load(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      // defer: calling supabase inside this callback can deadlock
      setTimeout(() => load(s), 0);
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  const value: AuthState = {
    loading,
    session,
    profile,
    signOut: async () => {
      await supabase.auth.signOut();
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
}
