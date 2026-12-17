import { useState } from 'react';
import { PLANS, DIFFICULTY, TEMPLATES } from '@dopamine/core';
import { Icon } from '../icons';
import { get, post, useAsync } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Spot } from '../motion';
import { Async, Badge, Button, ConfirmDialog, LinkButton, Notice, usePageTitle, useAction } from '../ui';

export const priceLabel = (c: number | null | undefined) => (c == null ? 'Price to be announced' : `${new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EUR' }).format(c / 100)} per month`);
const f = PLANS.FREE, p = PLANS.PREMIUM;
const nFree = TEMPLATES.filter((t) => t.tier === 'FREE').length, nPrem = TEMPLATES.filter((t) => t.tier === 'PREMIUM').length;
const hardest = (pl: typeof f) => DIFFICULTY[pl.difficulties.at(-1)!].label;

type Billing = { mode: 'test' | 'disabled'; priceCents: number | null };
/** Free vs Premium for creators. Players always play for free. */
export function PricingPlans({ billing, plan, role, onChanged }: { billing: Billing; plan: 'FREE' | 'PREMIUM' | null; role: 'guest' | 'player' | 'creator'; onChanged?: () => void }) {
  const { run, busy } = useAction(); const [cancel, setCancel] = useState(false); const { me } = useAuth();
  const sub = useAsync(() => (role === 'creator' ? get('/creator/subscription') : Promise.resolve(null)), [role, plan]);
  const rows = (pl: typeof f, on: boolean[]) => [
    [`${pl.generationsPerMonth} prompt generations each month`, true], [`${pl.activeGames} active games`, true],
    [`Up to ${hardest(pl)} difficulty`, true], [`Up to ${pl.maxTurns} turns and ${pl.maxNodes} intersections per map`, true],
    [`${pl.premiumTemplates ? `All ${nFree + nPrem}` : nFree} prompt templates`, true],
    ['Test rooms, review, publishing and analytics', true], ['Same discovery, review order and creator fund as every creator', true],
  ].map(([t], i) => [t as string, on[i] ?? true] as const);
  return (
    <div className="stack">
      <div className="plans">
        <Spot className="plan"><div className="stack-sm"><h3>Free</h3><div className="price">€0</div><p className="text2">Everything you need to make and publish your first games.</p></div>
          <ul>{rows(f, []).map(([t]) => <li key={t}><Icon name="check" size={18} /><span>{t}</span></li>)}<li className="off"><Icon name="x" size={18} /><span>Hard and Expert difficulty, Premium prompt templates</span></li></ul>
          <div>{role === 'guest' ? <LinkButton to="/auth?next=/create" block>Sign in to start</LinkButton> : role === 'player' ? <LinkButton to="/creator/apply" block variant="primary">Apply as a creator</LinkButton> : plan === 'FREE' ? <Badge tone="brand">Your current plan</Badge> : <span className="small muted">Included with every creator account</span>}</div></Spot>
        <Spot className="plan featured"><div className="stack-sm"><div className="row between"><h3>Premium</h3><Badge tone="brand">More room to create</Badge></div><div className="price">{billing.priceCents == null ? <span style={{ fontSize: '1.5rem' }}>{priceLabel(null)}</span> : priceLabel(billing.priceCents)}</div><p className="text2">More generations, harder games and the full prompt library.</p></div>
          <ul>{rows(p, []).map(([t]) => <li key={t}><Icon name="check" size={18} /><span>{t}</span></li>)}</ul>
          <div className="stack-sm">
            {role === 'creator' && plan === 'PREMIUM' ? (
              <><Badge tone="success">Your current plan</Badge>{sub.data?.subscription?.currentPeriodEnd && <p className="small muted">{sub.data.subscription.canceledAt ? 'Premium ends on' : 'Current period ends on'} {new Date(sub.data.subscription.currentPeriodEnd).toLocaleDateString()}</p>}
                {!sub.data?.subscription?.canceledAt && <Button variant="ghost" onClick={() => setCancel(true)}>Cancel Premium</Button>}</>
            ) : role === 'creator' ? (
              billing.mode === 'test' ? <Button variant="primary" size="lg" block loading={busy} onClick={async () => { const r = await run(() => post('/creator/subscription/upgrade'), 'Premium is on. Test mode: no payment was taken.'); if (r) onChanged?.(); }}>Switch to Premium (test mode)</Button>
                : <><Button variant="primary" size="lg" block disabled>Premium opens soon</Button><p className="small muted">Billing is not connected yet, so nothing can be purchased today.</p></>
            ) : role === 'guest' ? <LinkButton to="/auth?next=/create" block variant="primary">Sign in to start</LinkButton> : <LinkButton to="/creator/apply" block variant="primary">Apply as a creator first</LinkButton>}
          </div></Spot>
      </div>
      {billing.mode === 'test' && <Notice tone="warning"><b>Test mode.</b> Switching to Premium does not take any payment. It exists so the plan limits can be tried end to end.</Notice>}
      <p className="text2" style={{ maxWidth: '70ch' }}>Players always play for free. Plans only change the creator tools above. They never change how games are ranked, which games are reviewed first, or how the creator fund is shared.</p>
      {cancel && <ConfirmDialog title="Cancel Premium?" body="You keep Premium until the end of the current period. After that your account returns to Free, and games larger than the Free limits can no longer be edited or submitted." confirmLabel="Cancel Premium" danger onConfirm={async () => { await post('/creator/subscription/cancel'); onChanged?.(); sub.reload(); }} onClose={() => setCancel(false)} />}
      <span hidden>{me?.id}</span>
    </div>
  );
}

export default function Plans() {
  usePageTitle('Plans'); const s = useAsync(() => get('/creator/subscription'), []);
  return (
    <div className="pricing-page">
      <section className="pricing-hero">
        <div className="pricing-hero-copy">
          <span className="eyebrow"><Icon name="wand" size={15} /> Creator plans</span>
          <h1>Make more room for your <em>best ideas.</em></h1>
          <p className="lead">Start with the tools you need to ship your first game. Upgrade when your worlds get bigger, stranger, and harder to solve.</p>
          <div className="pricing-hero-actions"><a className="cta-lg" href="#compare">Compare plans <span aria-hidden>↓</span></a><span className="pricing-note"><Icon name="check" size={16} /> Players always play free</span></div>
        </div>
        <div className="pricing-orbit" aria-label="Creator plan highlights">
          <div className="orbit-ring orbit-ring-a" /><div className="orbit-ring orbit-ring-b" />
          <div className="orbit-core"><Icon name="wand" size={30} /><b>Build<br />the unexpected</b></div>
          <span className="orbit-chip orbit-chip-a"><b>100</b><small>monthly generations</small></span><span className="orbit-chip orbit-chip-b"><b>25</b><small>active games</small></span><span className="orbit-chip orbit-chip-c"><b>Expert</b><small>difficulty unlocked</small></span>
        </div>
      </section>

      <div className="pricing-principles" aria-label="Pricing principles">
        <div><Icon name="gamepad" size={20} /><span><b>Free to play</b><small>Plans only affect creator tools.</small></span></div><div><Icon name="shareNodes" size={20} /><span><b>Same discovery</b><small>No paid boost in rankings or review.</small></span></div><div><Icon name="trophy" size={20} /><span><b>Same creator fund</b><small>Every creator plays by the same rules.</small></span></div>
      </div>

      <section id="compare" className="pricing-compare stack-lg">
        <div className="pricing-section-head"><div><span className="landing-kicker">CHOOSE YOUR CREATOR MODE</span><h2>Simple plans. More possibility.</h2></div><p className="text2">No hidden tiers. No player paywalls. Just more space to make.</p></div>
        <Async state={s}>{(d) => <><div className="pricing-account card"><span className="pricing-account-icon"><Icon name="user" size={19} /></span><span><b>You are on {d.plan === 'PREMIUM' ? 'Premium' : 'Free'}</b><small>{d.usage.generationsLeft} generations and {d.usage.activeGamesLimit - d.usage.activeGames} game slots left this month</small></span><a href="#compare">View limits ↓</a></div><PricingPlans billing={d.billing} plan={d.plan} role="creator" onChanged={s.reload} /></>}</Async>
      </section>

      <section className="pricing-details"><div className="pricing-detail-card"><span className="pricing-detail-number">01</span><h3>Start small, publish early</h3><p className="text2">Free includes five prompt generations every month, two active games, and everything needed to test, review, publish, and learn.</p></div><div className="pricing-detail-card accent"><span className="pricing-detail-number">02</span><h3>Go deeper when you are ready</h3><p className="text2">Premium unlocks the full template library, 100 generations, bigger maps, and Hard + Expert difficulty for ambitious ideas.</p></div><div className="pricing-detail-card"><span className="pricing-detail-number">03</span><h3>Your audience never pays</h3><p className="text2">Players always play free. Your plan changes your canvas, not who gets to discover or enjoy your work.</p></div></section>

      <section className="pricing-faq card"><div><span className="landing-kicker">GOOD TO KNOW</span><h2>Built for experiments, not lock-in.</h2></div><div className="pricing-faq-list"><p><b>Can I start for free?</b><span>Yes. Free is a real plan, not a trial. Keep publishing with it for as long as you like.</span></p><p><b>Will Premium change my reach?</b><span>No. Ranking, review order, discovery, and creator-fund rules stay the same for every creator.</span></p></div></section>
    </div>
  );
}

/** Public pricing page used by the marketing navigation. It is intentionally separate from the creator dashboard plans route. */
export function PublicPricing() {
  usePageTitle('Pricing');
  return (
    <div className="pricing-page public-pricing">
      <section className="pricing-hero">
        <div className="pricing-hero-copy"><span className="eyebrow"><Icon name="wand" size={15} /> Pricing for creators</span><h1>More room to make your <em>next move.</em></h1><p className="lead">Dopamine is free to play. Creator plans only unlock more space, more experiments, and more ways to make a game your friends will remember.</p><div className="pricing-hero-actions"><a className="cta-lg" href="#compare">See the plans <span aria-hidden>↓</span></a><span className="pricing-note"><Icon name="check" size={16} /> No player paywalls</span></div></div>
        <div className="pricing-orbit" aria-label="Creator plan highlights"><div className="orbit-ring orbit-ring-a" /><div className="orbit-ring orbit-ring-b" /><div className="orbit-core"><Icon name="wand" size={30} /><b>Make it<br />a moment</b></div><span className="orbit-chip orbit-chip-a"><b>5</b><small>free generations</small></span><span className="orbit-chip orbit-chip-b"><b>100</b><small>with Premium</small></span><span className="orbit-chip orbit-chip-c"><b>Free</b><small>for every player</small></span></div>
      </section>
      <div className="pricing-principles" aria-label="Pricing principles"><div><Icon name="gamepad" size={20} /><span><b>Players always play free</b><small>Invite anyone into your games.</small></span></div><div><Icon name="wand" size={20} /><span><b>Start with a real Free plan</b><small>Make and publish without a trial clock.</small></span></div><div><Icon name="trophy" size={20} /><span><b>Same chance to be discovered</b><small>Premium never buys reach.</small></span></div></div>
      <section id="compare" className="pricing-compare stack-lg"><div className="pricing-section-head"><div><span className="landing-kicker">CREATOR PLANS</span><h2>Choose how much room you need.</h2></div><p className="text2">Start free. Upgrade when the idea gets bigger.</p></div><PricingPlans billing={{ mode: 'disabled', priceCents: null }} plan={null} role="guest" /></section>
      <section className="pricing-faq card"><div><span className="landing-kicker">THE SHORT VERSION</span><h2>Make more. Never pay to play.</h2></div><div className="pricing-faq-list"><p><b>What do plans change?</b><span>Creator plans change generations, active games, map size, difficulty, and template access.</span></p><p><b>What stays the same?</b><span>Players, discovery, review order, rankings, and the creator fund stay fair for everyone.</span></p></div></section>
    </div>
  );
}
