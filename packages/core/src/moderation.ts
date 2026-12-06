export interface ScreenResult { ok: boolean; text: string; reason?: 'EMPTY' | 'TOO_LONG' | 'LINK' | 'BLOCKED_TERM' | 'SPAM' }
const DEFAULT_BLOCKED = ['kys', 'kill yourself'];
/** Basic chat screening for the MVP. Not a substitute for human moderation; terms are configurable. */
export function screenMessage(input: string, blocked: readonly string[] = DEFAULT_BLOCKED): ScreenResult {
  const text = input.replace(/\s+/g, ' ').trim();
  if (!text) return { ok: false, text, reason: 'EMPTY' };
  if (text.length > 300) return { ok: false, text, reason: 'TOO_LONG' };
  if (/(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|gg|ly|me)\b)/i.test(text)) return { ok: false, text, reason: 'LINK' };
  const lower = text.toLowerCase();
  if (blocked.some((w) => lower.includes(w))) return { ok: false, text, reason: 'BLOCKED_TERM' };
  if (/(.)\1{9,}/.test(text)) return { ok: false, text, reason: 'SPAM' };
  return { ok: true, text };
}

/** Sliding-window limiter (in-memory). */
export function createLimiter(max: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (key: string, now = Date.now()): boolean => {
    const arr = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (arr.length >= max) { hits.set(key, arr); return false; }
    arr.push(now); hits.set(key, arr);
    if (hits.size > 10_000) for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
    return true;
  };
}
