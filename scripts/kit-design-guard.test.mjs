// Tests for the kit design guard (founder answer 3216). Run: node --test scripts/kit-design-guard.test.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { answersIn, judge, visibleAdditions } from './kit-design-guard.mjs';

const GUARD = join(dirname(fileURLToPath(import.meta.url)), 'kit-design-guard.mjs');
const KIT = 'packages/yx-ui/src/components';
const dirs = [];
after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

/** A small repo: docs, one kit component, then the commit that adds the guard (the base). */
function repo() {
  const dir = mkdtempSync(join(tmpdir(), 'kit-guard-'));
  dirs.push(dir);
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...a], { cwd: dir, encoding: 'utf8' });
  const write = (p, text) => {
    mkdirSync(dirname(join(dir, p)), { recursive: true });
    writeFileSync(join(dir, p), text);
  };
  const commit = (msg, files) => {
    for (const [p, t] of Object.entries(files)) write(p, t);
    git('add', '-A');
    git('commit', '-q', '-m', msg);
  };
  git('init', '-q');
  commit('docs and kit', {
    'docs/yukthix/brand/DESIGN-SYSTEM.md': '# Design system\n### §1 Buttons\n',
    'docs/yukthix/design/APX-D-screens-navigation.md': '| PLT-01 | App shell |\n',
    'docs/yukthix/compare-summary.md': '## Founder answers (8 Dec 2026)\n- 3216: build the guard.\n## Questions for the founder\n- 4000: not answered yet.\n',
    [`${KIT}/button.tsx`]: 'export interface ButtonProps {\n  label: string;\n}\nexport function Button(p: ButtonProps) { return p.label; }\n',
    [`${KIT}/button.css`]: '.yx-btn { color: red; }\n',
  });
  // A kit addition from before the guard: never checked.
  commit('feat: old badge', { [`${KIT}/badge.tsx`]: 'export function Badge() { return null; }\n' });
  commit('ci: kit design guard', { 'scripts/kit-design-guard.mjs': '// placeholder\n' });
  const run = () => {
    try {
      const out = execFileSync(process.execPath, [GUARD, '--repo', dir], { encoding: 'utf8', env: { ...process.env, KIT_GUARD_JSON: '1', KIT_GUARD_BASE: '' } });
      return { code: 0, out, results: JSON.parse(out.trim().split('\n').pop()) };
    } catch (e) {
      return { code: e.status, out: e.stdout, results: JSON.parse(e.stdout.trim().split('\n').pop()) };
    }
  };
  return { commit, run };
}

const NEW_EXPORT = { [`${KIT}/chip.tsx`]: 'export function Chip() { return null; }\n' };

describe('kit design guard (git)', () => {
  it('passes a kit addition that cites a recorded founder answer', () => {
    const r = repo();
    r.commit('feat(kit): Chip (answer 3216)', NEW_EXPORT);
    const { code, results } = r.run();
    assert.equal(code, 0);
    assert.deepEqual(results.map((x) => x.status), ['pass']);
  });

  it('passes a kit addition that cites an existing design section or screen ID', () => {
    const r = repo();
    r.commit('feat(kit): Chip per DESIGN-SYSTEM §1', NEW_EXPORT);
    r.commit('feat(kit): Tag for PLT-01', { [`${KIT}/tag.tsx`]: 'export const Tag = () => null;\n' });
    const { code, results } = r.run();
    assert.equal(code, 0);
    assert.deepEqual(results.map((x) => x.status), ['pass', 'pass']);
  });

  it('fails an answer number that is not recorded (or only asked, not answered)', () => {
    const r = repo();
    r.commit('feat(kit): Chip (answer 9999)', NEW_EXPORT);
    r.commit('feat(kit): Tag (answer 4000)', { [`${KIT}/tag.tsx`]: 'export const Tag = () => null;\n' });
    const { code, results, out } = r.run();
    assert.equal(code, 1);
    assert.deepEqual(results.map((x) => x.status), ['fail', 'fail']);
    assert.match(out, /answer 9999 is not recorded/);
  });

  it('fails a kit addition with no citation: new export, new drawn prop, new CSS class', () => {
    const r = repo();
    r.commit('feat(kit): Chip', NEW_EXPORT);
    r.commit('feat(kit): button tone', { [`${KIT}/button.tsx`]: 'export interface ButtonProps {\n  label: string;\n  tone?: "red";\n  onPress?: () => void;\n}\nexport function Button(p: ButtonProps) { return p.label; }\n' });
    r.commit('style(kit): ghost button', { [`${KIT}/button.css`]: '.yx-btn { color: red; }\n.yx-btn--ghost { color: blue; }\n' });
    const { code, results } = r.run();
    assert.equal(code, 1);
    assert.deepEqual(results.map((x) => x.status), ['fail', 'fail', 'fail']);
    assert.deepEqual(results[1].additions, [`${KIT}/button.tsx: prop ButtonProps.tone`]);
    assert.deepEqual(results[2].additions, [`${KIT}/button.css: CSS class .yx-btn--ghost`]);
  });

  it('fails when the cited design section is added to DESIGN-SYSTEM.md in the same commit', () => {
    const r = repo();
    r.commit('feat(kit): Chip per DESIGN-SYSTEM §77', { ...NEW_EXPORT, 'docs/yukthix/brand/DESIGN-SYSTEM.md': '# Design system\n### §1 Buttons\n### §77 Chips\n' });
    const { code, results } = r.run();
    assert.equal(code, 1);
    assert.equal(results[0].status, 'fail');
  });

  it('passes a kit-ok trailer and lists it with its reason', () => {
    const r = repo();
    r.commit('refactor(kit): split Chip out\n\nkit-ok: moved from screens, nothing new on screen', NEW_EXPORT);
    const { code, results, out } = r.run();
    assert.equal(code, 0);
    assert.equal(results[0].status, 'kit-ok');
    assert.match(out, /KIT-OK .*\n {2}reason: moved from screens, nothing new on screen/);
  });

  it('ignores test- and story-only changes, changes with nothing new, and commits before the guard', () => {
    const r = repo();
    r.commit('test(kit): button cases', {
      [`${KIT}/button.test.tsx`]: 'export function Helper() {}\n',
      [`${KIT}/button.stories.tsx`]: 'export const Primary = {};\n',
    });
    r.commit('fix(kit): button label', { [`${KIT}/button.tsx`]: 'export interface ButtonProps {\n  label: string;\n}\nexport function Button(p: ButtonProps) { return p.label.trim(); }\n' });
    const { code, results } = r.run();
    assert.equal(code, 0);
    assert.deepEqual(results.map((x) => x.status), ['none', 'none']); // nothing visible in either; Badge (before the guard) is not checked
  });
});

describe('kit design guard (parsing)', () => {
  it('reads answers from founder answer sections, heading ranges and "Founder approved" lines, not from question lists', () => {
    const md = [
      '## Accessibility batch (founder request, 17 Nov 2026; answers 2330 to 2333, "ok for all")',
      '## Questions for the founder (before building)',
      '241. **Export menu?**',
      'Founder approved, 10 Nov 2026 (questions 231-234, 241-244, all as suggested).',
      '## Founder answers (8 Dec 2026, evening)',
      '- 3207 (answers 2132): something.',
      '### detail',
      '- 3208: something else.',
      '## Later notes',
      '- 3300: not an answer.',
      'removed (one way only). 1787 (founder chose option 3, "ok for all"): a per-day minimum.',
      '1788 (founder question, open).',
    ].join('\n');
    const a = answersIn(md);
    for (const n of [2330, 2333, 231, 234, 241, 244, 3207, 3208, 1787]) assert.ok(a.has(n), `has ${n}`);
    for (const n of [2026, 3300, 2132, 235, 1788]) assert.ok(!a.has(n), `not ${n}`);
  });

  it('judge: no additions means nothing to check', () => {
    assert.equal(judge('chore', [], new Set(), '').status, 'none');
  });

  it('visibleAdditions ignores moved exports and callback props', () => {
    const before = 'export function A() {}\nexport interface AProps {\n  x: number;\n}\n';
    const after = 'export interface AProps {\n  x: number;\n  onClose: () => void;\n}\n\nexport function A() {}\n';
    assert.deepEqual(visibleAdditions(`${KIT}/a.tsx`, before, after), []);
  });
});
