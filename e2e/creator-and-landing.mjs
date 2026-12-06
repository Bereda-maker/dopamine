import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const BASE = process.env.BASE_URL ?? 'http://localhost:8787';
const OUT = process.env.OUT_DIR ?? new URL('./out/', import.meta.url).pathname; mkdirSync(OUT, { recursive: true });
const browser = await pw.launch({ executablePath: await chromium.executablePath(), args: chromium.args.filter((a) => a !== '--single-process').concat(['--disable-dev-shm-usage', '--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4']), headless: true });
const issues = [];
async function ctx(w, h, name, opts = {}) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, ...opts });
  const p = await c.newPage();
  if (!opts.isMobile) { const cdp = await c.newCDPSession(p); await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'hover', value: 'hover' }, { name: 'any-hover', value: 'hover' }, { name: 'pointer', value: 'fine' }] }); }
  p.on('pageerror', (e) => issues.push(`[${name}] pageerror: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)|ERR_(NAME|INTERNET|CONNECTION)|Failed to load resource/.test(m.text())) issues.push(`[${name}] console: ${m.text().slice(0, 160)}`); });
  p.on('response', (r) => { if (r.status() >= 500) issues.push(`[${name}] HTTP ${r.status()} ${r.url()}`); });
  return { c, p };
}
const shot = (p, f, full = false) => p.screenshot({ path: `${OUT}${f}.png`, fullPage: full });
const noOverflow = async (p, name) => { const o = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); if (o > 0) issues.push(`[${name}] horizontal overflow ${o}px`); };

// ---- visitor: prompt library home (desktop)
{ const { c, p } = await ctx(1280, 800, 'home-d');
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500); await shot(p, '01-home-hero');
  const header = await p.getByRole('group', { name: 'Library' }).innerText(); if (!/Games/.test(header) || !/Prompts/.test(header)) issues.push('header toggle missing');
  // expand the whole library and count: the brief asks for at least 50 options
  while (await p.getByRole('button', { name: /Show more/ }).count()) await p.getByRole('button', { name: /Show more/ }).click();
  const n = await p.locator('article.pcard').count(); if (n < 50) issues.push(`only ${n} prompts visible, expected at least 50`); else console.log(`prompts visible: ${n}`);
  await p.locator('article.pcard').nth(1).scrollIntoViewIfNeeded(); await p.locator('article.pcard').nth(1).hover(); await p.waitForTimeout(900); await shot(p, '02-gallery-hover');
  await p.getByRole('tab', { name: 'Recent' }).click(); await p.getByRole('button', { name: 'Premium', exact: true }).click(); await p.waitForTimeout(400); await shot(p, '03-gallery-premium-recent');
  await p.locator('article.pcard .pcard-media').first().click(); await p.waitForTimeout(700); await shot(p, '04-dialog-locked');
  await p.keyboard.press('Escape');
  await p.getByRole('button', { name: 'Free', exact: true }).click(); await p.locator('article.pcard .pcard-media').first().click(); await p.waitForTimeout(700); await shot(p, '05-dialog-free');
  await p.keyboard.press('Escape');
  await p.locator('#pricing').scrollIntoViewIfNeeded(); await p.waitForTimeout(900); await shot(p, '06-pricing');
  await c.close(); }

// ---- visitor on a phone (menu open) and light theme
{ const { c, p } = await ctx(390, 844, 'home-m', { isMobile: true, hasTouch: true });
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500); await shot(p, '07-home-mobile'); await noOverflow(p, 'home-m');
  await p.getByRole('button', { name: 'Menu' }).click(); await p.waitForTimeout(300); await shot(p, '08-mobile-menu'); await p.keyboard.press('Escape');
  await p.evaluate(() => window.scrollTo(0, 700)); await p.waitForTimeout(600); await shot(p, '09-gallery-mobile'); await c.close(); }
{ const { c, p } = await ctx(1280, 800, 'home-light');
  await p.addInitScript(() => localStorage.setItem('dp_theme', 'LIGHT'));
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500); await shot(p, '10-home-light'); await c.close(); }

// ---- academy
{ const { c, p } = await ctx(1280, 800, 'academy');
  await p.goto(BASE + '/academy', { waitUntil: 'networkidle' }); await shot(p, '11-academy');
  await p.getByRole('link', { name: /Write a prompt that makes a great game/ }).click(); await p.waitForTimeout(500); await shot(p, '12-academy-guide'); await c.close(); }

// ---- creator flow (free plan)
{ const { c, p } = await ctx(1280, 900, 'studio');
  await p.goto(BASE + '/auth', { waitUntil: 'networkidle' });
  await p.getByLabel('Email').fill('sacha@dopamine.local'); await p.getByLabel('Password').fill('Demo-Password-123');
  await p.getByRole('button', { name: 'Sign in', exact: true }).last().click(); await p.waitForURL(BASE + '/'); await p.waitForTimeout(900); await shot(p, '13-home-signed-in');
  await p.goto(BASE + '/creator/studio?template=harbor-rush', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500); await shot(p, '14-studio-from-template');
  const v = await p.getByLabel('Describe your game').inputValue(); if (!/harbour/i.test(v)) issues.push('?template= did not fill the prompt');
  await p.getByRole('button', { name: /Vault Blackout \(Premium\)/ }).first().click().catch(async () => { await p.getByRole('button', { name: 'Show more' }).first().click(); await p.getByRole('button', { name: /Vault Blackout \(Premium\)/ }).first().click(); });
  await p.waitForTimeout(500); await shot(p, '15-studio-premium-dialog'); await p.keyboard.press('Escape');
  await p.getByRole('button', { name: /Generate my game/ }).click();
  await p.getByLabel('Generated game').waitFor({ timeout: 15000 }); await p.waitForTimeout(500); await shot(p, '16-generated');
  await p.getByRole('button', { name: 'Use this game' }).click(); await p.waitForURL(/\/creator\/builder\//, { timeout: 15000 }); await p.waitForTimeout(700);
  await p.getByRole('tab', { name: '4. Map' }).click(); await p.waitForTimeout(600); await shot(p, '17-builder-map');
  await p.goto(BASE + '/creator/plans', { waitUntil: 'networkidle' }); await p.waitForTimeout(700); await shot(p, '18-plans');
  await p.getByRole('button', { name: /Switch to Premium/ }).click(); await p.waitForTimeout(1000);
  await p.goto(BASE + '/creator/studio', { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
  const unlocked = await p.locator('article.pcard.locked').count(); if (unlocked > 0) issues.push(`${unlocked} templates still locked after switching to Premium`);
  await c.close(); }

console.log(issues.length ? 'ISSUES:\n' + issues.join('\n') : 'no console errors, no 5xx, no horizontal overflow');
await browser.close();
