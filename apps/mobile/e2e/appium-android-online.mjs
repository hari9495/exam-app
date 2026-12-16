// Answer 3347 (a)+(b): the app against the local https dev origin (10.0.2.2:8443, dev CA trusted only in debug).
// Sign in, link this phone (visible step), a signed check-in and its time, airplane mode -> saved on the phone -> sent,
// and a queued check-in that survives the app being killed (offline page shows it, sent when back online).
// The page is driven over the WebView DevTools socket (webview.mjs); Appium installs the app and runs the session.
// Usage: APPIUM_URL=... APK=<debug apk built for https://10.0.2.2:8443> DEVICE=yx-phone ADB=<adb> node appium-android-online.mjs
// The test password is read from the repo's e2e spec at run time, so it is never written here.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { webviewOf } from './webview.mjs';
import { writeFileSync } from 'node:fs';

const { APPIUM_URL = 'http://127.0.0.1:4725', APK, DEVICE = 'emulator', ADB = 'adb' } = process.env;
const PKG = 'com.yukthix.app';
const EMAIL = 'arjun@demo-org.test';
const PASSWORD = /'arjun@demo-org\.test', '([^']+)'/.exec(readFileSync(new URL('../../web/e2e/page-fit.spec.ts', import.meta.url), 'utf8'))?.[1];
const adb = (...a) => execFileSync(ADB, a, { encoding: 'utf8' });
const results = [];
let stop = false;
const step = async (name, fn) => {
  if (stop) return results.push({ device: DEVICE, name, ok: false, ms: 0, note: 'skipped: an earlier step failed' });
  const t0 = Date.now();
  try { const note = await fn(); results.push({ device: DEVICE, name, ok: true, ms: Date.now() - t0, note }); }
  catch (e) { await dumpScreen(name); stop = true; results.push({ device: DEVICE, name, ok: false, ms: Date.now() - t0, note: String(e.message).slice(0, 400) }); }
};
// On a failed step the screen's element tree goes to DUMP_DIR, to see what was on screen.
const dumpScreen = async (name) => { if (process.env.DUMP_DIR && S) await wd('GET', `${S}/source`).then((x) => writeFileSync(`${process.env.DUMP_DIR}/${DEVICE}-${name.replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}.xml`, x)).catch(() => {}); };
let S = '';
const wd = async (method, path, body) => {
  const r = await fetch(APPIUM_URL + path, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw new Error(`${method} ${path}: ${j.value?.message ?? r.status}`);
  return j.value;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const waitFor = async (fn, ms = 30000, every = 300) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(every)) if (await fn()) return true;
  return false;
};

assert.ok(APK && PASSWORD, 'APK and the e2e test password are needed');
const s = await wd('POST', '/session', { capabilities: { alwaysMatch: {
  platformName: 'Android', 'appium:automationName': 'UiAutomator2', 'appium:app': APK, 'appium:appPackage': PKG,
  'appium:appActivity': '.MainActivity', 'appium:noReset': false, 'appium:newCommandTimeout': 300, 'appium:autoLaunch': false,
} } });
S = `/session/${s.sessionId}`;
const wv = webviewOf(adb, PKG);
const page = () => wv.page();
const has = async (t) => (await wv.text()).includes(t);
const network = (on) => {
  adb('shell', 'cmd', 'connectivity', 'airplane-mode', on ? 'disable' : 'enable');
  for (const svc of ['wifi', 'data']) adb('shell', 'svc', svc, on ? 'enable' : 'disable');
};
const open = () => adb('shell', 'am', 'start', '-W', '-n', `${PKG}/.MainActivity`);
const clock = async () => (await page()).getByRole('button', { name: /^Clock (in|out)$/ }).first();
const SENT = /saved check-ins? (was|were) sent/i;

await step('set up: location permission and a fix near the office', async () => {
  for (const p of ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION']) adb('shell', 'pm', 'grant', PKG, `android.permission.${p}`);
  adb('emu', 'geo', 'fix', '77.5946', '12.9716');
  network(true);
});

await step('the app opens our https dev origin (dev CA trusted in debug only) and shows sign-in', async () => {
  open();
  assert.ok(await waitFor(() => has('Work email'), 45000), 'sign-in page not seen');
  return (await page()).url();
});

await step('sign in as the employee', async () => {
  const p = await page();
  await p.getByLabel(/Work email/).fill(EMAIL);
  await p.getByRole('button', { name: 'Continue', exact: true }).click();
  await p.getByLabel(/^Password/).fill(PASSWORD, { timeout: 30000 });
  await p.getByRole('button', { name: 'Sign in', exact: true }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/yx/sign-in'), { timeout: 45000 });
  return new URL(p.url()).pathname;
});

await step('first run: link this phone is a visible step; the key binds and it reads linked', async () => {
  const p = await page();
  let linked = false;
  for (let i = 0; i < 15; i++) {
    await sleep(1500);
    const link = p.getByRole('button', { name: 'Link this phone', exact: true });
    if (await link.isVisible()) {
      await link.click();
      linked = await waitFor(() => has('This phone is linked for check-in'), 30000);
      continue;
    }
    let clicked = false;
    for (const name of ['Remind me later', 'Continue', 'Next', 'Not now', 'Skip for now', 'Done', 'Finish']) {
      const b = p.getByRole('button', { name, exact: true }).first();
      if (await b.isVisible()) { await b.click(); clicked = true; break; }
    }
    if (!clicked) break;
  }
  assert.ok(linked, `the link step did not end linked; page: ${(await wv.text()).slice(0, 200)}`);
  return 'linked';
});

await step('signed check-in online, timed from tap to the server answer (target < 1 s)', async () => {
  const p = await page();
  await p.goto(new URL('/yx/time', p.url()).href);
  const b = await clock();
  await b.waitFor({ timeout: 30000 });
  const name = await b.innerText();
  const answer = p.waitForResponse((r) => r.url().includes('/time/devices/me/punch'), { timeout: 15000 });
  const t0 = Date.now();
  await b.click();
  const r = await answer;
  const ms = Date.now() - t0;
  assert.notEqual(r.status(), 400, `refused: ${await r.text()}`);
  assert.ok(r.status() < 300, `HTTP ${r.status()}: ${(await r.text()).slice(0, 200)}`);
  const body = await r.json();
  assert.ok(ms < 1000, `answer after ${ms} ms`);
  return `${name}: signed, ${ms} ms from tap to answer (signing on the phone + API); accepted=${body.accepted} ${body.message ?? ''}`;
});

await step('airplane mode: the check-in is saved on the phone, then sent when back online', async () => {
  network(false);
  await sleep(4000);
  const b = await clock();
  const name = await b.innerText();
  await b.click();
  assert.ok(await waitFor(() => has('Saved on this phone'), 20000), 'not saved offline');
  network(true);
  assert.ok(await waitFor(async () => SENT.test(await wv.text()), 90000, 250), 'no sent toast');
  return `${name} queued then sent`;
});

await step('killed with a check-in waiting: the offline page lists it; back online it is sent', async () => {
  network(false);
  await sleep(4000);
  const b = await clock();
  await b.click();
  assert.ok(await waitFor(() => has('Saved on this phone'), 20000), 'not saved offline');
  adb('shell', 'am', 'force-stop', PKG);
  open();
  assert.ok(await waitFor(() => has('You are offline'), 45000), 'offline page not seen');
  assert.ok(!(await has('Nothing waiting')), 'the saved check-in is not listed');
  network(true);
  assert.ok(await waitFor(async () => SENT.test(await wv.text()), 120000, 250), 'not sent after reconnect');
});

await step('no crash in the log', async () => {
  const log = adb('logcat', '-d', '-b', 'crash');
  assert.ok(!log.includes(PKG), log.slice(0, 300));
});

network(true);
await wd('DELETE', S).catch(() => {});
for (const r of results) console.log(JSON.stringify(r));
const failed = results.filter((r) => !r.ok).length;
console.log(`appium online ${DEVICE}: ${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
