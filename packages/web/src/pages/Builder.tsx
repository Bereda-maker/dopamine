import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CATEGORIES, validateSpec, type GameSpec } from '@dopamine/core';
import { MAPS, type GetawayMap } from '@dopamine/game-runtime';
import { MapView } from '../art';
import { ApiErr, get, post, put, useAsync } from '../lib/api';
import { PromptComposer } from './PromptStudio';
import { Async, Badge, Button, CardSkeletons, Field, Notice, StatusBadge, Tabs, useAction, usePageTitle, useToast } from '../ui';

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'my-map';
const blank = (): GameSpec => ({
  schemaVersion: 1, template: 'getaway-plan',
  meta: { title: '', tagline: '', description: '', objective: 'Reach the dock before the boat leaves.', howToPlay: 'The navigator reads the map and calls directions. The driver picks a road each turn.', category: 'Cooperation', tags: ['co-op'], estimatedMinutes: 3 },
  roles: { driver: { label: 'Driver', description: 'Steers the car and only sees the roads at the car.' }, navigator: { label: 'Navigator', description: 'Sees the whole map and the barrier schedule.' } },
  rules: { turns: 3, turnSeconds: 30, maxCallsPerTurn: 5 },
  map: { ...(JSON.parse(JSON.stringify(MAPS[1])) as GetawayMap), id: 'my-map', name: 'My map' },
});
type Step = 'idea' | 'details' | 'rules' | 'map' | 'test';
const GRID = { w: 10, h: 8 };

export default function Builder() {
  usePageTitle('Game builder'); const { gameId, versionId } = useParams(); const [sp] = useSearchParams(); const nav = useNavigate(); const toast = useToast(); const { run, busy } = useAction();
  const [step, setStep] = useState<Step>((sp.get('step') as Step) || (gameId ? 'details' : 'idea'));
  const [spec, setSpec] = useState<GameSpec>(blank()); const [dirty, setDirty] = useState(false); const [loaded, setLoaded] = useState(!gameId);
  const game = useAsync(() => (gameId ? get(`/creator/games/${gameId}`) : Promise.resolve(null)), [gameId, versionId]);
  const ver = game.data?.versions.find((v: any) => v.id === versionId);
  useEffect(() => { if (ver) { setSpec(ver.spec); setLoaded(true); setDirty(false); } }, [ver?.id, ver?.status]); // eslint-disable-line
  useEffect(() => { if (!dirty) return; const h = (e: BeforeUnloadEvent) => { e.preventDefault(); }; window.addEventListener('beforeunload', h); return () => window.removeEventListener('beforeunload', h); }, [dirty]);
  const edit = (fn: (s: GameSpec) => void) => { setSpec((s) => { const n = JSON.parse(JSON.stringify(s)) as GameSpec; fn(n); return n; }); setDirty(true); };
  const check = useMemo(() => validateSpec(spec), [spec]); const errors = check.ok ? [] : check.errors;
  const locked = !!ver && !['DRAFT', 'TESTING'].includes(ver.status);

  const save = async (): Promise<{ gameId: string; versionId: string } | null> => {
    if (!check.ok) { toast('Fix the problems listed first.', 'err'); return null; }
    if (gameId && versionId) { const r = await run(() => put(`/creator/versions/${versionId}`, { spec })); if (r === undefined) return null; setDirty(false); game.reload(); return { gameId, versionId }; }
    const r = await run(() => post('/creator/games', { spec })); if (!r) return null;
    setDirty(false); nav(`/creator/builder/${r.gameId}/${r.versionId}`, { replace: true }); return r;
  };

  if (gameId && game.loading && !game.data) return <CardSkeletons n={2} />;
  if (gameId && game.error) return <Notice tone="error">{game.error.message}</Notice>;
  if (!loaded) return <CardSkeletons n={2} />;
  return (
    <div className="stack-lg">
      <div className="row between"><div><h1>{spec.meta.title || 'New game'}</h1><div className="row">{ver && <StatusBadge status={ver.status} />}{ver && <span className="small muted">Version {ver.number}</span>}{dirty && <Badge tone="warning">Unsaved changes</Badge>}</div></div>
        <div className="row"><Button variant="primary" loading={busy} disabled={locked || !dirty && !!versionId} onClick={() => save().then((r) => r && toast('Draft saved'))}>Save draft</Button></div></div>
      {locked && <Notice tone="warning">This version is {ver.status.toLowerCase().replace('_', ' ')} and can no longer be edited. Start a new version from My games to make changes.</Notice>}
      <Tabs label="Builder steps" value={step} onChange={setStep} tabs={[{ id: 'idea', label: '1. Idea' }, { id: 'details', label: '2. Details' }, { id: 'rules', label: '3. Roles and rules' }, { id: 'map', label: '4. Map' }, { id: 'test', label: '5. Test and submit' }]} />
      {errors.length > 0 && step !== 'idea' && <details className="notice error"><summary><b>{errors.length} {errors.length === 1 ? 'problem' : 'problems'} to fix before you can test</b></summary><ul className="error-list">{errors.map((e) => <li key={e}>{e}</li>)}</ul></details>}
      <fieldset disabled={locked} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        {step === 'idea' && <Idea onSpec={(s) => { setSpec(s); setDirty(true); setStep('details'); }} hasWork={dirty || !!spec.meta.title} />}
        {step === 'details' && <Details spec={spec} edit={edit} />}
        {step === 'rules' && <Rules spec={spec} edit={edit} />}
        {step === 'map' && <MapEditor spec={spec} edit={edit} />}
        {step === 'test' && <TestStep spec={spec} errors={errors} dirty={dirty} save={save} ver={ver} gameId={gameId} versionId={versionId} reload={game.reload} />}
      </fieldset>
    </div>
  );
}

function Idea({ onSpec, hasWork }: { onSpec: (s: GameSpec) => void; hasWork: boolean }) {
  const studio = useAsync(() => get('/creator/studio'), []); const [prompt, setPrompt] = useState(''); const [tid, setTid] = useState<string | undefined>();
  return (
    <div className="stack" style={{ maxWidth: 760 }}>
      {hasWork && <Notice tone="warning">Generating replaces the details, rules and map of this draft. Your saved version is not changed until you press Save draft.</Notice>}
      <Async state={studio}>{(d: any) => <PromptComposer studio={d} prompt={prompt} setPrompt={setPrompt} templateId={tid} setTemplateId={setTid} onSpec={(s) => onSpec(s)} onUsage={studio.reload} />}</Async>
      <p className="small muted">Prefer a template? Open <Link to="/creator/studio">Prompt Studio</Link>. Or skip ahead and build by hand with the steps above.</p>
    </div>
  );
}

function Details({ spec, edit }: { spec: GameSpec; edit: (fn: (s: GameSpec) => void) => void }) {
  const m = spec.meta;
  return (
    <div className="stack" style={{ maxWidth: 720 }}>
      <Field label="Title" hint="3 to 60 characters">{(p) => <input {...p} className="input" maxLength={60} value={m.title} onChange={(e) => edit((s) => { s.meta.title = e.target.value; s.map.id = slug(e.target.value); })} />}</Field>
      <Field label="Tagline" hint="One line shown on game cards">{(p) => <input {...p} className="input" maxLength={120} value={m.tagline} onChange={(e) => edit((s) => { s.meta.tagline = e.target.value; })} />}</Field>
      <Field label="Description" hint="What players do and why it is fun">{(p) => <textarea {...p} className="textarea" maxLength={600} value={m.description} onChange={(e) => edit((s) => { s.meta.description = e.target.value; })} />}</Field>
      <Field label="Objective">{(p) => <input {...p} className="input" maxLength={240} value={m.objective} onChange={(e) => edit((s) => { s.meta.objective = e.target.value; })} />}</Field>
      <Field label="How to play">{(p) => <textarea {...p} className="textarea" maxLength={800} value={m.howToPlay} onChange={(e) => edit((s) => { s.meta.howToPlay = e.target.value; })} />}</Field>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <Field label="Category">{(p) => <select {...p} className="select" value={m.category} onChange={(e) => edit((s) => { s.meta.category = e.target.value as GameSpec['meta']['category']; })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>}</Field>
        <Field label="Minutes per round">{(p) => <input {...p} className="input" type="number" min={1} max={30} value={m.estimatedMinutes} onChange={(e) => edit((s) => { s.meta.estimatedMinutes = Number(e.target.value); })} />}</Field>
        <Field label="Tags" hint="Comma separated">{(p) => <input {...p} className="input" value={m.tags.join(', ')} onChange={(e) => edit((s) => { s.meta.tags = e.target.value.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 8); })} />}</Field>
      </div>
      <Notice>Players: 2 (one driver, one navigator). Prizes cannot be set in a game. They are controlled by the platform and are switched off.</Notice>
    </div>
  );
}

function Rules({ spec, edit }: { spec: GameSpec; edit: (fn: (s: GameSpec) => void) => void }) {
  return (
    <div className="stack" style={{ maxWidth: 720 }}>
      <h2>Roles</h2>
      <div className="grid-cards">{(['driver', 'navigator'] as const).map((k) => (
        <div key={k} className="card stack-sm"><h3>{k === 'driver' ? 'Driver' : 'Navigator'}</h3>
          <Field label="Role name">{(p) => <input {...p} className="input" maxLength={24} value={spec.roles[k].label} onChange={(e) => edit((s) => { s.roles[k].label = e.target.value; })} />}</Field>
          <Field label="What they do">{(p) => <textarea {...p} className="textarea" maxLength={200} value={spec.roles[k].description} onChange={(e) => edit((s) => { s.roles[k].description = e.target.value; })} />}</Field></div>))}</div>
      <h2>Rules</h2>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <Field label="Turns" hint="2 to 5">{(p) => <input {...p} className="input" type="number" min={2} max={5} value={spec.rules.turns} onChange={(e) => edit((s) => { s.rules.turns = Number(e.target.value); })} />}</Field>
        <Field label="Seconds per turn" hint="10 to 120">{(p) => <input {...p} className="input" type="number" min={10} max={120} value={spec.rules.turnSeconds} onChange={(e) => edit((s) => { s.rules.turnSeconds = Number(e.target.value); })} />}</Field>
        <Field label="Navigator calls per turn" hint="1 to 10">{(p) => <input {...p} className="input" type="number" min={1} max={10} value={spec.rules.maxCallsPerTurn} onChange={(e) => edit((s) => { s.rules.maxCallsPerTurn = Number(e.target.value); })} />}</Field>
      </div>
    </div>
  );
}

type Tool = 'node' | 'road' | 'barrier' | 'start' | 'dock' | 'erase';
function MapEditor({ spec, edit }: { spec: GameSpec; edit: (fn: (s: GameSpec) => void) => void }) {
  const [tool, setTool] = useState<Tool>('node'); const [sel, setSel] = useState<string | null>(null); const [hint, setHint] = useState('');
  const map = spec.map;
  const nextId = () => { const used = new Set(map.nodes.map((n) => n.id)); for (const c of 'ABCDEFGHIJKLMNOPQRTUVWXYZ') if (!used.has(c)) return c; for (let i = 1; i < 99; i++) if (!used.has(`N${i}`)) return `N${i}`; return 'X1'; };
  const dirOf = (a: { x: number; y: number }, b: { x: number; y: number }) => (a.x === b.x ? (b.y < a.y ? 'N' : 'S') : (b.x > a.x ? 'E' : 'W'));
  const hasEdge = (a: string, b: string) => map.edges.some((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a));
  const onCell = (x: number, y: number) => {
    if (tool !== 'node') return;
    if (map.nodes.some((n) => n.x === x && n.y === y)) return;
    if (map.nodes.length >= 25) return setHint('A map can have up to 25 intersections.');
    edit((s) => { s.map.nodes.push({ id: nextId(), x, y }); }); setHint('');
  };
  const onNode = (id: string) => {
    if (tool === 'start') edit((s) => { s.map.start = id; });
    else if (tool === 'dock') edit((s) => { s.map.dock = id; });
    else if (tool === 'erase') edit((s) => { s.map.nodes = s.map.nodes.filter((n) => n.id !== id); s.map.edges = s.map.edges.filter((e) => e.a !== id && e.b !== id); s.map.barriers = s.map.barriers.filter((b) => b.a !== id && b.b !== id); if (s.map.start === id) s.map.start = s.map.nodes[0]?.id ?? ''; if (s.map.dock === id) s.map.dock = s.map.nodes.at(-1)?.id ?? ''; });
    else if (tool === 'road') {
      if (!sel) { setSel(id); setHint('Now pick the intersection this road should connect to.'); return; }
      if (sel === id) { setSel(null); setHint(''); return; }
      const a = map.nodes.find((n) => n.id === sel)!, b = map.nodes.find((n) => n.id === id)!;
      if (a.x !== b.x && a.y !== b.y) setHint('Roads must be straight: pick two intersections in the same row or column.');
      else if (hasEdge(sel, id)) setHint('Those intersections are already connected.');
      else if (map.edges.some((e) => { const o = e.a === sel ? e.b : e.b === sel ? e.a : null; return o && dirOf(a, map.nodes.find((n) => n.id === o)!) === dirOf(a, b); })) setHint('That intersection already has a road in that direction.');
      else if (map.edges.some((e) => { const o = e.a === id ? e.b : e.b === id ? e.a : null; return o && dirOf(b, map.nodes.find((n) => n.id === o)!) === dirOf(b, a); })) setHint('The other intersection already has a road in that direction.');
      else { edit((s) => { s.map.edges.push({ a: sel, b: id }); }); setHint(''); }
      setSel(null);
    }
  };
  const cycleBarrier = (a: string, b: string) => edit((s) => {
    const i = s.map.barriers.findIndex((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
    if (i < 0) s.map.barriers.push({ a, b, closesAtTurn: 1 }); else if (s.map.barriers[i]!.closesAtTurn >= s.rules.turns) s.map.barriers.splice(i, 1); else s.map.barriers[i]!.closesAtTurn += 1;
  });
  const onEdge = (a: string, b: string) => { if (tool === 'barrier') cycleBarrier(a, b); else if (tool === 'erase') edit((s) => { s.map.edges = s.map.edges.filter((e) => !((e.a === a && e.b === b) || (e.a === b && e.b === a))); s.map.barriers = s.map.barriers.filter((x) => !((x.a === a && x.b === b) || (x.a === b && x.b === a))); }); };
  const tools: [Tool, string, string][] = [['node', 'Add intersection', 'Click an empty dot on the grid.'], ['road', 'Add road', 'Click two intersections in the same row or column.'], ['barrier', 'Barrier', 'Click a road. Each click sets the turn it closes, then removes it.'], ['start', 'Set start', 'Click the intersection where the car begins.'], ['dock', 'Set dock', 'Click the intersection where the boat waits.'], ['erase', 'Erase', 'Click an intersection or a road to remove it.']];
  return (
    <div className="builder-grid">
      <div className="stack">
        <div className="row" role="radiogroup" aria-label="Map tools">{tools.map(([id, label]) => <button key={id} type="button" role="radio" aria-checked={tool === id} className="chip" aria-pressed={tool === id} onClick={() => { setTool(id); setSel(null); setHint(''); }}>{label}</button>)}</div>
        <p className="small text2" role="status">{hint || tools.find((t) => t[0] === tool)![2]}</p>
        <div className="map-wrap"><MapView map={map} fixedBounds={GRID} selectedNode={sel} onCell={tool === 'node' ? onCell : undefined} onNode={onNode} onEdge={tool === 'barrier' || tool === 'erase' ? onEdge : undefined} label="Map editor grid" /></div>
        <p className="tiny muted">Barrier labels like T2 mean the road is blocked from turn 2 onward. The map needs at least one route that reaches the dock within {spec.rules.turns} turns.</p>
      </div>
      <div className="stack">
        <section className="card stack-sm"><h3>Roads</h3>{map.edges.length === 0 ? <p className="small muted">No roads yet.</p> : map.edges.map((e) => {
          const bar = map.barriers.find((x) => (x.a === e.a && x.b === e.b) || (x.a === e.b && x.b === e.a));
          return (
            <div key={`${e.a}${e.b}`} className="row between nowrap"><span className="small"><b>{e.a}</b> to <b>{e.b}</b></span>
              <span className="row nowrap"><label className="sr-only" htmlFor={`b-${e.a}${e.b}`}>Barrier on road {e.a} to {e.b}</label>
                <select id={`b-${e.a}${e.b}`} className="select" style={{ width: 'auto', minHeight: 36, padding: '4px 8px' }} value={bar?.closesAtTurn ?? 0} onChange={(ev) => edit((s) => { const v = Number(ev.target.value); s.map.barriers = s.map.barriers.filter((x) => !((x.a === e.a && x.b === e.b) || (x.a === e.b && x.b === e.a))); if (v) s.map.barriers.push({ a: e.a, b: e.b, closesAtTurn: v }); })}>
                  <option value={0}>No barrier</option>{Array.from({ length: spec.rules.turns }, (_, i) => <option key={i} value={i + 1}>Closes turn {i + 1}</option>)}</select>
                <Button size="sm" variant="ghost" aria-label={`Remove road ${e.a} to ${e.b}`} onClick={() => edit((s) => { s.map.edges = s.map.edges.filter((x) => x !== s.map.edges.find((y) => y.a === e.a && y.b === e.b)); s.map.barriers = s.map.barriers.filter((x) => !((x.a === e.a && x.b === e.b) || (x.a === e.b && x.b === e.a))); })}>Remove</Button></span></div>);
        })}</section>
        <section className="card stack-sm"><h3>Start and dock</h3>
          <Field label="Start">{(p) => <select {...p} className="select" value={map.start} onChange={(e) => edit((s) => { s.map.start = e.target.value; })}>{map.nodes.map((n) => <option key={n.id}>{n.id}</option>)}</select>}</Field>
          <Field label="Dock">{(p) => <select {...p} className="select" value={map.dock} onChange={(e) => edit((s) => { s.map.dock = e.target.value; })}>{map.nodes.map((n) => <option key={n.id}>{n.id}</option>)}</select>}</Field>
          <Button size="sm" onClick={() => edit((s) => { s.map = { ...(JSON.parse(JSON.stringify(MAPS[Math.floor(Math.random() * MAPS.length)])) as GetawayMap), id: slug(s.meta.title), name: s.meta.title || 'My map' }; })}>Start from an example map</Button></section>
      </div>
    </div>
  );
}

function TestStep({ spec, errors, dirty, save, ver, gameId, versionId, reload }: { spec: GameSpec; errors: string[]; dirty: boolean; save: () => Promise<{ gameId: string; versionId: string } | null>; ver: any; gameId?: string; versionId?: string; reload: () => void }) {
  const nav = useNavigate(); const { run, busy } = useAction(); const toast = useToast(); const [err, setErr] = useState('');
  const reviews = ver?.reviews ?? [];
  return (
    <div className="stack" style={{ maxWidth: 720 }}>
      <h2>Test and submit</h2>
      {errors.length > 0 ? <Notice tone="warning">Fix the {errors.length} validation {errors.length === 1 ? 'problem' : 'problems'} first.</Notice> : <Notice tone="success">Your game passes all checks and has a winning route.</Notice>}
      <section className="card stack-sm"><h3>1. Play a test round</h3><p className="small text2">Create a private test room, invite a friend by username and play the real game. At least one completed test round is needed before you can submit. Test rounds never count in public stats.</p>
        <div><Button variant="primary" loading={busy} disabled={errors.length > 0} onClick={async () => { const ids = dirty || !versionId ? await save() : { gameId: gameId!, versionId: versionId! }; if (!ids) return; const r = await run(() => post(`/creator/versions/${ids.versionId}/test`)); if (r) nav(`/play/${r.room.code}`); }}>Save and start a test room</Button></div></section>
      <section className="card stack-sm"><h3>2. Submit for review</h3><p className="small text2">Our team will review the rules, text and gameplay. You can follow progress here and in My games. Any later change to a published game is reviewed again.</p>
        {err && <Notice tone="error">{err}</Notice>}
        <div className="row"><Button variant="primary" loading={busy} disabled={errors.length > 0 || !versionId || !!dirty || !ver || ver.status === 'SUBMITTED' || ver.status === 'UNDER_REVIEW' || ver.status === 'APPROVED' || ver.status === 'PUBLISHED'} onClick={async () => {
          setErr(''); try { await post(`/creator/versions/${versionId}/transition`, { to: 'SUBMITTED' }); toast('Submitted for review'); reload(); nav('/creator/games'); } catch (e) { setErr(e instanceof ApiErr ? e.message : 'Could not submit.'); }
        }}>Submit for review</Button>{dirty && <span className="small muted">Save your changes first.</span>}{ver && ver.status === 'DRAFT' && !dirty && <span className="small muted">Start a test room and finish a round to unlock submission.</span>}</div></section>
      {reviews.length > 0 && <section className="card stack-sm"><h3>Review feedback</h3>{reviews.map((r: any, i: number) => <div key={i}><b>{String(r.decision).replace('_', ' ').toLowerCase()}</b> <span className="muted">· {new Date(r.created_at).toLocaleDateString()}</span><div className="text2">{r.reason || 'No comment.'}</div></div>)}</section>}
      <Async state={{ data: {}, error: null, loading: false, reload }}>{() => null}</Async>
      <p className="tiny muted">{spec.map.nodes.length} {spec.map.nodes.length === 1 ? 'intersection' : 'intersections'}, {spec.map.edges.length} {spec.map.edges.length === 1 ? 'road' : 'roads'}, {spec.map.barriers.length} {spec.map.barriers.length === 1 ? 'barrier' : 'barriers'}</p>
    </div>
  );
}
