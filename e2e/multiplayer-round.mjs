import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
import { countWinningPlans } from '../packages/game-runtime/src/index.ts';
const BASE = process.env.BASE_URL ?? 'http://localhost:8787';
const OUT = process.env.OUT_DIR ?? new URL('./out/', import.meta.url).pathname;
import { mkdirSync } from 'node:fs'; mkdirSync(OUT, { recursive: true }); const issues = [];
const browser = await pw.launch({ executablePath: await chromium.executablePath(), args: chromium.args.filter((a) => a !== '--single-process').concat(['--disable-dev-shm-usage']), headless: true });
const mk = async (w, h, name, mobile = false) => {
  const c = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: 'dark', isMobile: mobile, hasTouch: mobile });
  const p = await c.newPage(); p.frames = [];
  p.on('pageerror', (e) => issues.push(`[${name}] pageerror: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/fonts\.|ERR_|Failed to load resource/.test(m.text())) issues.push(`[${name}] console: ${m.text().slice(0, 140)}`); });
  p.on('websocket', (ws) => ws.on('framereceived', (f) => { try { p.frames.push(JSON.parse(f.payload)); } catch {} }));
  return { c, p };
};
async function register(p, tag) {
  await p.goto(BASE + '/auth', { waitUntil: 'networkidle' });
  await p.getByRole('tab', { name: 'Create account' }).click();
  const id = `${tag}${Date.now() % 1e6}`;
  await p.getByLabel('Email').fill(`${id}@test.dev`); await p.getByLabel('Username').fill(id); await p.getByLabel('Password').fill('correct-horse-battery');
  await p.getByRole('checkbox').check(); await p.getByRole('button', { name: 'Create account' }).last().click(); await p.waitForURL(BASE + '/');
}
const A = await mk(1280, 860, 'host'); const B = await mk(390, 844, 'guest-mobile', true);
await register(A.p, 'host'); await register(B.p, 'guest');
await A.p.goto(BASE + '/g/getaway-plan', { waitUntil: 'networkidle' }); await A.p.waitForTimeout(1000);
await A.p.screenshot({ path: `${OUT}20-game-detail.png` });
await A.p.getByRole('button', { name: /Play with a friend/ }).first().click();
await A.p.getByRole('button', { name: 'Create a private room' }).click();
await A.p.waitForURL(/\/play\/[A-Z0-9]{6}/); const code = A.p.url().split('/').pop();
await A.p.waitForTimeout(1200); await A.p.screenshot({ path: `${OUT}21-lobby-host-waiting.png` });
await B.p.goto(`${BASE}/join/${code}`, { waitUntil: 'networkidle' }); await B.p.waitForTimeout(800); await B.p.screenshot({ path: `${OUT}22-invite-mobile.png` });
await B.p.getByRole('button', { name: /^Join / }).click(); await B.p.waitForURL(/\/play\//);
await B.p.getByRole('button', { name: "I'm ready" }).click(); await B.p.waitForTimeout(900);
await B.p.screenshot({ path: `${OUT}23-lobby-guest-mobile.png` });
await A.p.getByRole('button', { name: 'Start game' }).waitFor({ state: 'visible' });
await A.p.waitForFunction(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent === 'Start game'); return b && !b.disabled; }, null, { timeout: 15000 });
await A.p.screenshot({ path: `${OUT}24-lobby-ready.png` });
await A.p.getByRole('button', { name: 'Start game' }).click();
await Promise.all([A.p.getByText(/Turn 1 of/).waitFor(), B.p.getByText(/Turn 1 of/).waitFor()]); await A.p.waitForTimeout(800);
const isDriver = async (p) => (await p.getByText('You are the Driver').count()) > 0;
const [drv, nav] = (await isDriver(A.p)) ? [A, B] : [B, A];
issues.push(`info: host is ${drv === A ? 'driver' : 'navigator'}`);
await A.p.screenshot({ path: `${OUT}25-play-host.png` }); await B.p.screenshot({ path: `${OUT}26-play-guest-mobile.png` });
const view = [...nav.p.frames].reverse().find((m) => m.t === 'game' && m.view.map)?.view;
if (!view) throw new Error('navigator never received a map');
const dirs = { N: 'North', E: 'East', S: 'South', W: 'West' };
// the driver must NOT have been sent the map or barriers
const leaked = drv.p.frames.some((m) => m.t === 'game' && m.view.phase === 'IN_PROGRESS' && (m.view.map || m.view.carNode));
if (leaked) issues.push('SECURITY: driver received hidden information over the socket');
const plan = countWinningPlans(view.map, view.totalTurns)[0];
for (let i = 0; i < plan.length; i++) {
  await nav.p.getByRole('button', { name: `Call ${dirs[plan[i]]}` }).click(); await nav.p.waitForTimeout(350);
  if (i === 0) await drv.p.screenshot({ path: `${OUT}27-driver-hears-call.png` });
  await drv.p.getByRole('button', { name: `Drive ${dirs[plan[i]]}` }).click(); await drv.p.waitForTimeout(700);
}
await Promise.all([A.p.getByText('You made it to the boat!').waitFor({ timeout: 10000 }), B.p.getByText('You made it to the boat!').waitFor({ timeout: 10000 })]);
await A.p.waitForTimeout(600); await A.p.screenshot({ path: `${OUT}28-result-host.png`, fullPage: true }); await B.p.screenshot({ path: `${OUT}29-result-mobile.png` });
const ov = await B.p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); if (ov > 0) issues.push(`[guest-mobile] horizontal overflow ${ov}px`);
await A.p.getByRole('button', { name: 'Play again' }).click(); await A.p.waitForTimeout(900);
const back = await A.p.getByRole('heading', { name: 'Players', exact: false }).count(); if (!back) issues.push('rematch did not return to the lobby');
console.log(issues.join('\n') || 'multiplayer flow OK'); await browser.close();
