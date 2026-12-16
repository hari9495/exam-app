import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { createHash, generateKeyPairSync, randomUUID, sign, type KeyObject } from 'crypto';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { ROLE_TEMPLATES } from '../src/access/role-templates';
import { punchMessage, refreshProofMessage } from '../src/time/device-key';

// Emulators cannot pass Play Integrity or App Attest: the development attestation, refused in production (unit test).
process.env.PHONE_DEV_ATTESTATION = 'on';

// Answer 3347 (phone app, part b) end to end against the real database (forced RLS, the app role): the store app binds
// its P-256 key to the phone (challenge, proof, attestation) and the session signed in on it; every punch is signed and
// chained; an offline batch is checked for order and clock; a replay gives the first result; a lost phone's punches are
// refused and flagged (also one taken before the loss report); a phone-bound session refreshes only with the phone's
// signature and ends with the phone; HR sees and reviews the flags; another company sees none.
describe('Phone app: device key, signed punches, bound sessions', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'adminA' | 'adminB' | 'hrAdmin' | 'emp' | 'peer';
  const users = {} as Record<Who, string>;
  const token = {} as Record<Who, string>;
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const inA = <T>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant({ organizationId: org.A.id, isSuperAdmin: false }, fn);
  const signIn = async (who: Who, k: 'A' | 'B') => {
    const res = await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@ph-${run}.test`, password: PASSWORD }).expect(200);
    token[who] = res.body.accessToken;
    const cookie = ((res.headers['set-cookie'] as unknown as string[]) ?? []).find((c) => c.startsWith('refresh_token='))!;
    return decodeURIComponent(cookie.split(';')[0]!.slice('refresh_token='.length));
  };
  const minsAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
  const punchesOf = (emp: string) => inA((tx) => tx.punch.count({ where: { employeeId: ids[emp] } }));
  const flagsOf = (emp: string) => inA((tx) => tx.devicePunchFlag.findMany({ where: { employeeId: ids[emp] }, orderBy: { createdAt: 'asc' } }));

  // The phone: a P-256 key (the app's would live in the chip) and its punch chain.
  const newKey = () => generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const spki = (k: KeyObject) => k.export({ format: 'der', type: 'spki' }).toString('base64');
  const sigOf = (k: KeyObject, message: string) => sign('sha256', Buffer.from(message), { key: k, dsaEncoding: 'der' }).toString('base64');
  const SITE = { lat: 12.7401, lng: 77.8302, accuracyM: 15 };
  type Item = { kind: 'in' | 'out'; clientRef: string; punchedAt: string; lat?: number; lng?: number; accuracyM?: number; elapsedMs?: number; bootId?: string; mock?: boolean; signals?: string[]; prev?: string; sig?: string };
  const phone = (installId: string, key: KeyObject) => {
    let head: string | null = null;
    return {
      installId,
      get head() {
        return head;
      },
      /** Signs the punch on the chain (moves the head as the app does when it queues the punch). */
      signed(p: Omit<Item, 'prev' | 'sig'>, opts: { prev?: string | null; key?: KeyObject; keep?: boolean } = {}): Item {
        const prev = opts.prev === undefined ? head : opts.prev;
        const message = punchMessage({ ...p, installId, prev });
        if (!opts.keep) head = createHash('sha256').update(message).digest('hex');
        return { ...p, ...(prev ? { prev } : {}), sig: sigOf(opts.key ?? key, message) };
      },
    };
  };
  const BOOT = `boot-${run}`;
  const NOW_ELAPSED = 50_000_000;
  const offline = (kind: 'in' | 'out', mins: number, extra: Partial<Item> = {}) => ({ kind, clientRef: randomUUID(), punchedAt: minsAgo(mins), ...SITE, elapsedMs: NOW_ELAPSED - mins * 60_000, bootId: BOOT, ...extra });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EmailService).useValue({ send: jest.fn(async () => ({ success: true })) }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    planId = (await prisma.plan.create({ data: { name: `ph-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const created = await prisma.organization.create({ data: { name: `Phone Org ${k}`, slug: `ph-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: created.id, slug: created.slug };
    }
    const profile = async (o: string, name: string, keys: readonly string[]) => (await tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, (tx) => tx.permissionProfile.create({ data: { organizationId: o, name: `${name}-${run}`, permissionsJson: JSON.stringify(keys) } }))).id;
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string, readonly string[] | null][] = [
      ['adminA', 'A', 'org_admin', null],
      ['adminB', 'B', 'org_admin', null],
      ['hrAdmin', 'A', 'panel', ROLE_TEMPLATES.find((t) => t.key === 'hr_admin')!.permissions],
      ['emp', 'A', 'panel', null],
      ['peer', 'A', 'panel', null],
    ];
    for (const [who, k, role, keys] of roster) {
      const o = org[k].id;
      const permissionProfileId = keys ? await profile(o, who, keys) : null;
      users[who] = (await tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: o, email: `${who}@ph-${run}.test`, name: `${who} ${run}`, passwordHash, role, permissionProfileId } }))).id;
      await signIn(who, k);
    }
    await inA(async (tx) => {
      const o = { organizationId: org.A.id };
      ids.entity = (await tx.legalEntity.create({ data: { ...o, name: 'Phone Foods', shortName: `PHF-${run}`, isDefault: true } })).id;
      ids.loc = (await tx.location.create({ data: { ...o, legalEntityId: ids.entity, name: 'Hosur', code: 'HSR', address: {}, country: 'IN', state: 'IN-TN', timezone: 'Asia/Kolkata', geoLat: 12.74, geoLng: 77.83, geoRadiusM: 300 } })).id;
      const deptId = randomUUID();
      ids.dept = (await tx.department.create({ data: { ...o, id: deptId, name: 'Production', code: 'PROD', path: `/${deptId}/` } })).id;
      ids.desig = (await tx.designation.create({ data: { ...o, name: 'Operator', code: 'OP' } })).id;
      ids.perm = (await tx.employmentType.create({ data: { ...o, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
      await tx.locationAttendanceRule.create({ data: { ...o, locationId: ids.loc, validFrom: new Date('2025-01-01T00:00:00Z'), shiftStart: 570, shiftEnd: 1110, weeklyOffs: [] } });
    });
    const joined = new Date(Date.now() - 40 * 86_400_000).toISOString().slice(0, 10);
    for (const who of ['emp', 'peer', 'hrAdmin'] as const)
      ids[who] = (
        await api('adminA', 'post', '/people/employees')
          .send({ legalEntityId: ids.entity, status: 'confirmed', reason: 'Joined', givenName: who, familyName: run, joinedOn: joined, userId: users[who], workEmail: `${who}@ph-${run}.test`, assignment: { locationId: ids.loc, departmentId: ids.dept, designationId: ids.desig, employmentTypeId: ids.perm, managerEmployeeId: null } })
          .expect(201)
      ).body.id as string;
  }, 240_000);

  afterAll(async () => {
    await tenantPrisma
      .forTenant(SUPER, async (tx) => {
        const all = Object.values(users);
        await tx.refreshToken.deleteMany({ where: { userId: { in: all } } });
        await tx.session.deleteMany({ where: { userId: { in: all } } });
        await tx.organization.deleteMany({ where: { id: { in: [org.A.id, org.B.id] } } });
      })
      .catch((e) => console.warn('cleanup', e));
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  const keyA = newKey();
  const phoneA = phone(`emp-phone-${run}`, keyA.privateKey);
  let refreshA = '';

  it('binds the app key: challenge, proof and attestation; the session signed in on the phone is bound to it', async () => {
    refreshA = await signIn('emp', 'A');
    const challenge = (await api('emp', 'post', '/time/devices/me/key/challenge').send({ installId: phoneA.installId }).expect(200)).body.challenge as string;
    const body = { installId: phoneA.installId, publicKey: spki(keyA.publicKey), attestationKind: 'dev', attestation: 'emulator', challenge, proof: sigOf(keyA.privateKey, `yx-bind-v1.${challenge}`) };
    // Not P-256; a proof by another key; a challenge for another phone or made up; real attestation not set up here.
    const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 });
    await api('emp', 'post', '/time/devices/me/key').send({ ...body, publicKey: rsa.publicKey.export({ format: 'der', type: 'spki' }).toString('base64') }).expect(400);
    await api('emp', 'post', '/time/devices/me/key').send({ ...body, proof: sigOf(newKey().privateKey, `yx-bind-v1.${challenge}`) }).expect(400);
    await api('emp', 'post', '/time/devices/me/key').send({ ...body, installId: `other-phone-${run}` }).expect(400);
    await api('emp', 'post', '/time/devices/me/key').send({ ...body, challenge: `${Date.now()}.forged` }).expect(400);
    await api('emp', 'post', '/time/devices/me/key').send({ ...body, attestationKind: 'play' }).expect(503);
    // Someone else's challenge does not bind my phone.
    const peerChallenge = (await api('peer', 'post', '/time/devices/me/key/challenge').send({ installId: phoneA.installId }).expect(200)).body.challenge as string;
    await api('emp', 'post', '/time/devices/me/key').send({ ...body, challenge: peerChallenge, proof: sigOf(keyA.privateKey, `yx-bind-v1.${peerChallenge}`) }).expect(400);
    const out = (await api('emp', 'post', '/time/devices/me/key').send(body).expect(200)).body;
    ids.deviceA = out.deviceId;
    const dev = await inA((tx) => tx.timeDevice.findUniqueOrThrow({ where: { id: out.deviceId } }));
    expect(dev).toMatchObject({ publicKey: body.publicKey, keyAttestation: 'dev', chainHead: null, status: 'active' });
    const sessions = await tenantPrisma.forTenant(SUPER, (tx) => tx.session.findMany({ where: { userId: users.emp, revokedAt: null, deviceKeyId: out.deviceId } }));
    expect(sessions).toHaveLength(1);
    // The app reads its lock settings and this phone's state (defaults: lock on, 5 minutes).
    expect((await api('emp', 'get', `/time/devices/me?installId=${phoneA.installId}`).expect(200)).body).toMatchObject({ appLock: { on: true, minutes: 5 }, thisPhone: { status: 'approved', keyBound: true } });
    expect((await api('emp', 'get', '/time/devices/me?installId=never-seen-1').expect(200)).body.thisPhone).toEqual({ status: 'unlinked', keyBound: false });
    // Another key for the same phone is refused (a reinstall reports the old phone lost and binds again).
    const other = newKey();
    const c2 = (await api('emp', 'post', '/time/devices/me/key/challenge').send({ installId: phoneA.installId }).expect(200)).body.challenge as string;
    await api('emp', 'post', '/time/devices/me/key').send({ ...body, publicKey: spki(other.publicKey), challenge: c2, proof: sigOf(other.privateKey, `yx-bind-v1.${c2}`) }).expect(409);
  });

  it('every punch is signed and chained: unsigned, a bad signature and a punch out of order are refused (the last two flagged)', async () => {
    const before = await punchesOf('emp');
    const p1 = { kind: 'in' as const, clientRef: randomUUID(), punchedAt: new Date().toISOString(), ...SITE };
    await api('emp', 'post', '/time/devices/me/punch').send({ installId: phoneA.installId, ...p1 }).expect(400);
    // Signed by another key: refused and flagged; the chain does not move.
    const forged = phoneA.signed(p1, { key: newKey().privateKey, keep: true });
    expect((await api('emp', 'post', '/time/devices/me/punch').send({ installId: phoneA.installId, ...forged }).expect(400)).body.code).toBe('PUNCH_BAD_SIGNATURE');
    // Signed, but not after the last one the server has (a made-up previous head).
    const skipped = phoneA.signed({ ...p1, clientRef: randomUUID() }, { prev: 'a'.repeat(64), keep: true });
    expect((await api('emp', 'post', '/time/devices/me/punch').send({ installId: phoneA.installId, ...skipped }).expect(409)).body.code).toBe('PUNCH_OUT_OF_ORDER');
    expect(await punchesOf('emp')).toBe(before);
    expect((await flagsOf('emp')).map((f) => `${f.reason}:${f.accepted}`)).toEqual(['bad_signature:false', 'broken_chain:false']);
    // The real one: accepted, the chain head is its hash.
    const ok = (await api('emp', 'post', '/time/devices/me/punch').send({ installId: phoneA.installId, ...phoneA.signed(p1) }).expect(200)).body;
    expect(ok).toMatchObject({ accepted: true, duplicate: false, kind: 'in' });
    expect((await inA((tx) => tx.timeDevice.findUniqueOrThrow({ where: { id: ids.deviceA } }))).chainHead).toBe(phoneA.head);
    expect(await punchesOf('emp')).toBe(before + 1);
    // Sent again (the answer was lost): the first result, no second punch, the chain does not move.
    const again = (await api('emp', 'post', '/time/devices/me/punch').send({ installId: phoneA.installId, ...phoneA.signed(p1, { prev: null, keep: true }) }).expect(200)).body;
    expect(again).toMatchObject({ accepted: true, repeat: true, punchId: ok.punchId });
    expect(await punchesOf('emp')).toBe(before + 1);
  });

  it('an offline batch: in order, clock checked against the phone’s own elapsed time, mock location flagged; a replay gives the same results', async () => {
    const before = await punchesOf('emp');
    const a = phoneA.signed(offline('out', 50));
    const b = phoneA.signed(offline('in', 40, { mock: true }));
    // The phone clock was put forward 10 minutes: its elapsed time says 30 minutes ago, the punch says 20.
    const c = phoneA.signed({ ...offline('out', 30), punchedAt: minsAgo(20) });
    const batch = { installId: phoneA.installId, nowElapsedMs: NOW_ELAPSED, nowBootId: BOOT, items: [a, b, c] };
    const first = (await api('emp', 'post', '/time/devices/me/sync').send(batch).expect(200)).body.results as { ok: boolean; accepted?: boolean; punchId?: string }[];
    expect(first.map((r) => r.ok)).toEqual([true, true, true]);
    expect(await punchesOf('emp')).toBe(before + 3);
    const DOUBTS = ['clock_moved', 'mock_location', 'time_unchecked'];
    const flags = (await flagsOf('emp')).filter((f) => DOUBTS.includes(f.reason));
    expect(flags.map((f) => f.reason).sort()).toEqual(['clock_moved', 'mock_location']);
    expect(flags.every((f) => f.punchId)).toBe(true);
    // The same batch again: the same results (repeat), no new punch, no new flag.
    const second = (await api('emp', 'post', '/time/devices/me/sync').send(batch).expect(200)).body.results as { ok: boolean; repeat?: boolean; punchId?: string }[];
    expect(second.map((r) => [r.ok, r.repeat, r.punchId])).toEqual(first.map((r) => [true, true, r.punchId]));
    expect(await punchesOf('emp')).toBe(before + 3);
    expect((await flagsOf('emp')).filter((f) => DOUBTS.includes(f.reason))).toHaveLength(2);
    // An item taken out of the middle of a queue: the next one no longer follows; refused and flagged.
    phoneA.signed(offline('in', 20)); // never sent
    const after = phoneA.signed(offline('out', 15));
    const r = (await api('emp', 'post', '/time/devices/me/sync').send({ ...batch, items: [after] }).expect(200)).body.results[0];
    expect(r).toMatchObject({ ok: false, status: 409 });
    expect((await flagsOf('emp')).filter((f) => f.reason === 'broken_chain')).toHaveLength(2);
  });

  it('a phone-bound session refreshes only with the phone’s signature (time within 2 minutes)', async () => {
    const refresh = (rt: string, headers: Record<string, string> = {}) => request(server()).post('/api/v1/auth/refresh').set('Cookie', [`refresh_token=${encodeURIComponent(rt)}`]).set(headers);
    await refresh(refreshA).expect(401);
    const old = Math.floor(Date.now() / 1000) - 600;
    await refresh(refreshA, { 'x-device-proof': sigOf(keyA.privateKey, refreshProofMessage(refreshA, old)), 'x-device-proof-time': String(old) }).expect(401);
    await refresh(refreshA, { 'x-device-proof': sigOf(newKey().privateKey, refreshProofMessage(refreshA, Math.floor(Date.now() / 1000))), 'x-device-proof-time': String(Math.floor(Date.now() / 1000)) }).expect(401);
    const ts = Math.floor(Date.now() / 1000);
    const res = await refresh(refreshA, { 'x-device-proof': sigOf(keyA.privateKey, refreshProofMessage(refreshA, ts)), 'x-device-proof-time': String(ts) }).expect(200);
    expect(res.body.accessToken).toEqual(expect.any(String));
    refreshA = decodeURIComponent(((res.headers['set-cookie'] as unknown as string[]) ?? []).find((c) => c.startsWith('refresh_token='))!.split(';')[0]!.slice('refresh_token='.length));
    // Once a day the phone attests again with the refresh: due, a real kind not set up here (503), then the dev kind.
    await inA((tx) => tx.timeDevice.update({ where: { id: ids.deviceA }, data: { attestedAt: new Date(Date.now() - 25 * 3_600_000) } }));
    const proof = () => {
      const t = Math.floor(Date.now() / 1000);
      return { 'x-device-proof': sigOf(keyA.privateKey, refreshProofMessage(refreshA, t)), 'x-device-proof-time': String(t) };
    };
    expect((await refresh(refreshA, proof()).expect(401)).body.code).toBe('ATTESTATION_DUE');
    await refresh(refreshA, { ...proof(), 'x-device-attestation-kind': 'play' }).expect(503);
    const attested = await refresh(refreshA, { ...proof(), 'x-device-attestation-kind': 'dev' }).expect(200);
    refreshA = decodeURIComponent(((attested.headers['set-cookie'] as unknown as string[]) ?? []).find((c) => c.startsWith('refresh_token='))!.split(';')[0]!.slice('refresh_token='.length));
    expect(Date.now() - (await inA((tx) => tx.timeDevice.findUniqueOrThrow({ where: { id: ids.deviceA } }))).attestedAt!.getTime()).toBeLessThan(60_000);
    // A session not signed in on the app (no key) refreshes as before.
    const peerRt = await signIn('peer', 'A');
    await refresh(peerRt).expect(200);
  });

  it('integrity signals (root, emulator, ...): flagged by default; refused when the company says so; the signal cannot be taken off', async () => {
    const head = async () => (await inA((tx) => tx.timeDevice.findUniqueOrThrow({ where: { id: ids.deviceA } }))).chainHead;
    const before = await punchesOf('emp');
    const rooted = phoneA.signed({ ...offline('in', 12), signals: ['root'] }, { prev: await head() });
    // The signal taken off after signing: the signature no longer matches.
    const { signals: _dropped, ...stripped } = rooted as Item & { signals?: string[] };
    void _dropped;
    expect((await api('emp', 'post', '/time/devices/me/sync').send({ installId: phoneA.installId, nowElapsedMs: NOW_ELAPSED, nowBootId: BOOT, items: [stripped] }).expect(200)).body.results[0]).toMatchObject({ ok: false, status: 400 });
    await api('emp', 'post', '/time/devices/me/sync').send({ installId: phoneA.installId, items: [{ ...rooted, signals: ['magisk'] }] }).expect(400);
    const flagged = (await api('emp', 'post', '/time/devices/me/sync').send({ installId: phoneA.installId, nowElapsedMs: NOW_ELAPSED, nowBootId: BOOT, items: [rooted] }).expect(200)).body.results[0];
    expect(flagged).toMatchObject({ ok: true });
    expect(await punchesOf('emp')).toBe(before + 1);
    expect((await flagsOf('emp')).filter((f) => f.reason === 'integrity').map((f) => f.clientRef)).toEqual([rooted.clientRef]);
    // The company refuses them: not recorded, flagged for HR.
    const row = await inA((tx) => tx.setting.create({ data: { organizationId: org.A.id, scopeType: 'tenant', scopeId: org.A.id, key: 'attendance.device_integrity', value: 'refuse' } }));
    const refused = phoneA.signed({ ...offline('out', 11), signals: ['emulator', 'debugger'] }, { prev: await head() });
    expect((await api('emp', 'post', '/time/devices/me/sync').send({ installId: phoneA.installId, nowElapsedMs: NOW_ELAPSED, nowBootId: BOOT, items: [refused] }).expect(200)).body.results[0]).toMatchObject({ ok: false, status: 403 });
    expect(await punchesOf('emp')).toBe(before + 1);
    expect((await flagsOf('emp')).filter((f) => f.reason === 'integrity')).toHaveLength(2);
    // Binding a key from such a phone is refused too.
    const pk = newKey();
    const ch = (await api('peer', 'post', '/time/devices/me/key/challenge').send({ installId: `peer-phone-${run}` }).expect(200)).body.challenge as string;
    expect((await api('peer', 'post', '/time/devices/me/key').send({ installId: `peer-phone-${run}`, publicKey: spki(pk.publicKey), attestationKind: 'dev', attestation: 'emulator', challenge: ch, proof: sigOf(pk.privateKey, `yx-bind-v1.${ch}`), signals: ['root'] }).expect(403)).body.code).toBe('DEVICE_INTEGRITY');
    await inA((tx) => tx.setting.delete({ where: { id: row.id } }));
  });

  it('a lost phone: its punches are refused and flagged, also one taken before the loss report and sent after; one already taken gives its first result; its session ends', async () => {
    // Taken offline before the report (signed on the chain), and one sent and taken before the report.
    // The phone goes on from the last punch the server took (the refused one above is not on the server's chain).
    const serverHead = (await inA((tx) => tx.timeDevice.findUniqueOrThrow({ where: { id: ids.deviceA } }))).chainHead;
    const early = phoneA.signed(offline('in', 8), { prev: serverHead });
    const taken = (await api('emp', 'post', '/time/devices/me/sync').send({ installId: phoneA.installId, nowElapsedMs: NOW_ELAPSED, nowBootId: BOOT, items: [early] }).expect(200)).body.results[0];
    expect(taken).toMatchObject({ ok: true, accepted: true });
    const late = phoneA.signed(offline('out', 5));
    // The person reports the phone lost while binding a new one.
    await api('emp', 'post', '/time/devices/me/bind').send({ installId: `emp-new-phone-${run}`, model: 'Pixel 9', oldPhoneLost: true, reason: 'Phone lost' }).expect(201);
    expect((await inA((tx) => tx.timeDevice.findUniqueOrThrow({ where: { id: ids.deviceA } }))).status).toBe('lost');
    const before = await punchesOf('emp');
    const res = (await api('emp', 'post', '/time/devices/me/sync').send({ installId: phoneA.installId, nowElapsedMs: NOW_ELAPSED, nowBootId: BOOT, items: [early, late] }).expect(200)).body.results;
    // The one already taken: its first result. The one taken before the report but sent after: refused, flagged.
    expect(res[0]).toMatchObject({ ok: true, repeat: true, punchId: taken.punchId });
    expect(res[1]).toMatchObject({ ok: false, status: 403 });
    expect(await punchesOf('emp')).toBe(before);
    const lostFlags = (await flagsOf('emp')).filter((f) => f.reason === 'lost_device');
    expect(lostFlags.map((f) => [f.clientRef, f.accepted])).toEqual([[late.clientRef, false]]);
    // Its session cannot refresh any more (and is ended), even with a good signature.
    const ts = Math.floor(Date.now() / 1000);
    await request(server()).post('/api/v1/auth/refresh').set('Cookie', [`refresh_token=${encodeURIComponent(refreshA)}`]).set({ 'x-device-proof': sigOf(keyA.privateKey, refreshProofMessage(refreshA, ts)), 'x-device-proof-time': String(ts) }).expect(401);
    expect(await tenantPrisma.forTenant(SUPER, (tx) => tx.session.count({ where: { userId: users.emp, deviceKeyId: ids.deviceA, revokedAt: null } }))).toBe(0);
  });

  it('HR sees and reviews the flags; the employee and another company cannot', async () => {
    // The lost phone's session has ended (above): the employee signs in again on a computer.
    await signIn('emp', 'A');
    await api('emp', 'get', '/time/devices/flags').expect(403);
    const open = (await api('hrAdmin', 'get', '/time/devices/flags').expect(200)).body as { id: string; reason: string; employeeId: string }[];
    expect(open.map((f) => f.reason).sort()).toEqual(['bad_signature', 'bad_signature', 'broken_chain', 'broken_chain', 'clock_moved', 'integrity', 'integrity', 'lost_device', 'mock_location']);
    expect(open.every((f) => f.employeeId === ids.emp)).toBe(true);
    expect((await api('adminB', 'get', '/time/devices/flags').expect(200)).body).toEqual([]);
    await api('adminB', 'post', `/time/devices/flags/${open[0]!.id}/review`).expect(404);
    await api('emp', 'post', `/time/devices/flags/${open[0]!.id}/review`).expect(403);
    await api('hrAdmin', 'post', `/time/devices/flags/${open[0]!.id}/review`).expect(200);
    await api('hrAdmin', 'post', `/time/devices/flags/${open[0]!.id}/review`).expect(404);
    expect((await api('hrAdmin', 'get', '/time/devices/flags').expect(200)).body).toHaveLength(8);
    expect((await api('hrAdmin', 'get', '/time/devices/flags?all=true').expect(200)).body).toHaveLength(9);
  });

  it('a reused refresh token of a phone-bound session ends the whole session (also with a good phone signature)', async () => {
    const pk = newKey();
    const install = `peer-reuse-${run}`;
    let rt = await signIn('peer', 'A');
    const ch = (await api('peer', 'post', '/time/devices/me/key/challenge').send({ installId: install }).expect(200)).body.challenge as string;
    await api('peer', 'post', '/time/devices/me/key').send({ installId: install, publicKey: spki(pk.publicKey), attestationKind: 'dev', attestation: 'emulator', challenge: ch, proof: sigOf(pk.privateKey, `yx-bind-v1.${ch}`) }).expect(200);
    const refresh = (token: string) => {
      const t = Math.floor(Date.now() / 1000);
      return request(server()).post('/api/v1/auth/refresh').set('Cookie', [`refresh_token=${encodeURIComponent(token)}`]).set({ 'x-device-proof': sigOf(pk.privateKey, refreshProofMessage(token, t)), 'x-device-proof-time': String(t) });
    };
    const old = rt;
    const res = await refresh(rt).expect(200);
    rt = decodeURIComponent(((res.headers['set-cookie'] as unknown as string[]) ?? []).find((c) => c.startsWith('refresh_token='))!.split(';')[0]!.slice('refresh_token='.length));
    // Past the 10-second race allowance: the old token comes back (stolen and replayed with the phone's help).
    await tenantPrisma.forTenant(SUPER, (tx) => tx.refreshToken.updateMany({ where: { userId: users.peer, revokedAt: { not: null } }, data: { revokedAt: new Date(Date.now() - 60_000) } }));
    await refresh(old).expect(401);
    const session = await tenantPrisma.forTenant(SUPER, (tx) => tx.session.findFirst({ where: { userId: users.peer, deviceKeyId: { not: null } }, orderBy: { createdAt: 'desc' } }));
    expect(session!.revokedAt).not.toBeNull();
    // The current token of that session is dead too.
    await refresh(rt).expect(401);
  });
});
