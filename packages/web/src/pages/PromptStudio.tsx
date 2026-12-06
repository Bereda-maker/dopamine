import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { checkPrompt, DIFFICULTY, type Difficulty, type GameSpec } from '@dopamine/core';
import { MapView } from '../art';
import { Icon } from '../icons';
import { ApiErr, get, post, useAsync } from '../lib/api';
import { useReducedMotion } from '../lib/auth';
import { RouteBackdrop } from '../motion';
import { Async, Badge, Button, CardSkeletons, Dialog, Field, LinkButton, Notice, Tooltip, useAction, usePageTitle } from '../ui';
import { PromptGallery, TemplateDialog, type Tpl } from './Prompts';

const SETTINGS = ['A grand museum at night', 'A busy harbour at sunset', 'A crowded night market', 'A city of bridges and rooftops', 'A music festival site', 'A snowy mountain pass', 'A desert of canyon roads', 'A sprawling metro district', 'A rocky coastline'];
const TONES = ['Keep it playful.', 'Make it tense.', 'Make it cosy and friendly.', 'Give it a neon, rainy mood.', 'Give it a mysterious mood.'];
const OBSTACLES = ['Security shutters keep dropping on side streets.', 'Road barriers close on a schedule.', 'The tide cuts roads one by one.', 'Gates close as the clock runs down.', 'Traffic and roadblocks keep changing.'];
const GOALS = ['reach the boat at the dock', 'reach the exit gate', 'reach the station', 'reach the lighthouse dock'];
export const GUIDE = { SETTINGS, TONES, OBSTACLES, GOALS };
export const composePrompt = (c: { setting: string; tone: string; obstacle: string; goal: string }) =>
  `${c.setting}. ${c.tone} Two friends cooperate: one drives and only sees the next intersection, the other navigates with the full map and calls out directions. ${c.obstacle} Together they must ${c.goal} before time runs out.`;

export function UpgradeDialog({ message, onClose }: { message: string; onClose: () => void }) {
  return (
    <Dialog title="This is part of Premium" onClose={onClose}>
      <p className="text2">{message}</p>
      <p className="small muted">Premium adds more generations, Hard and Expert difficulty, larger games and the full prompt library. Players always play for free.</p>
      <div className="row" style={{ justifyContent: 'flex-end' }}><Button variant="ghost" onClick={onClose}>Not now</Button><LinkButton to="/creator/plans" variant="primary">See plans</LinkButton></div>
    </Dialog>
  );
}

interface StudioInfo { plan: 'FREE' | 'PREMIUM'; usage: { generationsLeft: number; generationsLimit: number; generationsUsed: number; activeGames: number; activeGamesLimit: number }; difficulties: { id: Difficulty; label: string; description: string; allowed: boolean }[]; templates: Tpl[] }

/** Guided prompt writing with live validity and quality feedback, quota awareness and generation. */
export function PromptComposer({ studio, prompt, setPrompt, templateId, setTemplateId, onSpec, onUsage, suggestDifficulty }: { studio: StudioInfo; prompt: string; setPrompt: (s: string) => void; templateId?: string; setTemplateId: (s?: string) => void; suggestDifficulty?: Difficulty; onSpec: (s: GameSpec, meta: { provider: string }) => void; onUsage?: () => void }) {
  const [diff, setDiff] = useState<Difficulty>('STANDARD'); const [upsell, setUpsell] = useState(''); const [err, setErr] = useState<{ msg: string; list?: string[] } | null>(null); const [busy, setBusy] = useState(false);
  const [g, setG] = useState({ setting: SETTINGS[0]!, tone: TONES[0]!, obstacle: OBSTACLES[0]!, goal: GOALS[0]! }); const [guided, setGuided] = useState(false);
  useEffect(() => { if (suggestDifficulty && studio.difficulties.find((d) => d.id === suggestDifficulty)?.allowed) setDiff(suggestDifficulty); }, [suggestDifficulty, templateId]); // eslint-disable-line
  const check = useMemo(() => checkPrompt(prompt), [prompt]);
  const out = studio.usage.generationsLeft <= 0;
  const cover = [['setting', 'Place', check.covered.setting], ['teamwork', 'Two players depend on each other', check.covered.teamwork], ['obstacle', 'Something that makes it tricky', check.covered.obstacle], ['goal', 'A clear goal', check.covered.goal]] as const;
  const generate = async () => {
    setBusy(true); setErr(null);
    try { const r = await post('/creator/ai/generate', { prompt, difficulty: diff, templateId }); onSpec(r.spec, { provider: r.provider }); onUsage?.(); }
    catch (e) {
      if (e instanceof ApiErr && e.code === 'PLAN_LIMIT') setUpsell(e.message);
      else setErr({ msg: e instanceof ApiErr ? e.message : 'Generation failed.', list: e instanceof ApiErr && Array.isArray(e.details) ? (e.details as any[]).map((d) => (typeof d === 'string' ? d : d.message)).slice(0, 5) : undefined });
    } finally { setBusy(false); }
  };
  return (
    <div className="panel stack" aria-label="Prompt composer">
      <div className="row between"><h2>Your prompt</h2><span className="small muted num" role="status">{studio.usage.generationsLeft} of {studio.usage.generationsLimit} generations left this month</span></div>
      <Field label="Describe your game" hint={templateId ? 'Started from a template. Make it your own.' : 'The place, how the two players depend on each other, what makes it tricky, and the goal.'}>
        {(p) => <textarea {...p} className="textarea" style={{ minHeight: 150 }} maxLength={1300} value={prompt} onChange={(e) => { setPrompt(e.target.value); if (templateId) setTemplateId(undefined); }} />}
      </Field>
      <div className="row between"><span className={`tiny num ${prompt.length > 1200 ? 'muted' : 'muted'}`}>{prompt.length} / 1200</span><Button size="sm" variant="ghost" aria-expanded={guided} onClick={() => setGuided((x) => !x)}><Icon name="wand" size={16} />{guided ? 'Hide' : 'Help me write it'}</Button></div>
      {guided && (
        <div className="card stack-sm" role="group" aria-label="Guided prompt choices">
          {([['setting', 'Place', SETTINGS], ['tone', 'Mood', TONES], ['obstacle', 'What makes it tricky', OBSTACLES], ['goal', 'Goal', GOALS]] as const).map(([k, label, opts]) => (
            <Field key={k} label={label}>{(p) => <select {...p} className="select" value={g[k]} onChange={(e) => setG({ ...g, [k]: e.target.value })}>{opts.map((o) => <option key={o}>{o}</option>)}</select>}</Field>))}
          <Button size="sm" onClick={() => { setPrompt(composePrompt(g)); setTemplateId(undefined); }}>Write my prompt from these</Button>
        </div>
      )}
      <div className="stack-sm" aria-label="Prompt quality">
        <div className="row between"><b className="small">Brief quality</b><span className="small num" aria-live="polite">{check.ok ? `${check.score} / 100` : 'Needs a fix'}</span></div>
        <div className={`meter ${check.ok && check.score >= 85 ? 'good' : check.ok && check.score < 60 ? 'low' : ''}`} role="meter" aria-label="Brief quality" aria-valuemin={0} aria-valuemax={100} aria-valuenow={check.score}><i style={{ width: `${check.score}%` }} /></div>
        {!check.ok && prompt.trim() !== '' && <ul className="error-list" role="alert">{check.issues.map((i) => <li key={i.code}>{i.message}</li>)}</ul>}
        <ul className="checklist">{cover.map(([k, label, ok]) => <li key={k}><span className={ok ? 'ok' : 'no'}><Icon name={ok ? 'check' : 'plus'} size={16} /></span><span>{label}: <b>{ok ? 'covered' : 'not mentioned yet'}</b></span></li>)}</ul>
      </div>
      <div className="stack-sm"><span className="label" id="dl">Difficulty</span>
        <div className="diffs" role="radiogroup" aria-labelledby="dl">
          {studio.difficulties.map((d) => (
            <button key={d.id} type="button" role="radio" className="diff" aria-checked={diff === d.id} aria-disabled={!d.allowed} onClick={() => { if (!d.allowed) setUpsell(`${d.label} difficulty (${d.description.toLowerCase()}) is part of the Premium plan.`); else setDiff(d.id); }}>
              <span className="row between nowrap"><b>{d.label}</b>{!d.allowed && <Tooltip text="Premium"><Icon name="lock" size={16} label="Premium only" /></Tooltip>}</span><span className="tiny muted">{d.description}</span></button>))}
        </div></div>
      {err && <Notice tone="error"><b>{err.msg}</b>{err.list && err.list.length > 0 && <ul className="error-list">{err.list.map((e) => <li key={e}>{e}</li>)}</ul>}</Notice>}
      {busy ? <div className="building" role="status" aria-live="polite"><div style={{ width: '100%', height: 90, borderRadius: 12, overflow: 'hidden', position: 'relative' }}><RouteBackdrop hue={330} /></div><b>Building your game…</b><span className="small muted">Writing the story, then drawing a map that is guaranteed to be winnable.</span></div>
        : out ? <div className="stack-sm"><Notice tone="warning">You have used all of this month's generations.{studio.plan === 'FREE' ? ' Premium includes far more.' : ''}</Notice>{studio.plan === 'FREE' && <LinkButton to="/creator/plans" variant="primary" size="lg" block>See Premium</LinkButton>}</div>
        : <Button variant="primary" size="lg" block disabled={!check.ok} onClick={generate}><Icon name="wand" size={20} />Generate my game</Button>}
      <p className="tiny muted">Uses one generation when it succeeds. Failed attempts are free. Prizes and money cannot be set by prompts.</p>
      {upsell && <UpgradeDialog message={upsell} onClose={() => setUpsell('')} />}
    </div>
  );
}

const n = (c: number, w: string) => `${c} ${w}${c === 1 ? '' : 's'}`;
export function GeneratedPreview({ spec, provider, onUse, onRetry, busy }: { spec: GameSpec; provider: string; onUse: () => void; onRetry: () => void; busy?: boolean }) {
  const m = spec.meta;
  return (
    <section className="panel stack" aria-label="Generated game" aria-live="polite">
      <div className="row between"><h2>{m.title}</h2><Badge tone="success"><Icon name="check" size={14} />Validated and winnable</Badge></div>
      <p className="text2">{m.tagline}</p><p className="small">{m.description}</p>
      <div className="map-wrap"><MapView map={spec.map} label="Generated map. Only you and your testers see this." /></div>
      <p className="small muted">{spec.rules.turns} turns of {spec.rules.turnSeconds}s · {n(spec.map.nodes.length, 'intersection')} · {n(spec.map.barriers.length, 'barrier')} · exactly one winning route · {provider === 'offline-template' ? 'built with the offline template writer (no AI key configured)' : 'written by AI, map built by the engine'}</p>
      <div className="row"><Button variant="primary" size="lg" loading={busy} onClick={onUse}>Use this game</Button><Button onClick={onRetry}>Change the prompt</Button></div>
    </section>
  );
}

export default function PromptStudio() {
  usePageTitle('Prompt Studio'); const nav = useNavigate(); const reduce = useReducedMotion();
  const s = useAsync(() => get('/creator/studio'), []); const [prompt, setPrompt] = useState(''); const [tid, setTid] = useState<string | undefined>(); const [result, setResult] = useState<{ spec: GameSpec; provider: string } | null>(null);
  const [open, setOpen] = useState<Tpl | null>(null); const [upsell, setUpsell] = useState(''); const [sp, setSp] = useSearchParams(); const [hintDiff, setHintDiff] = useState<Difficulty | undefined>(); const top = useRef<HTMLDivElement>(null); const { run, busy } = useAction(); const [save, setSave] = useState('');
  const applyTemplate = (x: Tpl) => { if (x.locked || !x.prompt) { setUpsell(`“${x.title}” is a Premium prompt template.`); return; } setPrompt(x.prompt); setTid(x.id); setHintDiff(x.difficulty); setResult(null); setOpen(null); top.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); };
  useEffect(() => { const id = sp.get('template'); if (!id || !s.data) return; const x = (s.data.templates as Tpl[]).find((q) => q.id === id); if (x) applyTemplate(x); sp.delete('template'); setSp(sp, { replace: true }); }, [s.data]); // eslint-disable-line
  useEffect(() => { if (result) top.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); }, [result]); // eslint-disable-line
  const useGame = async () => {
    if (!result) return; setSave('');
    try { const r = await post('/creator/games', { spec: result.spec }); nav(`/creator/builder/${r.gameId}/${r.versionId}`); }
    catch (e) { if (e instanceof ApiErr && e.code === 'PLAN_LIMIT') setUpsell(e.message); else setSave(e instanceof ApiErr ? e.message : 'Could not save the draft.'); }
  };
  void run; void busy;
  return (
    <div className="stack-lg">
      <header className="stack-sm"><h1>Prompt Studio</h1><p className="lead">Describe a game, check it, generate it, then playtest it with a friend.</p>
        <div className="row"><Badge>Format: two-player cooperative getaway</Badge><Badge tone={s.data?.plan === 'PREMIUM' ? 'brand' : ''}>{s.data?.plan === 'PREMIUM' ? 'Premium' : 'Free plan'}</Badge></div>
        <p className="small muted">Prompts shape the story, mood, difficulty and map. More game formats are planned.</p></header>
      <Async state={s} skeleton={<CardSkeletons n={3} />}>{(d: StudioInfo) => {
        return (
          <div className="studio">
            <div className="composer" ref={top}>
              {result ? <><GeneratedPreview spec={result.spec} provider={result.provider} onUse={useGame} onRetry={() => setResult(null)} />{save && <Notice tone="error">{save}</Notice>}</>
                : <PromptComposer studio={d} prompt={prompt} setPrompt={setPrompt} templateId={tid} setTemplateId={setTid} onSpec={(spec, m) => setResult({ spec, provider: m.provider })} onUsage={s.reload} suggestDifficulty={hintDiff} />}
              <div className="row small muted"><Link to="/creator/plans">Plans and limits</Link><span>·</span><Link to="/creator/builder">Build by hand instead</Link></div>
            </div>
            <section className="stack" aria-label="Prompt templates">
              <div className="row between"><h2>Start from a template</h2><span className="small muted">{d.templates.filter((t) => !t.locked).length} of {d.templates.length} unlocked</span></div>
              <PromptGallery templates={d.templates} onOpen={setOpen} selectedId={tid} />
            </section>
          </div>);
      }}</Async>
      {open && <TemplateDialog t={open} onClose={() => setOpen(null)} onUse={applyTemplate} />}
      {upsell && <UpgradeDialog message={upsell} onClose={() => setUpsell('')} />}
    </div>
  );
}
