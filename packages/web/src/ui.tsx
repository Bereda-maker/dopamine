import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Cover } from './art';
import { Icon } from './icons';
import { ApiErr, type GameCardData } from './lib/api';

export function usePageTitle(t: string) { useEffect(() => { document.title = `${t} · Dopamine`; }, [t]); }

export function Logo({ to = '/' }: { to?: string }) {
  return <Link to={to} className="logo" aria-label="Dopamine home"><svg className="logo-mark" viewBox="0 0 56 40" aria-hidden="true" focusable="false"><path fill="#ff5f8b" d="M27.6 2.3c-3.9-3-7.3 3.4-10.2 8.5-2.5 4.4-7.6 5.4-11.5 9.2-4.2 4.1-3.1 10.9 1.9 14.9 5.8 4.7 15.9 4.8 20.7-.2 4.4-4.5.2-8.4-5.4-10.6 4.6-2.7 9.5-9.7 8-15.7-.7-2.9-2.1-5-3.5-6.1Z"/><path fill="#879bff" d="M28.4 2.3c3.9-3 7.3 3.4 10.2 8.5 2.5 4.4 7.6 5.4 11.5 9.2 4.2 4.1 3.1 10.9-1.9 14.9-5.8 4.7-15.9 4.8-20.7-.2-4.4-4.5-.2-8.4 5.4-10.6-4.6-2.7-9.5-9.7-8-15.7.7-2.9 2.1-5 3.5-6.1Z"/><path fill="#fffaf0" d="m28 10.3 2.4 6.1 6.1 2.4-6.1 2.4-2.4 6.1-2.4-6.1-6.1-2.4 6.1-2.4 2.4-6.1Z"/></svg><span className="logo-word">dopamine</span></Link>;
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | ''; size?: 'sm' | 'lg' | ''; block?: boolean; loading?: boolean };
export function Button({ variant = '', size = '', block, loading, children, disabled, className = '', ...rest }: BtnProps) {
  return (
    <button {...rest} className={`btn ${variant} ${size} ${block ? 'block' : ''} ${className}`} disabled={disabled || loading} aria-busy={loading || undefined} type={rest.type ?? 'button'}>
      {loading && <span className="spinner" aria-hidden />}{children}
    </button>
  );
}
export function LinkButton({ to, variant = '', size = '', children, block, state }: { to: string; variant?: BtnProps['variant']; size?: BtnProps['size']; children: ReactNode; block?: boolean; state?: unknown }) {
  return <Link to={to} state={state} className={`btn ${variant} ${size} ${block ? 'block' : ''}`}>{children}</Link>;
}
export function IconButton({ icon, label, onClick, badge, to }: { icon: string; label: string; onClick?: () => void; badge?: number; to?: string }) {
  const inner = <><Icon name={icon} />{!!badge && <span className="dot" aria-hidden>{badge > 9 ? '9+' : badge}</span>}</>;
  const lbl = badge ? `${label} (${badge} unread)` : label;
  return to ? <Link to={to} className="icon-btn" aria-label={lbl}>{inner}</Link> : <button className="icon-btn" aria-label={lbl} onClick={onClick} type="button">{inner}</button>;
}
export function Tooltip({ text, children }: { text: string; children: ReactNode }) {
  const id = useId();
  return <span className="tip" aria-describedby={id}>{children}<span role="tooltip" id={id} className="tip-body">{text}</span></span>;
}
export function Avatar({ name, color, size = 40 }: { name: string; color: string; size?: number }) {
  return <span className="avatar" style={{ width: size, height: size, background: color, fontSize: size * 0.42 }} aria-hidden>{(name || '?').slice(0, 1).toUpperCase()}</span>;
}
export function Badge({ children, tone = '' }: { children: ReactNode; tone?: 'success' | 'warning' | 'error' | 'info' | 'brand' | '' }) { return <span className={`badge ${tone}`}>{children}</span>; }
/** Status badges never rely on colour alone: they always include text. */
export function StatusBadge({ status }: { status: string }) {
  const tone: Record<string, any> = { PUBLISHED: 'success', APPROVED: 'success', COMPLETED: 'success', ACTIVE: 'success', SUBMITTED: 'info', UNDER_REVIEW: 'info', TESTING: 'info', DRAFT: '', REJECTED: 'error', SUSPENDED: 'error', ARCHIVED: '', OPEN: 'warning', DISPUTED: 'warning' };
  return <Badge tone={tone[status] ?? ''}>{status.replace('_', ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase())}</Badge>;
}

export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: { id: T; label: string }[]; value: T; onChange: (t: T) => void; label: string }) {
  const onKey = (e: React.KeyboardEvent, i: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]!; onChange(n.id);
    setTimeout(() => document.getElementById(`tab-${n.id}`)?.focus());
  };
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {tabs.map((t, i) => <button key={t.id} id={`tab-${t.id}`} role="tab" aria-selected={t.id === value} tabIndex={t.id === value ? 0 : -1} className="tab" onClick={() => onChange(t.id)} onKeyDown={(e) => onKey(e, i)}>{t.label}</button>)}
    </div>
  );
}

/** Modal with focus trap, Escape to close and focus restoration. */
export function Dialog({ title, onClose, children, drawer, busy }: { title: string; onClose: () => void; children: ReactNode; drawer?: boolean; busy?: boolean }) {
  const ref = useRef<HTMLDivElement>(null); const tid = useId();
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current!; const sel = 'a[href],button:not(:disabled),input,select,textarea,[tabindex]:not([tabindex="-1"])';
    (el.querySelector<HTMLElement>('[data-autofocus]') ?? el.querySelector<HTMLElement>(sel) ?? el).focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) { e.stopPropagation(); onClose(); }
      if (e.key === 'Tab') {
        const f = [...el.querySelectorAll<HTMLElement>(sel)]; if (!f.length) return;
        const first = f[0]!, last = f[f.length - 1]!;
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', key); document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = ''; prev?.focus?.(); };
  }, [onClose, busy]);
  return (
    <div className={`overlay ${drawer ? 'drawer' : ''}`} onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby={tid} ref={ref} tabIndex={-1}>
        <div className="row between nowrap"><h2 id={tid}>{title}</h2><IconButton icon="x" label="Close" onClick={onClose} /></div>
        {children}
      </div>
    </div>
  );
}
export function ConfirmDialog({ title, body, confirmLabel, danger, onConfirm, onClose }: { title: string; body: ReactNode; confirmLabel: string; danger?: boolean; onConfirm: () => Promise<void> | void; onClose: () => void }) {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  return (
    <Dialog title={title} onClose={onClose} busy={busy}>
      <div className="text2">{body}</div>
      {err && <p className="field-msg err" role="alert">{err}</p>}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant={danger ? 'danger' : 'primary'} loading={busy} data-autofocus onClick={async () => { setBusy(true); setErr(''); try { await onConfirm(); onClose(); } catch (e) { setErr(e instanceof ApiErr ? e.message : 'That did not work. Try again.'); setBusy(false); } }}>{confirmLabel}</Button>
      </div>
    </Dialog>
  );
}
export function Menu({ trigger, children }: { trigger: (p: { open: boolean; toggle: () => void }) => ReactNode; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false); const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const d = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', d); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', d); document.removeEventListener('keydown', k); };
  }, [open]);
  return <div ref={ref} style={{ position: 'relative' }}>{trigger({ open, toggle: () => setOpen((o) => !o) })}{open && <div className="menu" role="menu">{children(() => setOpen(false))}</div>}</div>;
}

export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: (p: { id: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }) => ReactNode }) {
  const id = useId(); const mid = `${id}-m`;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': error || hint ? mid : undefined })}
      {(error || hint) && <span id={mid} className={`field-msg ${error ? 'err' : 'hint'}`} role={error ? 'alert' : undefined}>{error ?? hint}</span>}
    </div>
  );
}
export function Toggle({ label, hint, checked, onChange, disabled }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const id = useId();
  return <div className="switch"><label htmlFor={id}><b>{label}</b>{hint && <div className="hint">{hint}</div>}</label><input id={id} type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /></div>;
}

export function Skeleton({ h = 120, w = '100%' }: { h?: number; w?: number | string }) { return <div className="skeleton" style={{ height: h, width: w }} aria-hidden />; }
export function CardSkeletons({ n = 4 }: { n?: number }) {
  return <div className="grid-cards" role="status" aria-label="Loading games">{Array.from({ length: n }, (_, i) => <div key={i} className="stack-sm"><Skeleton h={150} /><Skeleton h={18} w="70%" /><Skeleton h={14} w="45%" /></div>)}</div>;
}
export function EmptyState({ title, body, action }: { title: string; body?: ReactNode; action?: ReactNode }) {
  return <div className="empty"><svg className="art" viewBox="0 0 72 72" aria-hidden><circle cx="26" cy="36" r="18" fill="var(--primary)" opacity=".85" /><circle cx="46" cy="36" r="18" fill="var(--secondary)" opacity=".85" style={{ mixBlendMode: 'screen' }} /></svg><h3>{title}</h3>{body && <p className="text2" style={{ maxWidth: 420 }}>{body}</p>}{action}</div>;
}
export function ErrorState({ error, onRetry, title }: { error: unknown; onRetry?: () => void; title?: string }) {
  const e = error instanceof ApiErr ? error : null;
  const offline = e?.code === 'NETWORK';
  return (
    <div className="empty" role="alert">
      <Icon name="warn" size={40} />
      <h3>{title ?? (offline ? 'You are offline' : 'We could not load this')}</h3>
      <p className="text2" style={{ maxWidth: 420 }}>{e?.message ?? 'Something went wrong. Please try again.'}</p>
      {onRetry && <Button onClick={onRetry}>Try again</Button>}
    </div>
  );
}
export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warning' | 'error' | 'success'; children: ReactNode }) {
  return <div className={`notice ${tone}`} role={tone === 'error' ? 'alert' : 'note'}><Icon name={tone === 'success' ? 'check' : tone === 'info' ? 'info' : 'warn'} /><div>{children}</div></div>;
}
/** Shows loading, error and empty states around a list. */
export function Async<T>({ state, children, skeleton }: { state: { data: T | null; error: ApiErr | null; loading: boolean; reload: () => void }; children: (d: T) => ReactNode; skeleton?: ReactNode }) {
  if (state.loading && !state.data) return <>{skeleton ?? <CardSkeletons />}</>;
  if (state.error && !state.data) return <ErrorState error={state.error} onRetry={state.reload} />;
  return <>{state.data && children(state.data)}</>;
}

// ---- toasts ----
const ToastCtx = createContext<(msg: string, tone?: 'ok' | 'err') => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; msg: string; tone: string }[]>([]);
  const push = useCallback((msg: string, tone: 'ok' | 'err' = 'ok') => {
    const id = Date.now() + Math.random(); setItems((i) => [...i, { id, msg, tone }]); setTimeout(() => setItems((i) => i.filter((x) => x.id !== id)), tone === 'err' ? 6000 : 3500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">{items.map((t) => <div key={t.id} className="toast"><Icon name={t.tone === 'err' ? 'warn' : 'check'} size={18} />{t.msg}</div>)}</div>
    </ToastCtx.Provider>
  );
}
/** Runs an async action, toasting failures. Returns a busy flag. */
export function useAction() {
  const toast = useToast(); const [busy, setBusy] = useState(false);
  const run = useCallback(async <T,>(fn: () => Promise<T>, ok?: string): Promise<T | undefined> => {
    setBusy(true);
    try { const r = await fn(); if (ok) toast(ok); return r; } catch (e) { toast(e instanceof ApiErr ? e.message : 'Something went wrong.', 'err'); return undefined; } finally { setBusy(false); }
  }, [toast]);
  return { busy, run };
}

export function GameCard({ g, hint }: { g: GameCardData; hint?: string }) {
  const players = g.minPlayers === g.maxPlayers ? `${g.maxPlayers} players` : `${g.minPlayers}-${g.maxPlayers} players`;
  return (
    <Link to={`/g/${g.slug}`} className="gcard">
      <Cover slug={g.slug} hue={g.accentHue} title={g.title} />
      <div className="gcard-body">
        <h3>{g.title}</h3>
        <span className="small text2" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{g.tagline}</span>
        <div className="meta"><span>{g.creator.displayName}</span><span>{players}</span><span>{g.minutes} min</span></div>
        <div className="row" style={{ gap: 6 }}>{g.category && <Badge>{g.category}</Badge>}{hint && <Badge tone="brand">{hint}</Badge>}{g.stats.completed > 0 && <span className="tiny muted num">{g.stats.completed} rounds played</span>}</div>
      </div>
    </Link>
  );
}

export function SearchBox({ initial = '', autoFocus }: { initial?: string; autoFocus?: boolean }) {
  const nav = useNavigate(); const [q, setQ] = useState(initial); const [open, setOpen] = useState(false); const [sug, setSug] = useState<any>(null); const [recent, setRecent] = useState<string[]>([]); const [idx, setIdx] = useState(-1);
  const box = useRef<HTMLDivElement>(null); const lid = useId();
  useEffect(() => { setQ(initial); }, [initial]);
  useEffect(() => { try { setRecent(JSON.parse(localStorage.getItem('dp_recent') ?? '[]')); } catch { setRecent([]); } }, [open]);
  useEffect(() => {
    if (q.trim().length < 1) { setSug(null); return; }
    const t = setTimeout(() => { fetch(`/api/search/suggest?q=${encodeURIComponent(q.trim())}`).then((r) => r.json()).then(setSug).catch(() => setSug(null)); }, 180);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => { const d = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }; document.addEventListener('mousedown', d); return () => document.removeEventListener('mousedown', d); }, []);
  const go = (term: string) => {
    const t = term.trim(); if (!t) return;
    try { localStorage.setItem('dp_recent', JSON.stringify([t, ...recent.filter((r) => r !== t)].slice(0, 6))); } catch { /* storage unavailable */ }
    setOpen(false); nav(`/explore?q=${encodeURIComponent(t)}`);
  };
  const items: { label: string; kind: string; act: () => void }[] = useMemo(() => {
    if (!q.trim()) return recent.map((r) => ({ label: r, kind: 'Recent', act: () => go(r) }));
    return [
      ...(sug?.games ?? []).map((g: any) => ({ label: g.title, kind: 'Game', act: () => { setOpen(false); nav(`/g/${g.slug}`); } })),
      ...(sug?.creators ?? []).map((c: any) => ({ label: c.displayName, kind: 'Creator', act: () => { setOpen(false); nav(`/c/${c.handle}`); } })),
      ...(sug?.categories ?? []).map((c: string) => ({ label: c, kind: 'Category', act: () => { setOpen(false); nav(`/explore?category=${encodeURIComponent(c)}`); } })),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, sug, recent]);
  return (
    <div className="search" ref={box} role="search">
      <Icon name="search" size={18} />
      <input className="input" type="search" placeholder="Search games or creators" aria-label="Search games or creators" value={q} autoFocus={autoFocus} role="combobox" aria-expanded={open && items.length > 0} aria-controls={lid} aria-autocomplete="list"
        onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); setIdx(-1); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(items.length - 1, i + 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(-1, i - 1)); }
          else if (e.key === 'Enter') { e.preventDefault(); if (idx >= 0 && items[idx]) items[idx]!.act(); else go(q); }
          else if (e.key === 'Escape') setOpen(false);
        }} />
      {open && items.length > 0 && (
        <div className="suggest" id={lid} role="listbox">
          {!q.trim() && <h4>Recent searches</h4>}
          {items.map((it, i) => <button key={`${it.kind}${it.label}`} role="option" aria-selected={i === idx} onClick={it.act}><span>{it.label}</span><span className="tiny muted">{it.kind}</span></button>)}
          {!q.trim() && <button onClick={() => { localStorage.removeItem('dp_recent'); setRecent([]); }}><span className="muted">Clear recent searches</span></button>}
        </div>
      )}
    </div>
  );
}
export function LoadMore({ onClick, loading, hasMore }: { onClick: () => void; loading: boolean; hasMore: boolean }) {
  return hasMore ? <div className="row" style={{ justifyContent: 'center' }}><Button onClick={onClick} loading={loading}>Show more</Button></div> : null;
}
export function ShareButton({ title, url, onShared, variant = '' }: { title: string; url: string; onShared?: (channel: string) => void; variant?: BtnProps['variant'] }) {
  const toast = useToast();
  return (
    <Button variant={variant} onClick={async () => {
      if (navigator.share) { try { await navigator.share({ title, text: `Play ${title} with me on Dopamine`, url }); onShared?.('native'); } catch { /* cancelled */ } return; }
      try { await navigator.clipboard.writeText(url); toast('Link copied'); onShared?.('copy'); } catch { toast(`Copy this link: ${url}`, 'err'); }
    }}><Icon name="share" size={18} />Share</Button>
  );
}
export function Section({ title, to, children, more = 'See all' }: { title: string; to?: string; children: ReactNode; more?: string }) {
  return <section className="stack-sm" aria-label={title}><div className="section-head"><h2>{title}</h2>{to && <Link to={to} className="small">{more}</Link>}</div>{children}</section>;
}
export const ago = (d: string | Date) => {
  const s = Math.max(1, Math.round((Date.now() - new Date(d).getTime()) / 1000));
  if (s < 60) return 'just now'; if (s < 3600) return `${Math.round(s / 60)} min ago`; if (s < 86400) return `${Math.round(s / 3600)} h ago`; return `${Math.round(s / 86400)} d ago`;
};
