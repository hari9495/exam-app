import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { OrgSecretsCryptoService, TenantContext } from '@exam-platform/shared';
import { EmployeeHistoryService, type Viewer } from '../employee-history/employee-history.service';
import { CompanyContext, Tx, audit } from '../org-structure/org-structure.service';
import { isoDate, todayIst } from '../org-structure/org-validation';
import { has } from '../access/scope';
import { companyKeyHolders } from '../access/key-holders';
import { NotificationsService } from '../notifications/notifications.service';
import { settingFor } from './probation';
import { ProfileService } from './profile.service';
import { ASKABLE_KINDS, answerOpen, dueOn, extendedTo, itemsFor, refFor } from './data-request-rules';

// DSAR part 1 (PLT-27; dsar-design.md, answers 3164-3173). A person asks about their own data in Me › Privacy (signed
// in, so identity is verified at once), or the privacy officer logs it for them; a logged request waits until the person
// confirms it signed in, or the officer records the documents they checked. The clock starts then. Handlers hold
// privacy.request.handle over the person (company or legal entity); a refusal needs a second person with
// privacy.request.approve who does not handle it. Nothing works while acting for someone (the tables are also closed to
// support sessions). Every step is an audit row with the request id and no personal data; the record's activity reads
// them back. The access answer is today's "Download my data" (part 2 adds the other modules).

const HANDLE = 'privacy.request.handle';
const APPROVE = 'privacy.request.approve';
const ENTITY = 'data_request';
type Req = Prisma.DataRequestGetPayload<Record<string, never>>;
type Item = Prisma.DataRequestItemGetPayload<Record<string, never>>;

const day = (d: Date | null) => (d ? isoDate(d) : null);

@Injectable()
export class DataRequestsService {
  constructor(
    private readonly history: EmployeeHistoryService,
    private readonly profiles: ProfileService,
    private readonly crypto: OrgSecretsCryptoService,
    private readonly notifications: NotificationsService,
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

  /** A new request with its checklist; identity is set when the person asked signed in. */
  private async create(tx: Tx, c: CompanyContext, employeeId: string, kind: string, note: string | undefined, channel: 'me_privacy' | 'logged_by_officer') {
    const today = todayIst();
    const entity = (await tx.employment.findFirst({ where: { organizationId: c.organizationId, employeeId }, orderBy: { joinedOn: 'desc' }, select: { legalEntityId: true } }))?.legalEntityId ?? null;
    const { number, ref } = await this.next(tx, c.organizationId, today);
    const signedIn = channel === 'me_privacy';
    const r = await tx.dataRequest.create({
      data: {
        organizationId: c.organizationId,
        number,
        ref,
        kind,
        employeeId,
        legalEntityId: entity,
        channel,
        loggedBy: c.userId!,
        status: signedIn ? 'collecting' : 'verifying_identity',
        noteSealed: note?.trim() ? this.crypto.encrypt(note.trim()) : null,
        ...(signedIn ? { identityMethod: 'signed_in', identityBy: c.userId, identityAt: new Date(), dueOn: new Date(`${await this.due(tx, c, today, kind)}T00:00:00Z`) } : {}),
      },
    });
    await tx.dataRequestItem.createMany({ data: itemsFor(kind).map((i) => ({ organizationId: c.organizationId, requestId: r.id, ...i })) });
    await audit(tx, c, 'privacy.request.logged', ENTITY, r.id, { ref, kind, channel });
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
      const rows = await tx.dataRequest.findMany({ where: { organizationId: c.organizationId, employeeId: own }, orderBy: { number: 'desc' }, take: 50 });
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
          canDownload: r.kind === 'access' && r.outcome !== 'refused' && answerOpen(r.responseReadyAt, now),
        })),
      };
    });
  }

  async ask(ctx: TenantContext, v: Viewer, body: { kind: string; note?: string }) {
    this.own(v);
    if (!(ASKABLE_KINDS as readonly string[]).includes(body.kind)) throw new BadRequestException('Choose what you are asking for from the list.');
    return this.history.run(ctx, async (tx, c) => {
      await this.mustBeOn(tx, c);
      const own = await this.mine_(tx, c, v);
      if (await tx.dataRequest.findFirst({ where: { organizationId: c.organizationId, employeeId: own, kind: body.kind, status: { not: 'closed' } }, select: { id: true } }))
        throw new ConflictException('You already have an open request of this kind. It is answered first.');
      const r = await this.create(tx, c, own, body.kind, body.note, 'me_privacy');
      return { id: r.id, ref: r.ref, dueOn: day(r.dueOn) };
    });
  }

  /** The person confirms, signed in, a request the officer logged for them: identity verified, the clock starts. */
  async confirm(ctx: TenantContext, v: Viewer, id: string) {
    this.own(v);
    return this.history.run(ctx, async (tx, c) => {
      const own = await this.mine_(tx, c, v);
      const r = await tx.dataRequest.findFirst({ where: { organizationId: c.organizationId, id, employeeId: own } });
      if (!r) throw new NotFoundException('No such request.');
      if (r.status !== 'verifying_identity') throw new ConflictException('This request is already confirmed.');
      const due = await this.due(tx, c, todayIst(), r.kind);
      await this.move(tx, c.organizationId, r, { status: 'collecting', identityMethod: 'signed_in', identityBy: c.userId, identityAt: new Date(), dueOn: new Date(`${due}T00:00:00Z`) });
      await audit(tx, c, 'privacy.request.identity_verified', ENTITY, r.id, { ref: r.ref, method: 'signed_in' });
      return { id, dueOn: due };
    });
  }

  /** Answer 3167: the access answer, signed in, for 30 days after it is ready: my data file plus the company's summary. */
  async answer(ctx: TenantContext, v: Viewer, id: string) {
    this.own(v);
    const r = await this.history.run(ctx, async (tx, c) => {
      const own = await this.mine_(tx, c, v);
      const r = await tx.dataRequest.findFirst({ where: { organizationId: c.organizationId, id, employeeId: own } });
      if (!r || r.kind !== 'access' || r.outcome === 'refused' || !answerOpen(r.responseReadyAt, new Date())) throw new NotFoundException('There is no answer to download for this request.');
      await audit(tx, c, 'privacy.request.downloaded', ENTITY, r.id, { ref: r.ref });
      return { ref: r.ref, summary: await settingFor(tx, c, 'privacy.dsar.processing_summary', { legalEntityId: '' }) };
    });
    const data = await this.profiles.myData(ctx, v);
    return { ...data, request: r.ref, howWeUseYourData: r.summary || null };
  }

  // ------------------------------------------------------------------------------------------------ the officer

  private handler(v: Viewer) {
    this.own(v);
    if (!has(v, HANDLE)) throw new ForbiddenException('Data requests need the privacy request key.');
  }

  /** A request this handler reaches (same 404 as an unknown one), never their own. */
  private async load(tx: Tx, c: CompanyContext, v: Viewer, id: string, key: typeof HANDLE | typeof APPROVE = HANDLE) {
    const r = await tx.dataRequest.findFirst({ where: { organizationId: c.organizationId, id } });
    if (!r || !(await this.history.reaches(tx, c, v, key, r.employeeId, todayIst()))) throw new NotFoundException('No such request.');
    if ((await this.history.ownEmployeeId(tx, c, v)) === r.employeeId) throw new ForbiddenException('Someone else handles your own data request.');
    return r;
  }

  private async names(tx: Tx, org: string, employeeIds: string[], userIds: (string | null)[]) {
    const emps = await tx.employee.findMany({ where: { organizationId: org, id: { in: [...new Set(employeeIds)] } }, select: { id: true, givenName: true, familyName: true, preferredName: true } });
    const users = await tx.user.findMany({ where: { organizationId: org, id: { in: [...new Set(userIds.filter((u): u is string => Boolean(u)))] } }, select: { id: true, name: true, email: true } });
    return {
      emp: new Map(emps.map((e) => [e.id, [e.preferredName ?? e.givenName, e.familyName].filter(Boolean).join(' ')])),
      user: new Map(users.map((u) => [u.id, u.name ?? u.email])),
    };
  }

  private row(r: Req, n: Awaited<ReturnType<DataRequestsService['names']>>) {
    return {
      id: r.id,
      ref: r.ref,
      kind: r.kind,
      principal: n.emp.get(r.employeeId) ?? 'Someone who has left',
      principalKind: r.principalKind,
      channel: r.channel,
      receivedAt: r.receivedAt.toISOString(),
      dueOn: day(r.extendedTo ?? r.dueOn),
      status: r.status,
      outcome: r.outcome,
      assignee: r.assigneeUserId ? (n.user.get(r.assigneeUserId) ?? null) : null,
      assigneeUserId: r.assigneeUserId,
    };
  }

  /** The list: every request about someone this handler reaches today (their legal entity, or the whole company). */
  async list(ctx: TenantContext, v: Viewer) {
    this.handler(v);
    return this.history.run(ctx, async (tx, c) => {
      const all = await tx.dataRequest.findMany({ where: { organizationId: c.organizationId }, orderBy: { number: 'desc' }, take: 500 });
      const reached = await this.history.reachedIds(tx, c, v, HANDLE, [...new Set(all.map((r) => r.employeeId))]);
      const own = await this.history.ownEmployeeId(tx, c, v);
      const rows = all.filter((r) => reached.has(r.employeeId) && r.employeeId !== own);
      const n = await this.names(tx, c.organizationId, rows.map((r) => r.employeeId), rows.map((r) => r.assigneeUserId));
      return { enabled: await this.enabled(tx, c), today: todayIst(), rows: rows.map((r) => this.row(r, n)) };
    });
  }

  /** People the handler may log a request for (search by name). */
  async people(ctx: TenantContext, v: Viewer, q: string) {
    this.handler(v);
    const term = q.trim();
    if (term.length < 2) return [];
    return this.history.run(ctx, async (tx, c) => {
      const found = await tx.employee.findMany({ where: { organizationId: c.organizationId, OR: [{ givenName: { contains: term, mode: 'insensitive' } }, { familyName: { contains: term, mode: 'insensitive' } }, { preferredName: { contains: term, mode: 'insensitive' } }] }, select: { id: true, givenName: true, familyName: true, preferredName: true }, take: 50 });
      const reached = await this.history.reachedIds(tx, c, v, HANDLE, found.map((e) => e.id));
      const own = await this.history.ownEmployeeId(tx, c, v);
      return found.filter((e) => reached.has(e.id) && e.id !== own).slice(0, 20).map((e) => ({ id: e.id, name: [e.preferredName ?? e.givenName, e.familyName].filter(Boolean).join(' ') }));
    });
  }

  /** The record: the request, its checklist, and its activity from the audit log. */
  async record(ctx: TenantContext, v: Viewer, id: string) {
    this.handler(v);
    return this.history.run(ctx, async (tx, c) => {
      const r = await this.load(tx, c, v, id);
      const items = await tx.dataRequestItem.findMany({ where: { organizationId: c.organizationId, requestId: r.id }, orderBy: { module: 'asc' } });
      const log = await tx.auditLog.findMany({ where: { organizationId: c.organizationId, entityType: ENTITY, entityId: r.id }, orderBy: { createdAt: 'desc' }, take: 100, select: { id: true, action: true, actorUserId: true, actorName: true, createdAt: true } });
      const n = await this.names(tx, c.organizationId, [r.employeeId], [r.assigneeUserId, r.identityBy, r.loggedBy]);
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
        items: items.map((i: Item) => ({ id: i.id, module: i.module, action: i.action, state: i.state, keptReason: i.keptReason, doneAt: i.doneAt?.toISOString() ?? null })),
        activity: log.map((a) => ({ id: a.id, action: a.action, actor: a.actorName ?? 'YukthiX', at: a.createdAt.toISOString() })),
      };
    });
  }

  /** Answer 3166: a letter, an email to the officer or a call, logged for someone in scope; it waits for their confirmation. */
  async log(ctx: TenantContext, v: Viewer, body: { employeeId: string; kind: string; note?: string }) {
    this.handler(v);
    if (!(ASKABLE_KINDS as readonly string[]).includes(body.kind)) throw new BadRequestException('Choose the kind of request from the list.');
    const made = await this.history.run(ctx, async (tx, c) => {
      await this.mustBeOn(tx, c);
      if (!(await this.history.reaches(tx, c, v, HANDLE, body.employeeId, todayIst()))) throw new NotFoundException('Employee not found');
      if ((await this.history.ownEmployeeId(tx, c, v)) === body.employeeId) throw new ForbiddenException('Ask for your own data in Me › Privacy.');
      const r = await this.create(tx, c, body.employeeId, body.kind, body.note, 'logged_by_officer');
      const user = (await tx.employee.findFirst({ where: { organizationId: c.organizationId, id: body.employeeId }, select: { userId: true } }))?.userId ?? null;
      return { r, c, user };
    });
    // The confirmation goes only to the person's own sign-in on record, never to an address given in the request.
    await this.tell(made.c, made.user, made.r, 'was logged for you. Confirm it is yours so we can start.');
    return { id: made.r.id, ref: made.r.ref, notified: Boolean(made.user) };
  }

  /** No sign-in to confirm with: the handler records the documents they checked (identity verified, the clock starts). */
  async documentsChecked(ctx: TenantContext, v: Viewer, id: string, version: number) {
    this.handler(v);
    return this.history.run(ctx, async (tx, c) => {
      const r = await this.load(tx, c, v, id);
      if (r.version !== version) throw new ConflictException('Someone changed this request. Reload and try again.');
      if (r.status !== 'verifying_identity') throw new ConflictException('Identity is already verified.');
      const due = await this.due(tx, c, todayIst(), r.kind);
      await this.move(tx, c.organizationId, r, { status: 'collecting', identityMethod: 'documents_checked', identityBy: c.userId, identityAt: new Date(), dueOn: new Date(`${due}T00:00:00Z`) });
      await audit(tx, c, 'privacy.request.identity_verified', ENTITY, r.id, { ref: r.ref, method: 'documents_checked' });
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
  async item(ctx: TenantContext, v: Viewer, id: string, itemId: string, body: { state: 'done' | 'blocked'; keptReason?: string; version: number }) {
    this.handler(v);
    return this.history.run(ctx, async (tx, c) => {
      const r = await this.load(tx, c, v, id);
      if (r.version !== body.version) throw new ConflictException('Someone changed this request. Reload and try again.');
      if (r.status !== 'collecting') throw new ConflictException(r.status === 'verifying_identity' ? 'Verify identity first: nothing is collected before.' : 'The answer is already ready.');
      const reason = body.keptReason?.trim();
      if (body.state === 'blocked' && !reason) throw new BadRequestException('Say why this is kept or cannot be done.');
      const n = await tx.dataRequestItem.updateMany({ where: { organizationId: c.organizationId, requestId: r.id, id: itemId, state: 'todo' }, data: { state: body.state, keptReason: body.state === 'blocked' ? reason!.slice(0, 200) : null, doneBy: c.userId, doneAt: new Date() } });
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
      const user = (await tx.employee.findFirst({ where: { organizationId: c.organizationId, id: r.employeeId }, select: { userId: true } }))?.userId ?? null;
      return { r, c, user, to };
    });
    await this.tell(done.c, done.user, done.r, `needs more time; the answer is now due by ${done.to}.`);
    return { id, extendedTo: done.to };
  }

  /** Every checklist row done or blocked: the answer is ready and the person is told to sign in for it. */
  async ready(ctx: TenantContext, v: Viewer, id: string, version: number) {
    this.handler(v);
    const done = await this.history.run(ctx, async (tx, c) => {
      const r = await this.load(tx, c, v, id);
      if (r.version !== version) throw new ConflictException('Someone changed this request. Reload and try again.');
      if (r.status !== 'collecting') throw new ConflictException('Only a request being collected can be answered.');
      const open = await tx.dataRequestItem.count({ where: { organizationId: c.organizationId, requestId: r.id, state: 'todo' } });
      if (open) throw new ConflictException(`${open} ${open === 1 ? 'module is' : 'modules are'} still to do. Mark each done, or blocked with the reason.`);
      await this.move(tx, c.organizationId, r, { status: 'response_ready', responseReadyAt: new Date() });
      await audit(tx, c, 'privacy.request.response_ready', ENTITY, r.id, { ref: r.ref });
      const user = (await tx.employee.findFirst({ where: { organizationId: c.organizationId, id: r.employeeId }, select: { userId: true } }))?.userId ?? null;
      return { r, c, user };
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
      const user = (await tx.employee.findFirst({ where: { organizationId: c.organizationId, id: r.employeeId }, select: { userId: true } }))?.userId ?? null;
      return { r, c, user };
    });
    await this.tell(done.c, done.user, done.r, 'was refused, with the reason.');
    return { id };
  }
}
