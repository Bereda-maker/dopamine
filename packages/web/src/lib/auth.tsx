import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiErr, get, post, type Me } from './api';
import { applyTheme } from './theme';

interface AuthCtx { me: Me | null; loading: boolean; refresh: () => Promise<void>; signedIn: (me: Me) => void; logout: () => Promise<void> }
const Ctx = createContext<AuthCtx>(null as never);
export const useAuth = () => useContext(Ctx);

export function applyPrefs(me: Me | null) {
  const a = me?.settings.accessibility;
  const root = document.documentElement;
  root.dataset.text = a?.textSize === 'LARGE' ? 'large' : a?.textSize === 'XL' ? 'xl' : 'normal';
  if (a?.reducedMotion === 'ON') root.dataset.motion = 'off'; else delete root.dataset.motion;
  if (a?.theme) applyTheme(a.theme);
}
export const prefersReducedMotion = (me: Me | null) => me?.settings.accessibility.reducedMotion === 'ON' || (me?.settings.accessibility.reducedMotion !== 'OFF' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    try { const r = await get<{ me: Me }>('/me'); setMe(r.me); applyPrefs(r.me); }
    catch (e) { if (e instanceof ApiErr && e.status === 401) { setMe(null); applyPrefs(null); } }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => { if (!me) return; const t = setInterval(() => void refresh(), 45_000); return () => clearInterval(t); }, [me?.id, refresh]);
  const value = useMemo<AuthCtx>(() => ({
    me, loading, refresh,
    signedIn: (m) => { setMe(m); applyPrefs(m); setLoading(false); },
    logout: async () => { await post('/auth/logout').catch(() => {}); setMe(null); applyPrefs(null); },
  }), [me, loading, refresh]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** True when the player asked for less motion, or their device did and they have not overridden it. */
export function useReducedMotion() {
  const { me } = useAuth();
  return prefersReducedMotion(me);
}
