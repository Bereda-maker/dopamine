import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { countWinningPlans, type GetawayMap } from '@dopamine/game-runtime';
import { MapView } from '../art';
import { Icon } from '../icons';
import { ApiErr, del, get, post, useAsync, errMsg } from '../lib/api';
import { useAuth } from '../lib/auth';
import { beep, DIR_NAME, eventText, useRoomSocket, type ChatMsg, type Conn, type RoomMember, type RoomSnap } from '../lib/socket';
import { Avatar, Badge, Button, ConfirmDialog, Dialog, EmptyState, ErrorState, LinkButton, Menu, Notice, ShareButton, Skeleton, ago, useAction, usePageTitle, useToast } from '../ui';
import { ReportDialog } from './GameDetail';

const ConnPill = ({ conn }: { conn: Conn }) => (
  <span className={`pill ${conn === 'connected' ? 'ok' : conn === 'closed' ? 'bad' : 'warn'}`} role="status">{{ connecting: 'Connecting', connected: 'Connected', reconnecting: 'Reconnecting', closed: 'Disconnected' }[conn]}</span>
);

export default function Room() {
  const { code = '' } = useParams(); const { me } = useAuth(); const nav = useNavigate();
  const init = useAsync(() => get(`/rooms/${code}`), [code]);
  const [feed, setFeed] = useState<string[]>([]);
  const sound = me?.settings.accessibility.sound ?? true;
  const sock = useRoomSocket(code, !!init.data, (events) => {
    const lines = events.map(eventText).filter(Boolean) as string[];
    if (lines.length) setFeed((f) => [...f, ...lines].slice(-30));
    if (sound) for (const e of events) { if (e.type === 'CAR_MOVED') beep(440); else if (e.type === 'BARRIER_HIT' || e.type === 'TURN_TIMEOUT') beep(170, 220); else if (e.type === 'SESSION_ENDED') beep(e.outcome.result === 'WIN' ? 740 : 260, 260); }
  });
  useEffect(() => { if (init.data) sock.setChat(init.data.messages); }, [init.data]); // eslint-disable-line
  const room: RoomSnap | null = sock.room ?? init.data?.room ?? null;
  usePageTitle(room ? room.game.title : 'Room');

  if (init.loading && !init.data) return <div className="stack"><Skeleton h={120} /><Skeleton h={300} /></div>;
  if (init.error) {
    const c = init.error.code;
    if (c === 'NOT_A_MEMBER') return <EmptyState title="You are not in this room" body="Ask the host for an invitation link." action={<LinkButton to={`/join/${code}`} variant="primary">Open the invitation</LinkButton>} />;
    if (c === 'ROOM_EXPIRED' || c === 'ROOM_CLOSED' || c === 'ROOM_NOT_FOUND') return <EmptyState title={c === 'ROOM_EXPIRED' ? 'This room expired' : c === 'ROOM_CLOSED' ? 'This room was closed' : 'We could not find this room'} body={init.error.message} action={<LinkButton to="/explore" variant="primary">Discover games</LinkButton>} />;
    return <ErrorState error={init.error} onRetry={init.reload} />;
  }
  if (sock.closed) {
    const t = { KICKED: ['You were removed from the room', 'The host removed you. You can browse other games or ask for a new invitation.'], LEFT: ['You left the room', 'Come back any time with the invitation link.'], CLOSED: ['The room was closed', 'The host closed this room.'] }[sock.closed] ?? ['Disconnected', ''];
    return <EmptyState title={t[0]!} body={t[1]} action={<div className="row"><LinkButton to="/" variant="primary">Go home</LinkButton><LinkButton to={`/g/${room?.game.slug ?? ''}`}>Back to the game</LinkButton></div>} />;
  }
  if (!room || !me) return <div className="stack"><Skeleton h={120} /><Skeleton h={300} /></div>;

  const banner = sock.conn !== 'connected' && (
    <Notice tone="warning">{sock.conn === 'reconnecting' ? 'Connection lost. Reconnecting now. Your seat is held for a short time.' : 'Connecting to the room…'}</Notice>
  );
  const view = sock.view;
  if (room.status === 'IN_GAME' && view?.phase === 'IN_PROGRESS') return <>{banner}<Gameplay room={room} view={view} me={me.id} conn={sock.conn} send={sock.send} skew={sock.skew} feed={feed} rejected={sock.rejected} clearRejected={sock.clearRejected} chat={<Chat room={room} me={me.id} messages={sock.chat} setMessages={sock.setChat} />} onLeave={() => nav('/')} /></>;
  if (room.status === 'FINISHED' || (view && view.phase !== 'IN_PROGRESS' && room.status !== 'LOBBY')) return <>{banner}<Result room={room} me={me.id} sessionId={room.sessionId} /></>;
  if (room.status === 'IN_GAME') return <><Skeleton h={300} />{banner}</>;
  return <>{banner}<Lobby room={room} me={me.id} conn={sock.conn} link={init.data.inviteLink} chat={<Chat room={room} me={me.id} messages={sock.chat} setMessages={sock.setChat} />} onLeft={() => nav('/')} /></>;
}

// ---------------- Lobby ----------------
function Lobby({ room, me, conn, link, chat, onLeft }: { room: RoomSnap; me: string; conn: Conn; link: string; chat: React.ReactNode; onLeft: () => void }) {
  const isHost = room.hostId === me; const mine = room.members.find((m) => m.userId === me); const { busy, run } = useAction(); const toast = useToast();
  const [invite, setInvite] = useState(''); const [confirm, setConfirm] = useState<null | 'leave' | 'close'>(null); const [kick, setKick] = useState<RoomMember | null>(null);
  const friends = useAsync(() => get('/friends'), []);
  const seats = Array.from({ length: room.game.maxPlayers }, (_, i) => room.members[i] ?? null);
  const need = room.game.maxPlayers - room.members.length;
  const why = need > 0 ? `Waiting for ${need} more ${need === 1 ? 'player' : 'players'}` : room.members.some((m) => m.connection !== 'CONNECTED') ? 'A player is disconnected' : room.members.some((m) => !m.ready) ? 'Waiting for everyone to be ready' : '';
  const sendInvite = async (username: string) => { const r = await run(() => post(`/rooms/${room.code}/invite`, { username })); if (r) { toast(`Invitation sent to ${username}`); setInvite(''); } };
  return (
    <div className="stack-lg">
      <header className="row between"><div><div className="row"><h1>{room.game.title}</h1>{room.isTest && <Badge tone="info">Test room</Badge>}</div><p className="text2">Room lobby{isHost ? ', you are the host' : ''}</p></div><ConnPill conn={conn} /></header>
      {room.isTest && <Notice>Test rooms are private and rounds played here do not count toward public stats.</Notice>}
      <div className="two-col even">
        <div className="stack">
          <section className="panel stack" aria-label="Players">
            <h2>Players <span className="muted num">{room.members.length}/{room.game.maxPlayers}</span></h2>
            <ul className="stack-sm" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {seats.map((m, i) => m ? (
                <li key={m.userId} className="card row between nowrap">
                  <span className="row nowrap"><Avatar name={m.displayName} color={m.avatarColor} image={m.avatarUrl} /><span><b>{m.displayName}</b> {m.userId === me && <span className="muted">(you)</span>}<br /><span className="small muted">@{m.username}</span></span></span>
                  <span className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
                    {m.isHost && <Badge tone="brand">Host</Badge>}
                    <span className={`pill ${m.lobbyStatus === 'READY' ? 'ok' : m.lobbyStatus === 'DISCONNECTED' ? 'bad' : 'warn'}`}>{{ READY: 'Ready', WAITING: 'Waiting', DISCONNECTED: 'Disconnected' }[m.lobbyStatus] ?? m.lobbyStatus}</span>
                    {m.userId !== me && <PlayerMenu m={m} canKick={isHost} onKick={() => setKick(m)} />}
                  </span>
                </li>
              ) : <li key={`e${i}`} className="empty" style={{ padding: 18 }}><span className="text2">Waiting for a friend to join…</span></li>)}
            </ul>
            <div className="row">
              {!isHost && mine && <Button variant={mine.ready ? '' : 'primary'} size="lg" loading={busy} onClick={() => run(() => post(`/rooms/${room.code}/ready`, { ready: !mine.ready }))} aria-pressed={mine.ready}>{mine.ready ? 'Not ready' : "I'm ready"}</Button>}
              {isHost && <Button variant="primary" size="lg" disabled={!room.canStart} loading={busy} onClick={() => run(() => post(`/rooms/${room.code}/start`))}>Start game</Button>}
              {isHost && !room.canStart && <span className="small muted" role="status">{why}</span>}
            </div>
            {isHost && <div className="field"><label htmlFor="rp">Who drives?</label><select id="rp" className="select" value={room.rolePreference} onChange={(e) => run(() => post(`/rooms/${room.code}/settings`, { rolePreference: e.target.value }))}><option value="RANDOM">Random</option><option value="HOST_DRIVER">I drive</option><option value="HOST_NAVIGATOR">I navigate</option></select></div>}
            <div className="row"><Button variant="ghost" onClick={() => setConfirm('leave')}>Leave room</Button>{isHost && <Button variant="danger" onClick={() => setConfirm('close')}>Close room</Button>}</div>
          </section>
          <section className="panel stack" aria-label="Invite friends">
            <h2>Invite a friend</h2>
            <div className="row between"><div><div className="small muted">Room code</div><div className="code" aria-label={`Room code ${room.code.split('').join(' ')}`}>{room.code}</div></div>
              <div className="row"><Button onClick={async () => { try { await navigator.clipboard.writeText(link); toast('Invitation link copied'); } catch { toast(link, 'err'); } }}><Icon name="copy" size={18} />Copy link</Button><ShareButton title={room.game.title} url={link} /></div></div>
            <form className="row nowrap" onSubmit={(e) => { e.preventDefault(); if (invite.trim()) void sendInvite(invite.trim()); }}>
              <input className="input" aria-label="Invite by username" placeholder="Invite by username" value={invite} onChange={(e) => setInvite(e.target.value)} maxLength={20} /><Button type="submit" loading={busy}>Invite</Button>
            </form>
            {friends.data?.friends.length > 0 && <div className="row">{friends.data.friends.map((f: any) => <button key={f.id} className="chip" onClick={() => sendInvite(f.username)}>+ {f.displayName}</button>)}</div>}
          </section>
        </div>
        <section className="panel stack" aria-label="Room chat"><h2>Room chat</h2>{chat}</section>
      </div>
      {confirm === 'leave' && <ConfirmDialog title="Leave this room?" body="You can come back later with the invitation link while the room is open." confirmLabel="Leave" onConfirm={async () => { await post(`/rooms/${room.code}/leave`); onLeft(); }} onClose={() => setConfirm(null)} />}
      {confirm === 'close' && <ConfirmDialog title="Close this room?" danger body="Everyone will be removed and the invitation link will stop working." confirmLabel="Close room" onConfirm={async () => { await post(`/rooms/${room.code}/close`); onLeft(); }} onClose={() => setConfirm(null)} />}
      {kick && <ConfirmDialog title={`Remove ${kick.displayName}?`} body="They will be removed from the room and can be invited again." confirmLabel="Remove" danger onConfirm={async () => { await post(`/rooms/${room.code}/kick`, { userId: kick.userId }); }} onClose={() => setKick(null)} />}
    </div>
  );
}

function PlayerMenu({ m, canKick, onKick }: { m: RoomMember; canKick: boolean; onKick: () => void }) {
  const [dlg, setDlg] = useState<'report' | 'block' | null>(null); const toast = useToast();
  return (
    <>
      <Menu trigger={({ toggle, open }) => <button className="icon-btn" aria-label={`Actions for ${m.displayName}`} aria-haspopup="menu" aria-expanded={open} onClick={toggle}>⋯</button>}>
        {(close) => <>
          {canKick && <button role="menuitem" onClick={() => { close(); onKick(); }}>Remove from room</button>}
          <button role="menuitem" onClick={() => { close(); setDlg('report'); }}><Icon name="flag" size={18} />Report player</button>
          <button role="menuitem" onClick={() => { close(); setDlg('block'); }}><Icon name="block" size={18} />Block player</button>
        </>}
      </Menu>
      {dlg === 'report' && <ReportDialog targetType="USER" targetId={m.userId} label={m.displayName} onClose={() => setDlg(null)} />}
      {dlg === 'block' && <ConfirmDialog title={`Block ${m.displayName}?`} body="You will no longer see their chat messages, and they will not be able to join your rooms or invite you." confirmLabel="Block" danger onConfirm={async () => { await post('/blocks', { userId: m.userId }); toast('Player blocked'); }} onClose={() => setDlg(null)} />}
    </>
  );
}

// ---------------- Chat ----------------
function Chat({ room, me, messages, setMessages }: { room: RoomSnap; me: string; messages: ChatMsg[]; setMessages: React.Dispatch<React.SetStateAction<ChatMsg[]>> }) {
  const [text, setText] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const end = useRef<HTMLDivElement>(null);
  const [rep, setRep] = useState<ChatMsg | null>(null); const [blk, setBlk] = useState<ChatMsg | null>(null); const toast = useToast();
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [messages.length]);
  const send = async (e: React.FormEvent) => {
    e.preventDefault(); if (!text.trim() || busy) return; setBusy(true); setErr('');
    try { const r = await post(`/rooms/${room.code}/messages`, { body: text }); setMessages((m) => (m.some((x) => x.id === r.message.id) ? m : [...m, r.message])); setText(''); }
    catch (x) { setErr(x instanceof ApiErr ? x.message : 'Message not sent.'); } finally { setBusy(false); }
  };
  return (
    <div className="chat">
      <div className="chat-log" role="log" aria-live="polite" aria-label="Chat messages" tabIndex={0}>
        {messages.length === 0 && <p className="small muted">No messages yet. Say hello!</p>}
        {messages.map((m) => (
          <div key={m.id} className={`msg ${m.userId === me ? 'mine' : ''}`}>
            <Avatar name={m.displayName} color={m.avatarColor} image={m.avatarUrl} size={30} />
            <div style={{ minWidth: 0 }}><div className="tiny muted">{m.userId === me ? 'You' : m.displayName} · {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
              <div className="row nowrap" style={{ alignItems: 'flex-start' }}><div className="bubble">{m.body}</div>
                {m.userId !== me && <Menu trigger={({ toggle, open }) => <button className="icon-btn" style={{ width: 32, height: 32 }} aria-label="Message actions" aria-haspopup="menu" aria-expanded={open} onClick={toggle}>⋯</button>}>
                  {(close) => <><button role="menuitem" onClick={() => { close(); setRep(m); }}><Icon name="flag" size={18} />Report message</button><button role="menuitem" onClick={() => { close(); setBlk(m); }}><Icon name="block" size={18} />Block {m.displayName}</button></>}</Menu>}
              </div></div>
          </div>
        ))}<div ref={end} />
      </div>
      <form onSubmit={send} className="stack-sm">
        {err && <p className="field-msg err" role="alert">{err}</p>}
        <div className="row nowrap"><input className="input" aria-label="Message" placeholder="Write a message" maxLength={300} value={text} onChange={(e) => setText(e.target.value)} aria-invalid={!!err} /><Button type="submit" variant="primary" loading={busy} aria-label="Send message"><Icon name="send" size={18} /></Button></div>
        <span className="tiny muted">Messages are screened. Links are not allowed.</span>
      </form>
      {rep && <ReportDialog targetType="CHAT_MESSAGE" targetId={String(rep.id)} label="this message" onClose={() => setRep(null)} />}
      {blk && <ConfirmDialog title={`Block ${blk.displayName}?`} body="You will no longer see their messages." confirmLabel="Block" danger onConfirm={async () => { await post('/blocks', { userId: blk.userId }); setMessages((m) => m.filter((x) => x.userId !== blk.userId)); toast('Player blocked'); }} onClose={() => setBlk(null)} />}
    </div>
  );
}

// ---------------- Gameplay ----------------
const KEYS: Record<string, string> = { ArrowUp: 'N', ArrowRight: 'E', ArrowDown: 'S', ArrowLeft: 'W', w: 'N', d: 'E', s: 'S', a: 'W' };
function Gameplay({ room, view, me, conn, send, skew, feed, rejected, clearRejected, chat, onLeave }: { room: RoomSnap; view: any; me: string; conn: Conn; send: (a: unknown) => boolean; skew: number; feed: string[]; rejected: { message: string } | null; clearRejected: () => void; chat: React.ReactNode; onLeave: () => void }) {
  const toast = useToast(); const [pending, setPending] = useState(false); const [dlg, setDlg] = useState<null | 'rules' | 'report' | 'leave'>(null); const [now, setNow] = useState(Date.now());
  const isDriver = view.role === 'DRIVER'; const done = view.history.length;
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, []);
  useEffect(() => setPending(false), [view.turn, view.history.length, view.latestCall]);
  useEffect(() => { if (rejected) { toast(rejected.message, 'err'); setPending(false); clearRejected(); } }, [rejected]); // eslint-disable-line
  const remaining = view.paused || !view.turnDeadline ? null : Math.max(0, Math.ceil((view.turnDeadline - (now + skew)) / 1000));
  const act = (direction: string) => {
    if (pending || view.paused) return;
    const ok = send({ type: isDriver ? 'MOVE' : 'CALL_DIRECTION', actionId: crypto.randomUUID(), direction });
    if (!ok) { toast('Not connected yet. Try again in a moment.', 'err'); return; }
    setPending(isDriver);
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => { const t = e.target as HTMLElement; if (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || e.metaKey || e.ctrlKey || dlg) return; const d = KEYS[e.key]; if (d) { e.preventDefault(); act(d); } };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }); // re-bind so it always sees fresh state
  const avail: string[] = isDriver ? view.availableDirections : ['N', 'E', 'S', 'W'];
  const labels: Record<string, string> = { N: 'North', E: 'East', S: 'South', W: 'West' }; const arrows: Record<string, string> = { N: '↑', E: '→', S: '↓', W: '←' };
  return (
    <div className="play">
      <div className="play-shell">
        <div><h1 style={{ fontSize: '1.5rem' }}>{room.game.title}</h1><span className="small muted">Turn {Math.min(view.turn, view.totalTurns)} of {view.totalTurns}</span></div>
        <div className="row">
          <div className={`timer num ${remaining !== null && remaining <= 5 ? 'low' : ''}`} role="timer" aria-label={remaining === null ? 'Clock paused' : `${remaining} seconds left`}>{remaining === null ? 'Paused' : `${remaining}s`}</div>
          <ConnPill conn={conn} />
          <Button size="sm" variant="ghost" onClick={() => setDlg('rules')}>Rules</Button><Button size="sm" variant="ghost" onClick={() => setDlg('report')}>Report problem</Button><Button size="sm" variant="danger" onClick={() => setDlg('leave')}>Leave</Button>
        </div>
      </div>
      <div className="turns" role="img" aria-label={`Turn ${view.turn} of ${view.totalTurns}`}>{Array.from({ length: view.totalTurns }, (_, i) => { const h = view.history[i]; return <span key={i} className={`turn-dot ${h ? (h.result === 'MOVED' ? 'done' : 'bad') : i === done ? 'now' : ''}`} />; })}</div>
      {(view.paused || view.partnerConnection === 'DISCONNECTED') && <Notice tone="warning">Your partner is disconnected. The clock is paused while we wait for them to return.</Notice>}
      <div className="two-col even">
        <div className="stack">
          <Notice tone="info"><b>You are the {isDriver ? 'Driver' : 'Navigator'}.</b> {isDriver ? 'You only see the roads at the car. Listen to your navigator, then pick a road.' : 'You see the whole map. Tell your driver where to go. Barriers show the turn they close.'}</Notice>
          {!isDriver && <div className="map-wrap"><MapView map={view.map} carNode={view.carNode} label="Your map. The blue dot is the car." /></div>}
          {isDriver && view.latestCall && <div className="notice success" role="status"><Icon name="users" /><div>Your navigator says: <b>{labels[view.latestCall]}</b></div></div>}
          <div className="dpad" role="group" aria-label={isDriver ? 'Choose a road' : 'Call a direction to your driver'}>
            {(['N', 'W', 'E', 'S'] as const).map((d) => (
              <button key={d} className={`${d.toLowerCase()} ${!isDriver && view.latestCall === d ? 'called' : ''} ${isDriver && view.latestCall === d ? 'called' : ''}`} disabled={pending || view.paused || (isDriver && !avail.includes(d))} onClick={() => act(d)} aria-label={`${isDriver ? 'Drive' : 'Call'} ${labels[d]}`}>
                <span style={{ fontSize: '1.6rem' }}>{arrows[d]}</span>{labels[d]}
              </button>
            ))}
            <div className="mid">{pending ? 'Sending…' : isDriver ? 'Drive' : `${view.callsRemaining} calls left`}</div>
          </div>
          <p className="small muted" style={{ textAlign: 'center' }}>Arrow keys or W A S D work too. {isDriver ? 'Roads you cannot take are dimmed.' : 'Your calls are advice. The driver decides.'}</p>
        </div>
        <div className="stack">
          <section className="panel stack" aria-label="What just happened"><h2>Round log</h2>
            <ul className="feed" aria-live="polite" aria-label="Game events">{feed.length === 0 ? <li className="muted">The round has started.</li> : feed.slice(-8).map((l, i) => <li key={i}>{l}</li>)}</ul></section>
          <section className="panel stack" aria-label="Room chat"><h2>Chat</h2>{chat}</section>
        </div>
      </div>
      {dlg === 'rules' && <Dialog title="Rules" onClose={() => setDlg(null)}><ul className="stack-sm" style={{ paddingLeft: 18, margin: 0 }}><li>Reach the dock within {view.totalTurns} turns.</li><li>The driver picks one road each turn. A closed barrier costs the turn.</li><li>If the clock runs out, the turn is lost.</li><li>The server decides the result. No prize is awarded.</li></ul></Dialog>}
      {dlg === 'report' && <ReportDialog targetType="GAME" targetId={room.game.id} label={room.game.title} onClose={() => setDlg(null)} />}
      {dlg === 'leave' && <ConfirmDialog title="Leave this round?" danger body="Leaving ends the round for both of you. Your partner will be told." confirmLabel="Leave round" onConfirm={async () => { await post(`/rooms/${room.code}/leave`); onLeave(); }} onClose={() => setDlg(null)} />}
    </div>
  );
}

// ---------------- Result ----------------
function Result({ room, me, sessionId }: { room: RoomSnap; me: string; sessionId: string | null }) {
  const nav = useNavigate(); const { busy, run } = useAction();
  const s = useAsync(() => (sessionId ? get(`/sessions/${sessionId}`) : Promise.reject(new ApiErr(404, 'NONE', 'No round to show.'))), [sessionId]);
  const gm = useAsync(() => get(`/games/${room.game.slug}`).catch(() => null), [room.game.slug]);
  const link = `${location.origin}/join/${room.code}`;
  const path = useMemo(() => {
    const v = s.data?.session?.view; const map: GetawayMap | undefined = v?.reveal?.map; if (!map) return undefined;
    const ids = [map.start]; let at = map.start;
    for (const h of s.data.session.history) { if (h.result !== 'MOVED') continue; const nxt = nextNode(map, at, h.direction); if (nxt) { ids.push(nxt); at = nxt; } }
    return ids;
  }, [s.data]);
  if (s.loading && !s.data) return <Skeleton h={320} />;
  if (s.error || !s.data) return <ErrorState error={s.error} onRetry={s.reload} title="We could not load the result" />;
  const x = s.data.session; const o = x.outcome; const win = o?.result === 'WIN'; const abandoned = o?.result === 'ABANDONED';
  const mine = x.players.find((p: any) => p.userId === me); const partner = x.players.find((p: any) => p.userId !== me);
  return (
    <div className="stack-lg" style={{ maxWidth: 820, margin: '0 auto' }}>
      <section className={`result-hero ${win ? 'win' : ''}`} aria-live="polite">
        <Badge>{x.isTest ? 'Test round' : 'Simulated result'}</Badge>
        <h1>{win ? 'You made it to the boat!' : abandoned ? 'The round ended early' : 'The boat got away'}</h1>
        <p className="text2" style={{ maxWidth: 520 }}>{win ? 'The car reached the dock before the boat left. Great teamwork.' : abandoned ? 'Your partner left or lost their connection, so this round did not finish. Nobody loses anything.' : 'So close. The car did not reach the dock within the turn limit. A different route on the next try might do it.'}</p>
        <p className="small muted">This is a simulated result. No prize is awarded and nothing is owed. Real prizes are not available.</p>
      </section>
      <div className="stats card"><div className="stat"><span className="small muted">Time</span><b className="num">{x.durationMs ? `${Math.round(x.durationMs / 1000)}s` : 'n/a'}</b></div><div className="stat"><span className="small muted">Turns used</span><b className="num">{x.turnsUsed}</b></div><div className="stat"><span className="small muted">Your role</span><b>{mine?.role === 'DRIVER' ? 'Driver' : 'Navigator'}</b></div><div className="stat"><span className="small muted">Partner</span><b>{partner?.displayName ?? 'None'}</b></div></div>
      {x.view?.reveal && <section className="map-wrap stack-sm"><h2>The route you took</h2><MapView map={x.view.reveal.map} carNode={x.view.reveal.finalCarNode} route={path} label="Map of the round with the route the car drove" />
        <ul className="small text2" style={{ margin: 0, paddingLeft: 18 }}>{x.history.map((h: any) => <li key={h.turn}>Turn {h.turn}: {h.result === 'MOVED' ? `drove ${DIR_NAME[h.direction]}` : h.result === 'BARRIER_HIT' ? `hit a barrier going ${DIR_NAME[h.direction]}` : 'ran out of time'}</li>)}</ul></section>}
      <div className="row">
        <Button variant="primary" size="lg" loading={busy} onClick={() => run(() => post(`/rooms/${room.code}/rematch`))}>Play again</Button>
        <Button onClick={async () => { try { await navigator.clipboard.writeText(link); } catch { /* ignore */ } }}><Icon name="copy" size={18} />Copy invite link</Button>
        <ShareButton title={room.game.title} url={`${location.origin}/g/${room.game.slug}`} />
        {gm.data?.game && <LinkButton to={`/c/${gm.data.game.creator.handle}`}>View creator</LinkButton>}
        <LinkButton to="/explore">Discover another game</LinkButton>
        <Button variant="ghost" onClick={async () => { await post(`/rooms/${room.code}/leave`).catch(() => {}); nav('/'); }}>Leave room</Button>
      </div>
      <p className="small muted">Playing again needs both of you in the room. <Link to={`/g/${room.game.slug}`}>About this game</Link></p>
    </div>
  );
}
function nextNode(map: GetawayMap, from: string, dir: string): string | undefined {
  const a = map.nodes.find((n) => n.id === from)!;
  for (const e of map.edges) {
    const other = e.a === from ? e.b : e.b === from ? e.a : null; if (!other) continue;
    const b = map.nodes.find((n) => n.id === other)!;
    const d = a.x === b.x ? (b.y < a.y ? 'N' : 'S') : (b.x > a.x ? 'E' : 'W');
    if (d === dir) return other;
  }
  return undefined;
}
export const _r = [del, errMsg, ago, countWinningPlans, Link];
