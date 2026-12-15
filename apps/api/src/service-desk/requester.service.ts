import { ownerKey } from '../org-structure/modules';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Request } from 'express';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { buildViewer, covers, grantPeriods, inScopeSql } from '../access/scope';
import { CompanyContext, Tx } from '../org-structure/org-structure.service';
import { todayIst } from '../org-structure/org-validation';
import { cleanHtml, htmlToText, textToHtml } from '../common/rich-text';
import { DeskActor, audit, companyOf, emit } from './desk-access';
import { ITSM_KINDS, RaiseTicketDto, RequesterReplyDto, WatcherDto } from './dto';
import { Ticket, TicketsService } from './tickets.service';
import { assetsOf } from './asset-pick';
import { fieldsFor, raiseFieldsOf, shownFields } from './ticket-fields';
import { checkPlace } from './facilities.service';
import { NotificationsService } from '../notifications/notifications.service';
import { escapeHtml } from '../notifications/notification-email-render';
import { formatOnly } from '../common/rich-text-scope';

/** Answer 3328: the YukthiX boxes send formatted text (formatting only: a mention becomes words, pictures go); other clients send plain text, kept escaped as before. Limits count the words. */
const deskHtml = (value: string, label: string) => {
  const f = formatOnly(value, { label, min: 1, max: 20_000 })!;
  return /<[a-z][^>]*>/i.test(value) ? f.html! : textToHtml(value);
};

// The requester's side (M14 §6.1 implicit role, YX-SD-16): raise, follow, reply and add watchers. No permission key:
// every route works only on the person's own records (requester, requested-for or watcher) and never returns internal
// notes, internal attachments, internal timeline entries or the desk's set-up beyond what the raise form needs.

export interface Requester {
  ctx: CompanyContext;
  userId: string;
  acting: boolean;
  user: { role: string; permissionProfileId?: string | null; organizationId?: string | null; userId?: string };
}

@Injectable()
export class RequesterService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly tickets: TicketsService,
    private readonly notifications: NotificationsService,
  ) {}

  who(req: Request, tenant: TenantContext): Requester {
    const user = req.user as { userId?: string; role: string; permissionProfileId?: string | null; impersonatorUserId?: string; actingSuperAdmin?: boolean };
    if (!user?.userId) throw new ForbiddenException('Not authenticated');
    // Someone acting for another person (impersonation, a YukthiX support session) never sees that person's own tickets.
    if (user.impersonatorUserId || user.actingSuperAdmin) throw new ForbiddenException('Not available while acting for someone else');
    return { ctx: companyOf(tenant), userId: user.userId, acting: Boolean(user.impersonatorUserId || user.actingSuperAdmin), user: { ...user, organizationId: tenant.organizationId } };
  }

  private tx<T>(r: Requester, fn: (tx: Tx) => Promise<T>) {
    return this.tenantPrisma.forTenant(r.ctx, fn);
  }

  /**
   * The person behind this login (P01 §4.5a login role). A login with no person gets one on its first ticket. An unlinked
   * person with the same email is never linked silently (YX-ORG-27), so the new person then has no email. Founder
   * decision 8 Oct 2026: HR sees such people in a "possible duplicate, link?" list and links them on purpose
   * (MeService.duplicates / linkDuplicate).
   */
  async personOf(tx: Tx, r: Requester, create: boolean): Promise<string | null> {
    const org = r.ctx.organizationId;
    const role = await tx.personRole.findFirst({ where: { organizationId: org, roleType: 'login', sourceTable: 'users', sourceId: r.userId, endOn: null }, select: { personId: true } });
    if (role || !create) return role?.personId ?? null;
    const user = await tx.user.findFirstOrThrow({ where: { organizationId: org, id: r.userId }, select: { name: true, email: true, createdAt: true } });
    const taken = await tx.person.findFirst({ where: { organizationId: org, status: 'active', primaryEmail: user.email }, select: { id: true } });
    const [given, ...rest] = (user.name?.trim() || user.email.split('@')[0]).split(/\s+/);
    const person = await tx.person.create({ data: { organizationId: org, givenName: given.slice(0, 100), familyName: rest.join(' ').slice(0, 100) || null, primaryEmail: taken ? null : user.email, createdBy: r.userId } });
    await tx.personRole.create({ data: { organizationId: org, personId: person.id, roleType: 'login', sourceTable: 'users', sourceId: r.userId, startOn: new Date(`${todayIst()}T00:00:00Z`) } });
    return person.id;
  }

  /** The person behind this login, without making one (null when they have none yet). */
  personIdOf(r: Requester): Promise<string | null> {
    return this.tx(r, (tx) => this.personOf(tx, r, false));
  }

  /** Records the person may follow: raised by them, for them, or watched by them. */
  private mine(org: string, ids: string[]): Prisma.SdTicketWhereInput {
    return { organizationId: org, OR: [{ requesterPersonId: { in: ids } }, { requestedForPersonId: { in: ids } }] };
  }

  private async visibleIds(tx: Tx, org: string, ids: string[]) {
    return (await tx.sdTicketWatcher.findMany({ where: { organizationId: org, personId: { in: ids } }, select: { ticketId: true } })).map((w) => w.ticketId);
  }

  /** The person and any persons HR merged into them (their earlier tickets stay theirs). */
  private async idsOf(tx: Tx, org: string, personId: string): Promise<string[]> {
    return [personId, ...(await tx.person.findMany({ where: { organizationId: org, mergedInto: personId }, select: { id: true } })).map((p) => p.id)];
  }

  /**
   * May this person follow ticket t (raised by them, for them, or watched by them)? Founder decision 8 Oct 2026: a
   * follower loses sight of a ticket once it is private or sensitive (as in SQL, §5.7), even if they hold another seat.
   */
  private async follows(tx: Tx, org: string, ids: string[], t: { id: string; requesterPersonId: string; requestedForPersonId: string | null; private: boolean; sensitive: boolean }) {
    if (ids.includes(t.requesterPersonId) || (t.requestedForPersonId && ids.includes(t.requestedForPersonId))) return true;
    if (t.private || t.sensitive) return false;
    return Boolean(await tx.sdTicketWatcher.findFirst({ where: { organizationId: org, ticketId: t.id, personId: { in: ids } }, select: { id: true } }));
  }

  async ownTicket(tx: Tx, r: Requester, id: string): Promise<{ t: Ticket; personId: string; ids: string[] }> {
    const org = r.ctx.organizationId;
    const personId = await this.personOf(tx, r, false);
    const t = personId ? await tx.sdTicket.findFirst({ where: { id, organizationId: org } }) : null;
    const ids = personId ? await this.idsOf(tx, org, personId) : [];
    if (!t || !personId || ITSM_KINDS.includes(t.kind) || !(await this.follows(tx, org, ids, t))) throw new NotFoundException('No such ticket.');
    return { t, personId, ids };
  }

  /** Employee help desks the person can raise to, with the parts of their set-up the raise form shows. */
  async desks(r: Requester, forPersonId?: string) {
    const org = r.ctx.organizationId;
    return this.tx(r, async (tx) => {
      const desks = await tx.sdDesk.findMany({ where: { organizationId: org, status: 'active', kind: { not: 'customer_support' } }, orderBy: { name: 'asc' } });
      const ids = desks.map((d) => d.id);
      const types = await tx.sdTicketType.findMany({ where: { organizationId: org, deskId: { in: ids }, active: true, kind: { notIn: [...ITSM_KINDS] } }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] });
      const cats = await tx.sdCategory.findMany({ where: { organizationId: org, deskId: { in: ids }, active: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] });
      const cache = new Map();
      const closed = new Map(await Promise.all(desks.map(async (d) => [d.id, await this.tickets.sla.closedNow(tx, org, d, new Date(), cache)] as const)));
      // Answer 1685: asked for the person the ticket is for (raising for someone else needs the on-behalf right).
      let whose = desks.some((d) => d.kind === 'it') || forPersonId ? await this.personOf(tx, r, Boolean(forPersonId)) : null;
      if (forPersonId && forPersonId !== whose) {
        await this.checkOnBehalf(tx, r, forPersonId, whose!);
        whose = forPersonId;
      }
      const hasDevice = Boolean(whose && (await assetsOf(tx, org, whose, '')).length);
      const fieldsOf = await raiseFieldsOf(tx, org, new Map(desks.map((d) => [d.id, types.find((t) => t.deskId === d.id)?.id])));
      // ITSM answer 2057: an IT desk asks "Which application?" (optional) from the company's list.
      const apps = desks.some((d) => d.kind === 'it') ? await tx.sdBusinessApp.findMany({ where: { organizationId: org, status: 'active' }, select: { id: true, name: true }, orderBy: { name: 'asc' } }) : [];
      return desks.map((d) => ({
        id: d.id,
        name: d.name,
        key: d.key,
        attachmentTypes: d.attachmentTypes,
        attachmentMaxMb: d.attachmentMaxMb,
        types: types.filter((t) => t.deskId === d.id).map((t) => ({ id: t.id, name: t.name })),
        categories: cats.filter((c) => c.deskId === d.id).map((c) => ({ id: c.id, name: c.name, parentId: c.parentId, sensitive: c.sensitive, answeredBy: c.answeredBy })),
        closed: closed.get(d.id) ?? null,
        // Answer 1662: an IT desk asks "Which device?" when the person has one assigned.
        askDevice: d.kind === 'it' && hasDevice,
        // Answer 1911: a facilities desk asks which building and area.
        askPlace: d.kind === 'facilities',
        // Answer 1842: the desk's fields everyone sees, filled on the raise form.
        fields: fieldsOf(d.id),
        apps: d.kind === 'it' ? apps : [],
      }));
    });
  }

  async raise(r: Requester, dto: RaiseTicketDto) {
    if (r.acting) throw new ForbiddenException('Not available while acting for someone else');
    const t = await this.tx(r, async (tx) => {
      const desk = await tx.sdDesk.findFirst({ where: { organizationId: r.ctx.organizationId, id: dto.deskId, status: 'active' }, select: { kind: true } });
      if (!desk || desk.kind === 'customer_support') throw new NotFoundException('No such desk.');
      const personId = (await this.personOf(tx, r, true))!;
      if (dto.requestedForPersonId) await this.checkOnBehalf(tx, r, dto.requestedForPersonId, personId);
      // Answer 1662: "Which device?" on an IT desk, one of the devices assigned now to the person it is for.
      if (dto.assetId) {
        if (desk.kind !== 'it') throw new BadRequestException('Only IT desk tickets name a device.');
        const mine = await assetsOf(tx, r.ctx.organizationId, dto.requestedForPersonId ?? personId, '');
        if (!mine.some((x) => x.id === dto.assetId)) throw new BadRequestException('Choose one of your own devices from the list.');
      }
      // Answer 1911: a facilities ticket may name its building and an area of it (checked: live, of this company, the area of that building).
      let place: { locationId: string | null; areaId: string | null } = { locationId: null, areaId: null };
      if (dto.locationId || dto.areaId) {
        if (desk.kind !== 'facilities') throw new BadRequestException('Only facilities tickets name a building or area.');
        place = await checkPlace(tx, r.ctx.organizationId, { locationId: dto.locationId ?? null, areaId: dto.areaId ?? null });
      }
      if (dto.appId && desk.kind !== 'it') throw new BadRequestException('Only IT desk tickets name an application.');
      return this.tickets.createIn(tx, r, {
        deskId: dto.deskId,
        typeId: dto.typeId,
        categoryId: dto.categoryId,
        subject: dto.subject,
        bodyHtml: deskHtml(dto.description, 'the details'),
        impact: dto.impact,
        urgency: dto.urgency,
        requesterPersonId: personId,
        requestedForPersonId: dto.requestedForPersonId,
        openedByUserId: r.userId,
        channel: 'portal',
        language: dto.language,
        private: dto.private,
        side: 'requester',
        authorPersonId: personId,
        // US-B-100: the screen the in-app help drawer was opened on.
        custom: dto.screen ? { screen: dto.screen } : undefined,
        originArticleId: dto.originArticleId,
        originQuery: dto.originQuery,
        assetId: dto.assetId,
        fields: dto.fields,
        locationId: place.locationId,
        areaId: place.areaId,
        appId: dto.appId,
      });
    });
    const routed = (await this.toManager(r, t)) ?? (await this.toOwner(r, t));
    return { id: t.id, number: t.number, ...(routed ? { answeredBy: routed } : {}) };
  }

  // ------------------------------------------------------------------------------------------ ask your manager (item 33)

  /**
   * Batch F item 33 (answer 2573): a ticket whose category is "answered by the requester's manager" goes to the manager of
   * the person it is for (today's reporting line, a login, never the person raising it). With no manager the desk answers.
   */
  private async toManager(r: Requester, t: Ticket): Promise<'manager' | 'desk' | null> {
    if (!t.categoryId) return null;
    const out = await this.tx(r, async (tx) => {
      const org = r.ctx.organizationId;
      const cat = await tx.sdCategory.findFirst({ where: { organizationId: org, id: t.categoryId! }, select: { answeredBy: true, sensitive: true, privateByDefault: true } });
      if (cat?.answeredBy !== 'manager' || cat.sensitive || cat.privateByDefault || t.sensitive || t.private) return null;
      const today = todayIst();
      const emp = await tx.employee.findFirst({ where: { organizationId: org, personId: t.requestedForPersonId ?? t.requesterPersonId }, select: { id: true } });
      const job = emp ? await tx.employeeAssignment.findFirst({ where: { organizationId: org, employeeId: emp.id, supersededAt: null, validFrom: { lte: new Date(`${today}T00:00:00Z`) }, OR: [{ validTo: null }, { validTo: { gte: new Date(`${today}T00:00:00Z`) } }] }, orderBy: { validFrom: 'desc' }, select: { managerEmployeeId: true } }) : null;
      const mgr = job?.managerEmployeeId ? await tx.employee.findFirst({ where: { organizationId: org, id: job.managerEmployeeId }, select: { userId: true } }) : null;
      const user = mgr?.userId ? await tx.user.findFirst({ where: { organizationId: org, id: mgr.userId, status: 'active' }, select: { id: true } }) : null;
      if (!user || user.id === r.userId) {
        await this.tickets.event(tx, t, 'routed_to_desk', null, null, { by: r.userId, reason: 'No manager to answer it, so the desk answers', requesterVisible: false });
        return { kind: 'desk' as const, userId: null };
      }
      await tx.sdTicket.update({ where: { id: t.id }, data: { answerUserId: user.id } });
      await this.tickets.event(tx, t, 'routed_to_manager', null, user.id, { by: r.userId, reason: 'Answered by the manager', requesterVisible: false });
      await audit(tx, { ctx: r.ctx, userId: r.userId } as unknown as DeskActor, 'desk.ticket.routed_to_manager', 'sd_ticket', t.id, { number: t.number });
      return { kind: 'manager' as const, userId: user.id };
    });
    if (out?.kind === 'manager')
      await this.notifications
        .notifySystem(r.ctx as TenantContext, [out.userId!], 'desk.ticket.asked_manager', { entityType: 'sd_ticket', entityId: t.id, contextText: `A question from your team: ${t.number} · ${t.subject}`, linkPath: `/yx/desk/my-cases?asked=${t.id}` }, { subject: 'You have a question from your team in YukthiX', html: '<p>You have a question from your team in YukthiX. Open My cases in YukthiX to read and answer it.</p>' }) // answer 2596: no details in the email
        .catch(() => undefined);
    return out?.kind ?? null;
  }

  /**
   * T2-G 44 (answer 2745): a ticket whose category is "answered by the module's owner" goes to the person the company named
   * as that module's owner (Settings › Modules), an active login other than the person raising it; otherwise the desk.
   */
  private async toOwner(r: Requester, t: Ticket): Promise<'owner' | 'desk' | null> {
    if (!t.categoryId) return null;
    const out = await this.tx(r, async (tx) => {
      const org = r.ctx.organizationId;
      const cat = await tx.sdCategory.findFirst({ where: { organizationId: org, id: t.categoryId! }, select: { answeredBy: true, module: true, sensitive: true, privateByDefault: true } });
      if (cat?.answeredBy !== 'owner' || !cat.module || cat.sensitive || cat.privateByDefault || t.sensitive || t.private) return null;
      const named = await tx.setting.findFirst({ where: { organizationId: org, key: ownerKey(cat.module), scopeType: 'tenant' }, select: { value: true } });
      const id = String(named?.value ?? '');
      const user = /^[0-9a-f-]{36}$/i.test(id) ? await tx.user.findFirst({ where: { organizationId: org, id, status: 'active' }, select: { id: true } }) : null;
      if (!user || user.id === r.userId) {
        await this.tickets.event(tx, t, 'routed_to_desk', null, null, { by: r.userId, reason: 'No module owner to answer it, so the desk answers', requesterVisible: false });
        return { kind: 'desk' as const, userId: null };
      }
      await tx.sdTicket.update({ where: { id: t.id }, data: { answerUserId: user.id } });
      await this.tickets.event(tx, t, 'routed_to_owner', null, user.id, { by: r.userId, reason: 'Answered by the module owner', requesterVisible: false });
      await audit(tx, { ctx: r.ctx, userId: r.userId } as unknown as DeskActor, 'desk.ticket.routed_to_owner', 'sd_ticket', t.id, { number: t.number, module: cat.module });
      return { kind: 'owner' as const, userId: user.id };
    });
    if (out?.kind === 'owner')
      await this.notifications
        .notifySystem(r.ctx as TenantContext, [out.userId!], 'desk.ticket.asked_owner', { entityType: 'sd_ticket', entityId: t.id, contextText: `A question for you as the module owner: ${t.number} · ${t.subject}`, linkPath: `/yx/desk/my-cases?asked=${t.id}` }, { subject: 'You have a question in YukthiX', html: '<p>You have a question in YukthiX as a module owner. Open My cases in YukthiX to read and answer it.</p>' })
        .catch(() => undefined);
    return out?.kind ?? null;
  }

  /** The tickets my team asked me to answer (open first, then the last 30 days' answered ones). */
  async asked(r: Requester) {
    if (r.acting) throw new ForbiddenException('Not available while acting for someone else');
    const org = r.ctx.organizationId;
    return this.tx(r, async (tx) => {
      const rows = await tx.sdTicket.findMany({ where: { organizationId: org, answerUserId: r.userId, mergedIntoId: null, OR: [{ systemState: { notIn: ['solved', 'closed'] } }, { updatedAt: { gte: new Date(Date.now() - 30 * 86_400_000) } }] }, orderBy: [{ createdAt: 'desc' }], take: 100 });
      const people = await tx.person.findMany({ where: { organizationId: org, id: { in: rows.map((t) => t.requestedForPersonId ?? t.requesterPersonId) } }, select: { id: true, givenName: true, familyName: true, preferredName: true } });
      const cats = await tx.sdCategory.findMany({ where: { organizationId: org, id: { in: rows.map((t) => t.categoryId).filter((x): x is string => Boolean(x)) } }, select: { id: true, name: true } });
      const name = (id: string) => { const p = people.find((x) => x.id === id); return p ? [p.preferredName || p.givenName, p.familyName].filter(Boolean).join(' ') : ''; };
      return rows.map((t) => ({ id: t.id, number: t.number, subject: t.subject, person: name(t.requestedForPersonId ?? t.requesterPersonId), category: cats.find((c) => c.id === t.categoryId)?.name ?? null, answered: Boolean(t.firstResponseAt), done: ['solved', 'closed'].includes(t.systemState), createdAt: t.createdAt }));
    });
  }

  private async askedTicket(tx: Tx, r: Requester, id: string) {
    const t = await tx.sdTicket.findFirst({ where: { organizationId: r.ctx.organizationId, id, answerUserId: r.userId } });
    if (!t) throw new NotFoundException('No such question.');
    return t;
  }

  /** One question: what the person wrote and the replies so far (never the desk's notes). */
  async askedOne(r: Requester, id: string) {
    if (r.acting) throw new ForbiddenException('Not available while acting for someone else');
    const org = r.ctx.organizationId;
    return this.tx(r, async (tx) => {
      const t = await this.askedTicket(tx, r, id);
      const messages = await tx.sdTicketMessage.findMany({ where: { organizationId: org, ticketId: t.id, kind: 'reply' }, orderBy: { createdAt: 'asc' }, select: { id: true, side: true, bodyText: true, bodyHtml: true, createdAt: true } });
      return { id: t.id, number: t.number, subject: t.subject, done: ['solved', 'closed'].includes(t.systemState), messages: messages.map((m) => ({ id: m.id, fromMe: m.side === 'agent', text: m.bodyText, html: m.bodyHtml, at: m.createdAt })) };
    });
  }

  /** The manager answers (a reply the person sees), and may mark it solved; once solved or closed it is read only. */
  async answer(r: Requester, id: string, text: string, solve: boolean) {
    if (r.acting) throw new ForbiddenException('Not available while acting for someone else');
    const org = r.ctx.organizationId;
    return this.tx(r, async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`sd-answer:${id}`}))`;
      const t = await this.askedTicket(tx, r, id);
      if (['solved', 'closed'].includes(t.systemState)) throw new ConflictException('This question is already solved. The person can reply to reopen it.');
      const bodyHtml = deskHtml(text, 'your answer');
      await tx.sdTicketMessage.create({ data: { organizationId: org, deskId: t.deskId, ticketId: t.id, kind: 'reply', side: 'agent', authorUserId: r.userId, bodyHtml, bodyText: htmlToText(bodyHtml), channel: 'agent' } });
      let after = await tx.sdTicket.update({ where: { id: t.id }, data: { firstResponseAt: t.firstResponseAt ?? new Date(), version: { increment: 1 }, updatedAt: new Date() } });
      if (solve) {
        const s = await tx.sdStatus.findFirst({ where: { organizationId: org, deskId: t.deskId, systemState: 'solved', active: true, OR: [{ ticketTypeId: t.typeId }, { ticketTypeId: null }] }, orderBy: [{ ticketTypeId: { sort: 'asc', nulls: 'last' } }, { sortOrder: 'asc' }] });
        if (s) {
          after = await tx.sdTicket.update({ where: { id: t.id }, data: { statusId: s.id, resolvedAt: new Date(), version: { increment: 1 } } });
          await this.tickets.event(tx, t, 'status_changed', t.statusId, s.id, { by: r.userId, reason: 'Answered by the manager', requesterVisible: true });
        }
      }
      await audit(tx, { ctx: r.ctx, userId: r.userId } as unknown as DeskActor, 'desk.ticket.manager_answered', 'sd_ticket', t.id, { number: t.number, solved: solve });
      await this.tickets.sla.sync(tx, t.id);
      return { id: after.id, solved: ['solved', 'closed'].includes(after.systemState) };
    });
  }

  /**
   * Answer 1846: the colleagues this person may raise for (request.raise_on_behalf over them today, the same check as
   * checkOnBehalf), never themselves; names and department only. `l` is the escaped ILIKE pattern.
   */
  async onBehalfPeople(tx: Tx, r: Requester, l: string) {
    const org = r.ctx.organizationId;
    const viewer = await buildViewer(this.prisma, this.tenantPrisma, { ...r.user, userId: r.userId, organizationId: org }, ['request.raise_on_behalf']);
    const own = (await tx.employee.findFirst({ where: { organizationId: org, userId: r.userId }, select: { id: true } }))?.id ?? null;
    const me = await this.personOf(tx, r, false);
    const rows = await tx.$queryRaw<{ id: string; name: string; department: string | null }[]>`
      SELECT p.id, concat_ws(' ', coalesce(nullif(p.preferred_name, ''), p.given_name), p.family_name) AS name,
             (SELECT d.name::text FROM employee_assignments a JOIN departments d ON d.organization_id = a.organization_id AND d.id = a.department_id
              WHERE a.organization_id = e.organization_id AND a.employee_id = e.id AND a.superseded_at IS NULL AND a.valid_to IS NULL LIMIT 1) AS department
      FROM employees e JOIN persons p ON p.organization_id = e.organization_id AND p.id = e.person_id
      WHERE e.organization_id = ${org}::uuid AND p.status = 'active' AND p.id IS DISTINCT FROM ${me}::uuid
        AND (p.given_name ILIKE ${l} OR p.family_name ILIKE ${l} OR p.preferred_name ILIKE ${l})
        AND ${inScopeSql(r.ctx, viewer, 'request.raise_on_behalf', Prisma.sql`e.id`, Prisma.sql`${todayIst()}::date`, own)}
      ORDER BY p.given_name, p.family_name LIMIT 20`;
    return rows.map((x) => ({ id: x.id, label: x.name, detail: x.department }));
  }

  /** US-G-004 / P02: raising for someone else needs request.raise_on_behalf over that employee today. */
  async checkOnBehalf(tx: Tx, r: Requester, forPersonId: string, me: string) {
    if (forPersonId === me) throw new BadRequestException('Leave "for someone else" empty when it is for you.');
    const viewer = await buildViewer(this.prisma, this.tenantPrisma, { ...r.user, userId: r.userId, organizationId: r.ctx.organizationId }, ['request.raise_on_behalf']);
    const target = await tx.employee.findFirst({ where: { organizationId: r.ctx.organizationId, personId: forPersonId }, select: { id: true } });
    const own = await tx.employee.findFirst({ where: { organizationId: r.ctx.organizationId, userId: r.userId }, select: { id: true } });
    const ok = target && covers(await grantPeriods(tx, r.ctx, viewer, 'request.raise_on_behalf', target.id, own?.id ?? null), todayIst());
    if (!ok) throw new ForbiddenException('You can raise tickets only for people in your team.');
  }

  async list(r: Requester) {
    const org = r.ctx.organizationId;
    return this.tx(r, async (tx) => {
      const personId = await this.personOf(tx, r, false);
      if (!personId) return [];
      const ids = await this.idsOf(tx, org, personId);
      const watched = await this.visibleIds(tx, org, ids);
      // ITSM: changes and problems are IT's own records, never in anyone's "My tickets" (answer 1931).
      const rows = await tx.sdTicket.findMany({ where: { organizationId: org, kind: { notIn: [...ITSM_KINDS] }, OR: [...(this.mine(org, ids).OR ?? []), { id: { in: watched }, private: false, sensitive: false }] }, orderBy: { updatedAt: 'desc' }, take: 200 });
      const statuses = new Map((await tx.sdStatus.findMany({ where: { organizationId: org, id: { in: rows.map((t) => t.statusId) } }, select: { id: true, label: true } })).map((s) => [s.id, s.label]));
      const desks = new Map((await tx.sdDesk.findMany({ where: { organizationId: org, id: { in: rows.map((t) => t.deskId) } }, select: { id: true, name: true, reopenWindowDays: true, requesterCanReopen: true, autoCloseDays: true, ratingReasons: true } })).map((d) => [d.id, d]));
      // HLP-01: the resolution promise on open tickets, and on solved ones when it closes, until when a reply reopens
      // it (the desk's own settings) and whether the person who raised it can still rate it.
      const clocks = await this.tickets.sla.requesterClocks(tx, org, rows.filter((t) => !['solved', 'closed'].includes(t.systemState)).map((t) => t.id));
      const done = rows.filter((t) => ['solved', 'closed'].includes(t.systemState)).map((t) => t.id);
      const rated = new Map((done.length ? await tx.sdRating.findMany({ where: { organizationId: org, ticketId: { in: done } }, select: { ticketId: true, score: true } }) : []).map((x) => [x.ticketId, x.score]));
      const day = 86_400_000;
      return rows.map((t) => {
        const d = desks.get(t.deskId);
        const solved = t.systemState === 'solved' && t.resolvedAt;
        const isRequester = ids.includes(t.requesterPersonId);
        return {
          id: t.id,
          number: t.number,
          subject: t.subject,
          desk: d?.name ?? '',
          status: statuses.get(t.statusId) ?? '',
          systemState: t.systemState,
          private: t.private || t.sensitive,
          role: isRequester ? 'requester' : t.requestedForPersonId && ids.includes(t.requestedForPersonId) ? 'requested_for' : 'watcher',
          createdAt: t.createdAt,
          updatedAt: t.updatedAt,
          clock: clocks.get(t.id) ?? null,
          resolvedAt: t.resolvedAt,
          closedAt: t.closedAt,
          closesOn: solved && d?.autoCloseDays ? new Date(t.resolvedAt!.getTime() + d.autoCloseDays * day) : null,
          reopenUntil: solved && d?.requesterCanReopen ? new Date(t.resolvedAt!.getTime() + d.reopenWindowDays * day) : null,
          rating: rated.get(t.id) ?? null,
          canRate: isRequester && !rated.has(t.id) && ['solved', 'closed'].includes(t.systemState),
          ratingReasons: d?.ratingReasons ?? [],
        };
      });
    });
  }

  /** The requester's view: replies only (never notes), files sent to them or by them, and status changes. */
  async get(r: Requester, id: string) {
    const org = r.ctx.organizationId;
    return this.tx(r, async (tx) => {
      const { t, ids } = await this.ownTicket(tx, r, id);
      // YX-SD-08: tickets merged into this one show here, but only those this person followed themselves.
      const merged = [];
      for (const m of await tx.sdTicket.findMany({ where: { organizationId: org, mergedIntoId: t.id } })) if (await this.follows(tx, org, ids, m)) merged.push(m.id);
      const tickets = [t.id, ...merged];
      const messages = await tx.sdTicketMessage.findMany({ where: { organizationId: org, ticketId: { in: tickets }, kind: { in: ['reply', 'system'] } }, orderBy: { createdAt: 'asc' } });
      const replyIds = messages.map((m) => m.id);
      const files = await tx.sdAttachment.findMany({ where: { organizationId: org, ticketId: { in: tickets }, OR: [{ side: 'requester' }, { messageId: { in: replyIds } }] }, orderBy: { createdAt: 'asc' } });
      const due = await this.tickets.sla.requesterDue(tx, org, t.id);
      const desk0 = await tx.sdDesk.findFirstOrThrow({ where: { organizationId: org, id: t.deskId }, select: { reopenWindowDays: true, requesterCanReopen: true } });
      const reopenUntil = t.systemState === 'solved' && t.resolvedAt && desk0.requesterCanReopen ? new Date(t.resolvedAt.getTime() + desk0.reopenWindowDays * 86_400_000) : null;
      // GLPI 4: the desk's reminders while it waits for the person show beside the status changes.
      const events = await tx.sdTicketEvent.findMany({ where: { organizationId: org, ticketId: t.id, requesterVisible: true, kind: { in: ['status_changed', 'requester_chased'] } }, orderBy: { at: 'asc' } });
      const [status, desk] = await Promise.all([tx.sdStatus.findFirst({ where: { organizationId: org, id: t.statusId } }), tx.sdDesk.findFirstOrThrow({ where: { organizationId: org, id: t.deskId } })]);
      const labels = new Map((await tx.sdStatus.findMany({ where: { organizationId: org, deskId: t.deskId } })).map((s) => [s.id, s.label]));
      const people = await this.tickets.personNames(tx, org, [t.requesterPersonId, t.requestedForPersonId, ...messages.map((m) => m.authorPersonId)]);
      const users = await this.tickets.userNames(tx, org, [t.assigneeUserId, ...messages.map((m) => m.authorUserId)]);
      // SD-1.26: the person who raised it rates it once it is solved.
      const rating = await tx.sdRating.findFirst({ where: { organizationId: org, ticketId: t.id }, select: { score: true } });
      return {
        id: t.id,
        number: t.number,
        subject: t.subject,
        desk: { name: desk.name, attachmentTypes: desk.attachmentTypes, attachmentMaxMb: desk.attachmentMaxMb },
        rating: rating?.score ?? null,
        canRate: !rating && ['solved', 'closed'].includes(t.systemState) && ids.includes(t.requesterPersonId),
        ratingReasons: desk.ratingReasons,
        // Answers 1641, 1650: only the fields the requester may see, and only filled ones (never the staff-only values).
        deskFields: shownFields(await fieldsFor(tx, org, t.deskId, t.typeId), t.fieldValues, 'requester', true).map((f) => ({ label: f.label, value: f.display })),
        status: status?.label ?? '',
        systemState: t.systemState,
        private: t.private || t.sensitive,
        createdAt: t.createdAt,
        requester: people.get(t.requesterPersonId)?.name ?? null,
        requestedFor: t.requestedForPersonId ? (people.get(t.requestedForPersonId)?.name ?? null) : null,
        assignee: t.assigneeUserId ? (users.get(t.assigneeUserId) ?? null) : null,
        // A reply always goes through: within the reopen window it reopens this ticket, after it a follow-up starts.
        canReply: !t.mergedIntoId,
        replyStartsFollowUp: t.systemState === 'closed' || (t.systemState === 'solved' && (!reopenUntil || reopenUntil < new Date())),
        reopenUntil,
        mergedInto: t.mergedIntoId ? ((await tx.sdTicket.findFirst({ where: { organizationId: org, id: t.mergedIntoId }, select: { number: true } }))?.number ?? null) : null,
        // US-G-016: only when it should be resolved, never internal reasons.
        resolveBy: due?.resolveBy ?? null,
        targetPaused: due?.paused ?? false,
        messages: messages.map((m) => ({
          id: m.id,
          side: m.side,
          author: m.authorUserId ? (users.get(m.authorUserId) ?? 'Support') : m.authorPersonId ? (people.get(m.authorPersonId)?.name ?? 'You') : 'YukthiX',
          mine: Boolean(m.authorPersonId && ids.includes(m.authorPersonId)),
          bodyHtml: m.bodyHtml,
          createdAt: m.createdAt,
        })),
        attachments: files.map((x) => this.tickets.attachmentView(x)),
        history: events.map((e) => (e.kind === 'requester_chased' ? { at: e.at, from: null, to: null, note: e.reason } : { at: e.at, from: e.fromValue ? (labels.get(e.fromValue) ?? null) : null, to: e.toValue ? (labels.get(e.toValue) ?? null) : null })),
      };
    });
  }

  /**
   * A requester reply moves a waiting ticket back to work. A resolved ticket reopens within the desk's reopen window
   * (YX-SD-10, starter 7 days) when the desk lets requesters reopen; after the window, or on a closed ticket, the reply
   * starts a follow-up ticket linked to the old one (US-G-008).
   */
  async reply(r: Requester, id: string, dto: RequesterReplyDto) {
    if (r.acting) throw new ForbiddenException('Not available while acting for someone else');
    return this.tx(r, async (tx) => {
      const { t, personId } = await this.ownTicket(tx, r, id);
      return this.replyIn(tx, r, t, personId, textToHtml(dto.text), { channel: 'portal', attachmentIds: dto.attachmentIds });
    });
  }

  /**
   * The requester's reply, by any channel (in-app, outside portal, email). A waiting ticket goes back to work; a
   * resolved one reopens within the desk's reopen window (YX-SD-10) when the desk lets requesters reopen; after the
   * window, or on a closed ticket, the reply starts a follow-up ticket linked to the old one (US-G-008).
   */
  async replyIn(
    tx: Tx,
    who: { ctx: CompanyContext; userId: string | null },
    t: Ticket,
    personId: string,
    html: string,
    o: { channel: 'portal' | 'email' | 'whatsapp' | 'sms' | 'teams' | 'slack' | 'widget'; attachmentIds?: string[]; emailMessageId?: string | null; inboundEmailId?: string | null; senderVerified?: boolean },
  ): Promise<{ id: string | null; reopened: boolean; followUp: { id: string; number: string } | null }> {
    const org = who.ctx.organizationId;
    if (t.mergedIntoId) throw new ConflictException('This ticket was joined with another one. Reply there.');
    const { bodyHtml, bodyText, found } = this.tickets.cleanMasked(html);
    if (!bodyText) throw new BadRequestException('Write a message first.');
    const by = { ctx: who.ctx, userId: who.userId as string };
    const desk = await tx.sdDesk.findFirstOrThrow({ where: { organizationId: org, id: t.deskId } });
    const windowOpen = t.systemState === 'solved' && desk.requesterCanReopen && t.resolvedAt && t.resolvedAt.getTime() + desk.reopenWindowDays * 86_400_000 >= Date.now();
    if (t.systemState === 'closed' || (t.systemState === 'solved' && !windowOpen)) {
      if (o.attachmentIds?.length) throw new BadRequestException('Send files on the new ticket once it is made.');
      const n = await this.tickets.createIn(tx, who, { deskId: t.deskId, typeId: t.typeId, categoryId: t.categoryId ?? undefined, subject: `Follow-up: ${t.subject}`.slice(0, 200), bodyHtml, requesterPersonId: personId, openedByUserId: who.userId, channel: o.channel, private: t.private, side: 'requester', authorPersonId: personId, customerAccountId: t.customerAccountId, productId: t.productId, emailMessageId: o.emailMessageId, inboundEmailId: o.inboundEmailId, senderVerified: o.senderVerified });
      await tx.sdTicketLink.create({ data: { organizationId: org, fromTicketId: n.id, toTicketId: t.id, kind: 'follow_up', createdBy: who.userId } });
      await audit(tx, by, 'desk.ticket.follow_up_raised', 'sd_ticket', t.id, { followUpId: n.id, number: n.number, channel: o.channel });
      return { id: null, reopened: false, followUp: { id: n.id, number: n.number } };
    }
    const m = await tx.sdTicketMessage.create({ data: { organizationId: org, deskId: t.deskId, ticketId: t.id, kind: 'reply', side: 'requester', authorPersonId: personId, bodyHtml, bodyText, channel: o.channel, emailMessageId: o.emailMessageId ?? null, inboundEmailId: o.inboundEmailId ?? null, senderVerified: o.senderVerified ?? true } });
    await this.tickets.keepPii(tx, t, m.id, found);
    await this.tickets.attach(tx, by, t, m.id, o.attachmentIds ?? [], { personId });
    if (t.systemState === 'pending' || t.systemState === 'solved') {
      const open = await tx.sdStatus.findFirst({ where: { organizationId: org, deskId: t.deskId, systemState: 'open', active: true, OR: [{ ticketTypeId: t.typeId }, { ticketTypeId: null }] }, orderBy: [{ ticketTypeId: { sort: 'asc', nulls: 'last' } }, { sortOrder: 'asc' }] });
      if (open) await this.tickets.applyIn(tx, { ...by, keys: new Set(), roles: new Map() } as DeskActor, t, { statusId: open.id }, o.channel === 'email' ? 'The requester replied by email' : 'The requester replied');
    }
    // The next-response target starts (SD-1.14).
    await this.tickets.sla.sync(tx, t.id);
    await emit(tx, org, 'helpdesk.ticket.replied', { ticketId: t.id, deskId: t.deskId, messageId: m.id, side: 'requester', channel: o.channel });
    await audit(tx, by, 'desk.ticket.requester_replied', 'sd_ticket', t.id, { number: t.number, messageId: m.id, attachments: o.attachmentIds?.length ?? 0, channel: o.channel });
    return { id: m.id, reopened: t.systemState === 'solved', followUp: null };
  }

  /** US-G-004: a requester adds a colleague (by their email) to follow the ticket. */
  async addWatcher(r: Requester, id: string, dto: WatcherDto) {
    if (r.acting) throw new ForbiddenException('Not available while acting for someone else');
    if (!dto.email) throw new BadRequestException("Give your colleague's email.");
    const org = r.ctx.organizationId;
    return this.tx(r, async (tx) => {
      const { t, personId, ids } = await this.ownTicket(tx, r, id);
      // Only the requester and the person it is for choose who follows it; a follower cannot add more.
      if (!ids.includes(t.requesterPersonId) && !(t.requestedForPersonId && ids.includes(t.requestedForPersonId))) throw new ForbiddenException('Only the person who raised it, or the person it is for, adds followers.');
      const emp = await tx.employee.findFirst({ where: { organizationId: org, workEmail: dto.email }, select: { personId: true } });
      const person = emp?.personId ?? (await tx.person.findFirst({ where: { organizationId: org, status: 'active', primaryEmail: dto.email }, select: { id: true } }))?.id;
      // The same answer whether or not the email belongs to someone here, so it cannot be used to look people up.
      if (person) await this.tickets.addWatcherIn(tx, r, t, person, true, personId);
      return { added: true };
    });
  }
}
