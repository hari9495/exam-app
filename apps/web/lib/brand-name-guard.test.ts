import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

// Answer 3211: the product is YukthiX everywhere. Fails if the old names come back in app or kit source (tests and
// built output are not checked).
const ROOT = join(__dirname, '..', '..', '..');
const DIRS = ['apps/web', 'apps/api', 'apps/exam-runtime', 'packages'].map((d) => join(ROOT, d));
const SKIP_DIR = /^(node_modules|dist|\.next|storybook-static|coverage|test-results|playwright-report|\.turbo)$/;
const SOURCE = /\.(tsx?|jsx?|mjs|cjs|css|html|json|md)$/;
const TEST = /\.(test|spec|e2e-spec)\.[tj]sx?$/;
const OLD = /Prudent (Hire|Consulting)/;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return SKIP_DIR.test(n) ? [] : files(p);
    return SOURCE.test(n) && !TEST.test(n) ? [p] : [];
  });
}

describe('brand name guard (answer 3211)', () => {
  it('no source file in the apps or packages says "Prudent Hire" or "Prudent Consulting"', () => {
    const hits = DIRS.flatMap(files).filter((f) => OLD.test(readFileSync(f, 'utf8'))).map((f) => relative(ROOT, f));
    expect(hits).toEqual([]);
  });

  it('negative: the check itself catches the old name', () => {
    expect(OLD.test('Back to Prudent Hire')).toBe(true);
    expect(OLD.test('© 2026 Prudent Consulting')).toBe(true);
    expect(OLD.test('Back to YukthiX')).toBe(false);
  });
});
