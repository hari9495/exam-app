// Answer 3351: the release APK trusts system CAs only: no dev CA file, no debug override, no user CAs, no cleartext.
// Usage: node apps/mobile/scripts/check-release-network.mjs <release.apk> <aapt2 path>
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const [apk, aapt2] = process.argv.slice(2);
const run = (...a) => execFileSync(aapt2, a, { encoding: 'utf8', maxBuffer: 64 << 20 });
const resources = run('dump', 'resources', apk);
assert.ok(!/yx_dev_ca/.test(resources), 'release APK contains the dev CA');
const manifest = run('dump', 'xmltree', '--file', 'AndroidManifest.xml', apk);
const ref = /networkSecurityConfig[^\n]*@0x([0-9a-f]+)/i.exec(manifest);
assert.ok(ref, 'manifest has no networkSecurityConfig');
// Find the file behind that resource id (resource paths may be shortened in release).
const entry = new RegExp(`resource 0x${ref[1]}[^\\n]*\\n(?:[^\\n]*\\n)*?[^\\n]*\\((?:[^)]*)\\) \\(file\\) (\\S+)`, 'i').exec(resources);
assert.ok(entry, `no file for resource 0x${ref[1]}`);
const xml = run('dump', 'xmltree', '--file', entry[1], apk);
assert.ok(!/debug-overrides/.test(xml), 'release network config has debug-overrides');
assert.ok(!/src[^\n]*user/i.test(xml), 'release network config trusts user CAs');
assert.ok(/cleartextTrafficPermitted[^\n]*=false|cleartextTrafficPermitted[^\n]*0x0/i.test(xml), 'cleartext not refused');
assert.ok(/"system"|system/.test(xml), 'system CAs missing');
console.log(`release network config ok (${entry[1]}): system CAs only, no dev CA, no debug override, no cleartext`);
