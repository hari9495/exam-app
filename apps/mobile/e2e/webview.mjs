// The app's WebView content is not in the Android accessibility tree that uiautomator reads (only the page title
// shows), so the flows read and drive the page over the WebView's DevTools socket with Playwright (connectOverCDP).
// That socket exists in debug builds only, which is what the emulator runs; release has it off.
import { chromium } from 'playwright-core';

export function webviewOf(adb, pkg, port = 9333) {
  let cur = null;
  const page = async () => {
    const pid = adb('shell', 'pidof', pkg).trim();
    if (!pid) throw new Error('app not running');
    if (cur?.pid === pid && cur.browser.isConnected()) return cur.page;
    const sock = new RegExp(`webview_devtools_remote_${pid}\\b`).exec(adb('shell', 'cat', '/proc/net/unix'))?.[0];
    if (!sock) throw new Error('no WebView DevTools socket yet');
    adb('forward', `tcp:${port}`, `localabstract:${sock}`);
    const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
    const p = browser.contexts()[0]?.pages()[0];
    if (!p) throw new Error('no page in the WebView');
    cur = { pid, browser, page: p };
    return p;
  };
  const text = async () => {
    try { return await (await page()).locator('body').innerText({ timeout: 3000 }); } catch { return ''; }
  };
  return { page, text };
}
