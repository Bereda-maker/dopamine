import { useCallback, useEffect, useRef, useState } from 'react';

export type Conn = 'connecting' | 'connected' | 'reconnecting' | 'closed';
export interface RoomMember { userId: string; username: string; displayName: string; avatarColor: string; avatarUrl: string | null; isHost: boolean; ready: boolean; connection: string; lobbyStatus: string }
export interface RoomSnap {
  id: string; code: string; status: string; isTest: boolean; rolePreference: string; hostId: string; expiresAt: string; sessionId: string | null; canStart: boolean;
  game: { id: string; slug: string; title: string; minPlayers: number; maxPlayers: number; accentHue: number }; members: RoomMember[];
}
export interface ChatMsg { id: number; userId: string; username: string; displayName: string; avatarColor: string; avatarUrl: string | null; body: string; createdAt: string }

/** Live connection to a room. Reconnects with backoff; the server keeps the seat during its grace period. */
export function useRoomSocket(code: string | undefined, enabled: boolean, onEvents?: (events: any[]) => void) {
  const [conn, setConn] = useState<Conn>('connecting');
  const [room, setRoom] = useState<RoomSnap | null>(null);
  const [view, setView] = useState<any>(null);
  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [closed, setClosed] = useState<string | null>(null);
  const [skew, setSkew] = useState(0);
  const [rejected, setRejected] = useState<{ code: string; message: string } | null>(null);
  const ws = useRef<WebSocket | null>(null);
  const cb = useRef(onEvents); cb.current = onEvents;

  useEffect(() => {
    if (!code || !enabled) return;
    let stop = false; let attempt = 0; let timer: ReturnType<typeof setTimeout>;
    const open = () => {
      setConn(attempt === 0 ? 'connecting' : 'reconnecting');
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const s = new WebSocket(`${proto}//${location.host}/ws?code=${code}`);
      ws.current = s;
      s.onopen = () => { attempt = 0; setConn('connected'); };
      s.onmessage = (e) => {
        let m: any; try { m = JSON.parse(e.data); } catch { return; }
        if (m.t === 'room') setRoom(m.room);
        else if (m.t === 'game') { if (typeof m.now === 'number') setSkew(m.now - Date.now()); setView(m.view); if (m.events?.length) cb.current?.(m.events); }
        else if (m.t === 'chat') setChat((c) => (c.some((x) => x.id === m.message.id) ? c : [...c, m.message].slice(-100)));
        else if (m.t === 'rejected') setRejected({ code: m.code, message: m.message });
        else if (m.t === 'closed') { stop = true; setClosed(m.reason); setConn('closed'); }
      };
      s.onclose = () => {
        if (stop) return;
        setConn('reconnecting');
        attempt += 1; timer = setTimeout(open, Math.min(8000, 400 * 2 ** attempt));
      };
    };
    open();
    return () => { stop = true; clearTimeout(timer); ws.current?.close(); };
  }, [code, enabled]);

  const send = useCallback((action: unknown) => { if (ws.current?.readyState === WebSocket.OPEN) { ws.current.send(JSON.stringify({ t: 'action', action })); return true; } return false; }, []);
  return { skew, conn, room, view, chat, setChat, closed, rejected, clearRejected: () => setRejected(null), send };
}

let ctx: AudioContext | null = null;
export function beep(freq: number, ms = 120) {
  try {
    ctx ??= new AudioContext();
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.frequency.value = freq; g.gain.value = 0.05; o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + ms / 1000);
  } catch { /* audio unavailable */ }
}
export const DIR_NAME: Record<string, string> = { N: 'north', E: 'east', S: 'south', W: 'west' };
export function eventText(e: any): string | null {
  switch (e.type) {
    case 'CALL_MADE': return `Navigator called ${DIR_NAME[e.direction]}`;
    case 'CAR_MOVED': return `The car drove ${DIR_NAME[e.direction]}`;
    case 'BARRIER_HIT': return `A barrier blocked the road ${DIR_NAME[e.direction]}. The turn is lost.`;
    case 'TURN_TIMEOUT': return 'Time ran out. The turn is lost.';
    case 'TURN_STARTED': return `Turn ${e.turn} begins`;
    case 'PLAYER_DISCONNECTED': return 'Your partner disconnected. The clock is paused.';
    case 'PLAYER_RECONNECTED': return 'Your partner is back.';
    default: return null;
  }
}
