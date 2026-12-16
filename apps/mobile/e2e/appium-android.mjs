// Answer 3350/3351: Appium (uiautomator2) checks of the built app on an Android emulator, phone or tablet profile.
// Plain W3C WebDriver over fetch, so no client package. Usage:
//   APPIUM_URL=http://127.0.0.1:4725 APK=<path> DEVICE=yx-phone ADB=<adb path> node apps/mobile/e2e/appium-android.mjs
// These flows run with the network off (origin unreachable): offline page, launch, rotation and platform hardening.
// Sign-in, linking and signed punches against the dev origin are in appium-android-online.mjs.
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { webviewOf } from './webview.mjs';

const { APPIUM_URL = 'http://127.0.0.1:4725', APK, DEVICE = 'emulator', ADB = 'adb' } = process.env;
const PKG = 'com.yukthix.app';
const adb = (...a) => execFileSync(ADB, a, { encoding: 'utf8' });
const wv = webviewOf(adb, PKG);
const results = [];
const step = async (name, fn) => {
  const t0 = Date.now();
  try { const note = await fn(); results.push({ device: DEVICE, name, ok: true, ms: Date.now() - t0, note }); }
  catch (e) { await dumpScreen(name); results.push({ device: DEVICE, name, ok: false, ms: Date.now() - t0, note: String(e.message).slice(0, 300) }); }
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
const waitFor = async (fn, ms = 20000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 500))) if (await fn()) return true;
  return false;
};

const s = await wd('POST', '/session', { capabilities: { alwaysMatch: {
  platformName: 'Android', 'appium:automationName': 'UiAutomator2', 'appium:app': APK, 'appium:appPackage': PKG,
  'appium:appActivity': '.MainActivity', 'appium:noReset': false, 'appium:newCommandTimeout': 120, 'appium:autoLaunch': false,
} } });
const sid = s.sessionId;
S = `/session/${sid}`;
const source = () => wd('GET', `${S}/source`);
const network = (on) => {
  adb('shell', 'cmd', 'connectivity', 'airplane-mode', on ? 'disable' : 'enable');
  for (const svc of ['wifi', 'data']) adb('shell', 'svc', svc, on ? 'enable' : 'disable');
};
network(false);

await step('cold start under 2.5 s', async () => {
  // The first launch after install also compiles the app and starts WebView for the first time; time the next one.
  adb('shell', 'am', 'start', '-W', '-n', `${PKG}/.MainActivity`);
  await new Promise((r) => setTimeout(r, 5000));
  adb('shell', 'am', 'force-stop', PKG);
  const out = adb('shell', 'am', 'start', '-W', '-n', `${PKG}/.MainActivity`);
  const total = Number(/TotalTime: (\d+)/.exec(out)?.[1]);
  assert.ok(total > 0 && total < 2500, `TotalTime ${total} ms`);
  return `TotalTime ${total} ms`;
});

await step('our origin unreachable: the offline page shows, nothing else loads', async () => {
  assert.ok(await waitFor(async () => (await wv.text()).includes('You are offline')), 'offline page text not seen');
});

await step('rotation keeps the same app process and page', async () => {
  const pid = adb('shell', 'pidof', PKG).trim();
  await wd('POST', `${S}/orientation`, { orientation: 'LANDSCAPE' });
  assert.ok(await waitFor(async () => (await wv.text()).includes('You are offline')), 'page lost after rotation');
  await wd('POST', `${S}/orientation`, { orientation: 'PORTRAIT' });
  assert.equal(adb('shell', 'pidof', PKG).trim(), pid, 'process restarted on rotation');
  return `pid ${pid} kept`;
});

await step('negative: app data cannot be backed up', async () => {
  const flags = /pkgFlags=\[([^\]]*)\]/.exec(adb('shell', 'dumpsys', 'package', PKG))?.[1] ?? '';
  assert.ok(!flags.includes('ALLOW_BACKUP'), `flags: ${flags}`);
  return flags.trim();
});

await step('negative: a web link to another site does not open the app', async () => {
  const out = adb('shell', 'cmd', 'package', 'query-activities', '-a', 'android.intent.action.VIEW', '-d', 'https://evil.example/yx');
  assert.ok(!out.includes(PKG), 'our app claims foreign links');
});

await step('negative: WebView debugging is off', async () => {
  // Android WebView opens its debug socket for any debuggable app, whatever the app sets; only a release build can show this.
  if (/DEBUGGABLE/.test(adb('shell', 'dumpsys', 'package', PKG))) return 'debug build: checked on the release APK (check-release-network) instead';
  const ctx = await wd('GET', `${S}/contexts`);
  assert.deepEqual(ctx.filter((c) => c.startsWith('WEBVIEW')), [], `contexts: ${ctx}`);
  return ctx.join(',');
});

await step('app survives being killed and reopened', async () => {
  adb('shell', 'am', 'kill', PKG); adb('shell', 'am', 'force-stop', PKG);
  adb('shell', 'am', 'start', '-W', '-n', `${PKG}/.MainActivity`);
  assert.ok(await waitFor(async () => (await wv.text()).includes('You are offline')), 'did not come back');
});

await step('no crash in the log', async () => {
  const log = adb('logcat', '-d', '-b', 'crash');
  assert.ok(!log.includes(PKG), log.slice(0, 300));
});

network(true);
await wd('DELETE', S).catch(() => {});
for (const r of results) console.log(JSON.stringify(r));
const failed = results.filter((r) => !r.ok).length;
console.log(`appium ${DEVICE}: ${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
