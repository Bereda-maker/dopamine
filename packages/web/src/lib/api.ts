import { useCallback, useEffect, useRef, useState } from 'react';

export class ApiErr extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) { super(message); }
}

export async function api<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method, credentials: 'same-origin', headers: body !== undefined ? { 'content-type': 'application/json' } : undefined, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiErr(0, 'NETWORK', 'You appear to be offline. Check your connection and try again.');
  }
  const json = await res.json().catch(() => null);
  // Vercel currently logs this Fetch-handler response as 404 even when Hono
  // returned a successful JSON payload. Keep structured API errors strict.
  const hasAppPayload = json !== null && typeof json === 'object' && !('error' in json);
  if (!res.ok && !(res.status === 404 && hasAppPayload)) throw new ApiErr(res.status, json?.error?.code ?? 'ERROR', json?.error?.message ?? 'Something went wrong.', json?.error?.details);
  return json as T;
}
export const get = <T = any>(p: string) => api<T>('GET', p);
export const post = <T = any>(p: string, b?: unknown) => api<T>('POST', p, b ?? {});
export const put = <T = any>(p: string, b?: unknown) => api<T>('PUT', p, b ?? {});
export const patch = <T = any>(p: string, b?: unknown) => api<T>('PATCH', p, b ?? {});
export const del = <T = any>(p: string, b?: unknown) => api<T>('DELETE', p, b);

export async function uploadAvatar(file: File) {
  const body = new FormData(); body.append('file', file);
  const res = await fetch('/api/me/profile/avatar', { method: 'POST', credentials: 'same-origin', body });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new ApiErr(res.status, json?.error?.code ?? 'ERROR', json?.error?.message ?? 'Could not upload profile photo.', json?.error?.details);
  return json as { avatarUrl: string; me: Me };
}

export interface Async<T> { data: T | null; error: ApiErr | null; loading: boolean; reload: () => void; setData: (d: T | null) => void }
/** Loads data and exposes loading and error states. Stale responses are ignored. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): Async<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiErr | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const run = useRef(0);
  useEffect(() => {
    const id = ++run.current;
    setLoading(true); setError(null);
    fn().then((d) => { if (id === run.current) { setData(d); setLoading(false); } })
      .catch((e) => { if (id === run.current) { setError(e instanceof ApiErr ? e : new ApiErr(0, 'ERROR', 'Something went wrong.')); setLoading(false); } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading, reload, setData };
}

export const errMsg = (e: unknown) => (e instanceof ApiErr ? e.message : 'Something went wrong. Please try again.');

export interface GameCardData {
  id: string; slug: string; title: string; tagline: string; category: string | null;
  creator: { id: string; handle: string; displayName: string; avatarColor: string; avatarUrl: string | null };
  minPlayers: number; maxPlayers: number; minutes: number; accentHue: number; publishedAt: string;
  stats: { players: number; completed: number; returning: number };
}
export interface Me {
  id: string; email: string; username: string; status: string; roles: string[]; unreadNotifications: number;
  creator: { id: string; handle: string; display_name: string } | null;
  profile: { displayName: string; bio: string; avatarColor: string; avatarUrl: string | null; profileVisibility: string; activityVisibility: string };
  settings: { notifications: Record<string, boolean>; privacy: { friendDiscovery: boolean; invitesFrom: string; personalizedRecommendations: boolean }; accessibility: { reducedMotion: string; sound: boolean; textSize: string; captions: boolean; theme: 'DARK' | 'LIGHT' | 'SYSTEM' } };
}
