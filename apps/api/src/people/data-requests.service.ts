import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { OrgSecretsCryptoService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { EmployeeHistoryService, type Viewer } from '../employee-history/employee-history.service';
import { CompanyContext, Tx, audit } from '../org-structure/org-structure.service';
import { isoDate, todayIst } from '../org-structure/org-validation';
import { has, tenantWide } from '../access/scope';
import { companyKeyHolders } from '../access/key-holders';
import { NotificationsService } from '../notifications/notifications.service';
import { OtpService, maskMobile } from '../auth/otp.service';
import { PrivacyService } from '../service-desk/privacy.service';
import { ErasureService } from './erasure.service';
import { settingFor } from './probation';
import { ProfileService } from './profile.service';
import { ANSWERED_KINDS, ASKABLE_KINDS, BOARD_LINE, ON_BEHALF_KINDS, WHILE_EMPLOYED, answerOpen, dueOn, erasureStep, extendedTo, itemsFor, keptByLaw, nomineeMatches, refFor } from './data-request-rules';
import { formatOnly } from '../common/rich-text-scope';
import { portalCandidate } from '../public-applications/public-applications.service';
import { type DsarSubject, dsarFound, dsarPack } from './data-request-modules';

// DSAR part 1 (PLT-27, YX-SEC-36; dsar-design.md, answers 3164-3173). A person asks about their own data in Me › Privacy (signed
// in, so identity is verified at once), or the privacy officer logs it for them; a logged request waits until the person
// confirms it signed in, or the officer records the documents they checked. The clock starts then. Handlers hold
// privacy.request.handle over the person (company or legal entity); a refusal needs a second person with
// privacy.request.approve who does not handle it. Nothing works while acting for someone (the tables are also closed to
// support sessions). Every step is an audit row with the request id and no personal data; the record's activity reads
// them back.
// Part 2: one checklist row per module holding the person's data (data-request-modules.ts); requests about a former
// employee, a pre-boarding hire or a candidate, logged by the officer, identity by the documents checked; a correction
// row records what was corrected. Scope is the request's legal entity (the person's, when logged): this key is held
// company-wide or per legal entity only (record-visibility). A candidate has no entity: company-wide holders only.
// Part 3: Run erasure, by a second person holding privacy.request.approve who is not the handler (answer 3168): People
// (Special data, ErasureService's per-person path) and the help desk (their words and files, answer 3172) are erased; the
// modules the law keeps are kept with the statutory list's reason and until when (shared with company deletion, answer
// 3169); someone still working here keeps everything but their help desk words. A legal hold on the person stops it.
// The answer is the erasure log. Answer 3208: someone with no sign-in confirms with a one-time code sent to the email
// or phone already on record, never one given in the request; they read it back to the officer.
// Part 4: a nominee (matching the active nominee row) or a representative asks for an employee or former employee who
// died or cannot act: one handler checks the proof documents, a nominee reads back a code sent to the nominee's own
// contact on record, and a second person with the approve key confirms; the officer hands the answer over. A candidate
// asks from their portal link and confirms with a code to their email on record (answer 3173: the Hire actions carry
// it out). A grievance's answer names the Data Protection Board. Overdue requests show on Home and are told once a day.

const HANDLE = 'privacy.request.handle';
const APPROVE = 'privacy.request.approve';
const ENTITY = 'data_request';
type Req = Prisma.DataRequestGetPayload<Record<string, never>>;
type Item = Prisma.DataRequestItemGetPayload<Record<string, never>>;
/** Who a request is about: exactly one of the three (data_requests_subject_check). */
export interface Principal {
  employeeId?: string;
  preboardingId?: string;
  candidateId?: string;
}
/** Part 4: someone asking for the person (section 3.4); a nominee must match the active nominee row. */
export interface OnBehalf {
  askedBy?: 'nominee' | 'representative';
  askerName?: string;
  askerRelation?: string;
  askerEmail?: string;
  askerPhone?: string;
}
/** Principals with no sign-in to download from: the officer downloads their answer to hand it over. */
const OFFICER_ANSWERS = ['former_employee', 'offer'];

const day = (d: Date | null) => (d ? isoDate(d) : null);

@Injectable()
export class DataRequestsService {
  private readonly logger = new Logger(DataRequestsService.name);

  constructor(
    private readonly history: EmployeeHistoryService,
    private readonly profiles: ProfileService,
    private readonly crypto: OrgSecretsCryptoService,
    private readonly notifications: NotificationsService,
    private readonly erasure: ErasureService,
    private readonly desk: PrivacyService,
    private readonly otp: OtpService,
    private readonly tenantPrisma: TenantPrismaService,
  ) {}

  private own(v: Viewer) {
    if (v.actingForOther) throw new ForbiddenException('Data requests work only in your own session, not while acting for someone or in a support session.');
  }

  private async enabled(tx: Tx, c: CompanyContext) {
    return (await settingFor(tx, c, 'privacy.dsar.enabled', { legalEntityId: '' })) === 'on';
  }

  private async mustBeOn(tx: Tx, c: CompanyContext) {
    if (!(await this.enabled(tx, c))) throw new ConflictException('Data requests are not switched on for this company. The System Admin turns them on in Settings › Directory & privacy.');
  }

  private async due(tx: Tx, c: CompanyContext, verifiedOn: string, kind: string) {
    const days = Number(await settingFor(tx, c, 'privacy.dsar.due_days', { legalEntityId: '' }));
    const grievance = Number(await settingFor(tx, c, 'privacy.dsar.grievance_days', { legalEntityId: '' }));
    return dueOn(verifiedOn, kind, days, grievance);
  }

  private async next(tx: Tx, org: string, receivedOn: string) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`dsar-ref:${org}`}, 0))`;
    const last = await tx.dataRequest.aggregate({ where: { organizationId: org }, _max: { number: true } });
    const number = (last._max.number ?? 0) + 1;
    return { number, ref: refFor(receivedOn, number) };
  }

  /** The person a request is about, with their legal entity (scope) and kind; null when outside the company. */
  private async principal(tx: Tx, c: CompanyContext, p: Principal) {
    const org = c.organizationId;
    if (p.employeeId) {
      const job = await tx.employment.findFirst({ where: { organizationId: org, employeeId: p.employeeId }, orderBy: { joinedOn: 'desc' }, select: { legalEntityId: true, exitedOn: true } });
      if (!job) return null;
      const former = Boolean(job.exitedOn && isoDate(job.exitedOn) < todayIst());
      return { kind: former ? 'former_employee' : 'employee', legalEntityId: job.legalEntityId, columns: { employeeId: p.employeeId } };
    }
    if (p.preboardingId) {
      const pb = await tx.preboarding.findFirst({ where: { organizationId: org, id: p.preboardingId }, select: { legalEntityId: true, status: true } });
      // Someone who joined is an employee now: their request is logged against the employee record.
      return pb && pb.status !== 'joined' ? { kind: 'offer', legalEntityId: pb.legalEntityId, columns: { preboardingId: p.preboardingId } } : null;
    }
    if (p.candidateId) {
      const cand = await tx.candidate.findFirst({ where: { organizationId: org, id: p.candidateId, deletedAt: null, erasedAt: null }, select: { id: true } });
      return cand ? { kind: 'candidate', legalEntityId: null, columns: { candidateId: p.candidateId } } : null;
    }
    return null;
  }

  /** The request's subject for the module readers. */
  private async subject(tx: Tx, c: CompanyContext, r: Pick<Req, 'employeeId' | 'preboardingId' | 'candidateId'>): Promise<DsarSubject> {
    const org = c.organizationId;
    if (r.employeeId) {
      const e = await tx.employee.findFirst({ where: { organizationId: org, id: r.employeeId }, select: { personId: true, userId: true } });
      const jobs = await tx.employment.findMany({ where: { organizationId: org, employeeId: r.employeeId }, select: { legalEntityId: true } });
      return { employeeId: r.employeeId, personId: e?.personId ?? null, userId: e?.userId ?? null, preboardingId: null, candidateId: null, entityIds: [...new Set(jobs.map((j) => j.legalEntityId))] };
    }
    if (r.preboardingId) {
      const pb = await tx.preboarding.findFirst({ where: { organizationId: org, id: r.preboardingId }, select: { personId: true } });
      return { employeeId: null, personId: pb?.personId ?? null, userId: null, preboardingId: r.preboardingId, candidateId: null, entityIds: [] };
    }
    return { employeeId: null, personId: null, userId: null, preboardingId: null, candidateId: r.candidateId, entityIds: [] };
  }

  /** A new request with its checklist (the modules holding the person's data); identity is set when asked signed in. */
  private async create(tx: Tx, c: CompanyContext, who: NonNullable<Awaited<ReturnType<DataRequestsService['principal']>>>, kind: string, note: string | undefined, channel: 'me_privacy' | 'logged_by_officer' | 'candidate_portal', extra: Partial<Prisma.DataRequestUncheckedCreateInput> = {}) {
    const today = todayIst();
    const { number, ref } = await this.next(tx, c.organizationId, today);
    const signedIn = channel === 'me_privacy';
    const r = await tx.dataRequest.create({
      data: {
        organizationId: c.organizationId,
        number,
        ref,
        kind,
        principalKind: who.kind,
        ...who.columns,
        legalEntityId: who.legalEntityId,
        channel,
        // A candidate's own request from their portal link: nobody logged it.
        loggedBy: c.userId,
        ...extra,
        status: signedIn ? 'collecting' : 'verifying_identity',
        noteSealed: note?.trim() ? this.crypto.encrypt(note.trim()) : null,
        ...(signedIn ? { identityMethod: 'signed_in', identityBy: c.userId, identityAt: new Date(), dueOn: new Date(`${await this.due(tx, c, today, kind)}T00:00:00Z`) } : {}),
      },
    });
    // Counts only: what is in each module is read when the answer is made, with the person's own view.
    const found = await dsarFound(tx, c, await this.subject(tx, c, r), signedIn);
    await tx.dataRequestItem.createMany({ data: itemsFor(kind, found).map((i) => ({ organizationId: c.organizationId, requestId: r.id, ...i })) });
    await audit(tx, c, 'privacy.request.logged', ENTITY, r.id, { ref, kind, channel, principal: who.kind });
    if (signedIn) await audit(tx, c, 'privacy.request.identity_verified', ENTITY, r.id, { ref, method: 'signed_in' });
    return r;
  }

  /** Moves a request from one state to another only if nobody changed it meanwhile. */
  private async move(tx: Tx, org: string, r: Req, data: Prisma.DataRequestUpdateManyMutationInput) {
    const n = await tx.dataRequest.updateMany({ where: { organizationId: org, id: r.id, version: r.version }, data: { ...data, version: { increment: 1 } } });
    if (n.count !== 1) throw new ConflictException('Someone changed this request. Reload and try again.');
  }

  private async tell(c: CompanyContext, userId: string | null, r: Req, text: string) {
    if (!userId) return;
    // Answer 3167: the message carries no data and no link that works without signing in.
    const body = `Your data request ${r.ref} ${text} Sign in to YukthiX and open Me › Privacy to see it.`;
    await this.notifications.notifySystem({ organizationId: c.organizationId, isSuperAdmin: false }, [userId], 'privacy.request.update', { entityType: ENTITY, entityId: r.id, contextText: body, linkPath: '/yx/me/privacy' }, { subject: `Your data request ${r.ref}`, html: `<p>${body}</p>` });
  }

  // ------------------------------------------------------------------------------------------------ the person

  private async mine_(tx: Tx, c: CompanyContext, v: Viewer) {
    const own = await this.history.ownEmployeeId(tx, c, v);
    if (!own) throw new NotFoundException('You have no employee record in this company.');
    return own;
  }

  /** Me › Privacy: whether the company takes requests, its officer's contact, and my requests. */
  async mine(ctx: TenantContext, v: Viewer) {
    this.own(v);
    return this.history.run(ctx, async (tx, c) => {
      const own = await this.mine_(tx, c, v);
      // A nominee's or representative's request is theirs, not the person's (the officer hands its answer over).
      const rows = await tx.dataRequest.findMany({ where: { organizationId: c.organizationId, employeeId: own, askedBy: null }, orderBy: { number: 'desc' }, take: 50 });
      const now = new Date();
      return {
        enabled: await this.enabled(tx, c),
        officerContact: (await settingFor(tx, c, 'privacy.dsar.officer_contact', { legalEntityId: '' })) || null,
        requests: rows.map((r) => ({
          id: r.id,
          ref: r.ref,
          kind: r.kind,
          status: r.status,
          outcome: r.outcome,
          refusalReason: r.refusalReason,
          receivedAt: r.receivedAt.toISOString(),
          dueOn: day(r.extendedTo ?? r.dueOn),
          // A logged request waits for the person to confirm it is theirs.
          canConfirm: r.status === 'verifying_identity',
          canDownload: (ANSWERED_KINDS as readonly string[]).includes(r.kind) && r.outcome !== 'refused' && answerOpen(r.responseReadyAt, now),
          reply: this.replyOf(r),
        })),
      };
    });
  }

  /** Part 4: a grievance's answer once it is ready, with the line naming the Data Protection Board. */
  private replyOf(r: Req) {
    return r.kind === 'grievance' && r.replySealed && r.outcome !== 'refused' ? { text: this.crypto.decrypt(r.replySealed), board: BOARD_LINE } : null;
  }

  async ask(ctx: TenantContext, v: Viewer, body: { kind: string; note?: string }) {
    this.own(v);
    if (!(ASKABLE_KINDS as readonly string[]).includes(body.kind)) throw new BadRequestException('Choose what you are asking for from the list.');
    return this.history.run(ctx, async (tx, c) => {
      await this.mustBeOn(tx, c);
      const own = await this.mine_(tx, c, v);
      if (await tx.dataRequest.findFirst({ where: { organizationId: c.organizationId, employeeId: own, askedBy: null, kind: body.kind, status: { not: 'closed' } }, select: { id: true } }))
        throw new ConflictException('You already have an open request of this kind. It is answered first.');
      const r = await this.create(tx, c, (await this.principal(tx, c, { employeeId: own }))!, body.kind, body.note, 'me_privacy');
      return { id: r.id, ref: r.ref, dueOn: day(r.dueOn) };
    });
  }

  /** The person confirms, signed in, a request the officer logged for them: identity verified, the clock starts. */
  async confirm(ctx: TenantContext, v: Viewer, id: string) {
    this.own(v);
    return this.history.run(ctx, async (tx, c) => {
      const own = await this.mine_(tx, c, v);
      const r = await tx.dataRequest.findFirst({ where: { organizationId: c.organizationId, id, employeeId: own, askedBy: null } });
      if (!r) throw new NotFoundException('No such request.');
      if (r.status !== 'verifying_identity') throw new ConflictException('This request is already confirmed.');
      const due = await this.due(tx, c, todayIst(), r.kind);
      await this.move(tx, c.organizationId, r, { status: 'collecting', identityMethod: 'signed_in', identityBy: c.userId, identityAt: new Date(), dueOn: new Date(`${due}T00:00:00Z`) });
      await audit(tx, c, 'privacy.request.identity_verified', ENTITY, r.id, { ref: r.ref, method: 'signed_in' });
      return { id, dueOn: due };
    });
  }

  /**
   * Answer 3167: the answer, signed in, for 30 days after it is ready. Access: my data file, each collected module
   * (read in my own session) and the company's summary. Correction: what was corrected in each module.
   */
  async answer(ctx: TenantContext, v: Viewer, id: string) {
    this.own(v);
    const r = await this.history.run(ctx, async (tx, c) => {
      const own = await this.mine_(tx, c, v);
      const r = await tx.dataRequest.findFirst({ where: { organizationId: c.organizationId, id, employeeId: own, askedBy: null } });
      if (!r || !(ANSWERED_KINDS as readonly string[]).includes(r.kind) || r.outcome === 'refused' || !answerOpen(r.responseReadyAt, new Date())) throw new NotFoundException('There is no answer to download for this request.');
      const body = await this.answerOf(tx, c, r, true);
      await audit(tx, c, 'privacy.request.downloaded', ENTITY, r.id, { ref: r.ref });
      return { kind: r.kind, body };
    });
    if (r.kind !== 'access') return r.body;
    // My data file (People) first, as Me › Privacy gives it; then the other modules.
    const { people: _people, ...rest } = r.body;
    return { ...(await this.profiles.myData(ctx, v)), ...rest, request: r.body.request };
  }

  /** The answer of a ready request: the modules marked done (access), or the corrections (correction). */
  private async answerOf(tx: Tx, c: CompanyContext, r: Req, self: boolean): Promise<Record<string, unknown> & { request: string }> {
    const items = await tx.dataRequestItem.findMany({ where: { organizationId: c.organizationId, requestId: r.id }, orderBy: { module: 'asc' } });
    const head = { request: r.ref, company: (await tx.organization.findUnique({ where: { id: c.organizationId }, select: { name: true } }))?.name ?? null, exportedOn: todayIst() };
    if (r.kind === 'erasure')
      return { ...head, erasure: items.map((i) => ({ module: i.module, result: i.state === 'done' ? 'Erased' : i.state === 'blocked' ? 'Kept' : 'Not done', what: i.erasedNote, why: i.keptReason })) };
    if (r.kind === 'correction')
      return { ...head, corrections: items.map((i) => ({ module: i.module, result: i.state === 'done' ? 'Corrected' : 'Not corrected', what: i.correctedSealed ? this.crypto.decrypt(i.correctedSealed) : null, why: i.keptReason })) };
    const done = items.filter((i) => i.state === 'done').map((i) => i.module);
    const kept = items.filter((i) => i.state === 'blocked').map((i) => ({ module: i.module, why: i.keptReason }));
    const summary = await settingFor(tx, c, 'privacy.dsar.processing_summary', { legalEntityId: '' });
    return { ...head, ...(await dsarPack(tx, c, await this.subject(tx, c, r), done, self)), notIncluded: kept, howWeUseYourData: summary || null };
  }

  // ------------------------------------------------------------------------------------------------ the officer

  private handler(v: Viewer) {
    this.own(v);
    if (!has(v, HANDLE)) throw new ForbiddenException('Data requests need the privacy request key.');
  }

  /** Who may open the list and a record: a handler, or the second person (approve) who decides refusals and erasures. */
  private reader(v: Viewer) {
    this.own(v);
    if (!has(v, HANDLE) && !has(v, APPROVE)) throw new ForbiddenException('Data requests need the privacy request key.');
    return has(v, HANDLE) ? HANDLE : APPROVE;
  }

  /** A request this handler reaches (same 404 as an unknown one), never their own. */
  private async load(tx: Tx, c: CompanyContext, v: Viewer, id: string, key: typeof HANDLE | typeof APPROVE = HANDLE) {
    const r = await tx.dataRequest.findFirst({ where: { organizationId: c.organizationId, id } });
    if (!r || !this.inScope(v, key, r.legalEntityId)) throw new NotFoundException('No such request.');
    if (r.employeeId && (await this.history.ownEmployeeId(tx, c, v)) === r.employeeId) throw new ForbiddenException('Someone else handles your own data request.');
    return r;
  }

  /** The key held company-wide, or over the request's legal entity (the only scopes this key has). */
  private inScope(v: Viewer, key: string, legalEntityId: string | null) {
    return tenantWide(v, key) || (Boolean(legalEntityId) && (v.scopes.get(key) ?? []).some((g) => g.type === 'legal_entity' && g.id === legalEntityId));
  }

  private async names(tx: Tx, org: string, rows: Pick<Req, 'employeeId' | 'preboardingId' | 'candidateId'>[], userIds: (string | null)[]) {
    const ids = <K extends 'employeeId' | 'preboardingId' | 'candidateId'>(k: K) => [...new Set(rows.map((r) => r[k]).filter((x): x is string => Boolean(x)))];
    const emps = await tx.employee.findMany({ where: { organizationId: org, id: { in: ids('employeeId') } }, select: { id: true, givenName: true, familyName: true, preferredName: true } });
    const pbs = await tx.preboarding.findMany({ where: { organizationId: org, id: { in: ids('preboardingId') } }, select: { id: true, personId: true } });
    const persons = new Map((await tx.person.findMany({ where: { organizationId: org, id: { in: pbs.map((p) => p.personId) } }, select: { id: true, givenName: true, familyName: true, preferredName: true } })).map((p) => [p.id, p]));
    const cands = await tx.candidate.findMany({ where: { organizationId: org, id: { in: ids('candidateId') } }, select: { id: true, name: true } });
    const users = await tx.user.findMany({ where: { organizationId: org, id: { in: [...new Set(userIds.filter((u): u is string => Boolean(u)))] } }, select: { id: true, name: true, email: true } });
    const full = (e: { givenName: string; familyName: string | null; preferredName: string | null }) => [e.preferredName ?? e.givenName, e.familyName].filter(Boolean).join(' ');
    const who = new Map<string, string>([...emps.map((e) => [e.id, full(e)] as const), ...pbs.filter((p) => persons.has(p.personId)).map((p) => [p.id, full(persons.get(p.personId)!)] as const), ...cands.map((x) => [x.id, x.name] as const)]);
    return {
      of: (r: Pick<Req, 'employeeId' | 'preboardingId' | 'candidateId'>) => who.get((r.employeeId ?? r.preboardingId ?? r.candidateId)!) ?? 'Someone who has left',
      user: new Map(users.map((u) => [u.id, u.name ?? u.email])),
    };
  }

  private row(r: Req, n: Awaited<ReturnType<DataRequestsService['names']>>) {
    return {
      id: r.id,
      ref: r.ref,
      kind: r.kind,
      principal: n.of(r),
      principalKind: r.principalKind,
      channel: r.channel,
      receivedAt: r.receivedAt.toISOString(),
      dueOn: day(r.extendedTo ?? r.dueOn),
      status: r.status,
      outcome: r.outcome,
      assignee: r.assigneeUserId ? (n.user.get(r.assigneeUserId) ?? null) : null,
      assigneeUserId: r.assigneeUserId,
      askedBy: r.askedBy,
    };
  }

  /** The list: every request about someone this handler reaches today (their legal entity, or the whole company). */
  async list(ctx: TenantContext, v: Viewer) {
    this.reader(v);
    return this.history.run(ctx, async (tx, c) => {
      const all = await tx.dataRequest.findMany({ where: { organizationId: c.organizationId }, orderBy: { number: 'desc' }, take: 500 });
      const own = await this.history.ownEmployeeId(tx, c, v);
      const rows = all.filter((r) => (this.inScope(v, HANDLE, r.legalEntityId) || this.inScope(v, APPROVE, r.legalEntityId)) && !(own && r.employeeId === own));
      const n = await this.names(tx, c.organizationId, rows, rows.map((r) => r.assigneeUserId));
      return { enabled: await this.enabled(tx, c), today: todayIst(), rows: rows.map((r) => this.row(r, n)) };
    });
  }

  /**
   * People the handler may log a request for, by name: employees and former employees, pre-boarding hires who have not
   * joined, and (company-wide holders only) candidates. Each in the handler's scope, never the handler.
   */
  async people(ctx: TenantContext, v: Viewer, q: string) {
    this.handler(v);
    const term = q.trim();
    if (term.length < 2) return [];
    return this.history.run(ctx, async (tx, c) => {
      const org = c.organizationId;
      const like = { contains: term, mode: 'insensitive' as const };
      const byName = { OR: [{ givenName: like }, { familyName: like }, { preferredName: like }] };
      const own = await this.history.ownEmployeeId(tx, c, v);
      const out: { id: string; name: string; kind: string }[] = [];
      for (const e of await tx.employee.findMany({ where: { organizationId: org, ...byName }, select: { id: true, givenName: true, familyName: true, preferredName: true }, take: 50 })) {
        if (e.id === own) continue;
        const who = await this.principal(tx, c, { employeeId: e.id });
        if (who && this.inScope(v, HANDLE, who.legalEntityId)) out.push({ id: e.id, name: [e.preferredName ?? e.givenName, e.familyName].filter(Boolean).join(' '), kind: who.kind });
      }
      const persons = await tx.person.findMany({ where: { organizationId: org, ...byName }, select: { id: true, givenName: true, familyName: true, preferredName: true }, take: 50 });
      for (const pb of await tx.preboarding.findMany({ where: { organizationId: org, personId: { in: persons.map((p) => p.id) }, status: { not: 'joined' } }, select: { id: true, personId: true, legalEntityId: true } })) {
        const p = persons.find((x) => x.id === pb.personId)!;
        if (this.inScope(v, HANDLE, pb.legalEntityId)) out.push({ id: pb.id, name: [p.preferredName ?? p.givenName, p.familyName].filter(Boolean).join(' '), kind: 'offer' });
      }
      if (tenantWide(v, HANDLE))
        for (const x of await tx.candidate.findMany({ where: { organizationId: org, name: like, deletedAt: null, erasedAt: null }, select: { id: true, name: true }, take: 20 })) out.push({ id: x.id, name: x.name, kind: 'candidate' });
      return out.slice(0, 30);
    });
  }

  /** The record: the request, its checklist, and its activity from the audit log. */
  async record(ctx: TenantContext, v: Viewer, id: string) {
    const key = this.reader(v);
    return this.history.run(ctx, async (tx, c) => {
      const r = await this.load(tx, c, v, id, key);
      const items = await tx.dataRequestItem.findMany({ where: { organizationId: c.organizationId, requestId: r.id }, orderBy: { module: 'asc' } });
      const plan = r.kind === 'erasure' && r.status === 'collecting' ? await this.erasurePlan(tx, c, r, items) : null;
      const log = await tx.auditLog.findMany({ where: { organizationId: c.organizationId, entityType: ENTITY, entityId: r.id }, orderBy: { createdAt: 'desc' }, take: 100, select: { id: true, action: true, actorUserId: true, actorName: true, createdAt: true } });
      const n = await this.names(tx, c.organizationId, [r], [r.assigneeUserId, r.identityBy, r.loggedBy, r.proofBy, r.secondCheckBy]);
      const today = todayIst();
      return {
        ...this.row(r, n),
        today,
        version: r.version,
        note: r.noteSealed ? this.crypto.decrypt(r.noteSealed) : null,
        identity: r.identityMethod ? { method: r.identityMethod, by: n.user.get(r.identityBy ?? '') ?? null, at: r.identityAt!.toISOString() } : null,
        originalDueOn: day(r.dueOn),
        extendedTo: day(r.extendedTo),
        extensionReason: r.extensionReason,
        refusalReason: r.refusalReason,
        canRefuse: has(v, APPROVE) && r.assigneeUserId !== c.userId && r.status !== 'closed',
        canWork: has(v, HANDLE),
        items: items.map((i: Item) => ({ id: i.id, module: i.module, action: i.action, state: i.state, keptReason: i.keptReason, records: i.records, corrected: i.correctedSealed ? this.crypto.decrypt(i.correctedSealed) : null, erased: i.erasedNote, doneAt: i.doneAt?.toISOString() ?? null, ...(plan?.rows.get(i.id) ?? {}) })),
        // Part 3: what Run erasure would do, and whether this person may run it (the second person, never the handler).
        erasure: plan && {
          hold: plan.hold,
          canRun: has(v, APPROVE) && Boolean(r.assigneeUserId) && r.assigneeUserId !== c.userId && !plan.hold && [...plan.rows.values()].some((x) => x.step !== 'by_hand' && x.todo),
        },
        identityCode: r.status === 'verifying_identity' && (r.askedBy === 'nominee' ? !r.nomineeCodeAt : !r.askedBy && OFFICER_ANSWERS.includes(r.principalKind)) ? await this.codeTargets(tx, c, r) : null,
        onBehalf: r.askedBy ? await this.onBehalfOf(tx, c, v, r, n.user) : null,
        reply: this.replyOf(r),
        // Answer 3173: a candidate's request is carried out by Hire's data rights actions on their record.
        candidateId: r.candidateId,
        // No sign-in to download with: the officer downloads the answer to hand it over (access and correction only).
        canDownloadAnswer: (OFFICER_ANSWERS.includes(r.principalKind) || Boolean(r.askedBy)) && (ANSWERED_KINDS as readonly string[]).includes(r.kind) && r.outcome !== 'refused' && answerOpen(r.responseReadyAt, new Date()),
        activity: log.map((a) => ({ id: a.id, action: a.action, actor: a.actorName ?? 'YukthiX', at: a.createdAt.toISOString() })),
      };
    });
  }

  /** Part 4: who asks for the person, and where the two checks (and a nominee's code) stand. */
  private async onBehalfOf(tx: Tx, c: CompanyContext, v: Viewer, r: Req, users: Map<string, string>) {
    const nominee = r.byNomineeId ? await tx.privacyNominee.findFirst({ where: { organizationId: c.organizationId, id: r.byNomineeId }, select: { name: true, relation: true } }) : null;
    const asker = r.askerSealed ? (JSON.parse(this.crypto.decrypt(r.askerSealed)) as { name: string; relation: string; contact: string | null }) : null;
    const codeDone = r.askedBy !== 'nominee' || Boolean(r.nomineeCodeAt);
    return {
      askedBy: r.askedBy,
      name: nominee?.name ?? asker?.name ?? '',
      relation: nominee?.relation ?? asker?.relation ?? '',
      contact: asker?.contact ?? null,
      proof: r.proofBy ? { by: users.get(r.proofBy) ?? null, at: r.proofAt!.toISOString() } : null,
      nomineeCode: r.askedBy === 'nominee' ? Boolean(r.nomineeCodeAt) : null,
      secondBy: r.secondCheckBy ? (users.get(r.secondCheckBy) ?? null) : null,
      canSecondCheck: r.status === 'verifying_identity' && has(v, APPROVE) && Boolean(r.proofBy) && r.proofBy !== c.userId && codeDone,
    };
  }

  /** Part 4 (section 3.4): the nominee must match the active nominee row, else nothing is logged. */
  private async asker(tx: Tx, c: CompanyContext, who: { kind: string; columns: Principal }, kind: string, b: OnBehalf): Promise<Partial<Prisma.DataRequestUncheckedCreateInput>> {
    if (!b.askedBy) return {};
    if (!['employee', 'former_employee'].includes(who.kind)) throw new BadRequestException('A nominee or a representative asks only for an employee or a former employee.');
    if (!(ON_BEHALF_KINDS as readonly string[]).includes(kind)) throw new BadRequestException('A nominee or a representative asks for a copy of the data or its erasure.');
    const name = b.askerName?.trim() ?? '';
    const relation = b.askerRelation?.trim() ?? '';
    if (name.length < 2 || relation.length < 2) throw new BadRequestException('Enter the name and relation of the person asking.');
    if (b.askedBy === 'nominee') {
      const row = await tx.privacyNominee.findFirst({ where: { organizationId: c.organizationId, employeeId: who.columns.employeeId!, endedAt: null } });
      if (!row || !nomineeMatches(row, { name, relation, email: b.askerEmail, phone: b.askerPhone }))
        throw new ConflictException('This does not match the nominee on record (name, relation, and email or phone). Nothing was logged.');
      return { askedBy: 'nominee', byNomineeId: row.id };
    }
    const contact = [b.askerEmail?.trim(), b.askerPhone?.trim()].filter(Boolean).join(' · ') || null;
    return { askedBy: 'representative', askerSealed: this.crypto.encrypt(JSON.stringify({ name, relation, contact })) };
  }

  /**
   * Answer 3166: a letter, an email to the officer or a call, logged for someone in scope. An employee confirms it signed
   * in; anyone else (a former employee, a pre-boarding hire, a candidate) is verified by the documents the officer checks.
   */
  async log(ctx: TenantContext, v: Viewer, body: Principal & OnBehalf & { kind: string; note?: string }) {
    this.handler(v);
    if (!(ASKABLE_KINDS as readonly string[]).includes(body.kind)) throw new BadRequestException('Choose the kind of request from the list.');
    if ([body.employeeId, body.preboardingId, body.candidateId].filter(Boolean).length !== 1) throw new BadRequestException('Choose whose data it is.');
    const made = await this.history.run(ctx, async (tx, c) => {
      await this.mustBeOn(tx, c);
      const who = await this.principal(tx, c, body);
      if (!who || !this.inScope(v, HANDLE, who.legalEntityId)) throw new NotFoundException('Person not found');
      if (body.employeeId && (await this.history.ownEmployeeId(tx, c, v)) === body.employeeId) throw new ForbiddenException('Ask for your own data in Me › Privacy.');
      const extra = await this.asker(tx, c, who, body.kind, body);
      const r = await this.create(tx, c, who, body.kind, body.note, 'logged_by_officer', extra);
      return { r, c, user: await this.signIn(tx, c, r) };
    });
    // The confirmation goes only to the person's own sign-in on record, never to an address given in the request.
    await this.tell(made.c, made.user, made.r, 'was logged for you. Confirm it is yours so we can start.');
    return { id: made.r.id, ref: made.r.ref, notified: Boolean(made.user) };
  }

  /** The person's own sign-in, when they are a current employee (everyone else has none to be told on). */
  private async signIn(tx: Tx, c: CompanyContext, r: Req) {
    // A nominee's or representative's request is not the person's to confirm or be told about.
    if (r.principalKind !== 'employee' || !r.employeeId || r.askedBy) return null;
    return (await tx.employee.findFirst({ where: { organizationId: c.organizationId, id: r.employeeId }, select: { userId: true } }))?.userId ?? null;
  }

  /** Former employees and pre-boarding hires have no sign-in: the officer downloads the answer to hand it over. */
  async officerAnswer(ctx: TenantContext, v: Viewer, id: string) {
    this.handler(v);
    return this.history.run(ctx, async (tx, c) => {
      const r = await this.load(tx, c, v, id);
      if (r.principalKind === 'candidate') throw new ConflictException("A candidate's data is exported from Hire (the candidate's Data rights), not from here.");
      if (!OFFICER_ANSWERS.includes(r.principalKind) && !r.askedBy) throw new ConflictException('The person downloads this answer signed in, in Me › Privacy.');
      if (!(ANSWERED_KINDS as readonly string[]).includes(r.kind) || r.outcome === 'refused' || !answerOpen(r.responseReadyAt, new Date())) throw new NotFoundException('There is no answer to download for this request.');
      const body = await this.answerOf(tx, c, r, false);
      await audit(tx, c, 'privacy.request.answer_downloaded', ENTITY, r.id, { ref: r.ref, by: 'officer' });
      return body;
    });
  }

  /** No sign-in to confirm with: the handler records the documents they checked (identity verified, the clock starts). */
  async documentsChecked(ctx: TenantContext, v: Viewer, id: string, version: number) {
    this.handler(v);
    return this.history.run(ctx, async (tx, c) => {
      const r = await this.load(tx, c, v, id);
      if (r.version !== version) throw new ConflictException('Someone changed this request. Reload and try again.');
      if (r.status !== 'verifying_identity') throw new ConflictException('Identity is already verified.');
      // Part 4: a nominee's or representative's proof (a death or medical certificate) is checked by two people.
      if (r.askedBy) {
        if (r.proofBy) throw new ConflictException('The documents are checked once already: a second person with the approve key confirms them.');
        await this.move(tx, c.organizationId, r, { proofBy: c.userId, proofAt: new Date() });
        await audit(tx, c, 'privacy.request.proof_checked', ENTITY, r.id, { ref: r.ref, askedBy: r.askedBy });
        return { id, dueOn: null, secondCheck: true };
      }
      const due = await this.due(tx, c, todayIst(), r.kind);
      await this.move(tx, c.organizationId, r, { status: 'collecting', identityMethod: 'documents_checked', identityBy: c.userId, identityAt: new Date(), dueOn: new Date(`${due}T00:00:00Z`) });
      await audit(tx, c, 'privacy.request.identity_verified', ENTITY, r.id, { ref: r.ref, method: 'documents_checked' });
      return { id, dueOn: due };
    });
  }

  /** Answer 3168: the second person (approve key, not the first checker) accepts a nominee's or representative's request. */
  async secondCheck(ctx: TenantContext, v: Viewer, id: string, version: number) {
    this.own(v);
    if (!has(v, APPROVE)) throw new ForbiddenException("Accepting a nominee's or a representative's request needs a second person with the approve key.");
    return this.history.run(ctx, async (tx, c) => {
      const r = await this.load(tx, c, v, id, APPROVE);
      if (r.version !== version) throw new ConflictException('Someone changed this request. Reload and try again.');
      if (r.status !== 'verifying_identity') throw new ConflictException('Identity is already verified.');
      if (!r.askedBy) throw new ConflictException("Only a nominee's or a representative's request needs a second check.");
      if (!r.proofBy) throw new ConflictException('The handler checks the documents first.');
      if (r.proofBy === c.userId) throw new ForbiddenException('You checked the documents: someone else confirms them.');
      if (r.askedBy === 'nominee' && !r.nomineeCodeAt) throw new ConflictException("The nominee reads back the one-time code sent to the nominee's contact on record first.");
      const due = await this.due(tx, c, todayIst(), r.kind);
      await this.move(tx, c.organizationId, r, { status: 'collecting', identityMethod: 'documents_checked', identityBy: r.proofBy, identityAt: new Date(), secondCheckBy: c.userId, dueOn: new Date(`${due}T00:00:00Z`) });
      await audit(tx, c, 'privacy.request.identity_verified', ENTITY, r.id, { ref: r.ref, method: 'documents_checked', checks: 2 });
      return { id, dueOn: due };
    });
  }

  /** Hand the request to a handler (or take it): only someone holding the key for the whole company, or yourself. */
  async assign(ctx: TenantContext, v: Viewer, id: string, body: { userId: string; version: number }) {
    this.handler(v);
    return this.history.run(ctx, async (tx, c) => {
      const r = await this.load(tx, c, v, id);
      if (r.version !== body.version) throw new ConflictException('Someone changed this request. Reload and try again.');
      if (r.status === 'closed') throw new ConflictException('This request is closed.');
      if (body.userId !== c.userId && !(await companyKeyHolders(tx, c.organizationId, HANDLE, todayIst())).includes(body.userId)) throw new BadRequestException('Choose someone who handles data requests.');
      await this.move(tx, c.organizationId, r, { assigneeUserId: body.userId });
      await audit(tx, c, 'privacy.request.assigned', ENTITY, r.id, { ref: r.ref, to: body.userId });
      return { id };
    });
  }

  /** A checklist row done, or blocked with the reason (kept by law, a legal hold, a policy). */
  async item(ctx: TenantContext, v: Viewer, id: string, itemId: string, body: { state: 'done' | 'blocked'; keptReason?: string; corrected?: string; version: number }) {
    this.handler(v);
    return this.history.run(ctx, async (tx, c) => {
      const r = await this.load(tx, c, v, id);
      if (r.version !== body.version) throw new ConflictException('Someone changed this request. Reload and try again.');
      if (r.status !== 'collecting') throw new ConflictException(r.status === 'verifying_identity' ? 'Verify identity first: nothing is collected before.' : 'The answer is already ready.');
      const reason = body.keptReason?.trim();
      if (body.state === 'blocked' && !reason) throw new BadRequestException('Say why this is kept or cannot be done.');
      const row = await tx.dataRequestItem.findFirst({ where: { organizationId: c.organizationId, requestId: r.id, id: itemId }, select: { action: true, module: true } });
      if (!row) throw new NotFoundException('No such item.');
      if (row.action === 'erase' && erasureStep(r.principalKind, row.module).step !== 'by_hand') throw new ConflictException('Run erasure does this one: a second person runs it.');
      // A correction row records what was corrected (the person reads it in the answer).
      const corrected = body.corrected?.trim();
      if (row.action === 'correct' && body.state === 'done' && !corrected) throw new BadRequestException('Say what was corrected.');
      const n = await tx.dataRequestItem.updateMany({ where: { organizationId: c.organizationId, requestId: r.id, id: itemId, state: 'todo' }, data: { state: body.state, keptReason: body.state === 'blocked' ? reason!.slice(0, 200) : null, correctedSealed: row.action === 'correct' && body.state === 'done' ? this.crypto.encrypt(corrected!) : null, doneBy: c.userId, doneAt: new Date() } });
      if (n.count !== 1) throw new ConflictException('This item is already done.');
      await this.move(tx, c.organizationId, r, {});
      const it = await tx.dataRequestItem.findFirstOrThrow({ where: { organizationId: c.organizationId, id: itemId }, select: { module: true } });
      await audit(tx, c, 'privacy.request.item_done', ENTITY, r.id, { ref: r.ref, module: it.module, state: body.state });
      return { id };
    });
  }

  /** One extension, with a reason from the list, never past the outer limit; the person is told. */
  async extend(ctx: TenantContext, v: Viewer, id: string, body: { reason: string; version: number }) {
    this.handler(v);
    const done = await this.history.run(ctx, async (tx, c) => {
      const r = await this.load(tx, c, v, id);
      if (r.version !== body.version) throw new ConflictException('Someone changed this request. Reload and try again.');
      if (r.status !== 'collecting') throw new ConflictException('Only a request being collected can be extended.');
      if (r.extendedTo) throw new ConflictException('This request was extended once already.');
      const days = Number(await settingFor(tx, c, r.kind === 'grievance' ? 'privacy.dsar.grievance_days' : 'privacy.dsar.due_days', { legalEntityId: '' }));
      const to = extendedTo(isoDate(r.identityAt!), isoDate(r.dueOn!), days);
      if (!to) throw new ConflictException('The legal outer limit is reached: this request cannot be extended.');
      await this.move(tx, c.organizationId, r, { extendedTo: new Date(`${to}T00:00:00Z`), extensionReason: body.reason });
      await audit(tx, c, 'privacy.request.extended', ENTITY, r.id, { ref: r.ref, reason: body.reason, to });
      return { r, c, user: await this.signIn(tx, c, r), to };
    });
    await this.tell(done.c, done.user, done.r, `needs more time; the answer is now due by ${done.to}.`);
    return { id, extendedTo: done.to };
  }

  /** Every checklist row done or blocked: the answer is ready and the person is told to sign in for it. */
  async ready(ctx: TenantContext, v: Viewer, id: string, version: number, reply?: string) {
    this.handler(v);
    const done = await this.history.run(ctx, async (tx, c) => {
      const r = await this.load(tx, c, v, id);
      if (r.version !== version) throw new ConflictException('Someone changed this request. Reload and try again.');
      if (r.status !== 'collecting') throw new ConflictException('Only a request being collected can be answered.');
      const open = await tx.dataRequestItem.count({ where: { organizationId: c.organizationId, requestId: r.id, state: 'todo' } });
      if (open) throw new ConflictException(`${open} ${open === 1 ? 'module is' : 'modules are'} still to do. Mark each done, or blocked with the reason.`);
      // Part 4: a grievance is answered in words; the person reads it with the Data Protection Board line.
      // Answer 3328: the answer is written in the editor, formatting only (legal and confidential); plain text stays as written.
      const text = r.kind === 'grievance' ? formatOnly(reply ?? '', { label: 'the answer to the complaint', min: 10, max: 4000 })!.html!.trim() : '';
      await this.move(tx, c.organizationId, r, { status: 'response_ready', responseReadyAt: new Date(), ...(r.kind === 'grievance' ? { replySealed: this.crypto.encrypt(text) } : {}) });
      await audit(tx, c, 'privacy.request.response_ready', ENTITY, r.id, { ref: r.ref });
      return { r, c, user: await this.signIn(tx, c, r) };
    });
    await this.tell(done.c, done.user, done.r, 'has an answer.');
    return { id };
  }

  async close(ctx: TenantContext, v: Viewer, id: string, version: number) {
    this.handler(v);
    return this.history.run(ctx, async (tx, c) => {
      const r = await this.load(tx, c, v, id);
      if (r.version !== version) throw new ConflictException('Someone changed this request. Reload and try again.');
      if (r.status !== 'response_ready') throw new ConflictException('Mark the answer ready before closing.');
      const blocked = await tx.dataRequestItem.count({ where: { organizationId: c.organizationId, requestId: r.id, state: 'blocked' } });
      const outcome = blocked ? 'partly_done' : 'done';
      await this.move(tx, c.organizationId, r, { status: 'closed', outcome, closedAt: new Date() });
      await audit(tx, c, 'privacy.request.closed', ENTITY, r.id, { ref: r.ref, outcome });
      return { id, outcome };
    });
  }

  /** Answer 3168: a refusal is decided by a second person holding the approve key, never the request's handler. */
  async refuse(ctx: TenantContext, v: Viewer, id: string, body: { reason: string; version: number }) {
    this.own(v);
    if (!has(v, APPROVE)) throw new ForbiddenException('Refusing a data request needs a second person with the approve key.');
    const done = await this.history.run(ctx, async (tx, c) => {
      const r = await this.load(tx, c, v, id, APPROVE);
      if (r.version !== body.version) throw new ConflictException('Someone changed this request. Reload and try again.');
      if (r.status === 'closed') throw new ConflictException('This request is closed.');
      if (r.assigneeUserId === c.userId) throw new ForbiddenException('You handle this request: someone else decides a refusal.');
      if (body.reason === 'identity_not_verified' && r.status !== 'verifying_identity') throw new BadRequestException('Identity is already verified.');
      await this.move(tx, c.organizationId, r, { status: 'closed', outcome: 'refused', refusalReason: body.reason, closedAt: new Date() });
      await audit(tx, c, 'privacy.request.refused', ENTITY, r.id, { ref: r.ref, reason: body.reason });
      return { r, c, user: await this.signIn(tx, c, r) };
    });
    await this.tell(done.c, done.user, done.r, 'was refused, with the reason.');
    return { id };
  }

  // ------------------------------------------------------------------------------------------------ part 3: erasure

  /** A legal hold on the person stops an erasure: an audit legal hold, a performance dispute on hold, a Hire hold. */
  private async holdOn(tx: Tx, c: CompanyContext, r: Req, personId: string | null): Promise<string | null> {
    const org = c.organizationId;
    // A company-wide audit hold (no named person) may cover anyone's records, so it blocks every erasure.
    const wide = await tx.auditLegalHold.findFirst({ where: { organizationId: org, employeeId: null, releasedAt: null }, select: { caseRef: true } });
    if (wide) return wide.caseRef;
    if (r.candidateId) return (await tx.candidate.findFirst({ where: { organizationId: org, id: r.candidateId }, select: { legalHoldAt: true } }))?.legalHoldAt ? 'Hire legal hold' : null;
    const employees = personId ? (await tx.employee.findMany({ where: { organizationId: org, personId }, select: { id: true } })).map((e) => e.id) : [];
    if (!employees.length) return null;
    const held = await tx.auditLegalHold.findFirst({ where: { organizationId: org, employeeId: { in: employees }, releasedAt: null }, select: { caseRef: true } });
    if (held) return held.caseRef;
    return (await tx.perfDispute.findFirst({ where: { organizationId: org, employeeId: { in: employees }, legalHold: true }, select: { ref: true } }))?.ref ?? null;
  }

  /** What Run erasure does with each open row: erase (and what), keep (and why, until when), or leave to the handler. */
  private async erasurePlan(tx: Tx, c: CompanyContext, r: Req, items: Item[]) {
    const s = await this.subject(tx, c, r);
    const hold = await this.holdOn(tx, c, r, s.personId);
    const why = new Map((await tx.$queryRaw<{ table_name: string; why: string }[]>`SELECT table_name, why FROM company_statutory_tables()`).map((x) => [x.table_name, x.why]));
    const last = r.employeeId ? (await tx.employment.aggregate({ where: { organizationId: c.organizationId, employeeId: r.employeeId }, _max: { exitedOn: true } }))._max.exitedOn : null;
    const entity = { legalEntityId: r.legalEntityId ?? '' };
    const deskHold = (await tx.sdPrivacySettings.findUnique({ where: { organizationId: c.organizationId }, select: { legalHold: true } }))?.legalHold ?? false;
    const special = s.personId && r.principalKind !== 'employee' ? await this.erasure.pending(tx, c, s.personId) : null;
    const rows = new Map<string, { step: 'erase' | 'keep' | 'by_hand'; todo: boolean; plan: string | null }>();
    for (const i of items.filter((x) => x.action === 'erase')) {
      const { step, law } = erasureStep(r.principalKind, i.module);
      let plan: string | null = null;
      let to = step;
      if (step === 'keep' && !law) plan = WHILE_EMPLOYED;
      else if (law) {
        const years = Number(await settingFor(tx, c, law.years, entity));
        const until = last ? isoDate(new Date(Date.UTC(last.getUTCFullYear() + years, last.getUTCMonth(), last.getUTCDate()))) : null;
        plan = keptByLaw(why.get(law.table) ?? 'Statutory records.', until);
      } else if (i.module === 'helpdesk' && deskHold) {
        to = 'keep';
        plan = 'Kept: the help desk has a legal hold on.';
      } else if (i.module === 'helpdesk') plan = 'Their words and files in help desk tickets.';
      else if (i.module === 'people') plan = `${special ? specialText(special) : 'No Special data on file'}; name and job record kept for pay and tax records.`;
      rows.set(i.id, { step: to, todo: i.state === 'todo', plan });
    }
    return { hold, rows, personId: s.personId };
  }

  /**
   * Answer 3168: the second person (approve key, never the handler) runs the erasure. Rows the law keeps are kept with
   * the reason; People and the help desk are erased; the rest stay with the handler. A legal hold refuses it all.
   */
  async erase(ctx: TenantContext, v: Viewer, id: string, version: number) {
    this.own(v);
    if (!has(v, APPROVE)) throw new ForbiddenException('Running an erasure needs a second person with the approve key.');
    const run = await this.history.run(ctx, async (tx, c) => {
      const r = await this.load(tx, c, v, id, APPROVE);
      if (r.version !== version) throw new ConflictException('Someone changed this request. Reload and try again.');
      if (r.kind !== 'erasure') throw new ConflictException('Only an erasure request is erased.');
      if (r.status !== 'collecting') throw new ConflictException(r.status === 'verifying_identity' ? 'Verify identity first: nothing is erased before.' : 'The answer is already ready.');
      if (!r.assigneeUserId) throw new ConflictException('Assign the request to its handler first: a second person runs the erasure.');
      if (r.assigneeUserId === c.userId) throw new ForbiddenException('You handle this request: someone else runs the erasure.');
      const items = await tx.dataRequestItem.findMany({ where: { organizationId: c.organizationId, requestId: r.id } });
      const plan = await this.erasurePlan(tx, c, r, items);
      if (plan.hold) throw new ConflictException(`A legal hold is on (${plan.hold}): nothing can be erased. Refuse with the reason "legal hold", or wait until it is released.`);
      const open = items.filter((i) => plan.rows.get(i.id)?.todo && plan.rows.get(i.id)!.step !== 'by_hand');
      if (!open.length) throw new ConflictException('Erasure has already run. Mark the remaining modules by hand.');
      for (const i of open.filter((x) => plan.rows.get(x.id)!.step === 'keep'))
        await tx.dataRequestItem.updateMany({ where: { organizationId: c.organizationId, id: i.id, state: 'todo' }, data: { state: 'blocked', keptReason: plan.rows.get(i.id)!.plan, doneBy: c.userId, doneAt: new Date() } });
      await this.move(tx, c.organizationId, r, {});
      return { r, by: c.userId!, personId: plan.personId, erase: open.filter((x) => plan.rows.get(x.id)!.step === 'erase').map((x) => ({ id: x.id, module: x.module })), kept: open.filter((x) => plan.rows.get(x.id)!.step === 'keep').length };
    });
    // Each eraser runs in its own transaction (files leave storage first); a row stays to do if its eraser fails, so a re-run finishes it.
    const notes = new Map<string, string | null>();
    for (const i of run.erase) {
      if (!run.personId) notes.set(i.id, 'Nothing on file to erase.');
      else if (i.module === 'people') {
        const n = await this.erasure.eraseNow(ctx, run.personId, run.r.id);
        notes.set(i.id, `${n ? `${specialText(n)} erased` : 'No Special data was left to erase'}; name and job record kept for pay and tax records.`);
      } else {
        const n = await this.desk.eraseForDataRequest(ctx, run.personId, run.by);
        notes.set(i.id, n ? `${n.messages} ${n.messages === 1 ? 'message' : 'messages'} and ${n.files} ${n.files === 1 ? 'file' : 'files'} erased.` : null);
      }
    }
    return this.history.run(ctx, async (tx, c) => {
      let erased = 0;
      for (const [itemId, note] of notes) {
        const data = note === null ? { state: 'blocked', keptReason: 'Kept: the help desk has a legal hold on.' } : { state: 'done', erasedNote: note.slice(0, 300) };
        erased += note === null ? 0 : 1;
        await tx.dataRequestItem.updateMany({ where: { organizationId: c.organizationId, id: itemId, state: 'todo' }, data: { ...data, doneBy: c.userId, doneAt: new Date() } });
      }
      // Counts only: never what was erased.
      const kept = run.kept + notes.size - erased;
      await audit(tx, c, 'privacy.request.erased', ENTITY, run.r.id, { ref: run.r.ref, erased, kept });
      return { id, erased, kept };
    });
  }

  // ------------------------------------------------------------------------------------------------ answer 3208

  /** The person's own contact on record: a former employee's personal email and phone, an offer's own. Never the request's. */
  private async contactOf(tx: Tx, c: CompanyContext, r: Req): Promise<{ email: string | null; phone: string | null }> {
    const org = c.organizationId;
    // Part 4: a nominee's code goes to the nominee's own contact on the nominee row.
    if (r.byNomineeId) return (await tx.privacyNominee.findFirst({ where: { organizationId: org, id: r.byNomineeId }, select: { email: true, phone: true } })) ?? { email: null, phone: null };
    const s = await this.subject(tx, c, r);
    const person = s.personId ? await tx.person.findFirst({ where: { organizationId: org, id: s.personId }, select: { primaryEmail: true, primaryPhone: true } }) : null;
    const own = r.employeeId ? await tx.employeePersonalDetails.findFirst({ where: { organizationId: org, employeeId: r.employeeId }, select: { personalEmail: true, personalPhone: true } }) : null;
    return { email: own?.personalEmail ?? person?.primaryEmail ?? null, phone: own?.personalPhone ?? person?.primaryPhone ?? null };
  }

  /** Where a code can go, masked; a phone only when the company can send texts. */
  private async codeTargets(tx: Tx, c: CompanyContext, r: Req) {
    const to = await this.contactOf(tx, c, r);
    const phone = to.phone && (await this.otp.channelAvailable('sms', c.organizationId)) ? maskMobile(to.phone) : null;
    return { email: to.email ? maskEmail(to.email) : null, phone };
  }

  private codeKey = (org: string, id: string) => `dsar:code:${org}:${id}`;

  /** Answer 3208: a one-time code to the email or phone on record (rate-limited); the person reads it back to the officer. */
  async sendCode(ctx: TenantContext, v: Viewer, id: string, body: { to: 'email' | 'phone'; version: number }, ip: string | null) {
    this.handler(v);
    const sent = await this.history.run(ctx, async (tx, c) => {
      const r = await this.load(tx, c, v, id);
      if (r.version !== body.version) throw new ConflictException('Someone changed this request. Reload and try again.');
      if (r.status !== 'verifying_identity') throw new ConflictException('Identity is already verified.');
      if (r.askedBy === 'representative') throw new ConflictException('A representative is checked by their documents, by two people.');
      if (r.askedBy === 'nominee' && r.nomineeCodeAt) throw new ConflictException('The nominee already read back a code.');
      if (!OFFICER_ANSWERS.includes(r.principalKind) && r.askedBy !== 'nominee') throw new ConflictException(r.principalKind === 'employee' ? 'An employee confirms the request signed in, in Me › Privacy.' : "A candidate is checked from Hire's data rights.");
      const to = await this.contactOf(tx, c, r);
      const address = body.to === 'email' ? to.email : to.phone;
      if (!address) throw new ConflictException(body.to === 'email' ? 'There is no email on record for this person.' : 'There is no phone on record for this person.');
      if (body.to === 'phone' && !(await this.otp.channelAvailable('sms', c.organizationId))) throw new ConflictException('Text messages are not set up for this company. Send the code by email.');
      await this.otp.reserveSend(this.codeKey(c.organizationId, r.id), ip);
      const code = await this.otp.issue(this.codeKey(c.organizationId, r.id), { to: body.to });
      await audit(tx, c, 'privacy.request.identity_code_sent', ENTITY, r.id, { ref: r.ref, channel: body.to });
      return { org: c.organizationId, address, code, masked: body.to === 'email' ? maskEmail(address) : maskMobile(address) };
    });
    this.otp.deliver(body.to === 'email' ? 'email' : 'sms', sent.address, sent.code, 'data_request', sent.org, { userId: '' });
    return { sentTo: sent.masked };
  }

  /** The code the person read back: right, unused and in time, identity is verified and the clock starts. */
  async checkCode(ctx: TenantContext, v: Viewer, id: string, body: { code: string; version: number }) {
    this.handler(v);
    return this.history.run(ctx, async (tx, c) => {
      const r = await this.load(tx, c, v, id);
      if (r.version !== body.version) throw new ConflictException('Someone changed this request. Reload and try again.');
      if (r.status !== 'verifying_identity') throw new ConflictException('Identity is already verified.');
      if (r.askedBy === 'nominee' && r.nomineeCodeAt) throw new ConflictException('The nominee already read back a code.');
      if (!(await this.otp.check(this.codeKey(c.organizationId, r.id), body.code))) throw new BadRequestException('That code is not right, has expired or was used. Send a new one.');
      // Part 4: the nominee's code is one of the checks; a second person still confirms the documents.
      if (r.askedBy === 'nominee') {
        await this.move(tx, c.organizationId, r, { nomineeCodeAt: new Date() });
        await audit(tx, c, 'privacy.request.nominee_code_checked', ENTITY, r.id, { ref: r.ref });
        return { id, dueOn: null };
      }
      const due = await this.due(tx, c, todayIst(), r.kind);
      await this.move(tx, c.organizationId, r, { status: 'collecting', identityMethod: 'code_to_registered_contact', identityBy: c.userId, identityAt: new Date(), dueOn: new Date(`${due}T00:00:00Z`) });
      await audit(tx, c, 'privacy.request.identity_verified', ENTITY, r.id, { ref: r.ref, method: 'code_to_registered_contact' });
      return { id, dueOn: due };
    });
  }

  // ------------------------------------------------------------------------------------------------ part 4: candidates

  /** The candidate behind a portal link, in their company's context (nobody is signed in). */
  private async portal(token: string): Promise<{ ctx: TenantContext; candidateId: string }> {
    const cand = await portalCandidate(this.tenantPrisma, token);
    return { ctx: { organizationId: cand.organizationId, isSuperAdmin: false, userId: null } as TenantContext, candidateId: cand.id };
  }

  private portalRow(r: Req) {
    return {
      id: r.id,
      ref: r.ref,
      kind: r.kind,
      status: r.status,
      outcome: r.outcome,
      receivedAt: r.receivedAt.toISOString(),
      dueOn: day(r.extendedTo ?? r.dueOn),
      // Only their own portal request waits for their code; one the officer logged is checked from Hire.
      canConfirm: r.status === 'verifying_identity' && r.channel === 'candidate_portal',
      reply: this.replyOf(r),
    };
  }

  /** Section 3.1: the candidate's own requests on their portal link, and whether the company takes them. */
  async portalMine(token: string) {
    const { ctx, candidateId } = await this.portal(token);
    return this.history.run(ctx, async (tx, c) => {
      const rows = await tx.dataRequest.findMany({ where: { organizationId: c.organizationId, candidateId }, orderBy: { number: 'desc' }, take: 50 });
      return { enabled: await this.enabled(tx, c), officerContact: (await settingFor(tx, c, 'privacy.dsar.officer_contact', { legalEntityId: '' })) || null, requests: rows.map((r) => this.portalRow(r)) };
    });
  }

  /** A link can be forwarded: the request waits for a one-time code sent to the email the candidate applied with. */
  async portalAsk(token: string, body: { kind: string; note?: string }, ip: string | null) {
    if (!(ASKABLE_KINDS as readonly string[]).includes(body.kind)) throw new BadRequestException('Choose what you are asking for from the list.');
    const { ctx, candidateId } = await this.portal(token);
    const made = await this.history.run(ctx, async (tx, c) => {
      await this.mustBeOn(tx, c);
      if (await tx.dataRequest.findFirst({ where: { organizationId: c.organizationId, candidateId, kind: body.kind, status: { not: 'closed' } }, select: { id: true } }))
        throw new ConflictException('You already have an open request of this kind. It is answered first.');
      const who = await this.principal(tx, c, { candidateId });
      if (!who) throw new NotFoundException('Portal not found');
      const r = await this.create(tx, c, who, body.kind, body.note, 'candidate_portal');
      return { r, c };
    });
    const sentTo = await this.portalSend(made.c.organizationId, candidateId, made.r, ip);
    return { id: made.r.id, ref: made.r.ref, sentTo };
  }

  private async portalSend(org: string, candidateId: string, r: Req, ip: string | null) {
    const email = await this.tenantPrisma.forTenant({ organizationId: org, isSuperAdmin: false }, (tx) => tx.candidate.findFirst({ where: { organizationId: org, id: candidateId }, select: { email: true } }));
    if (!email?.email) throw new ConflictException('There is no email on record. Write to the privacy officer.');
    await this.otp.reserveSend(this.codeKey(org, r.id), ip);
    const code = await this.otp.issue(this.codeKey(org, r.id), { to: 'email' });
    this.otp.deliver('email', email.email, code, 'data_request', org, { userId: '' });
    return maskEmail(email.email);
  }

  /** A new code for the candidate's own request still waiting for it. */
  async portalCode(token: string, id: string, ip: string | null) {
    const { ctx, candidateId } = await this.portal(token);
    const r = await this.history.run(ctx, async (tx, c) => {
      const r = await tx.dataRequest.findFirst({ where: { organizationId: c.organizationId, id, candidateId, channel: 'candidate_portal' } });
      if (!r) throw new NotFoundException('No such request.');
      if (r.status !== 'verifying_identity') throw new ConflictException('This request is already confirmed.');
      await audit(tx, c, 'privacy.request.identity_code_sent', ENTITY, r.id, { ref: r.ref, channel: 'email' });
      return r;
    });
    return { sentTo: await this.portalSend(ctx.organizationId!, candidateId, r, ip) };
  }

  /** The code from their email: identity is verified and the clock starts; the officer carries it out in Hire. */
  async portalConfirm(token: string, id: string, code: string) {
    const { ctx, candidateId } = await this.portal(token);
    return this.history.run(ctx, async (tx, c) => {
      const r = await tx.dataRequest.findFirst({ where: { organizationId: c.organizationId, id, candidateId, channel: 'candidate_portal' } });
      if (!r) throw new NotFoundException('No such request.');
      if (r.status !== 'verifying_identity') throw new ConflictException('This request is already confirmed.');
      if (!(await this.otp.check(this.codeKey(c.organizationId, r.id), code))) throw new BadRequestException('That code is not right, has expired or was used. Send a new one.');
      const due = await this.due(tx, c, todayIst(), r.kind);
      await this.move(tx, c.organizationId, r, { status: 'collecting', identityMethod: 'code_to_registered_contact', identityAt: new Date(), dueOn: new Date(`${due}T00:00:00Z`) });
      await audit(tx, c, 'privacy.request.identity_verified', ENTITY, r.id, { ref: r.ref, method: 'code_to_registered_contact' });
      return { id, dueOn: due };
    });
  }

  // ------------------------------------------------------------------------------------------------ part 4: overdue

  /** Section 3.3: open requests past their (extended) due date that this person handles or decides; null without the keys. */
  async overdueCount(ctx: TenantContext, v: Viewer): Promise<number | null> {
    if (v.actingForOther || (!has(v, HANDLE) && !has(v, APPROVE))) return null;
    return this.history.run(ctx, async (tx, c) => {
      const rows = await tx.dataRequest.findMany({ where: { organizationId: c.organizationId, status: { in: ['collecting', 'verifying_identity'] }, dueOn: { not: null } }, select: { legalEntityId: true, employeeId: true, dueOn: true, extendedTo: true } });
      const own = await this.history.ownEmployeeId(tx, c, v);
      const today = todayIst();
      return rows.filter((r) => isoDate(r.extendedTo ?? r.dueOn!) < today && (this.inScope(v, HANDLE, r.legalEntityId) || this.inScope(v, APPROVE, r.legalEntityId)) && !(own && r.employeeId === own)).length;
    });
  }

  /**
   * Section 3.3: once a day, the handlers and the System Admins of each company with overdue requests are told how
   * many (no names, no data). A request is counted once a day: a second run the same day finds nothing new to tell.
   */
  async overdueSweep(today = todayIst()): Promise<number> {
    const due = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) =>
      tx.$queryRaw<{ org: string }[]>`SELECT DISTINCT organization_id::text AS org FROM data_requests
        WHERE status IN ('collecting', 'verifying_identity') AND COALESCE(extended_to, due_on) < ${today}::date
          AND (overdue_notice_on IS NULL OR overdue_notice_on < ${today}::date)`,
    );
    let told = 0;
    for (const { org } of due) {
      const ctx = { organizationId: org, isSuperAdmin: false, userId: null } as TenantContext;
      const run = await this.history.run(ctx, async (tx, c) => {
        if (!(await this.enabled(tx, c))) return null;
        const n = await tx.$executeRaw`UPDATE data_requests SET overdue_notice_on = ${today}::date
          WHERE organization_id = ${org}::uuid AND status IN ('collecting', 'verifying_identity') AND COALESCE(extended_to, due_on) < ${today}::date
            AND (overdue_notice_on IS NULL OR overdue_notice_on < ${today}::date)`;
        if (!n) return null;
        const total = await tx.dataRequest.count({ where: { organizationId: org, status: { in: ['collecting', 'verifying_identity'] }, OR: [{ extendedTo: { lt: new Date(`${today}T00:00:00Z`) } }, { extendedTo: null, dueOn: { lt: new Date(`${today}T00:00:00Z`) } }] } });
        const admins = (await tx.user.findMany({ where: { organizationId: org, role: 'org_admin', status: 'active' }, select: { id: true } })).map((u) => u.id);
        return { c, total, to: [...new Set([...(await companyKeyHolders(tx, org, HANDLE, today)), ...admins])] };
      }).catch((e: unknown) => (this.logger.error(`Overdue data requests for ${org}: ${e instanceof Error ? e.message : String(e)}`), null));
      if (!run?.to.length) continue;
      const body = `${run.total} data ${run.total === 1 ? 'request is' : 'requests are'} past the date the law gives to answer. Open Settings › Data requests.`;
      await this.notifications.notifySystem({ organizationId: org, isSuperAdmin: false }, run.to, 'privacy.request.overdue', { entityType: ENTITY, entityId: org, contextText: body, linkPath: '/yx/settings/data-requests' }, { subject: 'Data requests are overdue', html: `<p>${body}</p>` });
      told += run.to.length;
    }
    return told;
  }
}

/** "Aadhaar number, 2 documents and 1 background check note": counts only, never a value. */
function specialText(n: { aadhaar: number; documents: number; backgroundChecks: number; disability: number }) {
  const parts = [n.aadhaar && 'Aadhaar number', n.documents && `${n.documents} Special ${n.documents === 1 ? 'document' : 'documents'}`, n.backgroundChecks && `${n.backgroundChecks} background check ${n.backgroundChecks === 1 ? 'note' : 'notes'}`, n.disability && 'disability details'].filter(Boolean) as string[];
  return parts.length ? parts.join(', ') : 'Nothing';
}

const maskEmail = (e: string) => e.replace(/^(.)[^@]*/, '$1•••');
