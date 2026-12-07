// Next 16 static export on Windows writes route prefetch files as `x/__next.x/__PAGE__.txt`, while the browser asks
// for `x/__next.x.__PAGE__.txt` (404 on every link hover). Copy each nested file to the flat name the client requests.
// shortcut: remove once Next writes the flat names on Windows too; on a build that already has them this does nothing.
import { copyFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

let copied = 0;
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (!statSync(p).isDirectory()) continue;
    if (name.startsWith('__next.')) flatten(p, dir, name);
    else walk(p);
  }
}
function flatten(segDir, parent, prefix) {
  for (const name of readdirSync(segDir)) {
    const p = join(segDir, name);
    const flat = `${prefix}.${name}`;
    if (statSync(p).isDirectory()) flatten(p, parent, flat);
    else if (!existsSync(join(parent, flat))) { copyFileSync(p, join(parent, flat)); copied++; }
  }
}
walk(new URL('../out', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
console.log(`flatten-segments: ${copied} file(s)`);
