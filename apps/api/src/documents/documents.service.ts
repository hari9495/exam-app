import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { CompanyContext, Tx, audit, inCompany } from '../org-structure/org-structure.service';
import { todayIst } from '../org-structure/org-validation';
import { ScopeUser, Viewer, buildViewer } from '../access/scope';
import { NotificationsService } from '../notifications/notifications.service';
import { FilesService } from './files.service';
import type { DocumentTypeDto as DocumentTypeInput } from './dto';

/** 5.1 (answer 1331): the reminder sets a company type may choose (days before the expiry date). */
export const REMINDER_SETS: readonly (readonly number[])[] = [[90, 30, 7], [60, 30, 7], [30, 7], [30], [15, 7]];
/** P05 Q7: proofs HR always verifies before payroll uses them (a company cannot turn this off, answer 1822). */
export const ALWAYS_VERIFIED: ReadonlySet<string> = new Set(['pan_card', 'aadhaar', 'bank_proof', 'education', 'experience']);
import { CLASS_KEY, ownOf, reachesDocument, reachesPerson } from './person-access';
import { covers, implicitPeriods } from '../access/scope';
import { FieldAccessService } from '../field-access/field-access.service';
import { fieldOf, lower, type Level } from '../field-access/field-access-rules';

// LIFE-1.03 person documents (P05 §4.2; YX-DOC-04/05/06/17): typed documents of a person (an employee or a joiner:
// they follow the person from before day one into the record), with versions, a verification queue and expiry.
//   - the person uploads their own (types that allow it), HR uploads for them (document.manage + the type's class);
//   - verification-required types wait in the queue; HR verifies or rejects with a reason, never their own document,
//     and only once the file passed the virus check;
//   - a re-upload is a new version and goes back to the queue (YX-DOC-05);
//   - expiring types remind the person at the type's days and turn "expired" on the day (P04 scheduler).

const KEYS = ['document.view', 'document.manage', 'employee.personal.view', 'employee.identity.view', 'employee.disability.view'] as const;
/** PPL-38 (founder 27 Oct 2026): the HR diversity role keeps disability certificates with its own Special key. */
const DISABILITY_CERT = 'disability_certificate';
type DocType = Prisma.DocumentTypeGetPayload<object>;
type Doc = Prisma.DocumentGetPayload<object>;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const asDate = (d: string) => new Date(`${d}T00:00:00Z`);
const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const addDays = (d: string, n: number) => new Date(asDate(d).getTime() + n * 86_400_000).toISOString().slice(0, 10);

/** Payroll pre-flight (YX-DOC-17, M03 PAY pre-flight): people whose verification-required documents are not verified. */
export async function documentsBlockingPay(tx: Tx, organizationId: string, employmentIds: readonly string[]): Promise<{ employmentId: string; typeKey: string; status: string }[]> {
  if (!employmentIds.length) return [];
  return tx.$queryRaw<{ employmentId: string; typeKey: string; status: string }[]>`
    SELECT em.id::text AS "employmentId", d.type_key AS "typeKey", d.status
    FROM employments em
    JOIN employees e ON e.organization_id = em.organization_id AND e.id = em.employee_id
    JOIN documents d ON d.organization_id = e.organization_id AND d.person_id = e.person_id
    -- Answer 1822: the company's own choices for a starter type win over YukthiX's.
    JOIN document_types t ON t.key = d.type_key AND ((t.organization_id = d.organization_id AND t.active)
      OR (t.organization_id IS NULL AND NOT EXISTS (SELECT 1 FROM document_types o WHERE o.key = t.key AND o.organization_id = d.organization_id AND o.active)))
    WHERE em.organization_id = ${organizationId}::uuid AND em.id = ANY(${[...employmentIds]}::uuid[])
      AND t.requires_verification AND d.status <> 'verified'
    ORDER BY 1, 2`;
}

@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly files: FilesService,
    private readonly notifications: NotificationsService,
    private readonly fieldAccess: FieldAccessService,
  ) {}

  /**
   * Answer 3067: what field access lets this viewer do with a person's documents that prove a governed field (a PAN card,
   * an Aadhaar copy, bank proof, a passport, a name change or address proof). The person always sees their own; a
   * joiner has no employee record yet (nothing to cap). For a rehired person every record's cap applies.
   */
  private async docLevels(tx: Tx, c: CompanyContext, v: Viewer, personId: string): Promise<(t: DocType) => Level> {
    // The person themselves (never someone acting for them: acting gets the strictest row).
    if (!v.actingForOther && (await ownOf(tx, c, v)).personId === personId) return () => 'view';
    const emps = (await tx.employee.findMany({ where: { organizationId: c.organizationId, personId }, select: { id: true } })).map((e) => e.id);
    if (!emps.length) return () => 'view';
    const gates = [...(await this.fieldAccess.gates(tx, c, v, emps)).values()];
    return (t) => (t.governedField ? gates.reduce<Level>((lo, g) => lower(lo, g(t.governedField!, 'view')), 'view') : 'view');
  }

  /** The field a document proves, as said in a sentence ("PAN" stays as it is, "Home address" goes lower case). */
  private fieldName(key: string) {
    const name = fieldOf(key)?.label ?? key;
    return /^[A-Z]{2}/.test(name) ? name : name.toLowerCase();
  }

  /** Answer 3082: the level a viewer has on the field each of a person's document types proves (re-verification). */
  async provesLevels(tx: Tx, c: CompanyContext, v: Viewer, personId: string): Promise<(typeKey: string) => Level> {
    const [types, level] = await Promise.all([this.types(tx, c.organizationId), this.docLevels(tx, c, v, personId)]);
    return (key) => {
      const t = types.find((x) => x.key === key);
      return t ? level(t) : 'view';
    };
  }

  private viewer(user: ScopeUser) {
    return buildViewer(this.prisma, this.tenantPrisma, user, KEYS);
  }

  private async types(tx: Tx, org: string): Promise<DocType[]> {
    const rows = await tx.documentType.findMany({ where: { active: true, OR: [{ organizationId: null }, { organizationId: org }] }, orderBy: [{ organizationId: { sort: 'asc', nulls: 'first' } }, { name: 'asc' }] });
    // Answer 1822: a company's own choices for a starter type (a company row with its key) replace YukthiX's, in place.
    const byKey = new Map<string, DocType>();
    // The field a starter type proves stays YukthiX's (answer 3067), whatever the company chose for it.
    for (const r of rows) byKey.set(r.key, r.organizationId && byKey.get(r.key) ? { ...r, governedField: byKey.get(r.key)!.governedField } : r);
    return [...byKey.values()];
  }

  private async starterKeys(tx: Tx): Promise<Set<string>> {
    return new Set((await tx.documentType.findMany({ where: { organizationId: null }, select: { key: true } })).map((t) => t.key));
  }

  private async type(tx: Tx, org: string, key: string): Promise<DocType> {
    const t = (await this.types(tx, org)).find((x) => x.key === key);
    if (!t) throw new BadRequestException('No such document type.');
    return t;
  }

  /** Who uploaded the current file (HR for the person, or the person): the latest version's uploader. */
  private async uploaderName(tx: Tx, org: string, documentId: string) {
    const v = await tx.documentVersion.findFirst({ where: { organizationId: org, documentId }, orderBy: { version: 'desc' }, select: { uploadedBy: true } });
    const u = v?.uploadedBy ? await tx.user.findFirst({ where: { organizationId: org, id: v.uploadedBy }, select: { name: true, email: true } }) : null;
    return u ? u.name || u.email : null;
  }

  private async personName(tx: Tx, org: string, personId: string) {
    const p = await tx.person.findFirst({ where: { organizationId: org, id: personId } });
    if (!p) throw new NotFoundException('No such person.');
    return [p.preferredName || p.givenName, p.familyName].filter(Boolean).join(' ');
  }

  /** Can the viewer see (or, with manage, act on) this person's documents of this class? Self always sees their own. */
  private async may(tx: Tx, c: CompanyContext, v: Viewer, action: 'view' | 'manage', t: DocType, personId: string) {
    const own = await ownOf(tx, c, v);
    if (action === 'view' && own.personId === personId) return { self: true, own };
    if (t.key === DISABILITY_CERT && !v.actingForOther && (await reachesPerson(tx, c, v, 'employee.disability.view', personId, own))) return { self: false, own };
    if (!(await reachesDocument(tx, c, v, action === 'view' ? 'document.view' : 'document.manage', t.sensitivity, personId, own))) {
      // Managing implies viewing (a verifier must open the file).
      if (action === 'view' && (await reachesDocument(tx, c, v, 'document.manage', t.sensitivity, personId, own))) return { self: false, own };
      // PPL-03: a manager (the implicit view) reads the team's Public and Internal documents only (a licence, a
      // certificate); never Personal (photo, medical), Confidential or Special (founder 22 Oct 2026: need to know).
      if (action === 'view' && (t.sensitivity === 'public' || t.sensitivity === 'internal') && (await this.managesPerson(tx, c, own.employeeId, personId))) return { self: false, own };
      throw new ForbiddenException('You cannot see this document.');
    }
    return { self: false, own };
  }

  private async managesPerson(tx: Tx, c: CompanyContext, own: string | null, personId: string) {
    if (!own) return false;
    const e = await tx.employee.findFirst({ where: { organizationId: c.organizationId, personId }, select: { id: true } });
    return Boolean(e && e.id !== own && covers(await implicitPeriods(tx, c, own, e.id), todayIst()));
  }

  /** PPL-03 Documents tab for a manager: the team member's Public and Internal documents, nothing to manage. */
  async forTeam(ctx: TenantContext, user: ScopeUser, personId: string) {
    const v = await this.viewer(user);
    const ok = await inCompany(this.tenantPrisma, ctx, async (tx, c) => this.managesPerson(tx, c, (await ownOf(tx, c, v)).employeeId, personId));
    if (!ok) throw new NotFoundException('Not found');
    const out = await this.forPerson(ctx, user, personId);
    return { ...out, askable: [], canManage: false };
  }

  private view(d: Doc, t: DocType, extra: { person?: string; file?: { name: string; scanStatus: string; size: number } | null; versions?: number } = {}) {
    return {
      id: d.id,
      personId: d.personId,
      person: extra.person,
      typeKey: d.typeKey,
      typeName: t.name,
      sensitivity: t.sensitivity,
      requiresVerification: t.requiresVerification,
      status: d.status,
      expiresOn: iso(d.expiresOn),
      rejectReason: d.rejectReason,
      verifiedAt: d.verifiedAt?.toISOString() ?? null,
      file: extra.file ?? null,
      versions: extra.versions ?? 0,
      version: d.version,
    };
  }

  private async fileOf(tx: Tx, org: string, d: Doc) {
    if (!d.currentVersionId) return null;
    const v = await tx.documentVersion.findFirstOrThrow({ where: { organizationId: org, id: d.currentVersionId } });
    return tx.file.findFirstOrThrow({ where: { organizationId: org, id: v.fileId } });
  }

  // ------------------------------------------------------------------------------------------ reads

  async typeList(ctx: TenantContext) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const starter = await this.starterKeys(tx);
      return (await this.types(tx, c.organizationId)).map((t) => ({
        key: t.key,
        name: t.name,
        sensitivity: t.sensitivity,
        requiresVerification: t.requiresVerification,
        allowedMime: t.allowedMime,
        maxMb: t.maxMb,
        expiryTracked: t.expiryTracked,
        reminderDays: t.reminderDays,
        uploadBy: t.uploadBy,
        system: starter.has(t.key),
        // Answer 1822: the company set its own verification or reminders for this starter type.
        ownChoices: starter.has(t.key) && t.organizationId !== null,
        verifyLocked: ALWAYS_VERIFIED.has(t.key),
        // Answer 3067: the field this document proves (it follows that field's field access).
        governedField: t.governedField,
      }));
    });
  }

  // ---------------------------------------------------------------- 5.1 company document types (answer 1331)

  /** Checks a company type: the reminders are one of the offered sets, only with an expiry; HR always uploads. */
  private typeData(dto: DocumentTypeInput) {
    const days = dto.expiryTracked ? dto.reminderDays : [];
    if (dto.expiryTracked && !REMINDER_SETS.some((r) => r.join() === days.join())) throw new BadRequestException('Choose when to remind from the offered days.');
    if (!dto.uploadBy.includes('hr')) throw new BadRequestException('HR can always upload a document for the person.');
    const uploadBy = dto.uploadBy.includes('person') ? ['person', 'hr'] : ['hr'];
    return { name: dto.name, sensitivity: dto.sensitivity, requiresVerification: dto.requiresVerification, expiryTracked: dto.expiryTracked, reminderDays: days, uploadBy, governedField: dto.governedField ?? null };
  }

  private async nameFree(tx: Tx, org: string, name: string, except?: string) {
    const clash = (await this.types(tx, org)).find((t) => t.key !== except && t.name.trim().toLowerCase() === name.trim().toLowerCase());
    if (clash) throw new ConflictException(`A document type called ${clash.name} already exists.`);
  }

  /** A company type, never a YukthiX starter one (those cannot be changed or removed). */
  private async ownType(tx: Tx, org: string, key: string) {
    const rows = await tx.documentType.findMany({ where: { key, OR: [{ organizationId: org }, { organizationId: null }] } });
    const t = rows.find((r) => r.organizationId === org) ?? rows[0];
    if (!t || !t.active) throw new NotFoundException('No such document type.');
    if (t.organizationId === null) throw new ForbiddenException('YukthiX starter types cannot be changed or removed.');
    return t;
  }

  async createType(ctx: TenantContext, dto: DocumentTypeInput) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const data = this.typeData(dto);
      await this.nameFree(tx, c.organizationId, data.name);
      // A company key never takes a starter one's: "c_" and the name in lower case (a number added when taken).
      const base = `c_${data.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || 'type'}`;
      const taken = new Set((await tx.documentType.findMany({ where: { key: { startsWith: base }, OR: [{ organizationId: c.organizationId }, { organizationId: null }] }, select: { key: true } })).map((t) => t.key));
      let key = base;
      for (let i = 2; taken.has(key); i++) key = `${base}_${i}`;
      const row = await tx.documentType.create({ data: { organizationId: c.organizationId, key, allowedMime: ['application/pdf', 'image/jpeg', 'image/png'], maxMb: 10, ...data } });
      await audit(tx, c, 'document.type.created', 'document_type', row.id, { key, ...data });
      return { key };
    });
  }

  /**
   * Answer 1822: the company's choices for a starter type, verification and expiry reminders only (the type itself stays
   * YukthiX's). Kept as a company row with the starter's key; PAN, Aadhaar, bank proof, education and experience proofs
   * are always verified before payroll uses them.
   */
  private async starterChoices(tx: Tx, c: CompanyContext, key: string, dto: Pick<DocumentTypeInput, 'requiresVerification' | 'reminderDays'>) {
    const s = await tx.documentType.findFirstOrThrow({ where: { key, organizationId: null } });
    if (ALWAYS_VERIFIED.has(key) && !dto.requiresVerification) throw new BadRequestException(`HR always verifies the ${s.name} before payroll uses it.`);
    const days = s.expiryTracked ? dto.reminderDays : [];
    if (s.expiryTracked && !REMINDER_SETS.some((r) => r.join() === days.join())) throw new BadRequestException('Choose when to remind from the offered days.');
    const own = await tx.documentType.findFirst({ where: { key, organizationId: c.organizationId } });
    const before = own?.active ? { requiresVerification: own.requiresVerification, reminderDays: own.reminderDays } : { requiresVerification: s.requiresVerification, reminderDays: s.reminderDays };
    const after = { requiresVerification: dto.requiresVerification, reminderDays: days };
    if (own) await tx.documentType.update({ where: { id: own.id }, data: { ...after, active: true } });
    else await tx.documentType.create({ data: { organizationId: c.organizationId, key, name: s.name, sensitivity: s.sensitivity, allowedMime: s.allowedMime, maxMb: s.maxMb, expiryTracked: s.expiryTracked, uploadBy: s.uploadBy, governedField: s.governedField, ...after } });
    await audit(tx, c, 'document.type.starter_changed', 'document_type', key, { key, before, after });
    return { key };
  }

  /** Answer 1822: back to YukthiX's own choices for a starter type. */
  async resetStarter(ctx: TenantContext, key: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      if (!(await this.starterKeys(tx)).has(key)) throw new NotFoundException('No such starter document type.');
      const own = await tx.documentType.findFirst({ where: { key, organizationId: c.organizationId, active: true } });
      if (!own) return;
      await tx.documentType.update({ where: { id: own.id }, data: { active: false } });
      await audit(tx, c, 'document.type.starter_reset', 'document_type', key, { key, before: { requiresVerification: own.requiresVerification, reminderDays: own.reminderDays } });
    });
  }

  async updateType(ctx: TenantContext, key: string, dto: DocumentTypeInput) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      if ((await this.starterKeys(tx)).has(key)) return this.starterChoices(tx, c, key, dto);
      const before = await this.ownType(tx, c.organizationId, key);
      const data = this.typeData(dto);
      // Answer 3067: naming a field only narrows who opens these documents; un-naming or changing it would open them, so
      // it stays (a new type can name another field).
      if (before.governedField && data.governedField !== before.governedField) throw new BadRequestException('The field this type proves stays as it is; make a new type for another field.');
      await this.nameFree(tx, c.organizationId, data.name, key);
      await tx.documentType.update({ where: { id: before.id }, data });
      const was = { name: before.name, sensitivity: before.sensitivity, requiresVerification: before.requiresVerification, expiryTracked: before.expiryTracked, reminderDays: before.reminderDays, uploadBy: before.uploadBy, governedField: before.governedField };
      await audit(tx, c, 'document.type.changed', 'document_type', before.id, { key, before: was, after: data });
      return { key };
    });
  }

  /** Retires a company type no document uses (rows are never deleted). */
  async retireType(ctx: TenantContext, key: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      if ((await this.starterKeys(tx)).has(key)) throw new ForbiddenException('YukthiX starter types cannot be changed or removed.');
      const t = await this.ownType(tx, c.organizationId, key);
      const used = await tx.document.count({ where: { organizationId: c.organizationId, typeKey: key } });
      if (used) throw new ConflictException(`${used} ${used === 1 ? 'document uses' : 'documents use'} this type, so it stays.`);
      await tx.documentType.update({ where: { id: t.id }, data: { active: false } });
      await audit(tx, c, 'document.type.retired', 'document_type', t.id, { key, name: t.name });
    });
  }

  /** A person's documents the viewer may see, plus the types HR could still ask for. */
  async forPerson(ctx: TenantContext, user: ScopeUser, personId: string) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const person = await this.personName(tx, org, personId);
      const types = await this.types(tx, org);
      const docs = await tx.document.findMany({ where: { organizationId: org, personId } });
      const out = [];
      const askable: { key: string; name: string; expiryTracked: boolean }[] = [];
      let canManage = false;
      const levelOf = await this.docLevels(tx, c, v, personId);
      for (const t of types) {
        const seen = await this.may(tx, c, v, 'view', t, personId).then(
          () => true,
          () => false,
        );
        const manage = await this.may(tx, c, v, 'manage', t, personId).then(
          (r) => !r.self,
          () => false,
        );
        canManage ||= manage;
        const d = docs.find((x) => x.typeKey === t.key);
        // Answer 3067: Hidden by field access leaves the document out; Masked shows that it exists, without its file.
        const level = levelOf(t);
        if (d && seen && level !== 'hidden') {
          const f = level === 'masked' ? null : await this.fileOf(tx, org, d);
          out.push({ ...this.view(d, t, { person, file: f && { name: f.fileName, scanStatus: f.scanStatus, size: f.size }, versions: level === 'masked' ? 0 : await tx.documentVersion.count({ where: { organizationId: org, documentId: d.id } }) }), uploadedAt: f?.createdAt.toISOString() ?? null, uploadedBy: await this.uploaderName(tx, org, d.id), masked: level === 'masked' });
        } else if (!d && manage) askable.push({ key: t.key, name: t.name, expiryTracked: t.expiryTracked });
      }
      return { person, personId, documents: out, askable, canManage };
    });
  }

  /** My own documents (Me › Documents). */
  async mine(ctx: TenantContext, user: ScopeUser) {
    const v = await this.viewer(user);
    const personId = await inCompany(this.tenantPrisma, ctx, async (tx, c) => (await ownOf(tx, c, v)).personId);
    if (!personId) return { person: null, personId: null, documents: [], askable: [], canManage: false };
    return this.forPerson(ctx, user, personId);
  }

  /** The verification queue: uploaded documents of verification-required types the viewer may verify. */
  async queue(ctx: TenantContext, user: ScopeUser) {
    const v = await this.viewer(user);
    if (!v.grants.has('document.manage')) throw new ForbiddenException('You cannot verify documents.');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const types = new Map((await this.types(tx, org)).filter((t) => t.requiresVerification).map((t) => [t.key, t]));
      const rows = await tx.document.findMany({ where: { organizationId: org, status: 'uploaded', typeKey: { in: [...types.keys()] } }, orderBy: { updatedAt: 'asc' }, take: 500 });
      const out = [];
      for (const d of rows) {
        const t = types.get(d.typeKey)!;
        const r = await this.may(tx, c, v, 'manage', t, d.personId).catch(() => null);
        if (!r || r.self || r.own.personId === d.personId) continue;
        // Answer 3067: a verifier capped below View on the field this document proves does not get it to verify.
        const level = (await this.docLevels(tx, c, v, d.personId))(t);
        if (level === 'hidden') continue;
        const f = level === 'masked' ? null : await this.fileOf(tx, org, d);
        out.push({ ...this.view(d, t, { person: await this.personName(tx, org, d.personId), file: f && { name: f.fileName, scanStatus: f.scanStatus, size: f.size } }), uploadedAt: d.updatedAt.toISOString(), uploadedBy: await this.uploaderName(tx, org, d.id), masked: level === 'masked' });
      }
      return out;
    });
  }

  // ------------------------------------------------------------------------------------------ writes

  /** HR asks people for a document type (a checklist line they see in Me › Documents). */
  async request(ctx: TenantContext, user: ScopeUser, dto: { personIds: string[]; typeKey: string }) {
    const v = await this.viewer(user);
    const res = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const t = await this.type(tx, c.organizationId, dto.typeKey);
      const asked: string[] = [];
      for (const personId of [...new Set(dto.personIds)]) {
        const r = await this.may(tx, c, v, 'manage', t, personId);
        if (r.self) throw new ForbiddenException('You cannot ask yourself for a document.');
        // 3082 (security review): checked before looking for the document, so the answer never shows whether it exists.
        if (t.governedField && (await this.docLevels(tx, c, v, personId))(t) === 'hidden') throw new ForbiddenException(`Your company's field access does not show you this person's ${this.fieldName(t.governedField)}, so you cannot ask for it.`);
        const exists = await tx.document.findFirst({ where: { organizationId: c.organizationId, personId, typeKey: t.key } });
        if (exists && exists.status !== 'rejected' && exists.status !== 'expired') continue;
        if (exists) await tx.document.update({ where: { id: exists.id }, data: { status: 'requested', requestedBy: c.userId ?? null, version: { increment: 1 } } });
        else await tx.document.create({ data: { organizationId: c.organizationId, personId, typeKey: t.key, status: 'requested', requestedBy: c.userId ?? null } });
        await audit(tx, c, 'document.requested', 'person', personId, { typeKey: t.key });
        asked.push(personId);
      }
      const users = await tx.employee.findMany({ where: { organizationId: c.organizationId, personId: { in: asked }, userId: { not: null } }, select: { userId: true } });
      return { asked: asked.length, users: users.map((u) => u.userId!), typeName: t.name };
    });
    if (res.users.length) void this.notifications.notify(ctx, user.userId!, res.users, 'document.requested', { entityType: 'document', entityId: ctx.organizationId as string, contextText: `Please upload: ${res.typeName}`, linkPath: '/yx/me/documents' }).catch(() => undefined);
    return { asked: res.asked };
  }

  /** The person (own, types that allow it) or HR (document.manage + class) uploads; a re-upload is a new version. */
  async upload(ctx: TenantContext, user: ScopeUser, personId: string, typeKey: string, file: { originalname: string; buffer: Buffer } | undefined, expiresOn: string | undefined) {
    if (!file) throw new BadRequestException('Choose a file.');
    if (expiresOn !== undefined && (!ISO.test(expiresOn) || expiresOn <= todayIst())) throw new BadRequestException('The expiry date must be a future date.');
    const v = await this.viewer(user);
    const out = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const t = await this.type(tx, c.organizationId, typeKey);
      const own = await ownOf(tx, c, v);
      const self = own.personId === personId;
      if (self ? !t.uploadBy.includes('person') : !(t.uploadBy.includes('hr') && (await reachesDocument(tx, c, v, 'document.manage', t.sensitivity, personId, own)))) {
        throw new ForbiddenException(self ? 'HR uploads this document for you.' : 'You cannot upload this document for this person.');
      }
      // Answer 3083: a new copy of a document that proves a field needs at least View on that field (no blind replace).
      if (!self && t.governedField && (await this.docLevels(tx, c, v, personId))(t) !== 'view') {
        throw new ForbiddenException(`Your company's field access does not show you this person's ${this.fieldName(t.governedField)}, so you cannot upload a copy of it.`);
      }
      return this.storeVersion(tx, c, personId, t, file, expiresOn, self ? 'self' : 'staff');
    });
    const clean = await this.files.scan(out.org, out.fileId);
    return { ...this.view(out.d, out.t), scanStatus: clean ? 'clean' : 'pending' };
  }

  /** A joiner's own upload from the pre-boarding portal (the portal session already proved who they are). */
  async uploadAsPreboarder(tx: Tx, c: CompanyContext, personId: string, typeKey: string, file: { originalname: string; buffer: Buffer } | undefined) {
    if (!file) throw new BadRequestException('Choose a file.');
    const t = await this.type(tx, c.organizationId, typeKey);
    if (!t.uploadBy.includes('person') || t.expiryTracked) throw new ForbiddenException('HR collects this document from you.');
    return this.storeVersion(tx, c, personId, t, file, undefined, 'preboarder');
  }

  /** A background-check report (Special class), stored by HR for the person (lifecycle BGV, 6b). */
  async storeReport(tx: Tx, c: CompanyContext, personId: string, file: { originalname: string; buffer: Buffer }) {
    return this.storeVersion(tx, c, personId, await this.type(tx, c.organizationId, 'bgv_report'), file, undefined, 'staff');
  }

  async scanUpload(org: string, fileId: string) {
    return this.files.scan(org, fileId);
  }

  private async storeVersion(tx: Tx, c: CompanyContext, personId: string, t: DocType, file: { originalname: string; buffer: Buffer }, expiresOn: string | undefined, via: 'self' | 'staff' | 'preboarder') {
    const org = c.organizationId;
    if (t.expiryTracked && !expiresOn) throw new BadRequestException(`Give the expiry date of the ${t.name}.`);
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`doc:${org}:${personId}:${t.key}`}))`;
    const stored = await this.files.storeIn(tx, c, { area: 'documents', name: file.originalname, data: file.buffer, allowedMime: t.allowedMime, maxMb: t.maxMb, via });
    let d = await tx.document.findFirst({ where: { organizationId: org, personId, typeKey: t.key } });
    if (!d) d = await tx.document.create({ data: { organizationId: org, personId, typeKey: t.key, status: 'requested' } });
    const n = (await tx.documentVersion.count({ where: { organizationId: org, documentId: d.id } })) + 1;
    const ver = await tx.documentVersion.create({ data: { organizationId: org, documentId: d.id, fileId: stored.id, version: n, uploadedBy: c.userId ?? null } });
    // A type without verification is final on upload; anything needing verification waits in the queue.
    const status = t.requiresVerification ? 'uploaded' : 'verified';
    d = await tx.document.update({
      where: { id: d.id },
      data: { currentVersionId: ver.id, status, expiresOn: expiresOn ? asDate(expiresOn) : null, rejectReason: null, verifiedBy: status === 'verified' ? (c.userId ?? null) : null, verifiedAt: status === 'verified' ? new Date() : null, remindedOn: null, version: { increment: 1 } },
    });
    await audit(tx, c, 'document.uploaded', 'document', d.id, { typeKey: t.key, version: n, via, fileId: stored.id });
    await tx.eventOutbox.create({ data: { organizationId: org, eventType: 'document.uploaded', payload: { documentId: d.id, personId, typeKey: t.key } } });
    return { d, t, fileId: stored.id, org };
  }

  /** Statuses of a person's documents of the given types (the portal's checklist). */
  async statusesFor(tx: Tx, org: string, personId: string, typeKeys: string[]) {
    const types = (await this.types(tx, org)).filter((t) => typeKeys.includes(t.key));
    const docs = await tx.document.findMany({ where: { organizationId: org, personId, typeKey: { in: typeKeys } } });
    return types.map((t) => {
      const d = docs.find((x) => x.typeKey === t.key);
      return { typeKey: t.key, name: t.name, status: d?.status ?? 'requested', rejectReason: d?.rejectReason ?? null, personUploads: t.uploadBy.includes('person') && !t.expiryTracked };
    });
  }

  async verify(ctx: TenantContext, user: ScopeUser, id: string, dto: { decision: 'verify' | 'reject'; reason?: string; version: number }) {
    const v = await this.viewer(user);
    const res = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const d = await tx.document.findFirst({ where: { organizationId: org, id } });
      if (!d) throw new NotFoundException('No such document.');
      const t = await this.type(tx, org, d.typeKey);
      const r = await this.may(tx, c, v, 'manage', t, d.personId);
      if (r.self || r.own.personId === d.personId) throw new ForbiddenException('You cannot verify your own document.');
      // Answer 3067: who may not open the file (field access) does not verify it either.
      if (t.governedField && (await this.docLevels(tx, c, v, d.personId))(t) !== 'view') throw new ForbiddenException("Your company's field access does not let you open this document, so someone else verifies it.");
      if (d.status !== 'uploaded') throw new ConflictException('This document is not waiting for verification.');
      const f = await this.fileOf(tx, org, d);
      if (f?.scanStatus !== 'clean') throw new ConflictException('The file has not passed the virus check yet.');
      if (dto.decision === 'reject' && !dto.reason?.trim()) throw new BadRequestException('Say why it is rejected; the person sees it.');
      const n = await tx.document.updateMany({
        where: { organizationId: org, id, version: dto.version, status: 'uploaded' },
        data: dto.decision === 'verify' ? { status: 'verified', verifiedBy: c.userId ?? null, verifiedAt: new Date(), version: { increment: 1 } } : { status: 'rejected', rejectReason: dto.reason!.trim().slice(0, 500), version: { increment: 1 } },
      });
      if (!n.count) throw new ConflictException('Someone else changed this document. Reload it.');
      await audit(tx, c, dto.decision === 'verify' ? 'document.verified' : 'document.rejected', 'document', id, { typeKey: d.typeKey });
      await tx.eventOutbox.create({ data: { organizationId: org, eventType: dto.decision === 'verify' ? 'document.verified' : 'document.rejected', payload: { documentId: id, personId: d.personId, typeKey: d.typeKey } } });
      const owner = await tx.employee.findFirst({ where: { organizationId: org, personId: d.personId, userId: { not: null } }, select: { userId: true } });
      return { owner: owner?.userId ?? null, typeName: t.name, typeKey: t.key };
    });
    // A disability certificate is uploaded again from the person's declaration (PPL-38).
    const link = res.typeKey === DISABILITY_CERT ? '/yx/me/declarations' : '/yx/me/documents';
    if (dto.decision === 'reject' && res.owner) void this.notifications.notify(ctx, user.userId!, [res.owner], 'document.rejected', { entityType: 'document', entityId: id, contextText: `${res.typeName} was not accepted. Please upload it again.`, linkPath: link }).catch(() => undefined);
    return { ok: true };
  }

  /** The current file (or one version) for the person or HR in scope; others' Confidential / Special views are audited. */
  async file(ctx: TenantContext, user: ScopeUser, id: string, versionNo?: number) {
    const v = await this.viewer(user);
    const row = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const d = await tx.document.findFirst({ where: { organizationId: org, id } });
      if (!d) throw new NotFoundException('No such document.');
      const t = await this.type(tx, org, d.typeKey);
      const r = await this.may(tx, c, v, 'view', t, d.personId);
      // Answer 3067: the file of a document that proves a capped field stays closed, saying why.
      if (!r.self && t.governedField) {
        const level = (await this.docLevels(tx, c, v, d.personId))(t);
        const label = this.fieldName(t.governedField);
        if (level === 'hidden') throw new ForbiddenException(`Your company's field access does not show you this person's ${label}, so this document stays closed.`);
        if (level === 'masked') throw new ForbiddenException(`Your company's field access shows you this person's ${label} masked, so the document's file stays closed.`);
      }
      const ver = versionNo ? await tx.documentVersion.findFirst({ where: { organizationId: org, documentId: id, version: versionNo } }) : d.currentVersionId ? await tx.documentVersion.findFirst({ where: { organizationId: org, id: d.currentVersionId } }) : null;
      if (!ver) throw new NotFoundException('No file uploaded yet.');
      // Earlier versions are for HR only (YX-DOC-05).
      if (r.self && ver.id !== d.currentVersionId) throw new ForbiddenException('Earlier versions are kept for HR.');
      const f = await tx.file.findFirstOrThrow({ where: { organizationId: org, id: ver.fileId } });
      if (!r.self && t.key === DISABILITY_CERT) {
        // Recorded as the declarations list records a look, so the person sees it in "Who accessed my data".
        const e = await tx.employee.findFirst({ where: { organizationId: org, personId: d.personId }, select: { id: true } });
        if (e) await audit(tx, c, 'employee.disability.viewed', 'employee', e.id, { what: 'certificate' });
      } else if (!r.self && CLASS_KEY[t.sensitivity] === 'employee.identity.view') await audit(tx, c, 'document.viewed', 'document', id, { typeKey: t.key, version: ver.version });
      return f;
    });
    return { file: await this.files.bytes(row), name: row.fileName, contentType: row.mime };
  }

  // ------------------------------------------------------------------------------------------ expiry (daily)

  /** YX-DOC-06: reminders at the type's days before expiry, "expired" on the day. */
  async expirySweep(today = todayIst()): Promise<{ expired: number; reminded: number }> {
    const orgs = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) =>
      tx.document.findMany({ where: { expiresOn: { not: null, lte: asDate(addDays(today, 90)) }, status: { in: ['uploaded', 'verified'] } }, distinct: ['organizationId'], select: { organizationId: true } }),
    );
    let expired = 0;
    let reminded = 0;
    for (const { organizationId } of orgs) {
      const ctx = { organizationId, isSuperAdmin: false };
      const notices = await this.tenantPrisma.forTenant(ctx, async (tx) => {
        const c = { ...ctx, organizationId } as CompanyContext;
        expired += (await tx.document.updateMany({ where: { organizationId, expiresOn: { lte: asDate(today) }, status: { in: ['uploaded', 'verified'] } }, data: { status: 'expired', version: { increment: 1 } } })).count;
        const out: { userId: string; text: string; id: string }[] = [];
        const types = new Map((await this.types(tx, organizationId)).map((t) => [t.key, t]));
        const soon = await tx.document.findMany({ where: { organizationId, expiresOn: { gt: asDate(today) }, status: { in: ['uploaded', 'verified'] } } });
        for (const d of soon) {
          const t = types.get(d.typeKey);
          const left = Math.round((d.expiresOn!.getTime() - asDate(today).getTime()) / 86_400_000);
          if (!t?.reminderDays.includes(left) || iso(d.remindedOn) === today) continue;
          await tx.document.update({ where: { id: d.id }, data: { remindedOn: asDate(today) } });
          const owner = await tx.employee.findFirst({ where: { organizationId, personId: d.personId, userId: { not: null } }, select: { userId: true } });
          if (owner) out.push({ userId: owner.userId!, text: `Your ${t.name} expires in ${left} days. Upload the new one.`, id: d.id });
          await audit(tx, c, 'document.expiry_reminded', 'document', d.id, { daysLeft: left });
        }
        return out;
      });
      for (const n of notices) {
        reminded++;
        await this.notifications.notifySystem(ctx, [n.userId], 'document.expiring', { entityType: 'document', entityId: n.id, contextText: n.text, linkPath: '/yx/me/documents' }, { subject: 'A document of yours expires soon', html: `<p>${n.text} Open YukthiX to upload it.</p>` }).catch(() => undefined);
      }
    }
    return { expired, reminded };
  }
}
