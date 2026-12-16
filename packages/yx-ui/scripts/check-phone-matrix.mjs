// Answer 3347 (founder, 16 Dec 2026): the phone app's screens on every phone, foldable and tablet size, upright and on
// their side, and with text at 200%. Per story and size: nothing scrolls sideways or pokes out of the window, no text is
// cut off, every touch target is at least 44 x 44, and axe finds nothing (axe at one phone and one tablet size).
// Usage (built Storybook served): node scripts/check-phone-matrix.mjs [baseUrl]
// Results append to matrix-results/phone-matrix.jsonl (resumable; not test-results, which Playwright empties); RECHECK=1 re-runs only the failures.
import { chromium } from '@playwright/test';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const BASE = process.argv[2] ?? 'http://localhost:6007';
const OUT = process.env.OUT ?? 'matrix-results/phone-matrix.jsonl';
const WORKERS = Number(process.env.WORKERS ?? 2);
const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');

export const SIZES = [
  ['se1', 320, 568], ['small', 360, 640], ['android', 360, 800], ['android-l', 412, 915],
  ['iphone8', 375, 667], ['iphone', 390, 844], ['promax', 430, 932],
  ['fold', 280, 653], ['unfold', 717, 512],
  ['ipad-mini', 768, 1024], ['ipad-air', 820, 1180], ['ipad-pro', 1024, 1366], ['android-tab', 800, 1280],
];
// Each size upright and on its side; text at 200% on the phones upright.
const VIEWS = SIZES.flatMap(([name, w, h]) => [
  { size: name, width: w, height: h, turn: 'portrait', scale: 1 },
  { size: name, width: h, height: w, turn: 'landscape', scale: 1 },
  ...(w < 600 && h > w ? [{ size: name, width: w, height: h, turn: 'portrait', scale: 2 }] : []),
]);
const AXE_AT = new Set(['iphone|portrait|1', 'ipad-air|portrait|1']);
const PICK = (t) => t.startsWith('Screens/Mobile') || t === 'Screens/Time/TIM-12 · Mobile check-in sheet';

mkdirSync('matrix-results', { recursive: true });
if (process.env.RECHECK && existsSync(OUT)) {
  const keep = readFileSync(OUT, 'utf8').split('\n').filter(Boolean).filter((l) => !JSON.parse(l).issues.length);
  writeFileSync(OUT, keep.map((l) => l + '\n').join(''));
}
const key = (id, v) => `${id}|${v.size}|${v.turn}|${v.scale}`;
const done = new Set(existsSync(OUT) ? readFileSync(OUT, 'utf8').split('\n').filter(Boolean).map((l) => { const r = JSON.parse(l); return key(r.id, r); }) : []);
const index = await (await fetch(`${BASE}/index.json`)).json();
const stories = Object.values(index.entries).filter((e) => e.type === 'story' && PICK(e.title));
const jobs = stories.flatMap((s) => VIEWS.map((v) => ({ s, v }))).filter(({ s, v }) => !done.has(key(s.id, v)));
console.log(`${stories.length} stories x ${VIEWS.length} views · ${jobs.length} to check`);

// Runs in the page.
function measure() {
  const W = document.documentElement.clientWidth;
  const out = [];
  const docX = document.documentElement.scrollWidth - W;
  if (docX > 1) out.push(`page scrolls sideways by ${docX}px`);
  const visible = (el) => { const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !el.closest('[aria-hidden="true"], .yx-visually-hidden, .yx-shell__skip'); };
  const clips = (el) => { const o = getComputedStyle(el).overflowX; return o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'clip'; };
  const name = (el) => (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 40);
  let poke = 0;
  for (const el of document.body.querySelectorAll('*')) {
    if (poke >= 3) break;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || (r.right <= W + 1 && r.left >= -1) || !visible(el) || getComputedStyle(el).position === 'fixed') continue;
    let a = el.parentElement, inside = false;
    while (a && a !== document.body) { if (clips(a)) { inside = true; break; } a = a.parentElement; }
    if (!inside) { out.push(`pokes out: ${el.tagName.toLowerCase()} "${name(el)}" (${Math.round(r.left)}→${Math.round(r.right)} of ${W})`); poke++; }
  }
  // Text cut off: a box that hides overflow and has more text than room (an ellipsis on purpose is allowed).
  let cut = 0;
  for (const el of document.body.querySelectorAll('*')) {
    if (cut >= 3) break;
    const cs = getComputedStyle(el);
    if (!(cs.overflow === 'hidden' || cs.overflowX === 'hidden' || cs.overflowY === 'hidden' || cs.overflow === 'clip') || cs.textOverflow === 'ellipsis' || cs.webkitLineClamp !== 'none') continue;
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    if (!visible(el)) continue;
    if (el.scrollWidth - el.clientWidth > 1 || el.scrollHeight - el.clientHeight > 1) { out.push(`text cut off: "${name(el)}"`); cut++; }
  }
  // Touch targets: at least 44 x 44 (a check box or radio counts with its label; links inside running text are exempt).
  const small = [];
  for (const el of document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=switch], [role=checkbox], [role=radio], [role=menuitem], [role=option]')) {
    if (!visible(el) || el.closest('p, li > span, .yx-inline-alert__body') && el.tagName === 'A') continue;
    const target = (el.type === 'checkbox' || el.type === 'radio' || el.getAttribute('role') === 'checkbox' || el.getAttribute('role') === 'radio') ? (el.closest('label') ?? el.parentElement) : el;
    const box = target.getBoundingClientRect();
    // A control may widen its hit area with an absolutely placed ::after (the switch does); count that area.
    const a = getComputedStyle(el, '::after'), grow = (k) => Math.max(0, -parseFloat(a[k]) || 0);
    const hit = a.content !== 'none' && a.position === 'absolute' && target === el;
    const r = hit ? { width: box.width + grow('left') + grow('right'), height: box.height + grow('top') + grow('bottom') } : box;
    if (r.width < 44 - 0.5 || r.height < 44 - 0.5) small.push(`${name(el)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  if (small.length) out.push(`targets under 44px (${small.length}): ${small.slice(0, 4).join('; ')}`);
  return out;
}

const browser = await chromium.launch({ channel: process.env.CI ? undefined : 'chrome' });
let n = 0, bad = 0;
async function worker() {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    const { s, v } = job;
    const ctx = await browser.newContext({ viewport: { width: v.width, height: v.height }, hasTouch: true, isMobile: v.width < 1024, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    const issues = [];
    try {
      await page.goto(`${BASE}/iframe.html?id=${s.id}&viewMode=story`, { waitUntil: 'load' });
      await page.waitForSelector('#storybook-root > *', { state: 'attached', timeout: 30_000 });
      if (v.scale !== 1) await page.addStyleTag({ content: `:root { --yx-text-scale: ${v.scale} !important; }` });
      await page.waitForTimeout(400);
      issues.push(...(await page.evaluate(measure)));
      if (AXE_AT.has(`${v.size}|${v.turn}|${v.scale}`)) {
        await page.addScriptTag({ path: axePath });
        const r = await page.evaluate(() => window.axe.run(document.body, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] }));
        for (const x of r.violations) issues.push(`axe ${x.id}: ${x.nodes.slice(0, 2).map((m) => m.target.join(' ')).join(' | ')}`);
      }
    } catch (e) {
      issues.push(`error: ${String(e).slice(0, 160)}`);
    }
    await ctx.close();
    appendFileSync(OUT, JSON.stringify({ id: s.id, title: `${s.title} › ${s.name}`, ...v, issues }) + '\n');
    if (issues.length) bad++;
    if (++n % 50 === 0) console.log(`${n} checked, ${bad} with issues`);
  }
}
await Promise.all(Array.from({ length: WORKERS }, worker));
await browser.close();
console.log(`done: ${n} checked, ${bad} with issues`);
