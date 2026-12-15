#!/usr/bin/env node
// Kit design guard (founder answer 3216, 9 Dec 2026). A commit that adds something visible to the design-system kit
// (packages/yx-ui/src/components: a new component export, a new prop in a *Props type, a new .yx- CSS class) must cite
// a founder answer ("answer 1234", recorded under a founder answer/decision in docs/yukthix) or a design ID that
// already exists (DESIGN-SYSTEM.md §N, or a screen ID such as PLT-01 in APX-D or a design map). Design docs are read
// as they were BEFORE the commit, so editing DESIGN-SYSTEM.md in the same commit never approves itself.
// A "kit-ok: <reason>" trailer passes (for refactors) and is listed for the coordinator.
// Only commits after the one that added this file are checked; earlier kit additions await their own decision.
//
// Usage: node scripts/kit-design-guard.mjs [--repo <dir>]   (env KIT_GUARD_BASE overrides the base commit)
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const KIT = 'packages/yx-ui/src/components';
const SELF = 'scripts/kit-design-guard.mjs';
const DESIGN_DOCS = ['docs/yukthix/brand/DESIGN-SYSTEM.md', 'docs/yukthix/design/APX-D-screens-navigation.md'];
const IGNORED_FILE = /\.(test|spec|stories)\.[cm]?[jt]sx?$/;
// Props that never change what is drawn on their own.
const UNDRAWN_PROP = /^(on[A-Z]\w*|className|style|id|key|ref|children|aria\w*|data\w*|testId)$/;

const DATE = /\b\d{1,2}\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4}\b/g;

function addRange(set, a, b) {
  const lo = Number(a);
  const hi = b === undefined ? lo : Number(b);
  if (hi < lo || hi - lo > 500) return set.add(lo);
  for (let n = lo; n <= hi; n++) set.add(n);
}

function numbersIn(text, into) {
  for (const m of text.replace(DATE, ' ').matchAll(/\b(\d{2,5})(?:\s*(?:-|–|to|…)\s*(\d{2,5}))?\b/g)) addRange(into, m[1], m[2]);
}

/** Answer numbers recorded as founder answers/decisions in one markdown file. */
export function answersIn(md, into = new Set()) {
  let level = 0; // >0 while inside a founder answer/decision section of that heading level
  for (const line of md.split(/\r?\n/)) {
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) {
      const lv = h[1].length;
      if (level && lv <= level) level = 0;
      const t = h[2];
      if (/founder/i.test(t) && /(answer|decision|approved|\bok\b)/i.test(t) && !/question/i.test(t)) {
        level = lv;
        const kw = /(?:answers?|ok for)\s+([\d\s,–\-…toand]+)/i.exec(t.replace(DATE, ' '));
        if (kw) numbersIn(kw[1], into);
      }
      continue;
    }
    if (/^\s*\**Founder (approved|answers?|decision)/i.test(line)) numbersIn(line, into);
    for (const m of line.matchAll(/\b(\d{2,5})\s*\(founder (chose|approved|answered|decided|said)/gi)) into.add(Number(m[1])); // "1787 (founder chose option 3)"
    if (level) {
      const n = /^\s*(?:[-*]\s+)?\**(\d{2,5})\**\s*(?:[.:)]|\()/.exec(line);
      if (n) into.add(Number(n[1]));
    }
  }
  return into;
}

/** What a file change adds that can be seen: component exports, drawn props, CSS classes. */
export function visibleAdditions(path, oldText, newText) {
  const diff = (a, b) => [...b].filter((x) => !a.has(x));
  if (path.endsWith('.css')) return diff(cssClasses(oldText), cssClasses(newText)).map((c) => `CSS class .${c}`);
  if (!/\.[cm]?[jt]sx?$/.test(path)) return [];
  return [
    ...diff(exportsOf(oldText), exportsOf(newText)).map((e) => `export ${e}`),
    ...diff(propsOf(oldText), propsOf(newText)).map((p) => `prop ${p}`),
  ];
}

function cssClasses(text) {
  const out = new Set();
  for (const sel of text.replace(/\/\*[\s\S]*?\*\//g, '').split('{').map((s) => s.split('}').pop())) {
    if (/^\s*@/.test(sel)) continue;
    for (const m of sel.matchAll(/\.(yx-[\w-]+)/g)) out.add(m[1]);
  }
  return out;
}

function exportsOf(text) {
  const out = new Set();
  for (const m of text.matchAll(/^\s*export\s+(?:default\s+)?(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Z]\w*)/gm)) out.add(m[1]);
  return out;
}

function propsOf(text) {
  const out = new Set();
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const start = /\b(?:interface|type)\s+(\w*Props)\b/.exec(lines[i]);
    if (!start) continue;
    let depth = 0;
    let opened = false;
    for (let j = i; j < lines.length; j++) {
      const line = lines[j];
      if (j > i && depth === 1) {
        const p = /^\s*(?:readonly\s+)?([A-Za-z_$][\w$]*)\??\s*:/.exec(line);
        if (p && !UNDRAWN_PROP.test(p[1])) out.add(`${start[1]}.${p[1]}`);
      }
      for (const ch of line) {
        if (ch === '{') (depth++, (opened = true));
        else if (ch === '}') depth--;
      }
      if (opened && depth <= 0) break;
      if (!opened && j > i + 2) break; // e.g. `type XProps = Other;`
    }
  }
  return out;
}

/**
 * Decide one commit. `answers` is the set of recorded founder answer numbers; `designText` is the design docs as they
 * were before the commit. Returns { status: 'pass' | 'kit-ok' | 'fail' | 'none', additions, reason }.
 */
export function judge(message, additions, answers, designText) {
  if (additions.length === 0) return { status: 'none', additions, reason: '' };
  const ok = /^kit-ok:\s*(\S.*)$/im.exec(message);
  if (ok) return { status: 'kit-ok', additions, reason: ok[1].trim() };
  const cited = new Set();
  for (const m of message.matchAll(/\banswers?\s+(\d{2,5})(?:\s*(?:-|–|to)\s*(\d{2,5}))?/gi)) addRange(cited, m[1], m[2]);
  const unknown = [...cited].filter((n) => !answers.has(n));
  if (unknown.length) return { status: 'fail', additions, reason: `answer ${unknown.join(', ')} is not recorded as a founder answer in docs/yukthix` };
  const design = [];
  for (const m of message.matchAll(/§\s?(\d+[a-z]?)\b/g)) if (new RegExp(`§${m[1]}(?![\\w])`).test(designText)) design.push(`§${m[1]}`);
  for (const m of message.matchAll(/\b([A-Z][A-Z0-9]{0,4}-\d{2,3}[a-z]?)\b/g)) if (new RegExp(`\\b${m[1]}\\b`).test(designText)) design.push(m[1]);
  if (cited.size || design.length) return { status: 'pass', additions, reason: [...[...cited].map((n) => `answer ${n}`), ...design].join(', ') };
  return { status: 'fail', additions, reason: 'no founder answer ("answer NNNN") or existing design ID (DESIGN-SYSTEM §N, screen ID) cited' };
}

// ---------- git side ----------

function main() {
  const i = process.argv.indexOf('--repo');
  const repo = i > 0 ? process.argv[i + 1] : process.cwd();
  const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'pipe'] });
  const tryGit = (...args) => {
    try {
      return git(...args);
    } catch {
      return '';
    }
  };

  const base = process.env.KIT_GUARD_BASE || git('log', '--diff-filter=A', '--format=%H', '--', SELF).trim().split('\n').pop();
  if (!base) throw new Error(`cannot find the commit that added ${SELF} (is the checkout shallow? use fetch-depth: 0)`);

  const answers = new Set();
  const walk = (dir) => {
    for (const e of readdirSync(join(repo, dir), { withFileTypes: true })) {
      const p = `${dir}/${e.name}`;
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.md')) answersIn(readFileSync(join(repo, p), 'utf8'), answers);
    }
  };
  walk('docs/yukthix');

  const commits = git('rev-list', '--no-merges', '--reverse', `${base}..HEAD`, '--', KIT).split('\n').filter(Boolean);
  const results = [];
  for (const c of commits) {
    const additions = [];
    for (const row of git('diff-tree', '--no-commit-id', '-r', '--name-only', `${c}^`, c, '--', KIT).split('\n').filter(Boolean)) {
      if (IGNORED_FILE.test(row)) continue;
      additions.push(...visibleAdditions(row, tryGit('show', `${c}^:${row}`), tryGit('show', `${c}:${row}`)).map((a) => `${row}: ${a}`));
    }
    let designText = '';
    if (additions.length) {
      // The design docs as they were before this commit, so a same-commit edit never approves itself.
      const designFiles = [...DESIGN_DOCS, ...git('ls-tree', '-r', '--name-only', `${c}^`, 'docs/yukthix').split('\n').filter((f) => f.endsWith('-design-map.md'))];
      designText = designFiles.map((f) => tryGit('show', `${c}^:${f}`)).join('\n');
    }
    results.push({ commit: c.slice(0, 9), subject: git('log', '-1', '--format=%s', c).trim(), ...judge(git('log', '-1', '--format=%B', c), additions, answers, designText) });
  }

  const fails = results.filter((r) => r.status === 'fail');
  const kitOk = results.filter((r) => r.status === 'kit-ok');
  console.log(`Kit design guard: ${commits.length} kit commit(s) since ${base.slice(0, 9)}; ${results.filter((r) => r.status === 'pass').length} cited, ${kitOk.length} kit-ok, ${fails.length} failing.`);
  for (const r of kitOk) console.log(`KIT-OK ${r.commit} ${r.subject}\n  reason: ${r.reason}\n  adds: ${r.additions.join('; ')}`);
  for (const r of fails) console.log(`FAIL ${r.commit} ${r.subject}\n  ${r.reason}\n  adds: ${r.additions.join('; ')}`);
  if (process.env.KIT_GUARD_JSON) console.log(JSON.stringify(results));
  process.exitCode = fails.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) main();
