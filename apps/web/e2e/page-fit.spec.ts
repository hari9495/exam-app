import { expect, test } from '@playwright/test';
import { signIn } from './fixtures/sign-in';
import { PAGE_FIT_ROUTES, PAGE_FIT_STILL_TO_FIX } from './fixtures/page-fit';

// Page-fit guard (rule: a page fits 1278 x 635, the 150 % laptop size, with no page scroll bar; when the content
// really needs more, only an inner list, table or FillBody scrolls). Every static /yx page, signed in as each role.
// A page scrolls when the document or the shell's content area is taller than its box (by more than 1 px).
// Shrink-only list: a new scrolling page fails, and so does a listed page that now fits (take it off the list).
const ROLES = [
  ['employee', 'arjun@demo-org.test', 'Passw0rd!2026'],
  ['manager', 'panel@demo-org.test', 'Passw0rd!2026'],
  ['admin', 'admin@demo-org.test', 'DevAdmin123!'],
] as const;

for (const [role, email, password] of ROLES) {
  test(`every page fits 1278 x 635 as ${role}`, async ({ browser }) => {
    test.setTimeout(90 * 60_000);
    const ctx = await browser.newContext({ viewport: { width: 1278, height: 635 } });
    const page = await ctx.newPage();
    await signIn(page, email, password);
    const listed = new Set(PAGE_FIT_STILL_TO_FIX[role]);
    const scrolls: string[] = [];
    const nowFits: string[] = [];
    for (const path of PAGE_FIT_ROUTES) {
      // Each page load refreshes the session, which is capped at 30 a minute outside test mode: at most one page per 2.1 s.
      const paced = page.waitForTimeout(2_100);
      await page.goto(path, { timeout: 30_000 });
      await page.waitForLoadState('networkidle', { timeout: 3_000 }).catch(() => undefined);
      await page.waitForTimeout(300);
      // /yx/me sends a desk to /profile from the client; on a slow runner the phone landing can be measured first.
      if (path === '/yx/me') await page.waitForURL((u) => u.pathname !== '/yx/me', { timeout: 10_000 }).catch(() => undefined);
      const m = await page.evaluate(() => {
        const d = document.scrollingElement!;
        const main = document.querySelector('.yx-shell__content') as HTMLElement | null;
        return { url: location.pathname, over: Math.max(d.scrollHeight - d.clientHeight, main ? main.scrollHeight - main.clientHeight : 0) };
      });
      expect(m.url, `${role} was signed out at ${path}`).not.toMatch(/^\/(yx\/sign-in|login)/);
      // /yx/me lands on the legacy /profile page, a separate item: only /yx pages are measured.
      if (!m.url.startsWith('/yx/')) { await paced; continue; }
      // A page that moves on to another route (/yx/me -> /yx/people/profile) is measured under that route's own entry.
      if (path === '/yx/me' && m.url !== path) { await paced; continue; }
      if (m.over > 1 && !listed.has(path)) scrolls.push(`${path} (${m.over}px over)`);
      if (m.over <= 1 && listed.has(path)) nowFits.push(path);
      await paced;
    }
    await ctx.close();
    expect(scrolls, `${role}: these pages scroll at 1278 x 635; make them fit (FillPage / FillBody)`).toEqual([]);
    expect(nowFits, `${role}: these pages fit now; take them off PAGE_FIT_STILL_TO_FIX`).toEqual([]);
  });
}
