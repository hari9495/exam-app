import { generateKeyPairSync, sign } from 'node:crypto';
import { attestationResult, challengeFor, challengeOk, clockFlag, devAttestationOn, headAfter, publicKeyOf, punchMessage, refreshProofMessage, signatureOk } from './device-key';

const pair = () => generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const spki = (k: ReturnType<typeof pair>['publicKey']) => k.export({ format: 'der', type: 'spki' }).toString('base64');
const sig = (k: ReturnType<typeof pair>['privateKey'], m: string) => sign('sha256', Buffer.from(m), { key: k, dsaEncoding: 'der' }).toString('base64');

describe('device key (answer 3347)', () => {
  const k = pair();
  const punch = { installId: 'install-1', clientRef: '6f1c1f9e-1111-4222-8333-944455556666', kind: 'in', punchedAt: '2026-12-16T04:00:00.000Z', lat: 12.74, lng: 77.83, accuracyM: 15, prev: null };

  it('takes only a P-256 public key', () => {
    expect(publicKeyOf(spki(k.publicKey))).not.toBeNull();
    expect(publicKeyOf(generateKeyPairSync('ec', { namedCurve: 'secp384r1' }).publicKey.export({ format: 'der', type: 'spki' }).toString('base64'))).toBeNull();
    expect(publicKeyOf(generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey.export({ format: 'der', type: 'spki' }).toString('base64'))).toBeNull();
    expect(publicKeyOf('not a key')).toBeNull();
  });

  it('a signature over the punch holds only for the same facts and the same key', () => {
    const key = publicKeyOf(spki(k.publicKey))!;
    const m = punchMessage(punch);
    const s = sig(k.privateKey, m);
    expect(signatureOk(key, m, s)).toBe(true);
    expect(signatureOk(key, punchMessage({ ...punch, punchedAt: '2026-12-16T03:00:00.000Z' }), s)).toBe(false);
    expect(signatureOk(key, punchMessage({ ...punch, lat: 12.75 }), s)).toBe(false);
    expect(signatureOk(key, punchMessage({ ...punch, prev: headAfter(m) }), s)).toBe(false);
    expect(signatureOk(key, m, sig(pair().privateKey, m))).toBe(false);
    expect(signatureOk(key, m, 'AAAA')).toBe(false);
  });

  it('the chain head is the hash of what was signed; missing facts sign as null', () => {
    expect(headAfter('x')).toMatch(/^[0-9a-f]{64}$/);
    expect(punchMessage({ installId: 'i', clientRef: 'c', kind: 'out', punchedAt: 't' })).toBe('["yx-punch-v1","i","c","out","t",null,null,null,null,null,null,false,null,null]');
  });

  it('the binding challenge is for one subject, 5 minutes, and cannot be forged', () => {
    const now = 1_765_000_000_000;
    const c = challengeFor('secret', 'u1.h1', now);
    expect(challengeOk('secret', 'u1.h1', c, now + 60_000)).toBe(true);
    expect(challengeOk('secret', 'u2.h1', c, now)).toBe(false);
    expect(challengeOk('other', 'u1.h1', c, now)).toBe(false);
    expect(challengeOk('secret', 'u1.h1', c, now + 5 * 60_000 + 1)).toBe(false);
    expect(challengeOk('secret', 'u1.h1', `${now}.forged`, now)).toBe(false);
    expect(challengeOk('secret', 'u1.h1', 'nonsense', now)).toBe(false);
  });

  it('the refresh proof covers the token hash and the time', () => {
    expect(refreshProofMessage('tok', 1_765_000_000)).toMatch(/^yx-refresh-v1\.[0-9a-f]{64}\.1765000000$/);
    expect(refreshProofMessage('tok', 1)).not.toBe(refreshProofMessage('tok2', 1));
  });

  it('the offline clock: the same boot rebuilds the real time; a restart cannot be checked', () => {
    const now = Date.parse('2026-12-16T05:00:00.000Z');
    const p = { punchedAt: '2026-12-16T04:00:00.000Z', elapsedMs: 1_000_000, bootId: 'b1' };
    expect(clockFlag(p, { nowElapsedMs: 1_000_000 + 3_600_000, bootId: 'b1' }, now)).toBeNull();
    expect(clockFlag(p, { nowElapsedMs: 1_000_000 + 1_800_000, bootId: 'b1' }, now)).toBe('clock_moved');
    expect(clockFlag(p, { nowElapsedMs: 9_000_000, bootId: 'b2' }, now)).toBe('time_unchecked');
    expect(clockFlag({ punchedAt: p.punchedAt }, { nowElapsedMs: 1, bootId: 'b1' }, now)).toBe('time_unchecked');
  });

  it('answer 3347 (4): development attestation can never be switched on in production', () => {
    expect(() => devAttestationOn({ PHONE_DEV_ATTESTATION: 'on', NODE_ENV: 'production' })).toThrow(/refused when NODE_ENV=production/);
    expect(devAttestationOn({ PHONE_DEV_ATTESTATION: 'on', NODE_ENV: 'development' })).toBe(true);
    expect(devAttestationOn({ NODE_ENV: 'production' })).toBe(false);
    expect(devAttestationOn({ PHONE_DEV_ATTESTATION: 'yes', NODE_ENV: 'test' })).toBe(false);
  });

  it('accepts dev attestation only when switched on; real kinds wait for the store setup; anything else is refused', () => {
    expect(attestationResult('dev', true)).toBe('ok');
    expect(attestationResult('dev', false)).toBe('refused');
    expect(attestationResult('play', true)).toBe('unavailable');
    expect(attestationResult('appattest', false)).toBe('unavailable');
    expect(attestationResult(undefined, true)).toBe('refused');
    expect(attestationResult('root', true)).toBe('refused');
  });
});
