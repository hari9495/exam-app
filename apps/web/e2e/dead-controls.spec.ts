import { expect, test } from '@playwright/test';
import { signIn } from './fixtures/sign-in';
import { PAGE_FIT_ROUTES } from './fixtures/page-fit';
import { DEAD_CONTROLS_STILL_TO_FIX, type DeadControlRole } from './fixtures/dead-controls';

// Dead-control guard (W-007): no control on a page may do nothing when pressed. Every static /yx page, as each role.
// On each page it lists visible, enabled buttons, role=button / menuitem / link controls and href-less links with no
// click handler of their own (a Radix tooltip trigger is judged by the props written on its child), leaving out links,
// submit buttons, labels and popup triggers; presses each (element.click(), so no hover tooltip) and calls it dead when
// nothing happens: no URL change, no request, no new tab and no DOM change outside tooltips.
// Shrink-only list "page | label": a new dead control fails, and so does a listed one that now acts (take it off).
const ROLES: Array<[DeadControlRole, string, string]> = [
  ['employee', 'arjun@demo-org.test', 'Passw0rd!2026'],
  ['manager', 'panel@demo-org.test', 'Passw0rd!2026'],
  ['hr', 'admin@demo-org.test', 'DevAdmin123!'],
  ['payroll', 'payroll@demo-org.test', 'Passw0rd!2026'],
];

type Cand = { selector: string; label: string; tag: string };

for (const [role, email, password] of ROLES) {
  test(`no control does nothing as ${role}`, async ({ browser }) => {
    test.setTimeout(120 * 60_000);
    const ctx = await browser.newContext({ viewport: { width: 1278, height: 635 } });
    const page = await ctx.newPage();
    page.on('dialog', (d) => d.dismiss().catch(() => undefined));
    let requests = 0;
    page.on('request', (r) => { if (!/\/_next\/(static|image)|\.(png|svg|woff2?|css|js)(\?|$)/.test(r.url())) requests++; });
    let popups = 0;
    ctx.on('page', (p) => { popups++; p.close().catch(() => undefined); });
    await signIn(page, email, password);
    const found: string[] = [];
    for (const route of PAGE_FIT_ROUTES) {
      // Each page load refreshes the session, capped at 30 a minute outside test mode: at most one page per 2.1 s.
      const paced = page.waitForTimeout(2_100);
      await page.goto(route, { timeout: 30_000 }).catch(() => undefined);
      await page.waitForLoadState('networkidle', { timeout: 4_000 }).catch(() => undefined);
      await page.waitForTimeout(400);
      const landed = new URL(page.url()).pathname;
      expect(landed, `${role} was signed out at ${route}`).not.toMatch(/^\/(yx\/sign-in|login)/);
      if (!landed.startsWith('/yx/')) { await paced; continue; }
      const cands: Cand[] = await page.evaluate(() => {
        const CLICKY = ['onClick', 'onClickCapture', 'onPointerDown', 'onPointerDownCapture', 'onPointerUp', 'onMouseDown', 'onMouseDownCapture', 'onMouseUp', 'onKeyDown'];
        const props = (el: Element): Record<string, unknown> | null => {
          const k = Object.keys(el).find((x) => x.startsWith('__reactProps$'));
          return k ? ((el as unknown as Record<string, Record<string, unknown>>)[k] ?? null) : null;
        };
        const clicky = (p: Record<string, unknown> | null | undefined) => !!p && CLICKY.some((h) => typeof p[h] === 'function');
        // A Radix Tooltip trigger (IconButton) always carries Radix's own onClick: judge it by the props the kit
        // wrote on the child element instead (the first wrapper fiber whose single child element is a click target).
        const tipTrigger = (el: Element) => /^(closed|delayed-open|instant-open)$/.test(el.getAttribute('data-state') ?? '');
        const authored = (el: Element): boolean => {
          const k = Object.keys(el).find((x) => x.startsWith('__reactFiber$'));
          let f = k ? (el as unknown as Record<string, { return?: unknown; memoizedProps?: Record<string, unknown> }>)[k] : undefined;
          for (let i = 0; f && i < 12; i++) {
            const ch = f.memoizedProps?.children as { props?: Record<string, unknown> } | undefined;
            // the Radix TooltipTrigger (asChild) holds the element exactly as the kit or screen wrote it
            if (f.memoizedProps?.asChild && ch && typeof ch === 'object' && !Array.isArray(ch) && ch.props) return clicky(ch.props);
            f = f.return as typeof f;
          }
          return false;
        };
        const hasHandler = (el: Element) => (tipTrigger(el) ? authored(el) : clicky(props(el)));
        const cssPath = (el: Element): string => {
          const parts: string[] = [];
          let n: Element | null = el;
          while (n && n !== document.body && parts.length < 12) {
            if (n.id && /^[A-Za-z][\w-]*$/.test(n.id)) { parts.unshift(`#${n.id}`); break; }
            const parent: Element | null = n.parentElement;
            const same = parent ? Array.from(parent.children).filter((c) => c.tagName === n!.tagName) : [];
            parts.unshift(same.length > 1 ? `${n.tagName.toLowerCase()}:nth-of-type(${same.indexOf(n) + 1})` : n.tagName.toLowerCase());
            n = parent;
          }
          return parts.join(' > ');
        };
        const els = Array.from(document.querySelectorAll('button, [role="button"], [role="menuitem"], [role="link"], a:not([href]), [class*="link"]:not(a):not(input)'));
        const out: Array<{ selector: string; label: string; tag: string }> = [];
        for (const el of els) {
          const h = el as HTMLElement;
          const r = h.getBoundingClientRect();
          if (r.width < 2 || r.height < 2) continue;
          const cs = getComputedStyle(h);
          if (cs.visibility === 'hidden' || cs.display === 'none' || cs.pointerEvents === 'none') continue;
          if (h.closest('[aria-hidden="true"], [inert]')) continue;
          if ((h as HTMLButtonElement).disabled || h.getAttribute('aria-disabled') === 'true') continue;
          if (h.closest('a[href], label, summary')) continue;
          if (h.hasAttribute('aria-haspopup') || h.hasAttribute('aria-expanded') || h.hasAttribute('aria-controls')) continue;
          if (h.tagName === 'BUTTON' && (h as HTMLButtonElement).form && (h as HTMLButtonElement).type === 'submit') continue;
          if (h.matches('[class*="link"]') && !h.matches('button, [role], a') && cs.cursor !== 'pointer') continue;
          // own handler, or a Radix/asChild handler on the nearest wrapper that exists only for this control
          if (hasHandler(h)) continue;
          if (h.parentElement && h.parentElement.children.length === 1 && hasHandler(h.parentElement)) continue;
          const label = (h.getAttribute('aria-label') || h.innerText || h.getAttribute('title') || '').trim().replace(/\s+/g, ' ').slice(0, 80);
          out.push({ selector: cssPath(h), label, tag: h.tagName.toLowerCase() + (h.getAttribute('role') ? `[role=${h.getAttribute('role')}]` : '') });
        }
        return out;
      });
      for (const c of cands) {
        const before = { url: page.url(), req: requests, pop: popups };
        const res = await page.evaluate(async (sel) => {
          const el = document.querySelector(sel) as HTMLElement | null;
          if (!el) return 'gone';
          let muts = 0;
          const mo = new MutationObserver((list) => {
            for (const m of list) {
              const t = (m.target instanceof Element ? m.target : m.target.parentElement) as Element | null;
              if (t?.closest('[role="tooltip"], [data-radix-tooltip-content], .yx-tooltip')) continue;
              if (m.type === 'attributes' && t === el && (m.attributeName === 'class' || m.attributeName === 'style')) continue;
              muts++;
            }
          });
          mo.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
          el.click();
          await new Promise((r) => setTimeout(r, 450));
          mo.disconnect();
          return muts > 0 ? 'changed' : 'none';
        }, c.selector).catch(() => 'nav');
        const live = res !== 'none' || page.url() !== before.url || requests !== before.req || popups !== before.pop;
        if (res === 'gone') continue;
        if (!live) { found.push(`${route} | ${c.label}`); continue; }
        if (page.url() !== before.url) {
          await page.goto(route, { timeout: 30_000 }).catch(() => undefined);
          await page.waitForLoadState('networkidle', { timeout: 4_000 }).catch(() => undefined);
          await page.waitForTimeout(2_100);
        } else {
          await page.keyboard.press('Escape').catch(() => undefined);
          await page.waitForTimeout(150);
        }
      }
      await paced;
    }
    await ctx.close();
    const listed = new Set(DEAD_CONTROLS_STILL_TO_FIX[role]);
    const fresh = [...new Set(found)].filter((k) => !listed.has(k));
    const fixed = [...listed].filter((k) => !found.includes(k));
    expect(fresh, `${role}: these controls do nothing when pressed; wire them, disable them with the reason, or remove them`).toEqual([]);
    expect(fixed, `${role}: these controls act now; take them off DEAD_CONTROLS_STILL_TO_FIX`).toEqual([]);
  });
}
