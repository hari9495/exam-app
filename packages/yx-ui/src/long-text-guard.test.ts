import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LONG_TEXT } from './long-text-fields';

// Answer 3328 (kit rule): every long, document-like box uses the RichTextEditor; short reasons, one-line notes, SMS or
// WhatsApp text and payroll, statutory or export values stay a plain TextArea. Every long-text box in a screen is listed in
// long-text-fields.ts as rich, plain (with why) or later (document-like, still to switch with its area, answer 3331).

const SCREENS = join(__dirname, 'screens');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return files(p);
    return /\.tsx$/.test(n) && !/\.(test|stories)\.tsx$/.test(n) ? [p] : [];
  });
}

const LABEL = /label=(?:"([^"]+)"|\{\s*['"`]([^'"`]+)['"`])/g;
const OWN = /(?:aria-label|label)=(?:"([^"]+)"|\{\s*['"`]([^'"`]+)['"`])/;

/** Each long-text box in the screens: "file › label" (its own label, else the nearest FormField label before it). */
function boxes(): { key: string; rich: boolean }[] {
  const out: { key: string; rich: boolean }[] = [];
  for (const path of files(SCREENS)) {
    const s = readFileSync(path, 'utf8');
    const file = relative(SCREENS, path).replace(/\\/g, '/');
    for (const m of s.matchAll(/<(TextArea|RichTextEditor)\b/g)) {
      const at = m.index ?? 0;
      const own = OWN.exec(s.slice(at, at + 400).split('/>')[0]);
      const before = [...s.slice(Math.max(0, at - 600), at).matchAll(LABEL)].pop();
      const label = own ? (own[1] ?? own[2]) : before ? (before[1] ?? before[2]) : '?';
      out.push({ key: `${file} › ${label}`, rich: m[1] === 'RichTextEditor' });
    }
  }
  return out;
}

describe('long-text boxes: rich or plain (answer 3328)', () => {
  const found = boxes();

  it('lists every long-text box in a screen', () => {
    const missing = [...new Set(found.filter((b) => !LONG_TEXT[b.key]).map((b) => b.key))];
    expect(missing, 'Add these to long-text-fields.ts as rich, plain (say why) or later').toEqual([]);
  });

  it('has no entries for boxes that are gone', () => {
    const keys = new Set(found.map((b) => b.key));
    expect(Object.keys(LONG_TEXT).filter((k) => !keys.has(k)), 'Remove these from long-text-fields.ts').toEqual([]);
  });

  it('uses the editor exactly where the list says rich', () => {
    const wrong = found
      .filter((b) => LONG_TEXT[b.key] && (LONG_TEXT[b.key].kind === 'rich') !== b.rich)
      .map((b) => `${b.key}: listed ${LONG_TEXT[b.key].kind}, is ${b.rich ? 'the editor' : 'a TextArea'}`);
    expect([...new Set(wrong)]).toEqual([]);
  });

  it('gives a reason for every plain box and an area for every later one', () => {
    const bad = Object.entries(LONG_TEXT).filter(([, v]) => !v.why.trim() || (v.kind === 'later') !== Boolean(v.area));
    expect(bad.map(([k]) => k)).toEqual([]);
  });

  // Each area is added here when it is switched (3331 order: hiring, performance, learning, cases, exit, surveys, help).
  it('keeps finished areas finished: no document-like box left in them', () => {
    const DONE: string[] = ['hiring', 'performance', 'learning', 'cases', 'exit', 'help', 'email', 'desk', 'lifecycle', 'time-pay-safety', 'assessments', 'console', 'portals'];
    expect(Object.entries(LONG_TEXT).filter(([, v]) => v.kind === 'later' && DONE.includes(v.area ?? '')).map(([k]) => k)).toEqual([]);
  });

  // Every box still to switch belongs to a named area still to do: nothing is left unsorted (no "other").
  it('sorts every later box into an area still to do', () => {
    const TODO: string[] = [];
    expect(Object.entries(LONG_TEXT).filter(([, v]) => v.kind === 'later' && !TODO.includes(v.area ?? '')).map(([k, v]) => `${k} (${v.area ?? 'none'})`)).toEqual([]);
  });
});
