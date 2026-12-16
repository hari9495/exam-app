import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { CompanyContext, Tx, audit, inCompany } from '../org-structure/org-structure.service';
import { todayIst } from '../org-structure/org-validation';
import { settingFor } from '../people/probation';
import { ScopeUser, Viewer, buildViewer, tenantWide } from '../access/scope';
import { FilesService } from '../documents/files.service';
import type { PettyBoxDto, PettyReconcileDto, PettySpendDto } from './petty-cash-dto';

// Answer 3303 (7): petty cash (expense.petty_cash, off by default).
//   box        finance (expense.payout.manage for the whole company) opens a box with a named holder; its currency is the
//              holder's legal entity's.
//   top-up     the holder (or finance) asks; finance approves or rejects, never the holder and never the person who asked.
//   spend      the holder records it with its bill (virus scanned, the receipt types); never more than the box holds, never
//              in a month already reconciled, never in the future.
//   reconcile  once a month the cash is counted; the box should hold the approved top-ups less the spends, carrying earlier
//              differences. Any difference needs a reason before the month closes. A closed month takes no more spends.
//   Finance sees every box; the holder sees their own. Every change is audited.

const BILL_MIME = ['application/pdf', 'image/jpeg', 'image/png'] as const;
export const PETTY_BILL_MAX_MB = 10;
const D = (x: Prisma.Decimal.Value) => new Prisma.Decimal(x);
const ZERO = D(0);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const asDate = (d: string) => new Date(`${d}T00:00:00Z`);
const monthEnd = (p: string) => iso(new Date(Date.UTC(Number(p.slice(0, 4)), Number(p.slice(5, 7)), 0)));
const nextMonth = (p: string) => (p.endsWith('-12') ? `${Number(p.slice(0, 4)) + 1}-01` : `${p.slice(0, 5)}${String(Number(p.slice(5, 7)) + 1).padStart(2, '0')}`);
const nameOf = (e: { givenName: string; familyName: string | null; preferredName?: string | null }) => [e.preferredName || e.givenName, e.familyName].filter(Boolean).join(' ');
const ANY = { legalEntityId: '00000000-0000-0000-0000-000000000000' };

type Entry = Prisma.PettyCashEntryGetPayload<object>;

/** What the box should hold at the end of `upTo` (YYYY-MM-DD): approved top-ups less spends, plus earlier counts' differences. */
export function expectedBalance(entries: Pick<Entry, 'kind' | 'status' | 'amount' | 'onDate' | 'difference'>[], upTo: string) {
  return entries
    .filter((e) => e.kind === 'reconcile' || iso(e.onDate) <= upTo) // a count is dated its month's end but moves the cash at once
    .reduce((sum, e) => (e.kind === 'top_up' && e.status === 'approved' ? sum.plus(e.amount) : e.kind === 'spend' ? sum.minus(e.amount) : e.kind === 'reconcile' ? sum.plus(e.difference ?? ZERO) : sum), ZERO);
}

@Injectable()
export class ExpensePettyCashService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly files: FilesService,
  ) {}

  private viewer(user: ScopeUser) {
    return buildViewer(this.prisma, this.tenantPrisma, user, ['expense.payout.manage']);
  }

  private async on(tx: Tx, c: CompanyContext) {
    return (await settingFor(tx, c, 'expense.petty_cash', ANY)) === 'on';
  }

  private async who(tx: Tx, c: CompanyContext, v: Viewer) {
    const me = v.userId && !v.actingForOther ? await tx.employee.findFirst({ where: { organizationId: c.organizationId, userId: v.userId }, select: { id: true } }) : null;
    return { finance: !v.actingForOther && tenantWide(v, 'expense.payout.manage'), me: me?.id ?? null };
  }

  /** The box, if this person may see it (finance, or its holder); otherwise "not found". Petty cash off: 409. */
  private async boxOr404(tx: Tx, c: CompanyContext, v: Viewer, id: string) {
    if (!(await this.on(tx, c))) throw new ConflictException('Petty cash is off. HR can turn it on in Settings › Expenses.');
    const w = await this.who(tx, c, v);
    const box = await tx.pettyCashBox.findFirst({ where: { organizationId: c.organizationId, id } });
    if (!box || (!w.finance && box.holderEmployeeId !== w.me)) throw new NotFoundException('No such petty cash box.');
    return { box, ...w, holder: box.holderEmployeeId === w.me };
  }

  async list(ctx: TenantContext, user: ScopeUser) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      if (!(await this.on(tx, c))) return { enabled: false, finance: false, boxes: [] };
      const w = await this.who(tx, c, v);
      const boxes = await tx.pettyCashBox.findMany({ where: { organizationId: c.organizationId, ...(w.finance ? {} : { holderEmployeeId: w.me ?? '00000000-0000-0000-0000-000000000000' }) }, orderBy: [{ status: 'asc' }, { name: 'asc' }] });
      const entries = await tx.pettyCashEntry.findMany({ where: { organizationId: c.organizationId, boxId: { in: boxes.map((b) => b.id) } } });
      const people = await this.names(tx, c.organizationId, boxes.map((b) => b.holderEmployeeId));
      const today = todayIst();
      return {
        enabled: true,
        finance: w.finance,
        boxes: boxes.map((b) => {
          const mine = entries.filter((e) => e.boxId === b.id);
          const last = mine.filter((e) => e.kind === 'reconcile').map((e) => e.period!).sort().pop() ?? null;
          return { id: b.id, name: b.name, holder: { id: b.holderEmployeeId, name: people.get(b.holderEmployeeId) ?? '' }, currency: b.currency, status: b.status, balance: expectedBalance(mine, today).toFixed(2), topUpsWaiting: mine.filter((e) => e.kind === 'top_up' && e.status === 'pending').length, lastReconciled: last };
        }),
      };
    });
  }

  private async names(tx: Tx, org: string, ids: string[]) {
    const rows = await tx.employee.findMany({ where: { organizationId: org, id: { in: [...new Set(ids)] } }, select: { id: true, givenName: true, familyName: true, preferredName: true } });
    return new Map(rows.map((r) => [r.id, nameOf(r)]));
  }

  async create(ctx: TenantContext, user: ScopeUser, dto: PettyBoxDto) {
    const v = await this.viewer(user);
    const id = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      if (!(await this.on(tx, c))) throw new ConflictException('Petty cash is off. HR can turn it on in Settings › Expenses.');
      if (!(await this.who(tx, c, v)).finance) throw new ForbiddenException('Opening a petty cash box needs expense.payout.manage for the whole company.');
      const today = todayIst();
      const job = await tx.employeeAssignment.findFirst({ where: { organizationId: org, employeeId: dto.holderEmployeeId, supersededAt: null, validFrom: { lte: asDate(today) }, OR: [{ validTo: null }, { validTo: { gte: asDate(today) } }] }, orderBy: { validFrom: 'desc' }, select: { legalEntityId: true } });
      const holder = await tx.employee.findFirst({ where: { organizationId: org, id: dto.holderEmployeeId }, select: { userId: true } });
      if (!job || !holder) throw new BadRequestException({ statusCode: 400, message: 'Choose a current employee to hold the box.', fieldErrors: { holderEmployeeId: 'Choose a current employee to hold the box.' } });
      if (!holder.userId) throw new BadRequestException({ statusCode: 400, message: 'The holder needs a YukthiX sign-in to record spends.', fieldErrors: { holderEmployeeId: 'The holder needs a YukthiX sign-in to record spends.' } });
      if (await tx.pettyCashBox.findFirst({ where: { organizationId: org, name: { equals: dto.name, mode: 'insensitive' } }, select: { id: true } })) throw new ConflictException({ statusCode: 409, message: 'There is already a box with this name.', fieldErrors: { name: 'There is already a box with this name.' } });
      const currency = (await tx.legalEntity.findFirstOrThrow({ where: { organizationId: org, id: job.legalEntityId }, select: { currency: true } })).currency;
      const box = await tx.pettyCashBox.create({ data: { organizationId: org, legalEntityId: job.legalEntityId, name: dto.name, holderEmployeeId: dto.holderEmployeeId, currency, createdBy: v.userId } });
      await audit(tx, c, 'expense.petty_cash.box_opened', 'petty_cash_box', box.id, { name: box.name, holder: box.holderEmployeeId });
      return box.id;
    });
    return this.get(ctx, user, id);
  }

  async get(ctx: TenantContext, user: ScopeUser, id: string) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const { box, finance, holder } = await this.boxOr404(tx, c, v, id);
      const entries = await tx.pettyCashEntry.findMany({ where: { organizationId: c.organizationId, boxId: id }, orderBy: [{ onDate: 'desc' }, { createdAt: 'desc' }] });
      const people = await this.names(tx, c.organizationId, [box.holderEmployeeId]);
      const users = await tx.user.findMany({ where: { id: { in: [...new Set(entries.flatMap((e) => [e.requestedBy, e.decidedBy]).filter((x): x is string => Boolean(x)))] } }, select: { id: true, name: true } });
      const userName = new Map(users.map((u) => [u.id, u.name]));
      const today = todayIst();
      const toCount = this.nextPeriod(entries, today);
      const open = box.status === 'open';
      return {
        id: box.id,
        name: box.name,
        holder: { id: box.holderEmployeeId, name: people.get(box.holderEmployeeId) ?? '' },
        currency: box.currency,
        status: box.status,
        balance: expectedBalance(entries, today).toFixed(2),
        reconcile: toCount ? { period: toCount, expected: expectedBalance(entries, monthEnd(toCount)).toFixed(2) } : null,
        entries: entries.map((e) => ({
          id: e.id,
          kind: e.kind,
          status: e.status,
          amount: e.amount.toFixed(2),
          onDate: iso(e.onDate),
          categoryCode: e.categoryCode,
          description: e.description,
          hasBill: Boolean(e.billFileId),
          period: e.period,
          expected: e.expected?.toFixed(2) ?? null,
          difference: e.difference?.toFixed(2) ?? null,
          reason: e.reason,
          requestedBy: e.requestedBy ? (userName.get(e.requestedBy) ?? null) : null,
          decidedBy: e.decidedBy ? (userName.get(e.decidedBy) ?? null) : null,
          // The holder never decides their own box's top-up, nor anyone the one who asked.
          canDecide: finance && !holder && e.kind === 'top_up' && e.status === 'pending' && e.requestedBy !== v.userId,
        })),
        can: { topUp: open && (holder || finance), spend: open && holder, reconcile: open && (holder || finance) && Boolean(toCount) },
      };
    });
  }

  /** The earliest month (up to this one) with entries and no count yet; this month when every earlier one is counted. */
  private nextPeriod(entries: Entry[], today: string) {
    const counted = new Set(entries.filter((e) => e.kind === 'reconcile').map((e) => e.period!));
    const first = entries.filter((e) => e.kind !== 'reconcile').map((e) => iso(e.onDate).slice(0, 7)).sort()[0];
    for (let p = first ?? today.slice(0, 7); p <= today.slice(0, 7); p = nextMonth(p)) if (!counted.has(p)) return p;
    return null;
  }

  async topUp(ctx: TenantContext, user: ScopeUser, id: string, amount: string, note?: string) {
    const v = await this.viewer(user);
    await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const { box, finance, holder } = await this.boxOr404(tx, c, v, id);
      if (box.status !== 'open') throw new ConflictException('This box is closed.');
      if (!holder && !finance) throw new ForbiddenException('Only the holder or finance asks for a top-up.');
      if (D(amount).lte(0)) throw new BadRequestException({ statusCode: 400, message: 'Enter an amount above zero.', fieldErrors: { amount: 'Enter an amount above zero.' } });
      const e = await tx.pettyCashEntry.create({ data: { organizationId: c.organizationId, boxId: id, kind: 'top_up', status: 'pending', amount: D(amount), onDate: asDate(todayIst()), description: note || null, requestedBy: v.userId } });
      await audit(tx, c, 'expense.petty_cash.top_up_asked', 'petty_cash_entry', e.id, { box: id, amount });
    });
    return this.get(ctx, user, id);
  }

  async decide(ctx: TenantContext, user: ScopeUser, id: string, entryId: string, decision: 'approve' | 'reject', note?: string) {
    const v = await this.viewer(user);
    await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const { box, finance, holder } = await this.boxOr404(tx, c, v, id);
      if (!finance) throw new ForbiddenException('Top-ups are approved by finance.');
      const e = await tx.pettyCashEntry.findFirst({ where: { organizationId: c.organizationId, boxId: id, id: entryId, kind: 'top_up' } });
      if (!e) throw new NotFoundException('No such top-up.');
      if (holder) throw new ForbiddenException('You hold this box, so you can’t approve its top-up. Another finance person decides.');
      if (e.requestedBy === v.userId) throw new ForbiddenException('You asked for this top-up, so another finance person decides.');
      if (e.status !== 'pending') throw new ConflictException('This top-up is already decided.');
      if (box.status !== 'open') throw new ConflictException('This box is closed.');
      const done = await tx.pettyCashEntry.updateMany({ where: { id: entryId, status: 'pending' }, data: { status: decision === 'approve' ? 'approved' : 'rejected', decidedBy: v.userId, decidedAt: new Date(), ...(decision === 'approve' ? { onDate: asDate(todayIst()) } : {}), ...(note ? { reason: note } : {}) } });
      if (!done.count) throw new ConflictException('This top-up is already decided.');
      await audit(tx, c, `expense.petty_cash.top_up_${decision === 'approve' ? 'approved' : 'rejected'}`, 'petty_cash_entry', entryId, { box: id, amount: e.amount.toFixed(2) });
    });
    return this.get(ctx, user, id);
  }

  async spend(ctx: TenantContext, user: ScopeUser, id: string, file: { originalname: string; buffer: Buffer } | undefined, dto: PettySpendDto) {
    const v = await this.viewer(user);
    const fileId = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const { box, holder } = await this.boxOr404(tx, c, v, id);
      if (!holder) throw new ForbiddenException('Only the holder records spends from the box.');
      if (box.status !== 'open') throw new ConflictException('This box is closed.');
      const bad = (field: string, message: string) => new BadRequestException({ statusCode: 400, message, fieldErrors: { [field]: message } });
      if (!file?.buffer?.length) throw bad('bill', 'Add the bill for this spend.');
      if (dto.onDate > todayIst()) throw bad('onDate', 'The bill date can’t be in the future.');
      const cat = await tx.expenseCategory.findFirst({ where: { organizationId: org, code: dto.categoryCode, active: true, kind: 'spend' }, select: { code: true } });
      if (!cat) throw bad('categoryCode', 'Choose a category.');
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${org}:petty:${id}`}))`;
      const entries = await tx.pettyCashEntry.findMany({ where: { organizationId: org, boxId: id } });
      if (entries.some((e) => e.kind === 'reconcile' && e.period === dto.onDate.slice(0, 7))) throw bad('onDate', `${dto.onDate.slice(0, 7)} is already reconciled; it takes no more spends.`);
      const balance = expectedBalance(entries, todayIst());
      if (D(dto.amount).gt(balance)) throw bad('amount', `The box holds ${box.currency} ${balance.toFixed(2)}; ask for a top-up first.`);
      const stored = await this.files.storeIn(tx, c, { area: 'expense', name: file.originalname, data: file.buffer, allowedMime: BILL_MIME, maxMb: PETTY_BILL_MAX_MB, via: 'self' });
      const e = await tx.pettyCashEntry.create({ data: { organizationId: org, boxId: id, kind: 'spend', status: 'recorded', amount: D(dto.amount), onDate: asDate(dto.onDate), categoryCode: cat.code, description: dto.description, billFileId: stored.id, requestedBy: v.userId } });
      await audit(tx, c, 'expense.petty_cash.spent', 'petty_cash_entry', e.id, { box: id, amount: dto.amount, category: cat.code });
      return stored.id;
    });
    // The bill opens only once clean; scan it after the commit, as every upload is.
    void this.files.scan(ctx.organizationId!, fileId).catch(() => undefined);
    return this.get(ctx, user, id);
  }

  async reconcile(ctx: TenantContext, user: ScopeUser, id: string, dto: PettyReconcileDto) {
    const v = await this.viewer(user);
    await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const { box, finance, holder } = await this.boxOr404(tx, c, v, id);
      if (!holder && !finance) throw new ForbiddenException('Only the holder or finance reconciles the box.');
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${org}:petty:${id}`}))`;
      const entries = await tx.pettyCashEntry.findMany({ where: { organizationId: org, boxId: id } });
      const next = this.nextPeriod(entries, todayIst());
      if (next !== dto.period) throw new ConflictException(next ? `Reconcile ${next} first.` : 'Every month is already reconciled.');
      const expected = expectedBalance(entries, monthEnd(dto.period));
      const difference = D(dto.counted).minus(expected);
      if (!difference.isZero() && (dto.reason ?? '').length < 3) {
        const msg = `The count is ${box.currency} ${difference.abs().toFixed(2)} ${difference.isNeg() ? 'short of' : 'over'} what the box should hold (${box.currency} ${expected.toFixed(2)}). Give the reason before you close the month.`;
        throw new BadRequestException({ statusCode: 400, message: msg, expected: expected.toFixed(2), difference: difference.toFixed(2), fieldErrors: { reason: msg } });
      }
      const e = await tx.pettyCashEntry.create({ data: { organizationId: org, boxId: id, kind: 'reconcile', status: 'recorded', amount: D(dto.counted), onDate: asDate(monthEnd(dto.period)), period: dto.period, expected, difference, reason: difference.isZero() ? null : dto.reason!, requestedBy: v.userId } });
      await audit(tx, c, 'expense.petty_cash.reconciled', 'petty_cash_entry', e.id, { box: id, period: dto.period, expected: expected.toFixed(2), counted: dto.counted, difference: difference.toFixed(2) });
    });
    return this.get(ctx, user, id);
  }

  async bill(ctx: TenantContext, user: ScopeUser, id: string, entryId: string) {
    const v = await this.viewer(user);
    const row = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      await this.boxOr404(tx, c, v, id);
      const e = await tx.pettyCashEntry.findFirst({ where: { organizationId: c.organizationId, boxId: id, id: entryId } });
      if (!e?.billFileId) throw new NotFoundException('This entry has no bill.');
      const f = await tx.file.findFirstOrThrow({ where: { organizationId: c.organizationId, id: e.billFileId } });
      if (f.scanStatus !== 'clean') throw new ConflictException('The bill has not passed the virus check yet.');
      return f;
    });
    return { file: await this.files.bytes(row), name: row.fileName, contentType: row.mime };
  }
}
