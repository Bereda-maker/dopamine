import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useReducedMotion } from './lib/auth';

/** Lines of headline text that rise into place word by word. Static when motion is reduced. */
export function KineticHeadline({ lines, as: Tag = 'h1' }: { lines: string[]; as?: 'h1' | 'h2' }) {
  let i = 0;
  return (
    <Tag className="kin" aria-label={lines.join(' ')}>
      {lines.map((l) => <span key={l} className="kin-line" aria-hidden>{l.split(' ').map((w) => <span key={`${w}${i}`} className="kin-word" style={{ ['--i' as string]: i++ }}>{w}&nbsp;</span>)}</span>)}
    </Tag>
  );
}

export function Reveal({ children, delay = 0, as: Tag = 'div', className = '' }: { children: ReactNode; delay?: number; as?: 'div' | 'section' | 'li'; className?: string }) {
  const reduce = useReducedMotion(); const ref = useRef<HTMLDivElement>(null); const [on, setOn] = useState(reduce || typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (on || !ref.current) return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setOn(true); io.disconnect(); } }, { threshold: 0.12 });
    io.observe(ref.current); return () => io.disconnect();
  }, [on]);
  const T = Tag as 'div';
  return <T ref={ref} className={`reveal ${on ? 'in' : ''} ${className}`} style={{ ['--d' as string]: `${delay}ms` }}>{children}</T>;
}

/** Endless horizontal strip. The duplicate copy is hidden from assistive tech. With reduced motion it becomes a plain scrollable row. */
export function Marquee({ children, label }: { children: ReactNode; label: string }) {
  const reduce = useReducedMotion();
  return (
    <div className={`marquee ${reduce ? 'static' : ''}`} role="region" aria-label={label} tabIndex={reduce ? 0 : undefined}>
      <div className="marquee-track">{children}{!reduce && <div style={{ display: 'contents' }} aria-hidden="true">{children}</div>}</div>
    </div>
  );
}

/** Decorative animated road map behind hero sections. */
export function RouteBackdrop({ hue = 330 }: { hue?: number }) {
  const reduce = useReducedMotion();
  const paths = useMemo(() => ['M-20 520 H180 V380 H420 V200 H640 V320 H900 V120 H1240', 'M-20 140 H160 V300 H340 V460 H560 V560 H820 V420 H1240', 'M300 -20 V120 H500 V260 H760 V60 H980 V240 H1240'], []);
  const c1 = `hsl(${hue} 90% 66%)`; const c2 = `hsl(${(hue + 70) % 360} 85% 66%)`;
  return (
    <svg className="cine-bg" viewBox="0 0 1200 600" preserveAspectRatio="xMidYMid slice" aria-hidden focusable="false">
      <rect width="1200" height="600" fill={`hsl(${hue} 40% 11%)`} />
      <g stroke={`hsl(${hue} 30% 26%)`} strokeWidth="14" fill="none" strokeLinejoin="round" opacity=".7">{paths.map((d) => <path key={d} d={d} />)}</g>
      <g fill="none" strokeLinejoin="round" strokeLinecap="round" strokeWidth="5" strokeDasharray="2 14">
        <path d={paths[0]} stroke={c1} className={reduce ? undefined : 'route-draw'} style={reduce ? undefined : { strokeDasharray: '2 14', strokeDashoffset: 0, animation: 'dash 14s linear infinite' }} />
        <path d={paths[1]} stroke={c2} style={reduce ? undefined : { animation: 'dash 20s linear infinite reverse' }} />
      </g>
      <style>{'@keyframes dash { to { stroke-dashoffset: -420; } }'}</style>
      {!reduce && <circle r="9" fill={c1}><animateMotion dur="14s" repeatCount="indefinite" path={paths[0]} /></circle>}
      {!reduce && <circle r="9" fill={c2}><animateMotion dur="20s" repeatCount="indefinite" path={paths[1]} keyPoints="1;0" keyTimes="0;1" calcMode="linear" /></circle>}
      <circle cx="1060" cy="120" r="260" fill={c1} opacity=".12" /><circle cx="140" cy="520" r="200" fill={c2} opacity=".12" />
    </svg>
  );
}

/** Pointer-following glow. Disabled when motion is reduced. */
export function Spot({ children, className = '' }: { children: ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  return <div className={`spot ${className}`} onPointerMove={reduce ? undefined : (e) => { const r = e.currentTarget.getBoundingClientRect(); e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`); e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`); }}>{children}</div>;
}

/** Headline whose highlighted words roll over to a second copy, one after another. Static when motion is reduced. */
export function RollingHeadline({ parts }: { parts: { text: string; em?: boolean }[] }) {
  const reduce = useReducedMotion(); const label = parts.map((p) => p.text).join(' ');
  let i = 0;
  return (
    <h1 aria-label={label}>
      {parts.map((p, k) => p.text.split(' ').map((w, j) => {
        const el = p.em ? <em>{w}</em> : <>{w}</>;
        return reduce ? <span key={`${k}${j}`} aria-hidden>{el}{' '}</span>
          : <span key={`${k}${j}`} aria-hidden><span className="roll"><span className="roll-in" style={{ ['--i' as string]: i++ }}><span>{el}</span><span>{el}</span></span></span>{' '}</span>;
      }))}
    </h1>
  );
}
