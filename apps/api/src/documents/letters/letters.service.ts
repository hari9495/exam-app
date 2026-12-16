import { BadRequestException, ConflictException, ForbiddenException, HttpException, Inject, Injectable, Logger, NotFoundException, OnModuleInit, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { OrgSecretsCryptoService, PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { CompanyContext, Tx, audit, inCompany } from '../../org-structure/org-structure.service';
import { entityTimeZone, localDate, todayIst } from '../../org-structure/org-validation';
import { ScopeUser, Viewer, buildViewer, tenantWide } from '../../access/scope';
import { ApprovalsEngine, type Notice } from '../../workflow/approvals-engine.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { EmailService } from '../../email/email.service';
import { AutomationService } from '../../rules-engine/automation.service';
import { OtpService } from '../../auth/otp.service';
import { FilesService } from '../files.service';
import { FileStore, sha256 } from '../file-store';
import { ownOf, reachesPerson } from '../person-access';
import { dscSigner } from '../signing';
import { DSC_REVOCATION, DSC_ROOTS, SignatureRefused, verifySignedPdf, type RevocationChecker, type TrustedRoots } from '../signed-pdf';
import { VERIFY_CODE, referenceNo, registerVerifier, verifyCode, verifyLink } from '../verify-code';
import { issueEach } from './bulk-issue';
import { TemplateProblem, buildDocx, docxBlocks, fillDocx, renameFields, templateFields, type Block } from './docx';
import { FieldAccessService } from '../../field-access/field-access.service';
import { fieldOf } from '../../field-access/field-access-rules';
import { FIELDS, STARTER_LETTERS, letterData, longDate, missingFields, monthlyGross, sampleData, starterDocx, suggest, type CertificateRequest, type LetterFnf, type LetterPay, type LetterDiscipline } from './fields';
import { PdfConverter, acceptanceCopy, converterFromEnv, previewMark, stampPdf } from './pdf';
import { appUrl, button, noticeEmail, text } from '../../email/account-emails';
import { settingFor } from '../../people/probation';
import { addDays } from '../../lifecycle/journey-rules';
import { LetterCosignService, type CosignLink } from './cosign.service';

// LIFE-2.04 … 2.07 letters (P05 §4.3 / §4.4; design §9.3–§9.6), reusing payroll 5a's pieces (D10): the reference
// number format, the verify code and public page, and the DSC signing adapter with its signed-PDF check.
//   templates  Word files checked for safety and against the field registry; active only after a sample preview;
//   issue      the data is frozen when HR asks; types that need approval go to the entity's signatory (P03); then the
//              number and code are taken (gap-free, never reused), the letter is filled, turned into PDF, stamped
//              (reference, check line, QR, signature image) and, for DSC types, signed by the company's adapter;
//              an issued letter never changes (database trigger); a correction supersedes it;
//   e-sign     the person reads it, ticks "I accept" and enters a one-time code (G-19 disclosure once); a sealed
//              acceptance copy (the issued pages + a certificate page) is stored; the issued file is never touched.

/**
 * PPL-31 (P05 Q8): letter types an employee may ask for themselves, in the order offered. The company decides which by
 * switching the template on, and which need HR first by the template's "needs approval".
 */
export const SELF_CERTIFICATES = ['salary_certificate', 'address_proof', 'employment_certificate', 'bonafide_certificate', 'noc'];
/** The approval subject of a certificate the employee asked for (its decision notice links back to their page). */
const SELF_REQUEST = 'certificate_request';
type BulkInput = { templateId: string; source: 'people' | 'no_appointment'; personIds?: string[] };
type IssueInput = { cosigners?: { name: string; email: string; mobile?: string | null }[]; letterType: string; personId: string; signatoryId?: string | null; subjectType?: string; subjectId?: string; supersedesId?: string | null; templateId?: string; pay?: LetterPay; fnf?: LetterFnf; request?: CertificateRequest; discipline?: LetterDiscipline };
/** PPL-28: a system letter made held (an exit with its letters on hold): who held it and why, shown in the register. */
export type LetterHold = { reason: string; by: string | null };
const KEYS = ['letter.template.manage', 'letter.issue', 'letter.signatory.manage', 'employee.personal.view', 'employee.salary.view'] as const;
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const REQUEST_TYPE = 'letter.issue';
export const ESIGN_NOTICE = 'G-19 v1';
/** The register lists a cancelled joiner's letters, and their offer withdrawal letter is issued after the cancel (PPL-15). */
const LETTER_JOINERS = ['invited', 'cancelled'];
const TYPE_CODE: Record<string, string> = { appointment: 'APT', welcome: 'WEL', confirmation: 'CNF', fnf_statement: 'FNF', offer_withdrawal: 'OWD', offer: 'OFR' };
const typeCode = (t: string) => TYPE_CODE[t] ?? t.slice(0, 4).toUpperCase();

/** A joiner's planned job, filled in on their checklist's Pre-boarding forms card (PPL-15). */
const JOINER_JOB = new Set(['designation', 'department', 'employment_type', 'manager_name']);
/** Why a letter cannot be made yet, and where HR fixes it, in plain words. */
export function missingMessage(missing: string[], joiner: boolean): string {
  const word = (m: string) => FIELDS[m as keyof typeof FIELDS].label.toLowerCase();
  const list = (ms: string[]) => (ms.length > 1 ? `${ms.slice(0, -1).map(word).join(', ')} and ${word(ms[ms.length - 1])}` : word(ms[0]));
  const job = joiner ? missing.filter((m) => JOINER_JOB.has(m)) : [];
  const signer = missing.filter((m) => m.startsWith('signatory'));
  const rest = missing.filter((m) => !job.includes(m) && !signer.includes(m));
  return [
    'This letter cannot be made yet.',
    job.length ? `Add the ${list(job)} first: Pre-boarding forms › Add job details.` : '',
    signer.length ? 'Name who signs for their legal entity first: Settings › Letter templates.' : '',
    rest.length ? `Missing: ${rest.map(word).join(', ')}.` : '',
  ].filter(Boolean).join(' ');
}

/** A failed render in plain words for HR (the technical reason stays in the server log). */
export function plainRenderError(e: string): string {
  if (/ENOENT|no such file|NoSuchKey|BlobNotFound|not found in storage/i.test(e)) return 'The letter template file is missing from storage. Upload the template again in Settings › Letter templates, then try again.';
  if (/ECONNREFUSED|ETIMEDOUT|ECONNRESET|socket|fetch failed|converter|gotenberg|soffice/i.test(e)) return 'The service that makes PDFs did not answer. Try again in a few minutes.';
  if (/decrypt|cipher|auth tag|unsupported state/i.test(e)) return 'A stored file could not be opened. Ask your admin to upload the template again.';
  return 'Something went wrong while making the letter. Try again; if it fails again, ask your admin.';
}
/** A person's letter: a candidate's offer letter (no person) is never drafted, held, retried or listed here. */
const pid = (l: { personId: string | null }) => {
  if (!l.personId) throw new NotFoundException('No such letter.');
  return l.personId;
};
type Template = Prisma.LetterTemplateGetPayload<object>;
type Letter = Prisma.LetterIssueGetPayload<object>;
type Cosigner = Prisma.LetterCosignerGetPayload<object>;
export interface SignEvidence {
  ip: string | null;
  device: string | null;
  channel: 'email' | 'sms';
  assurance: string;
  who: string;
}

/** Item 106: letter fields that carry a governed employee-record field. */
const LETTER_GOVERNED: Record<string, string> = { address: 'address', personal_email: 'personalEmail' };

@Injectable()
export class LettersService implements OnModuleInit {
  private readonly logger = new Logger(LettersService.name);
  private readonly converter: PdfConverter | null = converterFromEnv();
  private readonly signer = dscSigner();

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly files: FilesService,
    private readonly store: FileStore,
    private readonly crypto: OrgSecretsCryptoService,
    private readonly approvals: ApprovalsEngine,
    private readonly notifications: NotificationsService,
    private readonly automation: AutomationService,
    private readonly otp: OtpService,
    private readonly fieldAccess: FieldAccessService,
    @Inject(DSC_ROOTS) private readonly roots: TrustedRoots,
    @Inject(DSC_REVOCATION) private readonly revocation: RevocationChecker,
    private readonly email: EmailService,
    private readonly cosign: LetterCosignService,
  ) {}

  onModuleInit() {
    this.approvals.register({
      key: REQUEST_TYPE,
      label: 'Letter',
      risk: 'normal',
      autoActions: false,
      requesterLink: (r) => (r.subjectType === SELF_REQUEST ? '/yx/me/documents/certificate' : '/yx/people/letters'),
      cardPreview: async () => 'neutral',
      onDecided: async (tx, req, outcome) => {
        const n = await tx.letterIssue.updateMany({ where: { organizationId: req.organizationId, id: req.subjectId, status: 'pending_approval' }, data: { status: outcome === 'approved' ? 'rendering' : 'rejected' } });
        if (n.count && outcome === 'approved') await tx.eventOutbox.create({ data: { organizationId: req.organizationId, eventType: 'letter.render_due', payload: { letterIssueId: req.subjectId } } });
      },
    });
    this.automation.subscribe(async (ev) => {
      if (ev.type === 'letter.render_due' && typeof ev.payload.letterIssueId === 'string') await this.render(ev.organizationId, ev.payload.letterIssueId);
    });
    // The public check page (payroll's) also finds letters.
    registerVerifier((code) => this.verify(code));
  }

  private viewer(user: ScopeUser) {
    return buildViewer(this.prisma, this.tenantPrisma, user, KEYS);
  }

  private seal = (data: unknown) => this.crypto.encrypt(JSON.stringify(data));
  private open = (s: string) => JSON.parse(this.crypto.decrypt(s)) as Record<string, string | boolean>;

  // ------------------------------------------------------------------------------------------ templates (LIFE-2.04)

  private templateView(t: Template) {
    return { id: t.id, letterType: t.letterType, name: t.name, legalEntityId: t.legalEntityId, language: t.language, source: t.source, fields: t.fields, requiresApproval: t.requiresApproval, personSigns: t.personSigns, companyDsc: t.companyDsc, onePerPerson: t.onePerPerson, cosignerRoles: t.cosignerRoles, version: t.version, status: t.status, previewViewed: Boolean(t.previewViewedAt), createdAt: t.createdAt.toISOString() };
  }

  private requireKey(v: Viewer, key: string, legalEntityId?: string | null) {
    if (!v.grants.has(key) || v.actingForOther) throw new ForbiddenException('You cannot do this.');
    // Company configuration: a legal-entity grant reaches only that entity's templates and signatories.
    if (legalEntityId === undefined || tenantWide(v, key)) return;
    if (!legalEntityId || !(v.scopes.get(key) ?? []).some((s) => s.type === 'legal_entity' && s.id === legalEntityId)) throw new ForbiddenException(legalEntityId ? 'You cannot change this for that legal entity.' : 'Only a company-wide admin can change company-wide letter set-up.');
  }

  async templates(ctx: TenantContext, user: ScopeUser) {
    const v = await this.viewer(user);
    if (!v.grants.has('letter.template.manage') && !v.grants.has('letter.issue')) throw new ForbiddenException('You cannot see letter templates.');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const all = await tx.letterTemplate.findMany({ where: { organizationId: c.organizationId }, orderBy: [{ letterType: 'asc' }, { version: 'desc' }] });
      // A template someone stopped stays listed (to use again); versions a newer one replaced stay hidden.
      const key = (t: (typeof all)[number]) => [t.letterType, t.name, t.legalEntityId, t.language].join('|');
      const listed = new Set(all.filter((t) => t.status !== 'retired').map(key));
      const rows = all.filter((t) => t.status !== 'retired' || (!listed.has(key(t)) && Boolean(listed.add(key(t)))));
      return {
        templates: rows.map((t) => this.templateView(t)),
        // update: the company added an older revision of this starter (offered as a new draft version, never swapped in).
        starters: STARTER_LETTERS.map((s) => {
          const added = rows.filter((r) => r.letterType === s.letterType && r.source === 'starter');
          return { letterType: s.letterType, name: s.name, onePerPerson: s.onePerPerson, added: added.length > 0, update: added.length > 0 && !added.some((r) => (r.starterRevision ?? 1) >= s.revision) };
        }),
        fields: Object.entries(FIELDS).map(([key, f]) => ({ key, label: f.label, cls: f.cls, flag: Boolean(f.flag), optional: Boolean(f.optional) })),
        // Answer 3325: the letter changes the company switched on (the register offers only these).
        switches: { recall: (await settingFor(tx, c, 'letters.recall.enabled', { legalEntityId: '' })) === 'on', extend: (await settingFor(tx, c, 'letters.extend.enabled', { legalEntityId: '' })) === 'on', paperCopy: (await settingFor(tx, c, 'letters.paper_copy.enabled', { legalEntityId: '' })) === 'on', cosigners: (await settingFor(tx, c, 'letters.cosigners.enabled', { legalEntityId: '' })) === 'on' },
      };
    });
  }

  /** Checks a Word file: safe, placeholders all known (with "did you mean"). */
  checkTemplate(buf: Buffer): string[] {
    let fields: string[];
    try {
      fields = templateFields(buf);
    } catch (e) {
      if (e instanceof TemplateProblem) throw new BadRequestException({ statusCode: 400, code: 'TEMPLATE_REFUSED', message: e.message });
      throw e;
    }
    const unknown = fields.filter((f) => !FIELDS[f]);
    if (unknown.length) {
      throw new BadRequestException({ statusCode: 400, code: 'TEMPLATE_FIELDS', message: `These placeholders are not known: ${unknown.map((u) => `{{${u}}}${suggest(u) ? ` (did you mean {{${suggest(u)}}}?)` : ''}`).join(', ')}.`, errors: Object.fromEntries(unknown.map((u) => [u, suggest(u) ?? ''])) });
    }
    return fields;
  }

  private async createTemplate(ctx: TenantContext, user: ScopeUser, input: { letterType: string; name: string; legalEntityId: string | null; requiresApproval: boolean; personSigns: boolean; companyDsc: boolean; onePerPerson: boolean; source: 'upload' | 'starter' | 'editor'; starterRevision?: number; fileName: string; buf: Buffer }) {
    const v = await this.viewer(user);
    this.requireKey(v, 'letter.template.manage', input.legalEntityId);
    const fields = this.checkTemplate(input.buf);
    const out = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      if (input.legalEntityId && !(await tx.legalEntity.findFirst({ where: { organizationId: c.organizationId, id: input.legalEntityId }, select: { id: true } }))) throw new BadRequestException('No such legal entity.');
      return this.insertTemplate(tx, c, { ...input, fields, status: 'draft' });
    });
    await this.files.scan(out.org, out.fileId);
    return this.templateView(out.t);
  }

  /**
   * Stores a checked .docx and adds it as the next version of the template with that name. Also used by the one-off move
   * of the older offer templates (answer 2515), which runs as the system and adds them already switched on.
   */
  async insertTemplate(tx: Tx, c: CompanyContext, input: { letterType: string; name: string; legalEntityId: string | null; requiresApproval: boolean; personSigns: boolean; companyDsc: boolean; onePerPerson: boolean; source: 'upload' | 'starter' | 'editor'; starterRevision?: number; fileName: string; buf: Buffer; fields: string[]; status: 'draft' | 'active'; previewViewedAt?: Date }) {
    const org = c.organizationId;
    const file = await this.files.storeIn(tx, c, { area: 'letter-templates', name: input.fileName, data: input.buf, allowedMime: [DOCX], maxMb: 20, via: input.source === 'starter' || !c.userId ? 'system' : 'staff' });
    // Several templates per letter type: a template is its name; a new file under the same name is its next version.
    const prev = await tx.letterTemplate.findFirst({ where: { organizationId: org, letterType: input.letterType, name: input.name, legalEntityId: input.legalEntityId, language: 'en' }, orderBy: { version: 'desc' } });
    const t = await tx.letterTemplate.create({
      data: { organizationId: org, letterType: input.letterType, name: input.name, legalEntityId: input.legalEntityId, source: input.source, fileId: file.id, fields: input.fields, requiresApproval: input.requiresApproval, personSigns: input.personSigns, companyDsc: input.companyDsc, onePerPerson: input.onePerPerson, starterRevision: input.starterRevision ?? null, version: (prev?.version ?? 0) + 1, status: input.status, previewViewedAt: input.previewViewedAt ?? null, createdBy: c.userId ?? null },
    });
    await audit(tx, c, 'letter.template.added', 'letter_template', t.id, { letterType: t.letterType, version: t.version, source: t.source, fields: input.fields, onePerPerson: t.onePerPerson });
    return { t, fileId: file.id, org };
  }

  uploadTemplate(ctx: TenantContext, user: ScopeUser, dto: { letterType: string; name: string; legalEntityId?: string | null; requiresApproval: boolean; personSigns: boolean; companyDsc?: boolean; onePerPerson?: boolean; fixes?: string }, file: { originalname: string; buffer: Buffer } | undefined) {
    if (!file) throw new BadRequestException('Choose a Word (.docx) file.');
    let buf = file.buffer;
    if (dto.fixes) {
      let fixes: unknown;
      try {
        fixes = JSON.parse(dto.fixes);
      } catch {
        fixes = null;
      }
      const pairs = fixes && typeof fixes === 'object' && !Array.isArray(fixes) ? Object.entries(fixes) : [];
      if (!pairs.length || pairs.length > 20 || pairs.some(([from, to]) => !/^[a-z][a-z0-9_]{0,39}$/.test(from) || typeof to !== 'string' || !FIELDS[to])) throw new BadRequestException('Each suggestion must rename a placeholder to a known field.');
      try {
        buf = renameFields(buf, Object.fromEntries(pairs) as Record<string, string>);
      } catch (e) {
        if (e instanceof TemplateProblem) throw new BadRequestException({ statusCode: 400, code: 'TEMPLATE_REFUSED', message: e.message });
        throw e;
      }
    }
    return this.createTemplate(ctx, user, { letterType: dto.letterType, name: dto.name, legalEntityId: dto.legalEntityId ?? null, requiresApproval: dto.requiresApproval, personSigns: dto.personSigns, companyDsc: Boolean(dto.companyDsc), onePerPerson: Boolean(dto.onePerPerson), source: 'upload', fileName: file.originalname, buf });
  }

  /** PPL-29 editor tab: a template written in YukthiX, saved as a new draft version (.docx, no new library). */
  compose(ctx: TenantContext, user: ScopeUser, dto: { letterType: string; name: string; legalEntityId?: string | null; requiresApproval: boolean; personSigns: boolean; onePerPerson?: boolean; paragraphs: Block[] }) {
    if (!dto.paragraphs.length || dto.paragraphs.length > 80) throw new BadRequestException('A letter has 1 to 80 paragraphs.');
    if (!dto.paragraphs.some((p) => p.runs.some((r) => r.text.trim()))) throw new BadRequestException('The letter is empty. Write the letter before you save it.');
    if (dto.paragraphs.some((p) => p.runs.reduce((n, r) => n + r.text.length, 0) > 2000)) throw new BadRequestException('A paragraph has at most 2000 characters.');
    const buf = buildDocx(dto.paragraphs);
    return this.createTemplate(ctx, user, { letterType: dto.letterType, name: dto.name, legalEntityId: dto.legalEntityId ?? null, requiresApproval: dto.requiresApproval, personSigns: dto.personSigns, companyDsc: false, onePerPerson: Boolean(dto.onePerPerson), source: 'editor', fileName: `${dto.letterType}.docx`, buf });
  }

  /** The paragraphs of a template made in YukthiX or a starter, for the editor. */
  async paragraphs(ctx: TenantContext, user: ScopeUser, id: string) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const t = await this.templateRow(tx, c.organizationId, id);
      this.requireKey(v, 'letter.template.manage', t.legalEntityId);
      if (t.source === 'upload') throw new ConflictException('An uploaded Word template is edited in Word: download it, change it, upload it again.');
      return { letterType: t.letterType, name: t.name, legalEntityId: t.legalEntityId, requiresApproval: t.requiresApproval, personSigns: t.personSigns, paragraphs: docxBlocks(await this.fileBytes(tx, c.organizationId, t.fileId)) };
    });
  }

  /**
   * PPL-28 bulk wizard, the preview: each person will get the letter, or why not, through the single issue's own checks
   * (scope, fields the issuer may see, the template for their entity, no blanks, nothing already on its way or, for a
   * "one per person" type, issued).
   * Someone the issuer cannot reach is never named.
   */
  async bulkCheck(ctx: TenantContext, user: ScopeUser, dto: BulkInput) {
    return this.bulkRows(ctx, await this.viewer(user), dto);
  }

  private async bulkRows(ctx: TenantContext, v: Viewer, dto: BulkInput) {
    const { t, ids } = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const t = await tx.letterTemplate.findFirst({ where: { organizationId: c.organizationId, id: dto.templateId, status: 'active' } });
      if (!t) throw new BadRequestException('That letter template is not active. Choose another in Settings › Letter templates.');
      if (dto.source === 'no_appointment' && t.letterType !== 'appointment') throw new BadRequestException('Choose an appointment letter template for people with no appointment letter.');
      return { t, ids: dto.source === 'no_appointment' ? await this.withoutAppointment(tx, c) : [...new Set(dto.personIds ?? [])] };
    });
    const rows: { personId: string; name: string | null; ready: boolean; reason: string | null }[] = [];
    // One short transaction per person (5 s each), as the issue itself runs.
    for (const personId of ids) {
      const row = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
        if (!(await reachesPerson(tx, c, v, 'letter.issue', personId, await ownOf(tx, c, v)))) return dto.source === 'people' ? { personId, name: null, ready: false, reason: 'You cannot issue letters to this person.' } : null;
        const p = await tx.person.findFirst({ where: { organizationId: c.organizationId, id: personId }, select: { givenName: true, preferredName: true, familyName: true } });
        const name = p ? [p.preferredName || p.givenName, p.familyName].filter(Boolean).join(' ') : null;
        try {
          await this.prepare(tx, c, v, { letterType: t.letterType, personId, template: t });
          await this.noOtherLetter(tx, c.organizationId, personId, t, await this.letterEmployment(tx, c.organizationId, personId));
          return { personId, name, ready: true, reason: null };
        } catch (e) {
          if (!(e instanceof HttpException)) throw e;
          return { personId, name, ready: false, reason: e.message };
        }
      });
      if (row) rows.push(row);
    }
    return { letterType: t.letterType, rows };
  }

  /** Current employees with no appointment letter in YukthiX (issued, or on its way): the go-live catch-up. */
  private async withoutAppointment(tx: Tx, c: CompanyContext) {
    const org = c.organizationId;
    const current = await tx.employment.findMany({ where: { organizationId: org, OR: [{ exitedOn: null }, { exitedOn: { gte: new Date(`${todayIst()}T00:00:00Z`) } }] }, select: { employeeId: true } });
    const people = await tx.employee.findMany({ where: { organizationId: org, id: { in: current.map((e) => e.employeeId) } }, select: { personId: true }, orderBy: { givenName: 'asc' } });
    const have = new Set((await tx.letterIssue.findMany({ where: { organizationId: org, letterType: 'appointment', status: { in: ['issued', 'superseded', 'pending_approval', 'held', 'rendering', 'awaiting_signature'] } }, select: { personId: true } })).map((l) => l.personId));
    // shortcut: the first 500 by name, as the issue takes at most 500; page through when a company has more to catch up.
    return [...new Set(people.map((p) => p.personId))].filter((id) => !have.has(id)).slice(0, 500);
  }

  /**
   * PPL-28 bulk issue: everything is checked again here (never the browser's preview), and the typed confirmation must
   * name the count that passes now. Each letter then goes through the ordinary issue (its checks and approvals).
   */
  async bulk(ctx: TenantContext, user: ScopeUser, dto: BulkInput & { confirm: string }) {
    const v = await this.viewer(user);
    const { letterType, rows } = await this.bulkRows(ctx, v, dto);
    const ready = rows.filter((r) => r.ready);
    if (!ready.length) throw new BadRequestException('No one on this list can get the letter now. Check the preview again.');
    const phrase = `ISSUE ${ready.length} ${ready.length === 1 ? 'LETTER' : 'LETTERS'}`;
    if (dto.confirm !== phrase) throw new BadRequestException({ statusCode: 400, code: 'BULK_CONFIRM', message: `Type ${phrase} to confirm. If you typed another number, the list changed since the preview: go back and check it again.` });
    const out = await issueEach(ready, (r) => this.issueAs(ctx, v, { letterType, personId: r.personId, templateId: dto.templateId }), this.logger);
    return { issued: out.issued, failed: out.failed.map((f) => ({ personId: f.item.personId, name: f.item.name, message: f.message })) };
  }

  useStarter(ctx: TenantContext, user: ScopeUser, letterType: string) {
    const s = STARTER_LETTERS.find((x) => x.letterType === letterType);
    const buf = starterDocx(letterType);
    if (!s || !buf) throw new NotFoundException('No such starter letter.');
    return this.createTemplate(ctx, user, { letterType: s.letterType, name: s.name, legalEntityId: null, requiresApproval: s.requiresApproval, personSigns: s.personSigns, companyDsc: false, onePerPerson: s.onePerPerson, source: 'starter', starterRevision: s.revision, fileName: `${s.letterType}.docx`, buf });
  }

  private async templateRow(tx: Tx, org: string, id: string) {
    const t = await tx.letterTemplate.findFirst({ where: { organizationId: org, id } });
    if (!t) throw new NotFoundException('No such letter template.');
    return t;
  }

  private async fileBytes(tx: Tx, org: string, fileId: string) {
    return this.files.bytes(await tx.file.findFirstOrThrow({ where: { organizationId: org, id: fileId } }));
  }

  private async toPdf(docx: Buffer) {
    if (!this.converter) throw new ConflictException('Letters cannot be turned into PDF yet: the PDF service is not set up. Ask your YukthiX contact.');
    return this.converter.toPdf(docx, { pdfA: false });
  }

  /**
   * The test render (YX-DOC-15): viewing it is what allows the template to be switched on. Sample data, or a real
   * person's (PPL-29 "Sample employee"), with the issuer's checks: letter.issue for them and every field class.
   */
  async templatePreview(ctx: TenantContext, user: ScopeUser, id: string, personId?: string) {
    const v = await this.viewer(user);
    this.requireKey(v, 'letter.template.manage');
    const p = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const t = await this.templateRow(tx, c.organizationId, id);
      const data = personId ? (await this.prepare(tx, c, v, { letterType: t.letterType, personId, template: t })).data : { ...sampleData(), today: longDate(todayIst()), reference_no: `KF/${typeCode(t.letterType)}/${todayIst().slice(0, 4)}/000042` };
      return { docx: await this.fileBytes(tx, c.organizationId, t.fileId), data };
    });
    const pdf = await previewMark(await this.toPdf(fillDocx(p.docx, p.data)));
    await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      await tx.letterTemplate.updateMany({ where: { organizationId: c.organizationId, id, previewViewedAt: null }, data: { previewViewedBy: c.userId ?? null, previewViewedAt: new Date() } });
      await audit(tx, c, 'letter.template.previewed', 'letter_template', id);
    });
    return { file: pdf, name: 'preview.pdf', contentType: 'application/pdf' };
  }

  async templateDocx(ctx: TenantContext, user: ScopeUser, id: string) {
    const v = await this.viewer(user);
    this.requireKey(v, 'letter.template.manage');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const t = await this.templateRow(tx, c.organizationId, id);
      return { file: await this.fileBytes(tx, c.organizationId, t.fileId), name: `${t.letterType}-v${t.version}.docx`, contentType: DOCX };
    });
  }

  /**
   * Answer 3327: the template's extra signers (up to 2 role labels, in signing order), after the person accepts. Only
   * when the company switched extra signers on, and only on a template the person accepts. Letters already issued keep
   * the signers they were issued with.
   */
  async setCosignerRoles(ctx: TenantContext, user: ScopeUser, id: string, roles: string[]) {
    const v = await this.viewer(user);
    this.requireKey(v, 'letter.template.manage');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const t = await this.templateRow(tx, c.organizationId, id);
      this.requireKey(v, 'letter.template.manage', t.legalEntityId);
      if ((await settingFor(tx, c, 'letters.cosigners.enabled', { legalEntityId: t.legalEntityId ?? '' })) !== 'on') throw new ForbiddenException('Extra signers are switched off for your company. An admin can turn them on in Settings › Signatories & e-sign.');
      const clean = roles.map((r) => r.trim().replace(/\s+/g, ' ')).filter(Boolean);
      if (clean.length && !t.personSigns) throw new BadRequestException('Extra signers sign after the person accepts: switch on "the person accepts" for this template first.');
      if (new Set(clean.map((r) => r.toLowerCase())).size !== clean.length) throw new BadRequestException('Give each extra signer a different role.');
      if (clean.some((r) => r.length < 2)) throw new BadRequestException('Each role needs 2 characters or more.');
      await tx.letterTemplate.update({ where: { id: t.id }, data: { cosignerRoles: clean } });
      await audit(tx, c, 'letter.template.cosigners', 'letter_template', t.id, { roles: clean });
      return this.templateView({ ...t, cosignerRoles: clean });
    });
  }

  async setTemplateStatus(ctx: TenantContext, user: ScopeUser, id: string, status: 'active' | 'retired') {
    const v = await this.viewer(user);
    this.requireKey(v, 'letter.template.manage');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const t = await this.templateRow(tx, c.organizationId, id);
      this.requireKey(v, 'letter.template.manage', t.legalEntityId);
      if (status === 'active') {
        if (!t.previewViewedAt) throw new ConflictException('Look at the sample preview before switching this template on.');
        // The template's earlier version stops; other templates of the same letter type stay in use.
        await tx.letterTemplate.updateMany({ where: { organizationId: c.organizationId, letterType: t.letterType, name: t.name, legalEntityId: t.legalEntityId, language: t.language, status: 'active', id: { not: t.id } }, data: { status: 'retired' } });
      }
      await tx.letterTemplate.update({ where: { id: t.id }, data: { status } });
      await audit(tx, c, `letter.template.${status === 'active' ? 'activated' : 'retired'}`, 'letter_template', t.id, { letterType: t.letterType, version: t.version });
      return this.templateView({ ...t, status });
    });
  }

  // ------------------------------------------------------------------------------------------ signatories

  async signatories(ctx: TenantContext, user: ScopeUser) {
    const v = await this.viewer(user);
    if (!v.grants.has('letter.signatory.manage') && !v.grants.has('letter.issue')) throw new ForbiddenException('You cannot see signatories.');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      // Oldest first, as signatoryFor picks: the first of an entity signs (and approves) its letters.
      const rows = await tx.signatory.findMany({ where: { organizationId: c.organizationId, active: true }, orderBy: { createdAt: 'asc' } });
      const users = await tx.user.findMany({ where: { organizationId: c.organizationId, id: { in: rows.map((r) => r.userId) } }, select: { id: true, name: true, email: true } });
      return rows.map((r) => ({ id: r.id, legalEntityId: r.legalEntityId, userId: r.userId, name: users.find((u) => u.id === r.userId)?.name ?? '', title: r.title, hasSignatureImage: Boolean(r.signatureFileId) }));
    });
  }

  /** Who can be named a signatory: the company's active users (names only). */
  async signatoryCandidates(ctx: TenantContext, user: ScopeUser) {
    const v = await this.viewer(user);
    this.requireKey(v, 'letter.signatory.manage');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) =>
      (await tx.user.findMany({ where: { organizationId: c.organizationId, status: 'active' }, select: { id: true, name: true, email: true }, orderBy: { name: 'asc' }, take: 500 })).map((u) => ({ value: u.id, label: u.name || u.email })),
    );
  }

  async addSignatory(ctx: TenantContext, user: ScopeUser, dto: { legalEntityId: string; userId: string; title: string }, image: { originalname: string; buffer: Buffer } | undefined) {
    const v = await this.viewer(user);
    this.requireKey(v, 'letter.signatory.manage', dto.legalEntityId);
    const out = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      if (!(await tx.user.findFirst({ where: { organizationId: org, id: dto.userId, status: 'active' }, select: { id: true } }))) throw new BadRequestException('Choose an active user.');
      if (!(await tx.legalEntity.findFirst({ where: { organizationId: org, id: dto.legalEntityId }, select: { id: true } }))) throw new BadRequestException('No such legal entity.');
      const file = image ? await this.files.storeIn(tx, c, { area: 'signatures', name: image.originalname, data: image.buffer, allowedMime: ['image/png', 'image/jpeg'], maxMb: 1, via: 'staff' }) : null;
      await tx.signatory.updateMany({ where: { organizationId: org, legalEntityId: dto.legalEntityId, userId: dto.userId, active: true }, data: { active: false } });
      const s = await tx.signatory.create({ data: { organizationId: org, legalEntityId: dto.legalEntityId, userId: dto.userId, title: dto.title, signatureFileId: file?.id ?? null, createdBy: c.userId ?? null } });
      await audit(tx, c, 'letter.signatory.added', 'signatory', s.id, { legalEntityId: dto.legalEntityId, userId: dto.userId, image: Boolean(file) });
      return { s, fileId: file?.id ?? null, org };
    });
    if (out.fileId) await this.files.scan(out.org, out.fileId);
    return { id: out.s.id };
  }

  async removeSignatory(ctx: TenantContext, user: ScopeUser, id: string) {
    const v = await this.viewer(user);
    this.requireKey(v, 'letter.signatory.manage');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const row = await tx.signatory.findFirst({ where: { organizationId: c.organizationId, id, active: true } });
      if (!row) throw new NotFoundException('No such signatory.');
      this.requireKey(v, 'letter.signatory.manage', row.legalEntityId);
      // Letters waiting for approval wait for this signatory (they approve and sign them): they are decided first.
      const waiting = await tx.letterIssue.count({ where: { organizationId: c.organizationId, signatoryId: id, status: 'pending_approval' } });
      if (waiting) {
        const who = await tx.user.findFirst({ where: { organizationId: c.organizationId, id: row.userId }, select: { name: true, email: true } });
        throw new ConflictException(`${who?.name || who?.email || 'This signatory'} signs ${waiting === 1 ? '1 letter' : `${waiting} letters`} waiting for approval. Approve or withdraw them first.`);
      }
      const n = await tx.signatory.updateMany({ where: { organizationId: c.organizationId, id, active: true }, data: { active: false } });
      if (!n.count) throw new NotFoundException('No such signatory.');
      await audit(tx, c, 'letter.signatory.removed', 'signatory', id);
      return { ok: true };
    });
  }

  // ------------------------------------------------------------------------------------------ issuing (LIFE-2.05)

  /** The active template for a type: the person's entity first, then company-wide; of several, the first switched on. */
  private async activeTemplate(tx: Tx, org: string, letterType: string, legalEntityId: string) {
    const rows = await tx.letterTemplate.findMany({ where: { organizationId: org, letterType, status: 'active', language: 'en', OR: [{ legalEntityId }, { legalEntityId: null }] }, orderBy: { createdAt: 'asc' } });
    const t = rows.find((r) => r.legalEntityId === legalEntityId) ?? rows[0];
    if (!t) throw new BadRequestException(`There is no active ${letterType.replace(/_/g, ' ')} template yet. Switch one on in Settings › Letter templates.`);
    return t;
  }

  /** A template HR picked (PPL-06): active, of this type, for the person's entity or the whole company. */
  private async chosenTemplate(tx: Tx, org: string, letterType: string, id: string, legalEntityId: string) {
    const t = await tx.letterTemplate.findFirst({ where: { organizationId: org, id, letterType, status: 'active', OR: [{ legalEntityId }, { legalEntityId: null }] } });
    if (!t) throw new BadRequestException('That letter template is not active for this legal entity. Choose another in Settings › Letter templates.');
    return t;
  }

  /**
   * PPL-06: an increment letter's preview with figures the caller computed from the change engine (never numbered,
   * never kept). The caller has already checked the salary grant for the person.
   */
  async previewPay(ctx: TenantContext, dto: { personId: string; templateId?: string; pay: LetterPay }) {
    const p = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const r = await this.prepare(tx, c, null, { letterType: 'increment', ...dto });
      return { ...r, docx: await this.fileBytes(tx, c.organizationId, r.t.fileId) };
    });
    return { file: await previewMark(await this.toPdf(fillDocx(p.docx, p.data))), name: 'preview.pdf', contentType: 'application/pdf' };
  }

  /** May the viewer issue letters to this person, with every field class the template uses? */
  private async mayIssue(tx: Tx, c: CompanyContext, v: Viewer, personId: string, t: Template) {
    const fields = t.fields;
    const own = await ownOf(tx, c, v);
    if (v.actingForOther || own.personId === personId) throw new ForbiddenException('You cannot issue letters to yourself.');
    if (!(await reachesPerson(tx, c, v, 'letter.issue', personId, own, t.letterType === 'offer_withdrawal' ? LETTER_JOINERS : undefined))) throw new ForbiddenException('You cannot issue letters to this person.');
    if (fields.some((f) => FIELDS[f]?.cls === 'personal') && !(await reachesPerson(tx, c, v, 'employee.personal.view', personId, own))) throw new ForbiddenException('This letter uses personal details you cannot see (YX-DOC-08).');
    if (fields.some((f) => FIELDS[f]?.cls === 'pay') && !(await reachesPerson(tx, c, v, 'employee.salary.view', personId, own))) throw new ForbiddenException('This letter shows pay, which you cannot see (R1).');
    // Item 106 (review 9): the home address and personal email go on the letter only if the issuer may see them in full.
    await this.mustSeeMerged(tx, c, v, personId, await this.letterEmployment(tx, c.organizationId, personId), fields, 'This letter uses');
  }

  /**
   * Item 106: a letter that merges the home address or personal email is made or read by HR only if field access shows
   * them those fields in full, on the letter's own employee record (a rehired person has more than one) and, so the
   * merge never reads a record that was not checked, on every other record of the person too.
   */
  private async mustSeeMerged(tx: Tx, c: CompanyContext, v: Viewer, personId: string, employmentId: string | null, fields: readonly string[], lead: string) {
    const governed = [...new Set(fields.flatMap((f) => (LETTER_GOVERNED[f] ? [LETTER_GOVERNED[f]] : [])))];
    if (!governed.length) return;
    const own = employmentId ? (await tx.employment.findFirst({ where: { organizationId: c.organizationId, id: employmentId }, select: { employeeId: true } }))?.employeeId : null;
    const all = (await tx.employee.findMany({ where: { organizationId: c.organizationId, personId }, select: { id: true } })).map((e) => e.id);
    const gates = await this.fieldAccess.gates(tx, c, v, [...new Set([...(own ? [own] : []), ...all])]);
    const below = governed.filter((g) => [...gates.values()].some((gate) => gate(g, 'view') !== 'view' && gate(g, 'view') !== 'edit'));
    if (below.length) throw new ForbiddenException(`${lead} ${below.map((g) => fieldOf(g)?.label.toLowerCase() ?? g).join(' and ')}, which your company's field access does not show you in full.`);
  }

  private async signatoryFor(tx: Tx, org: string, legalEntityId: string, signatoryId?: string | null) {
    const rows = await tx.signatory.findMany({ where: { organizationId: org, legalEntityId, active: true }, orderBy: { createdAt: 'asc' } });
    const s = signatoryId ? rows.find((r) => r.id === signatoryId) : rows[0];
    if (signatoryId && !s) throw new BadRequestException('That person does not sign letters for this legal entity.');
    if (!s) return null;
    const u = await tx.user.findFirstOrThrow({ where: { organizationId: org, id: s.userId }, select: { name: true, email: true } });
    return { row: s, name: u.name || u.email, title: s.title };
  }

  private async prepare(tx: Tx, c: CompanyContext, v: Viewer | null, dto: { letterType: string; personId: string; signatoryId?: string | null; templateId?: string; template?: Template; pay?: LetterPay; fnf?: LetterFnf; request?: CertificateRequest; withdrawalReason?: string | null; discipline?: LetterDiscipline }) {
    const base = await letterData(tx, c, dto.personId).catch(() => {
      throw new BadRequestException('This person has no job or joiner record.');
    });
    const t = dto.template ?? (dto.templateId ? await this.chosenTemplate(tx, c.organizationId, dto.letterType, dto.templateId, base.legalEntityId) : await this.activeTemplate(tx, c.organizationId, dto.letterType, base.legalEntityId));
    if (t.legalEntityId && t.legalEntityId !== base.legalEntityId) throw new BadRequestException('This template is for another legal entity. Choose someone who works there.');
    // Null: the system issues it (exit letters, LIFE-4.03; a person's own certificate, LIFE-4.06).
    if (v) await this.mayIssue(tx, c, v, dto.personId, t);
    const signer = await this.signatoryFor(tx, c.organizationId, base.legalEntityId, dto.signatoryId);
    const gross = t.fields.includes('monthly_gross') ? await monthlyGross(tx, c, dto.personId, base.legalEntityId) : null;
    const { data, joiner } = await letterData(tx, c, dto.personId, { signatory: signer ? { name: signer.name, title: signer.title } : null, pay: dto.pay ?? null, fnf: dto.fnf ?? null, request: dto.request ?? null, gross, withdrawalReason: dto.withdrawalReason ?? null, discipline: dto.discipline ?? null, letterType: t.letterType });
    const missing = missingFields(t.fields, data);
    if (missing.length) throw new BadRequestException({ statusCode: 400, code: 'LETTER_FIELDS_MISSING', message: missingMessage(missing, joiner), errors: Object.fromEntries(missing.map((m) => [m, FIELDS[m].label])) });
    return { t, data, signer, legalEntityId: base.legalEntityId };
  }

  /**
   * The employment a new letter is for: the current one; none yet while the person is joining (linked when the employment
   * is made, so a rehire's new job starts afresh); otherwise the last one (letters after leaving).
   */
  private async letterEmployment(tx: Tx, org: string, personId: string) {
    const staff = await tx.employee.findMany({ where: { organizationId: org, personId }, select: { id: true } });
    const jobs = await tx.employment.findMany({ where: { organizationId: org, employeeId: { in: staff.map((e) => e.id) } }, orderBy: { joinedOn: 'desc' }, select: { id: true, exitedOn: true } });
    const today = new Date(`${todayIst()}T00:00:00Z`);
    const current = jobs.find((j) => !j.exitedOn || j.exitedOn >= today);
    if (current) return current.id;
    if (await tx.preboarding.findFirst({ where: { organizationId: org, personId, status: 'invited' }, select: { id: true } })) return null;
    return jobs[0]?.id ?? null;
  }

  /**
   * Nothing else blocks a new letter: none of this type on its way, and for a "one per person" type none issued for the
   * same employment (a correction replaces it; a rehire's new job may have its own).
   */
  private async noOtherLetter(tx: Tx, org: string, personId: string, t: Template, employmentId: string | null, supersedesId?: string | null) {
    if (await tx.letterIssue.findFirst({ where: { organizationId: org, personId, letterType: t.letterType, status: { in: ['pending_approval', 'held', 'rendering', 'awaiting_signature'] } }, select: { id: true } })) throw new ConflictException('A letter of this type for this person is already on its way.');
    const held = t.onePerPerson && !supersedesId && (await tx.letterIssue.findFirst({ where: { organizationId: org, personId, letterType: t.letterType, employmentId, status: 'issued' }, orderBy: { issuedAt: 'desc' }, select: { referenceNo: true } }));
    if (held) throw new ConflictException(`Already issued: ${held.referenceNo}. Use Issue a correction to replace it.`);
  }

  /** The issuer's preview with real data (never numbered); `draftId`: a drafted letter as it would be issued (PPL-15). */
  async previewLetter(ctx: TenantContext, user: ScopeUser, dto: { letterType: string; personId: string; signatoryId?: string | null; templateId?: string } | { draftId: string }) {
    const v = await this.viewer(user);
    const p = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const r = 'draftId' in dto ? await this.draftPrepared(tx, c, v, dto.draftId) : await this.prepare(tx, c, v, dto);
      return { ...r, docx: await this.fileBytes(tx, c.organizationId, r.t.fileId) };
    });
    return { file: await previewMark(await this.toPdf(fillDocx(p.docx, p.data))), name: 'preview.pdf', contentType: 'application/pdf' };
  }

  async issue(ctx: TenantContext, user: ScopeUser, dto: IssueInput) {
    return this.issueAs(ctx, await this.viewer(user), dto);
  }

  /** Issued by the system for an event (exit letters) or a person's own instant certificate: no issuer checks. */
  issueSystem(ctx: TenantContext, dto: IssueInput, hold?: LetterHold) {
    return this.issueAs({ ...ctx, userId: ctx.userId ?? null }, null, dto, hold);
  }

  private async issueAs(ctx: TenantContext, v: Viewer | null, dto: IssueInput, hold?: LetterHold) {
    let notices: Notice[] = [];
    const res = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const { t, data, signer, legalEntityId } = await this.prepare(tx, c, v, dto);
      if (dto.supersedesId) {
        const old = await tx.letterIssue.findFirst({ where: { organizationId: org, id: dto.supersedesId } });
        if (!old || old.status !== 'issued' || old.personId !== dto.personId || old.letterType !== dto.letterType) throw new BadRequestException('Only an issued letter of the same type for the same person can be corrected.');
      }
      const employmentId = await this.letterEmployment(tx, org, dto.personId);
      await this.noOtherLetter(tx, org, dto.personId, t, employmentId, dto.supersedesId);
      const p = await tx.person.findFirstOrThrow({ where: { organizationId: org, id: dto.personId } });
      const title = `${t.name}: ${[p.preferredName || p.givenName, p.familyName].filter(Boolean).join(' ')}`.slice(0, 150);
      const l = await tx.letterIssue.create({
        data: {
          organizationId: org,
          templateId: t.id,
          templateVersion: t.version,
          letterType: t.letterType,
          title,
          personId: dto.personId,
          employmentId,
          legalEntityId,
          subjectType: dto.subjectType ?? null,
          subjectId: dto.subjectId ?? null,
          dataEnc: this.seal(data),
          status: hold ? 'held' : t.requiresApproval ? 'pending_approval' : 'rendering',
          ...(hold ? { holdReason: hold.reason.slice(0, 500), heldBy: hold.by, heldAt: new Date() } : {}),
          supersedesId: dto.supersedesId ?? null,
          signatoryId: signer?.row.id ?? null,
          personSigns: t.personSigns,
          requestedBy: c.userId ?? null,
        },
      });
      // Answer 3327: the template's extra signers, named by HR at issue (a system letter never has them).
      const roles = v && t.cosignerRoles.length && (await settingFor(tx, c, 'letters.cosigners.enabled', { legalEntityId })) === 'on' ? t.cosignerRoles : [];
      if ((dto.cosigners?.length ?? 0) !== roles.length) throw new BadRequestException(roles.length ? `Name the ${roles.join(' and the ')} who sign after ${p.preferredName || p.givenName} accepts.` : 'This letter has no extra signers.');
      for (const [i, role] of roles.entries()) {
        const s = dto.cosigners![i];
        await tx.letterCosigner.create({ data: { organizationId: org, letterIssueId: l.id, step: i + 1, roleLabel: role, name: s.name.trim(), email: s.email.trim().toLowerCase(), mobile: s.mobile?.replace(/\s+/g, '') || null } });
      }
      if (t.requiresApproval && !hold) notices = await this.requestApproval(tx, c, l, t, signer, dto.request);
      await audit(tx, c, hold ? 'letter.held' : 'letter.requested', 'letter_issue', l.id, { letterType: t.letterType, templateVersion: t.version, personId: dto.personId, approval: t.requiresApproval, supersedes: dto.supersedesId ?? null, ...(hold ? { heldBy: hold.by } : {}) });
      return { l, org };
    });
    return this.afterRequest(ctx, res.org, res.l.id, notices);
  }

  /** Approval notices go out, a letter that needs none is made, and the letter as it now stands. */
  private async afterRequest(ctx: TenantContext, org: string, id: string, notices: Notice[]) {
    if (notices.length) await this.approvals.send(ctx, notices);
    const l = await this.tenantPrisma.forTenant({ organizationId: org, isSuperAdmin: false }, (tx) => tx.letterIssue.findFirstOrThrow({ where: { id } }));
    if (l.status === 'rendering') await this.render(org, id);
    return this.letterView(await this.tenantPrisma.forTenant({ organizationId: org, isSuperAdmin: false }, (tx) => tx.letterIssue.findFirstOrThrow({ where: { id } })));
  }

  // ------------------------------------------------------------------------------------------ offers (M10 D4, answer 2524)

  /**
   * M10 D4: a candidate's offer issued as a P05 letter from the chosen Letters 'offer' template. The entity's signatory
   * signs it; every field the template uses must be filled (never a silent blank); then it is numbered, made, stamped and
   * issued like any letter. The offer's own P03 route ('ats.offer') was its approval, so the template's "needs approval"
   * is not asked again. A letter already made for this version (an email that failed) is used again, never numbered
   * twice; an older version's letter is superseded by the new one.
   */
  async issueOffer(org: string, userId: string | null, input: { offerId: string; candidateId: string; candidateName: string; templateId: string; legalEntityId: string; since: Date; data: Record<string, string | boolean> }) {
    const ctx: TenantContext = { organizationId: org, isSuperAdmin: false, userId };
    const id = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`offer-letter:${input.offerId}`}))`;
      const mine = { organizationId: org, subjectType: 'offer', subjectId: input.offerId };
      const last = await tx.letterIssue.findFirst({ where: { ...mine, status: { in: ['rendering', 'issued'] } }, orderBy: { createdAt: 'desc' } });
      if (last && last.createdAt >= input.since && last.templateId === input.templateId) return last.id;
      // A letter of an earlier version that was never made stops here (the hourly retry would make it otherwise).
      await tx.letterIssue.updateMany({ where: { ...mine, status: 'rendering' }, data: { status: 'withdrawn' } });
      const { t, signer, data } = await this.offerPrepared(tx, org, input);
      const issued = await tx.letterIssue.findFirst({ where: { ...mine, status: 'issued' }, orderBy: { issuedAt: 'desc' }, select: { id: true } });
      const l = await tx.letterIssue.create({
        data: {
          organizationId: org,
          templateId: t.id,
          templateVersion: t.version,
          letterType: 'offer',
          title: `${t.name}: ${input.candidateName}`.slice(0, 150),
          candidateId: input.candidateId,
          legalEntityId: input.legalEntityId,
          subjectType: 'offer',
          subjectId: input.offerId,
          dataEnc: this.seal(data),
          status: 'rendering',
          supersedesId: issued?.id ?? null,
          signatoryId: signer?.row.id ?? null,
          personSigns: t.personSigns,
          requestedBy: userId,
        },
      });
      await audit(tx, c, 'letter.requested', 'letter_issue', l.id, { letterType: 'offer', templateVersion: t.version, offerId: input.offerId, approval: false, supersedes: l.supersedesId });
      return l.id;
    });
    const at = { organizationId: org, isSuperAdmin: false };
    if ((await this.tenantPrisma.forTenant(at, (tx) => tx.letterIssue.findFirstOrThrow({ where: { organizationId: org, id } }))).status === 'rendering') await this.render(org, id);
    return this.tenantPrisma.forTenant(at, async (tx) => {
      const l = await tx.letterIssue.findFirstOrThrow({ where: { organizationId: org, id } });
      if (l.status !== 'issued' || !l.fileId) throw new ServiceUnavailableException(l.renderError ? plainRenderError(l.renderError) : 'The offer letter could not be made. Try again in a few minutes.');
      return { id: l.id, referenceNo: l.referenceNo!, sha256: l.sha256!, title: l.title, pdf: await this.fileBytes(tx, org, l.fileId) };
    });
  }

  /** The offer letter's template, signatory and data, checked as for issuing (the same refusals for a preview). */
  private async offerPrepared(tx: Tx, org: string, input: { templateId: string; legalEntityId: string; data: Record<string, string | boolean> }) {
    const t = await this.chosenTemplate(tx, org, 'offer', input.templateId, input.legalEntityId);
    if (t.companyDsc) throw new BadRequestException('This offer letter asks for the company’s digital signature, which offers do not use. Switch it off in Settings › Letter templates.');
    const signer = await this.signatoryFor(tx, org, input.legalEntityId);
    const data = { ...input.data, signatory_name: signer?.name ?? '', signatory_title: signer?.title ?? '' };
    const missing = missingFields(t.fields, data);
    if (missing.length) throw new BadRequestException({ statusCode: 400, code: 'LETTER_FIELDS_MISSING', message: missingMessage(missing, false), errors: Object.fromEntries(missing.map((m) => [m, FIELDS[m].label])) });
    return { t, signer, data };
  }

  /**
   * HR's read-only preview of an offer letter before it is sent: the same fill as issuing, marked as a preview; never
   * numbered, stored or audited as issued (nothing is written).
   */
  async previewOffer(org: string, input: { templateId: string; legalEntityId: string; data: Record<string, string | boolean> }) {
    const p = await this.tenantPrisma.forTenant({ organizationId: org, isSuperAdmin: false }, async (tx) => {
      const r = await this.offerPrepared(tx, org, input);
      return { data: r.data, docx: await this.fileBytes(tx, org, r.t.fileId) };
    });
    return previewMark(await this.toPdf(fillDocx(p.docx, p.data)));
  }

  /** A candidate's offer letter (the issued PDF) by its id: for the offer page and the sealed copy. */
  async offerLetterPdf(org: string, id: string) {
    return this.tenantPrisma.forTenant({ organizationId: org, isSuperAdmin: false }, async (tx) => {
      const l = await tx.letterIssue.findFirst({ where: { organizationId: org, id, subjectType: 'offer', candidateId: { not: null }, fileId: { not: null } } });
      if (!l) throw new NotFoundException('Offer letter not found');
      return { id: l.id, referenceNo: l.referenceNo!, sha256: l.sha256!, title: l.title, pdf: await this.fileBytes(tx, org, l.fileId!) };
    });
  }

  /**
   * The signatory approves; the company admins do when the signatory asked for it, is not active, or none is named.
   * That is the letter's own route, not a fallback, so no "no approver" warning goes out.
   */
  private async requestApproval(tx: Tx, c: CompanyContext, l: Letter, t: Template, signer: Awaited<ReturnType<LettersService['signatoryFor']>>, request?: CertificateRequest) {
    const org = c.organizationId;
    const signs = signer && signer.row.userId !== c.userId && (await tx.user.count({ where: { organizationId: org, id: signer.row.userId, status: 'active' } }));
    const approvers = signs ? [signer.row.userId] : (await tx.user.findMany({ where: { organizationId: org, role: 'org_admin', status: 'active', id: { not: c.userId ?? undefined } }, select: { id: true }, take: 25 })).map((u) => u.id);
    const who = l.title.split(': ').slice(1).join(': ');
    const sub = await this.approvals.submit(tx, c, {
      type: REQUEST_TYPE,
      subjectType: request ? SELF_REQUEST : 'letter_issue',
      subjectId: l.id,
      // What the letter is and who it is for: the approver's inbox and the requester's decision notice both read it.
      title: `${t.name} for ${who}`,
      summary: [
        { label: 'Letter', value: t.name },
        { label: 'For', value: who },
        ...(request ? [{ label: 'Purpose', value: request.purpose }, ...(request.addressedTo ? [{ label: 'Addressed to', value: request.addressedTo }] : [])] : []),
      ],
      subjectPersonId: l.personId,
      requesterUserId: c.userId ?? null,
      raisedByUserId: c.userId ?? null,
      steps: [{ name: request ? 'HR' : 'Signatory', approvers: [{ kind: 'users', userIds: approvers }], mode: 'any' }],
      payload: {},
      payloadFields: [],
      fallbackUserIds: [],
    });
    await tx.letterIssue.update({ where: { id: l.id }, data: { wfRequestId: sub.id } });
    return sub.notices;
  }

  /**
   * PPL-15: a letter made by an event (an offer withdrawn) but kept as a draft: not numbered or sent until HR reviews and
   * issues it from People › Letters. The company's active template of the type is required.
   */
  async draftIn(tx: Tx, c: CompanyContext, personId: string, letterType: string, withdrawalReason: string | null) {
    const org = c.organizationId;
    const { t, data, signer, legalEntityId } = await this.prepare(tx, c, null, { letterType, personId, withdrawalReason });
    const p = await tx.person.findFirstOrThrow({ where: { organizationId: org, id: personId } });
    const l = await tx.letterIssue.create({
      data: {
        organizationId: org,
        templateId: t.id,
        templateVersion: t.version,
        letterType: t.letterType,
        title: `${t.name}: ${[p.preferredName || p.givenName, p.familyName].filter(Boolean).join(' ')}`.slice(0, 150),
        personId,
        employmentId: await this.letterEmployment(tx, org, personId),
        legalEntityId,
        dataEnc: this.seal(data),
        status: 'draft',
        signatoryId: signer?.row.id ?? null,
        personSigns: t.personSigns,
        requestedBy: c.userId ?? null,
      },
    });
    await audit(tx, c, 'letter.drafted', 'letter_issue', l.id, { letterType: t.letterType, templateVersion: t.version, personId });
    return l.id;
  }

  /** A draft filled again with today's data, its own words kept (the withdrawal reason): for the review and the issue. */
  private async draftPrepared(tx: Tx, c: CompanyContext, v: Viewer, id: string) {
    const d = await tx.letterIssue.findFirst({ where: { organizationId: c.organizationId, id, status: 'draft' } });
    if (!d) throw new NotFoundException('There is no draft letter here.');
    const t = await this.templateRow(tx, c.organizationId, d.templateId);
    const kept = this.open(d.dataEnc);
    return { d, ...(await this.prepare(tx, c, v, { letterType: d.letterType, personId: pid(d), template: t, withdrawalReason: String(kept.withdrawal_reason ?? '') || null })) };
  }

  /** HR issues a drafted letter after reviewing it: then as any letter. */
  async issueDraft(ctx: TenantContext, user: ScopeUser, id: string) {
    const v = await this.viewer(user);
    let notices: Notice[] = [];
    const org = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const { d, t, data, signer } = await this.draftPrepared(tx, c, v, id);
      await this.noOtherLetter(tx, c.organizationId, pid(d), t, d.employmentId);
      const l = await tx.letterIssue.update({ where: { id }, data: { dataEnc: this.seal(data), signatoryId: signer?.row.id ?? null, status: t.requiresApproval ? 'pending_approval' : 'rendering' } });
      if (t.requiresApproval) notices = await this.requestApproval(tx, c, l, t, signer);
      await audit(tx, c, 'letter.requested', 'letter_issue', id, { letterType: t.letterType, templateVersion: t.version, personId: d.personId, approval: t.requiresApproval, fromDraft: true });
      return c.organizationId;
    });
    return this.afterRequest(ctx, org, id, notices);
  }

  /** PPL-15: HR discards a draft it will not send, with the reason; the row is kept for the audit, never deleted. */
  async discardDraft(ctx: TenantContext, user: ScopeUser, id: string, reason: string) {
    const v = await this.viewer(user);
    this.requireKey(v, 'letter.issue');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const d = await tx.letterIssue.findFirst({ where: { organizationId: c.organizationId, id, status: 'draft' } });
      if (!d) throw new NotFoundException('There is no draft letter here.');
      await this.mayIssue(tx, c, v, pid(d), await this.templateRow(tx, c.organizationId, d.templateId));
      const n = await tx.letterIssue.updateMany({ where: { organizationId: c.organizationId, id, status: 'draft' }, data: { status: 'discarded', discardReason: reason.trim().slice(0, 500) } });
      if (!n.count) throw new ConflictException('This draft changed meanwhile. Reload the letters.');
      await audit(tx, c, 'letter.discarded', 'letter_issue', id, { letterType: d.letterType, personId: d.personId, reason: reason.trim().slice(0, 500) });
      return this.letterView(await tx.letterIssue.findFirstOrThrow({ where: { organizationId: c.organizationId, id } }));
    });
  }

  /** Answer 3325: the company switched this letter change on (Settings › Signatories & e-sign), else a plain refusal. */
  private async letterSwitch(tx: Tx, c: CompanyContext, key: 'letters.recall.enabled' | 'letters.extend.enabled' | 'letters.paper_copy.enabled', legalEntityId: string, what: string) {
    if ((await settingFor(tx, c, key, { legalEntityId })) !== 'on') throw new ForbiddenException(`${what} is switched off for your company. An admin can turn it on in Settings › Signatories & e-sign.`);
  }

  /**
   * Answer 3325 (1): HR recalls an issued letter nobody has accepted yet, with a reason (company setting, audited). The
   * person sees it as recalled and can no longer accept it (their open code is dropped). Once anyone has signed: 409.
   */
  async recall(ctx: TenantContext, user: ScopeUser, id: string, reason: string) {
    const v = await this.viewer(user);
    this.requireKey(v, 'letter.issue');
    const r = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const l = await tx.letterIssue.findFirst({ where: { organizationId: c.organizationId, id, candidateId: null } });
      if (!l) throw new NotFoundException('No such letter.');
      await this.mayIssue(tx, c, v, pid(l), await this.templateRow(tx, c.organizationId, l.templateId));
      await this.letterSwitch(tx, c, 'letters.recall.enabled', l.legalEntityId, 'Recalling letters');
      // Answer 3327: recall applies to every step, so until the letter is final: before the person accepts, or after it
      // while an extra signer still has to sign. The database guard (202617z0001131) holds the same line.
      if (l.status !== 'issued' || !l.personSigns) throw new ConflictException('Only an issued letter still waiting for a signature can be recalled.');
      const signers = await tx.letterCosigner.findMany({ where: { organizationId: c.organizationId, letterIssueId: id }, orderBy: { step: 'asc' } });
      if (l.completedAt || (l.acceptedAt && !signers.some((s) => s.status === 'waiting' || s.status === 'open'))) throw new ConflictException('Nobody is still to sign this letter (it is final, or a signer declined), so it cannot be recalled. Issue a correction instead.');
      const why = reason.trim().slice(0, 500);
      const n = await tx.letterIssue.updateMany({ where: { organizationId: c.organizationId, id, status: 'issued', completedAt: null, acceptedAt: l.acceptedAt }, data: { status: 'recalled', recallReason: why, recalledBy: v.userId ?? null, recalledAt: new Date() } });
      if (!n.count) throw new ConflictException('This letter was signed or changed meanwhile. Reload the letters.');
      await tx.signatureRequest.updateMany({ where: { organizationId: c.organizationId, letterIssueId: id, status: 'open' }, data: { status: 'cancelled' } });
      // Every waiting signer's link stops working: the step is cancelled and its link's hash dropped.
      await tx.letterCosigner.updateMany({ where: { organizationId: c.organizationId, letterIssueId: id, status: { in: ['waiting', 'open'] } }, data: { status: 'cancelled', tokenHash: null } });
      await audit(tx, c, 'letter.recalled', 'letter_issue', id, { referenceNo: l.referenceNo, personId: l.personId, reason: why, afterAcceptance: Boolean(l.acceptedAt) });
      const emp = await tx.employee.findFirst({ where: { organizationId: c.organizationId, personId: l.personId!, userId: { not: null } }, select: { userId: true } });
      const company = await tx.organization.findUnique({ where: { id: c.organizationId }, select: { name: true } });
      return {
        org: c.organizationId,
        personId: l.personId!,
        what: l.title.split(':')[0],
        ref: l.referenceNo,
        why,
        company: company?.name ?? 'Your company',
        userId: emp?.userId ?? null,
        signed: signers.filter((s) => s.status === 'signed').map((s) => ({ to: s.email, name: s.name })),
        view: this.letterView(await tx.letterIssue.findFirstOrThrow({ where: { organizationId: c.organizationId, id } }), { cosigners: await tx.letterCosigner.findMany({ where: { organizationId: c.organizationId, letterIssueId: id }, orderBy: { step: 'asc' } }) }),
      };
    });
    await this.otp.discard(this.otpKey(r.org, id, r.personId));
    // The person, and every extra signer who already signed, are told it was recalled.
    const text = `${r.company} recalled the ${r.what.toLowerCase()} (${r.ref}): ${r.why}`;
    if (r.userId) await this.notifications.notifySystem({ organizationId: r.org, isSuperAdmin: false }, [r.userId], 'letter.recalled', { entityType: 'letter_issue', entityId: id, contextText: text, linkPath: '/yx/me/documents' }, { subject: 'A letter was recalled', html: `<p>${text.replace(/[<>&]/g, '')}.</p>` }).catch(() => undefined);
    for (const s of r.signed) await this.cosign.sendRecalled(r.org, s, text);
    return r.view;
  }

  /**
   * Answer 3325 (2): HR moves the accept-by date of a letter still waiting for acceptance to a later day (company
   * setting, audited). Reminders go on to the new date, and HR is told again if that one passes too.
   */
  async extend(ctx: TenantContext, user: ScopeUser, id: string, acceptBy: string) {
    const v = await this.viewer(user);
    this.requireKey(v, 'letter.issue');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const l = await tx.letterIssue.findFirst({ where: { organizationId: c.organizationId, id, candidateId: null } });
      if (!l) throw new NotFoundException('No such letter.');
      await this.mayIssue(tx, c, v, pid(l), await this.templateRow(tx, c.organizationId, l.templateId));
      await this.letterSwitch(tx, c, 'letters.extend.enabled', l.legalEntityId, 'Extending the accept-by date');
      const waits = l.status === 'issued' && l.personSigns && (l.acceptedAt ? !l.completedAt && (await tx.letterCosigner.count({ where: { organizationId: c.organizationId, letterIssueId: id, status: 'open' } })) > 0 : Boolean(await tx.signatureRequest.findFirst({ where: { organizationId: c.organizationId, letterIssueId: id, status: 'open' }, select: { id: true } })));
      if (!waits) throw new ConflictException('Only a letter still waiting for acceptance gets a new accept-by date.');
      // Answer 3327: after acceptance the date is the waiting extra signer's own.
      const step = l.acceptedAt ? await tx.letterCosigner.findFirst({ where: { organizationId: c.organizationId, letterIssueId: id, status: 'open' } }) : null;
      const today = todayIst();
      const was = (step ? step.acceptBy : l.acceptBy)?.toISOString().slice(0, 10) ?? null;
      if (Number.isNaN(Date.parse(`${acceptBy}T00:00:00Z`)) || new Date(`${acceptBy}T00:00:00Z`).toISOString().slice(0, 10) !== acceptBy) throw new BadRequestException('Choose a real date.');
      if (acceptBy <= today || (was && acceptBy <= was)) throw new BadRequestException(`Choose a day after ${was && was > today ? was : today}.`);
      if (acceptBy > addDays(today, 365)) throw new BadRequestException('Choose a day within a year.');
      if (step) await tx.letterCosigner.update({ where: { id: step.id }, data: { acceptBy: new Date(`${acceptBy}T00:00:00Z`), overdueToldAt: null } });
      else await tx.letterIssue.update({ where: { id }, data: { acceptBy: new Date(`${acceptBy}T00:00:00Z`), overdueToldAt: null } });
      await audit(tx, c, 'letter.accept_by_extended', 'letter_issue', id, { referenceNo: l.referenceNo, from: was, to: acceptBy, ...(step ? { step: step.step } : {}) });
      return this.letterView(await tx.letterIssue.findFirstOrThrow({ where: { organizationId: c.organizationId, id } }), { cosigners: await tx.letterCosigner.findMany({ where: { organizationId: c.organizationId, letterIssueId: id }, orderBy: { step: 'asc' } }) });
    });
  }

  /**
   * Answer 3325 (3): HR keeps a scanned paper-signed copy of an issued letter (company setting, audited). It is
   * virus-scanned and opened only once clean. Uploaded while the letter waits for acceptance, it closes the acceptance
   * as "signed on paper" (the person can no longer accept it in the app). Kept once; a letter accepted in the app: 409.
   */
  async paperCopy(ctx: TenantContext, user: ScopeUser, id: string, upload: { originalname: string; buffer: Buffer } | undefined) {
    const v = await this.viewer(user);
    this.requireKey(v, 'letter.issue');
    if (!upload?.buffer?.length) throw new BadRequestException('Add the scanned copy (PDF, JPG or PNG).');
    const out = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const l = await tx.letterIssue.findFirst({ where: { organizationId: c.organizationId, id, candidateId: null } });
      if (!l) throw new NotFoundException('No such letter.');
      await this.mayIssue(tx, c, v, pid(l), await this.templateRow(tx, c.organizationId, l.templateId));
      await this.letterSwitch(tx, c, 'letters.paper_copy.enabled', l.legalEntityId, 'Keeping paper-signed copies');
      if (l.status !== 'issued') throw new ConflictException('Only an issued letter gets a paper-signed copy.');
      if (l.paperFileId) throw new ConflictException('This letter already has its paper-signed copy.');
      if (l.acceptedAt) throw new ConflictException('This letter was already accepted in YukthiX, so it needs no paper copy.');
      const file = await this.files.storeIn(tx, c, { area: 'letters-paper', name: upload.originalname, data: upload.buffer, allowedMime: ['application/pdf', 'image/jpeg', 'image/png'], maxMb: 20, via: 'staff' });
      const at = new Date();
      const n = await tx.letterIssue.updateMany({ where: { organizationId: c.organizationId, id, status: 'issued', acceptedAt: null, paperFileId: null }, data: { paperFileId: file.id, paperBy: v.userId ?? null, paperAt: at, ...(l.personSigns ? { acceptedAt: at } : {}) } });
      if (!n.count) throw new ConflictException('This letter was accepted or changed meanwhile. Reload the letters.');
      // The waiting acceptance closes as signed on paper; the code the person may hold no longer works.
      const closed = await tx.signatureRequest.updateMany({ where: { organizationId: c.organizationId, letterIssueId: id, status: 'open' }, data: { status: 'signed', signedAt: at, evidence: { at: at.toISOString(), channel: 'paper', fileId: file.id, by: v.userId ?? null } } });
      // Signed on paper: the extra signers signed that paper too, so no links go out (answer 3327).
      await tx.letterCosigner.updateMany({ where: { organizationId: c.organizationId, letterIssueId: id, status: 'waiting' }, data: { status: 'cancelled' } });
      await audit(tx, c, 'letter.paper_copy', 'letter_issue', id, { referenceNo: l.referenceNo, fileId: file.id, closedAcceptance: closed.count > 0 });
      return { org: c.organizationId, fileId: file.id, personId: l.personId, view: this.letterView(await tx.letterIssue.findFirstOrThrow({ where: { organizationId: c.organizationId, id } })) };
    });
    if (out.personId) await this.otp.discard(this.otpKey(out.org, id, out.personId));
    await this.files.scan(out.org, out.fileId);
    return out.view;
  }

  /** A letter that could not be made is made again: the same reference (numbers stay gap-free). */
  async retryRender(ctx: TenantContext, user: ScopeUser, id: string) {
    const v = await this.viewer(user);
    this.requireKey(v, 'letter.issue');
    const org = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const l = await tx.letterIssue.findFirst({ where: { organizationId: c.organizationId, id } });
      if (!l) throw new NotFoundException('No such letter.');
      await this.mayIssue(tx, c, v, pid(l), await this.templateRow(tx, c.organizationId, l.templateId));
      if (l.status !== 'rendering') throw new ConflictException('This letter is not waiting to be made.');
      await audit(tx, c, 'letter.render_retried', 'letter_issue', id, { referenceNo: l.referenceNo });
      return c.organizationId;
    });
    await this.render(org, id);
    return this.letterView(await this.tenantPrisma.forTenant({ organizationId: org, isSuperAdmin: false }, (tx) => tx.letterIssue.findFirstOrThrow({ where: { organizationId: org, id } })));
  }

  /**
   * PPL-28: HR releases a held letter (letter.issue in scope, never their own). An exit's letter also needs the exit key;
   * the exit's hold ends with its last held letter. Then it goes on as any letter: to approval when the template asks
   * for it, else it is made and issued.
   */
  async release(ctx: TenantContext, user: ScopeUser, id: string) {
    const v = await this.viewer(user);
    this.requireKey(v, 'letter.issue');
    const { org, notices } = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const l = await tx.letterIssue.findFirst({ where: { organizationId: c.organizationId, id } });
      if (!l) throw new NotFoundException('No such letter.');
      await this.mayIssue(tx, c, v, pid(l), await this.templateRow(tx, c.organizationId, l.templateId));
      if (l.subjectType === 'exit_case' && !(await reachesPerson(tx, c, v, 'lifecycle.exit.manage', pid(l), await ownOf(tx, c, v)))) throw new ForbiddenException('This letter is held on an exit. Releasing it needs the exit key (lifecycle.exit.manage).');
      return { org: c.organizationId, notices: await this.releaseIn(tx, c, l) };
    });
    return this.afterRequest(ctx, org, id, notices);
  }

  /** The exit released its letters (LIFE-4.03): its held letters go on, by the system. */
  async releaseSystem(org: string, id: string) {
    const ctx: TenantContext = { organizationId: org, isSuperAdmin: false, userId: null };
    const notices = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const l = await tx.letterIssue.findFirst({ where: { organizationId: org, id, status: 'held' } });
      return l ? this.releaseIn(tx, c, l) : [];
    });
    return this.afterRequest(ctx, org, id, notices);
  }

  private async releaseIn(tx: Tx, c: CompanyContext, l: Letter): Promise<Notice[]> {
    const t = await this.templateRow(tx, c.organizationId, l.templateId);
    const n = await tx.letterIssue.updateMany({ where: { organizationId: c.organizationId, id: l.id, status: 'held' }, data: { status: t.requiresApproval ? 'pending_approval' : 'rendering' } });
    if (!n.count) throw new ConflictException('This letter is not held any more. Reload the letters.');
    // The signatory chosen when it was held may have left meanwhile: then the company admins approve (requestApproval).
    const signer = t.requiresApproval ? await this.signatoryFor(tx, c.organizationId, l.legalEntityId, l.signatoryId).catch(() => null) : null;
    const notices = t.requiresApproval ? await this.requestApproval(tx, c, l, t, signer) : [];
    await audit(tx, c, 'letter.released', 'letter_issue', l.id, { letterType: l.letterType, personId: l.personId, heldBy: l.heldBy, heldAt: l.heldAt?.toISOString() ?? null, approval: t.requiresApproval });
    if (l.subjectType === 'exit_case' && l.subjectId && !(await tx.letterIssue.count({ where: { organizationId: c.organizationId, subjectType: 'exit_case', subjectId: l.subjectId, status: 'held' } }))) {
      const k = await tx.exitCase.updateMany({ where: { organizationId: c.organizationId, id: l.subjectId, lettersHeld: true }, data: { lettersHeld: false, version: { increment: 1 } } });
      if (k.count) await audit(tx, c, 'exit.letters_released', 'exit_case', l.subjectId, { by: 'letter_release', letterId: l.id });
      // The exit's "letters held" steps are done: their letters exist and go on from here.
      await tx.exitDeprovisioning.updateMany({ where: { organizationId: c.organizationId, exitCaseId: l.subjectId, handler: { startsWith: 'letters.' }, status: 'held' }, data: { status: 'done', doneAt: new Date(), lastError: null } });
    }
    return notices;
  }

  /** Number → fill → PDF → stamp → (DSC) → issued. Safe to run twice; failures stay "rendering" for the retry. */
  async render(org: string, id: string): Promise<boolean> {
    const ctx = { organizationId: org, isSuperAdmin: false } as CompanyContext;
    // 1. The reference number and verify code, taken once (gap-free: a number is never reused).
    const l = await this.tenantPrisma.forTenant(ctx, async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`letter-render:${id}`}))`;
      const row = await tx.letterIssue.findFirst({ where: { organizationId: org, id } });
      if (!row || row.status !== 'rendering') return null;
      if (row.referenceNo) return row;
      const year = Number(todayIst().slice(0, 4));
      const [{ next }] = await tx.$queryRaw<{ next: number }[]>`
        INSERT INTO letter_counters (organization_id, legal_entity_id, letter_type, year, next) VALUES (${org}::uuid, ${row.legalEntityId}::uuid, ${row.letterType}, ${year}, 2)
        ON CONFLICT (organization_id, legal_entity_id, letter_type, year) DO UPDATE SET next = letter_counters.next + 1
        RETURNING next - 1 AS next`;
      const entity = await tx.legalEntity.findFirstOrThrow({ where: { organizationId: org, id: row.legalEntityId }, select: { shortName: true } });
      return tx.letterIssue.update({ where: { id }, data: { referenceNo: referenceNo(entity.shortName.toUpperCase(), typeCode(row.letterType), year, Number(next)), verifyCode: verifyCode() } });
    });
    if (!l) return false;
    try {
      const { docx, signatory } = await this.tenantPrisma.forTenant(ctx, async (tx) => {
        const t = await tx.letterTemplate.findFirstOrThrow({ where: { organizationId: org, id: l.templateId } });
        const s = l.signatoryId ? await tx.signatory.findFirst({ where: { organizationId: org, id: l.signatoryId } }) : null;
        const image = s?.signatureFileId ? await this.fileBytes(tx, org, s.signatureFileId).catch(() => null) : null;
        return { docx: await this.fileBytes(tx, org, t.fileId), signatory: s ? { image } : null };
      });
      const data = this.open(l.dataEnc);
      const filled = fillDocx(docx, { ...data, reference_no: l.referenceNo! });
      let pdf = await stampPdf(await this.toPdf(filled), { referenceNo: l.referenceNo!, verifyCode: l.verifyCode!, verifyUrl: verifyLink(l.verifyCode!), signatory: signatory ? { name: String(data.signatory_name ?? ''), title: String(data.signatory_title ?? ''), image: signatory.image } : null });
      const template = await this.tenantPrisma.forTenant(ctx, (tx) => tx.letterTemplate.findFirstOrThrow({ where: { organizationId: org, id: l.templateId }, select: { companyDsc: true } }));
      let signatureRef: string | null = null;
      let awaiting = false;
      if (template.companyDsc) {
        const signed = await this.signer.sign(pdf, { organizationId: org, legalEntityId: l.legalEntityId, referenceNo: l.referenceNo! });
        if (signed) {
          pdf = signed.pdf;
          signatureRef = signed.ref;
        } else awaiting = true;
      }
      // 2. Stored and issued (or waiting for the company's token signature), with the letter task closed.
      await this.tenantPrisma.forTenant(ctx, async (tx) => {
        const file = await this.files.storeIn(tx, ctx, { area: 'letters', name: `${l.referenceNo!.replace(/[^A-Za-z0-9]+/g, '-')}.pdf`, data: pdf, allowedMime: ['application/pdf'], maxMb: 20, via: 'system' });
        await tx.file.update({ where: { id: file.id }, data: { scanStatus: 'clean', scanDetail: 'generated by YukthiX', scannedAt: new Date() } });
        if (awaiting) {
          await tx.letterIssue.update({ where: { id }, data: { status: 'awaiting_signature', fileId: file.id, unsignedSha256: sha256(pdf), unsignedBytes: pdf.length, renderError: null } });
          await audit(tx, ctx, 'letter.awaiting_signature', 'letter_issue', id, { referenceNo: l.referenceNo });
          return;
        }
        await this.issuedIn(tx, ctx, l, file.id, sha256(pdf), signatureRef);
      });
      if (!awaiting) await this.afterIssue(ctx, id);
      return true;
    } catch (e) {
      this.logger.warn(`Letter ${id} not rendered yet: ${(e as Error).message}`);
      await this.tenantPrisma.forTenant(ctx, (tx) => tx.letterIssue.updateMany({ where: { organizationId: org, id, status: 'rendering' }, data: { renderError: (e as Error).message.slice(0, 300) } }));
      return false;
    }
  }

  private async issuedIn(tx: Tx, c: CompanyContext, l: Letter, fileId: string, hash: string, signatureRef: string | null) {
    const org = c.organizationId;
    // Answer 3318 (1): with the company's reminders on, a letter waiting for acceptance gets its accept-by date.
    const acceptBy = l.personSigns && l.personId ? await this.acceptByFor(tx, c, l.legalEntityId) : null;
    const n = await tx.letterIssue.updateMany({ where: { organizationId: org, id: l.id, status: { in: ['rendering', 'awaiting_signature'] } }, data: { status: 'issued', fileId, sha256: hash, signatureRef, issuedBy: l.requestedBy, issuedAt: new Date(), renderError: null, acceptBy } });
    if (!n.count) throw new ConflictException('This letter was issued meanwhile.');
    if (l.supersedesId) await tx.letterIssue.update({ where: { id: l.supersedesId }, data: { status: 'superseded', supersededById: l.id } });
    // A candidate's offer letter is accepted on the offer's own page (OffersService), not by a signature request.
    if (l.personSigns && l.personId) await tx.signatureRequest.create({ data: { organizationId: org, letterIssueId: l.id, personId: l.personId, status: 'open' } });
    await audit(tx, c, 'letter.issued', 'letter_issue', l.id, { referenceNo: l.referenceNo, sha256: hash, letterType: l.letterType, supersedes: l.supersedesId, dsc: Boolean(signatureRef) });
    // The checklist's letter task closes from the issued letter (YX-LC-26), and other modules hear of it.
    await tx.eventOutbox.create({ data: { organizationId: org, eventType: 'document.issued', payload: { letterIssueId: l.id, personId: l.personId, letterType: l.letterType, referenceNo: l.referenceNo } } });
  }

  private async acceptByFor(tx: Tx, c: CompanyContext, legalEntityId: string): Promise<Date | null> {
    if ((await settingFor(tx, c, 'letters.accept.reminders', { legalEntityId })) !== 'on') return null;
    return new Date(`${addDays(todayIst(), Number(await settingFor(tx, c, 'letters.accept.within_days', { legalEntityId })))}T00:00:00Z`);
  }

  /**
   * Answer 3318 (1), daily: a letter still waiting for acceptance reminds whoever must accept it every N days until its
   * accept-by date; the day after that date HR (who asked for it, else who issued it) is told once that it is overdue.
   * Acceptance is never blocked by the date. A company that switches reminders off stops both at once.
   */
  async acceptSweep(today = todayIst()): Promise<{ reminded: number; overdue: number }> {
    const waiting = { status: 'issued', personSigns: true, acceptedAt: null, acceptBy: { not: null } } as const;
    const orgs = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) => tx.letterIssue.findMany({ where: waiting, distinct: ['organizationId'], select: { organizationId: true } }));
    let reminded = 0;
    let overdue = 0;
    for (const { organizationId: org } of orgs) {
      const ctx = { organizationId: org, isSuperAdmin: false } as CompanyContext;
      const sends = await this.tenantPrisma.forTenant(ctx, async (tx) => {
        const out: { to: string[]; type: 'letter.accept_reminder' | 'letter.overdue'; id: string; text: string; link: string }[] = [];
        for (const l of await tx.letterIssue.findMany({ where: { organizationId: org, ...waiting }, take: 500 })) {
          if ((await settingFor(tx, ctx, 'letters.accept.reminders', { legalEntityId: l.legalEntityId })) !== 'on') continue;
          if (!(await tx.signatureRequest.findFirst({ where: { organizationId: org, letterIssueId: l.id, status: 'open' }, select: { id: true } }))) continue;
          const by = l.acceptBy!.toISOString().slice(0, 10);
          const what = l.title.split(':')[0];
          if (today > by) {
            if (l.overdueToldAt) continue;
            await tx.letterIssue.update({ where: { id: l.id }, data: { overdueToldAt: new Date() } });
            await audit(tx, ctx, 'letter.overdue', 'letter_issue', l.id, { acceptBy: by });
            const hr = l.requestedBy ?? l.issuedBy;
            if (hr) out.push({ to: [hr], type: 'letter.overdue', id: l.id, text: `${what} (${l.referenceNo}) was not accepted by ${by}`, link: '/yx/people/letters' });
            continue;
          }
          const every = Number(await settingFor(tx, ctx, 'letters.accept.remind_every_days', { legalEntityId: l.legalEntityId }));
          if (addDays(todayIst(l.remindedAt ?? l.issuedAt!), every) > today) continue;
          const emp = await tx.employee.findFirst({ where: { organizationId: org, personId: l.personId!, userId: { not: null } }, select: { userId: true } });
          // The start of the sweep's day in India: the next reminder counts whole days from it.
          await tx.letterIssue.update({ where: { id: l.id }, data: { remindedAt: new Date(`${today}T00:00:00+05:30`) } });
          await audit(tx, ctx, 'letter.reminded', 'letter_issue', l.id, { acceptBy: by });
          if (emp?.userId) out.push({ to: [emp.userId], type: 'letter.accept_reminder', id: l.id, text: `Please read and accept your ${what.toLowerCase()} by ${by}`, link: '/yx/me/documents' });
        }
        return out;
      });
      for (const m of sends) {
        if (m.type === 'letter.overdue') overdue++;
        else reminded++;
        await this.notifications.notifySystem(ctx, m.to, m.type, { entityType: 'letter_issue', entityId: m.id, contextText: m.text, linkPath: m.link }, { subject: m.type === 'letter.overdue' ? 'A letter was not accepted in time' : 'A letter is waiting for your acceptance', html: `<p>${m.text.replace(/[<>&]/g, '')}.</p>` }).catch(() => undefined);
      }
    }
    const cosign = await this.cosignSweep(today);
    return { reminded: reminded + cosign.reminded, overdue: overdue + cosign.overdue };
  }

  /**
   * Answer 3327: the accept-by date, reminders and the overdue notice apply to every extra signer's step too. A reminder
   * sends a fresh link (only the link's hash is kept, so the earlier link stops working).
   */
  private async cosignSweep(today: string): Promise<{ reminded: number; overdue: number }> {
    const waiting = { status: 'issued', personSigns: true, acceptedAt: { not: null }, completedAt: null } as const;
    const orgs = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) => tx.letterCosigner.findMany({ where: { status: 'open' }, distinct: ['organizationId'], select: { organizationId: true } }));
    let reminded = 0;
    let overdue = 0;
    for (const { organizationId: org } of orgs) {
      const ctx = { organizationId: org, isSuperAdmin: false } as CompanyContext;
      const out = await this.tenantPrisma.forTenant(ctx, async (tx) => {
        const links: CosignLink[] = [];
        const told: { to: string; id: string; text: string }[] = [];
        // Each step has its own accept-by date (set when its link first goes out) and its own overdue notice.
        for (const s of await tx.letterCosigner.findMany({ where: { organizationId: org, status: 'open', acceptBy: { not: null } }, take: 500 })) {
          const l = await tx.letterIssue.findFirst({ where: { organizationId: org, id: s.letterIssueId, ...waiting } });
          if (!l || (await settingFor(tx, ctx, 'letters.accept.reminders', { legalEntityId: l.legalEntityId })) !== 'on') continue;
          const by = s.acceptBy!.toISOString().slice(0, 10);
          if (today > by) {
            if (s.overdueToldAt) continue;
            await tx.letterCosigner.update({ where: { id: s.id }, data: { overdueToldAt: new Date() } });
            await audit(tx, ctx, 'letter.overdue', 'letter_issue', l.id, { acceptBy: by, step: s.step });
            const hr = l.requestedBy ?? l.issuedBy;
            if (hr) told.push({ to: hr, id: l.id, text: `${l.title.split(':')[0]} (${l.referenceNo}) was not signed by the ${s.roleLabel} by ${by}` });
            continue;
          }
          const every = Number(await settingFor(tx, ctx, 'letters.accept.remind_every_days', { legalEntityId: l.legalEntityId }));
          if (addDays(todayIst(s.remindedAt ?? s.createdAt), every) > today) continue; // remindedAt: when the last link went out
          const link = await this.cosign.openStep(tx, org, l.id, s.step, true);
          await tx.letterCosigner.update({ where: { id: s.id }, data: { remindedAt: new Date(`${today}T00:00:00+05:30`) } });
          await audit(tx, ctx, 'letter.reminded', 'letter_issue', l.id, { acceptBy: by, step: s.step });
          if (link) links.push(link);
        }
        return { links, told };
      });
      for (const link of out.links) await this.cosign.sendLink(link);
      for (const m of out.told) await this.notifications.notifySystem(ctx, [m.to], 'letter.overdue', { entityType: 'letter_issue', entityId: m.id, contextText: m.text, linkPath: '/yx/people/letters' }, { subject: 'A letter was not signed in time', html: `<p>${m.text.replace(/[<>&]/g, '')}.</p>` }).catch(() => undefined);
      reminded += out.links.length;
      overdue += out.told.length;
    }
    return { reminded, overdue };
  }

  private async afterIssue(ctx: CompanyContext, id: string) {
    type Family = { caseId: string; contact: string | null; payee: { name: string; email: string | null } | null; org: { name: string; slug: string }; title: string };
    // Set inside the transaction below (a death in service); `as` keeps TypeScript from narrowing it to null.
    let family = null as Family | null;
    const users = await this.tenantPrisma.forTenant(ctx, async (tx) => {
      const l = await tx.letterIssue.findFirstOrThrow({ where: { organizationId: ctx.organizationId, id } });
      if (!l.personId) return []; // a candidate's offer letter goes out with the offer email
      // Answer 3307: a death in service: the notice goes to the family's contact (HR) and to the first payee (nominee or
      // legal heir) with an email, who reads it in the alumni portal; never to the deceased's own login.
      const death = await tx.exitCase.findFirst({ where: { organizationId: ctx.organizationId, personId: l.personId, exitType: 'death', status: { not: 'withdrawn' } }, orderBy: { createdAt: 'desc' }, select: { id: true, familyContactUserId: true } });
      if (death) {
        family = {
          caseId: death.id,
          contact: death.familyContactUserId,
          payee: await tx.exitPayee.findFirst({ where: { organizationId: ctx.organizationId, exitCaseId: death.id, removedAt: null, email: { not: null } }, orderBy: [{ sharePercent: 'desc' }, { createdAt: 'asc' }], select: { name: true, email: true } }),
          org: await tx.organization.findUniqueOrThrow({ where: { id: ctx.organizationId! }, select: { name: true, slug: true } }),
          title: l.title.split(':')[0],
        };
        return [];
      }
      const emp = await tx.employee.findFirst({ where: { organizationId: ctx.organizationId, personId: l.personId, userId: { not: null } }, select: { userId: true } });
      const u = emp?.userId ? await tx.user.findFirst({ where: { organizationId: ctx.organizationId, id: emp.userId }, select: { id: true, email: true } }) : null;
      const company = (await tx.organization.findUnique({ where: { id: ctx.organizationId! }, select: { name: true } }))?.name ?? null;
      return u ? [{ id: u.id, email: u.email, company, title: l.title.split(':')[0] }] : [];
    });
    // The person's notice, in the YukthiX account-email layout (noticeEmail): the letter's name and where to read it.
    for (const u of users) {
      const mail = await noticeEmail({ to: u.email, company: u.company, subject: `Your ${u.title.toLowerCase()} is ready`, heading: `Your ${u.title.toLowerCase()} is ready`, blocks: [text('Open YukthiX to read and download it. It is also kept in My documents and letters.'), button('Open my documents and letters', appUrl('/yx/me/documents'))] });
      await this.notifications.notifySystem(ctx, [u.id], 'letter.ready', { entityType: 'letter_issue', entityId: id, contextText: `Your ${u.title.toLowerCase()} is ready in YukthiX`, linkPath: '/yx/me/documents' }, { subject: mail.subject, html: mail.html }).catch(() => undefined);
    }
    const f = family as Family | null;
    if (!f) return;
    const what = f.title.toLowerCase();
    if (f.contact) {
      const mail = (to: string) => noticeEmail({ to, company: f.org.name, subject: `The family's ${what} is ready`, heading: `The family's ${what} is ready`, blocks: [text('Open the exit in YukthiX to send it to the family.'), button('Open the exit', appUrl(`/yx/people/exits/${f.caseId}`))] });
      await this.notifications.notifySystem(ctx, [f.contact], 'letter.ready', { entityType: 'exit_case', entityId: f.caseId, contextText: `The family's ${what} is ready in YukthiX`, linkPath: `/yx/people/exits/${f.caseId}` }, mail).catch(() => undefined);
    }
    if (f.payee?.email) {
      const mail = await noticeEmail({ to: f.payee.email, company: f.org.name, subject: `${f.org.name}: a letter for you`, heading: `Dear ${f.payee.name}, a letter is ready for you`, blocks: [text(`${f.org.name} has issued the ${what}. Sign in with this email address to read and download it.`), button('Open your documents', appUrl(`/yx/alumni/${encodeURIComponent(f.org.slug)}`))] });
      await this.email.send({ to: f.payee.email, organizationId: ctx.organizationId!, subject: mail.subject, html: mail.html }).catch(() => undefined);
    }
  }

  /** The company's token-signed PDF (payroll's check: valid signature, CCA chain, not revoked, exactly our bytes). */
  async attachSignature(ctx: TenantContext, user: ScopeUser, id: string, file: Buffer | undefined) {
    const v = await this.viewer(user);
    this.requireKey(v, 'letter.issue');
    if (!file?.length) throw new BadRequestException('Attach the signed PDF.');
    const l = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const row = await tx.letterIssue.findFirst({ where: { organizationId: c.organizationId, id } });
      if (!row || row.status !== 'awaiting_signature' || !row.unsignedSha256 || !row.unsignedBytes) throw new ConflictException('This letter is not waiting for a signature.');
      return row;
    });
    let signer;
    try {
      signer = await verifySignedPdf(file, { sha256: l.unsignedSha256!, bytes: l.unsignedBytes! }, await this.roots.get(), this.revocation);
    } catch (e) {
      if (!(e instanceof SignatureRefused)) throw e;
      await inCompany(this.tenantPrisma, ctx, (tx, c) => audit(tx, c, 'letter.signature_refused', 'letter_issue', l.id, { reason: e.message, uploadSha256: sha256(file) }));
      throw new BadRequestException({ statusCode: 400, code: 'SIGNATURE_REFUSED', message: e.message });
    }
    await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const stored = await this.files.storeIn(tx, c, { area: 'letters', name: `${l.referenceNo!.replace(/[^A-Za-z0-9]+/g, '-')}-signed.pdf`, data: file, allowedMime: ['application/pdf'], maxMb: 20, via: 'staff' });
      await tx.file.update({ where: { id: stored.id }, data: { scanStatus: 'clean', scanDetail: 'signature verified', scannedAt: new Date() } });
      await this.issuedIn(tx, c, l, stored.id, sha256(file), `${signer.issuer} #${signer.serial}`.slice(0, 200));
    });
    await this.afterIssue(ctx as CompanyContext, l.id);
    return { id: l.id, status: 'issued', signer: signer.subject };
  }

  /** Hourly: letters still "being prepared" (the PDF service was down) are tried again. */
  async retryRendering(): Promise<number> {
    const rows = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) => tx.letterIssue.findMany({ where: { status: 'rendering', createdAt: { lt: new Date(Date.now() - 60_000) } }, select: { id: true, organizationId: true }, take: 100 }));
    let n = 0;
    for (const r of rows) if (await this.render(r.organizationId, r.id)) n++;
    return n;
  }

  // ------------------------------------------------------------------------------------------ reading

  letterView(l: Letter, extra: { person?: string; signature?: { status: string; signedAt: string | null } | null; heldBy?: string | null; recalledBy?: string | null; cosigners?: Cosigner[] } = {}) {
    const step = l.acceptedAt && !l.completedAt ? extra.cosigners?.find((s) => s.status === 'open') : undefined;
    const cosignOpen = Boolean(step);
    const by = step ? step.acceptBy : l.acceptBy; // while an extra signer's step waits, its own date
    return {
      id: l.id,
      title: l.title,
      letterType: l.letterType,
      personId: l.personId,
      person: extra.person,
      referenceNo: l.referenceNo,
      verifyCode: l.status === 'issued' || l.status === 'superseded' ? l.verifyCode : null,
      status: l.status,
      // A letter that could not be made says why in plain words (PPL-28); never the system's own message.
      renderError: l.status === 'rendering' && l.renderError ? plainRenderError(l.renderError) : null,
      issuedAt: l.issuedAt?.toISOString() ?? null,
      personSigns: l.personSigns,
      acceptedAt: l.acceptedAt?.toISOString() ?? null,
      // Answer 3318 (1): the accept-by date, and whether it has passed with the letter still waiting.
      acceptBy: by?.toISOString().slice(0, 10) ?? null,
      overdue: Boolean(l.status === 'issued' && ((l.personSigns && !l.acceptedAt) || cosignOpen) && by && by.toISOString().slice(0, 10) < todayIst()),
      signature: extra.signature ?? null,
      supersededById: l.supersededById,
      // PPL-28: HR's register says who held a letter, when and why ('heldBy' is passed only there).
      hold: l.status === 'held' && extra.heldBy !== undefined ? { reason: l.holdReason ?? '', by: extra.heldBy, at: l.heldAt?.toISOString() ?? null } : null,
      // Answer 3325 (1): HR's register says who recalled it, when and why (the person sees only that it was recalled).
      recall: l.status === 'recalled' && extra.recalledBy !== undefined ? { reason: l.recallReason ?? '', by: extra.recalledBy, at: l.recalledAt?.toISOString() ?? null } : null,
      // Answer 3325 (3): when a scanned paper-signed copy was kept.
      paperAt: l.paperAt?.toISOString() ?? null,
      // Answer 3327: the extra signers (HR's register only), and when the last one signed (the letter is then final).
      cosigners: extra.cosigners?.map((s) => ({ step: s.step, role: s.roleLabel, name: s.name, email: s.email, status: s.status, signedAt: s.signedAt?.toISOString() ?? null, declineReason: s.declineReason, acceptBy: s.acceptBy?.toISOString().slice(0, 10) ?? null })) ?? null,
      completedAt: l.completedAt?.toISOString() ?? null,
    };
  }

  /** HR's register: letters to people the viewer may issue to (optionally one person). */
  async register(ctx: TenantContext, user: ScopeUser, personId?: string) {
    const v = await this.viewer(user);
    this.requireKey(v, 'letter.issue');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const own = await ownOf(tx, c, v);
      const rows = await tx.letterIssue.findMany({ where: { organizationId: c.organizationId, candidateId: null, ...(personId ? { personId } : {}) }, orderBy: { createdAt: 'desc' }, take: 300 });
      const out = [];
      const seen = new Map<string, boolean>();
      for (const r of rows) {
        const who = pid(r);
        if (!seen.has(who)) seen.set(who, own.personId !== who && (await reachesPerson(tx, c, v, 'letter.issue', who, own, LETTER_JOINERS)));
        if (!seen.get(who)) continue;
        const p = await tx.person.findFirstOrThrow({ where: { organizationId: c.organizationId, id: who } });
        const sr = await tx.signatureRequest.findFirst({ where: { organizationId: c.organizationId, letterIssueId: r.id } });
        const holder = r.status === 'held' && r.heldBy ? await tx.user.findFirst({ where: { organizationId: c.organizationId, id: r.heldBy }, select: { name: true, email: true } }) : null;
        const recaller = r.status === 'recalled' && r.recalledBy ? await tx.user.findFirst({ where: { organizationId: c.organizationId, id: r.recalledBy }, select: { name: true, email: true } }) : null;
        const cosigners = await tx.letterCosigner.findMany({ where: { organizationId: c.organizationId, letterIssueId: r.id }, orderBy: { step: 'asc' } });
        out.push(this.letterView(r, { person: [p.preferredName || p.givenName, p.familyName].filter(Boolean).join(' '), signature: sr ? { status: sr.status, signedAt: sr.signedAt?.toISOString() ?? null } : null, heldBy: holder ? holder.name || holder.email : null, recalledBy: recaller ? recaller.name || recaller.email : null, cosigners }));
      }
      return out;
    });
  }

  /** My letters (issued to me), with what is waiting for my acceptance. */
  /** The signed-in employee's person and legal entity, while employed (PPL-31: certificates are for current employees). */
  private async employedSelf(tx: Tx, c: CompanyContext, v: Viewer) {
    if (v.actingForOther) throw new ForbiddenException('Only the employee asks for their own certificate.');
    const own = await ownOf(tx, c, v);
    const open = own.employeeId ? await tx.employment.findFirst({ where: { organizationId: c.organizationId, employeeId: own.employeeId, exitedOn: null }, orderBy: { joinedOn: 'desc' }, select: { legalEntityId: true } }) : null;
    if (!own.personId || !open) throw new ForbiddenException('Certificates are for current employees.');
    return { personId: own.personId, legalEntityId: open.legalEntityId };
  }

  /** The switched-on certificate templates for the person's legal entity, one per type, in SELF_CERTIFICATES order. */
  private async selfTemplates(tx: Tx, org: string, legalEntityId: string) {
    const rows = await tx.letterTemplate.findMany({ where: { organizationId: org, letterType: { in: SELF_CERTIFICATES }, status: 'active', language: 'en', OR: [{ legalEntityId }, { legalEntityId: null }] }, orderBy: { createdAt: 'asc' } });
    return SELF_CERTIFICATES.flatMap((k) => {
      const t = rows.find((r) => r.letterType === k && r.legalEntityId === legalEntityId) ?? rows.find((r) => r.letterType === k);
      return t ? [t] : [];
    });
  }

  /** PPL-31: the certificates I may ask for, and any still waiting for HR (with who holds it). */
  async myCertificates(ctx: TenantContext, user: ScopeUser) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const me = await this.employedSelf(tx, c, v);
      const kinds = await this.selfTemplates(tx, org, me.legalEntityId);
      const waiting = await tx.letterIssue.findMany({ where: { organizationId: org, personId: me.personId, letterType: { in: kinds.map((t) => t.letterType) }, status: 'pending_approval' }, select: { letterType: true, createdAt: true, wfRequestId: true } });
      const tasks = await tx.wfTask.findMany({ where: { organizationId: org, requestId: { in: waiting.flatMap((w) => (w.wfRequestId ? [w.wfRequestId] : [])) }, status: 'open' }, select: { requestId: true, assigneeUserId: true } });
      const names = new Map((await tx.user.findMany({ where: { organizationId: org, id: { in: tasks.map((t) => t.assigneeUserId) } }, select: { id: true, name: true, email: true } })).map((u) => [u.id, u.name || u.email]));
      return kinds.map((t) => {
        const w = waiting.find((x) => x.letterType === t.letterType);
        return { letterType: t.letterType, name: t.name, requiresApproval: t.requiresApproval, pending: w ? { requestedAt: w.createdAt.toISOString(), approvers: tasks.filter((x) => x.requestId === w.wfRequestId).map((x) => names.get(x.assigneeUserId) ?? '') } : null };
      });
    });
  }

  /** PPL-31 (P05 Q8): an employee's own certificate: issued at once, or sent to HR when its template needs approval. */
  async myCertificate(ctx: TenantContext, user: ScopeUser, dto: { letterType: string; purpose: string; addressedTo?: string }) {
    const v = await this.viewer(user);
    const personId = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const me = await this.employedSelf(tx, c, v);
      if (!(await this.selfTemplates(tx, c.organizationId, me.legalEntityId)).some((t) => t.letterType === dto.letterType)) throw new BadRequestException('Your company does not offer that certificate here. Ask HR for it.');
      return me.personId;
    });
    return this.issueSystem(ctx, { letterType: dto.letterType, personId, request: { purpose: dto.purpose, addressedTo: dto.addressedTo ?? '' } });
  }

  async mine(ctx: TenantContext, user: ScopeUser) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const own = await ownOf(tx, c, v);
      if (!own.personId) return { letters: [], esignAccepted: false };
      return this.lettersOf(tx, c.organizationId, own.personId);
    });
  }

  /**
   * Answer 2542: the offer letter a joiner accepted as a candidate is theirs too (their joiner record's offer). It is shown
   * with their letters by that link, never copied: an issued letter never changes, so it keeps its candidate.
   */
  async acceptedOfferLetterIds(tx: Tx, org: string, personId: string) {
    const offers = (await tx.preboarding.findMany({ where: { organizationId: org, personId, offerId: { not: null } }, select: { offerId: true } })).map((p) => p.offerId!);
    if (!offers.length) return [];
    return (await tx.letterIssue.findMany({ where: { organizationId: org, subjectType: 'offer', subjectId: { in: offers }, candidateId: { not: null }, status: 'issued', acceptedAt: { not: null } }, select: { id: true } })).map((l) => l.id);
  }

  async lettersOf(tx: Tx, org: string, personId: string) {
    const offerLetters = await this.acceptedOfferLetterIds(tx, org, personId);
    // Answer 3325 (1): a recalled letter stays in the list as recalled (it can no longer be accepted or opened).
    const rows = await tx.letterIssue.findMany({ where: { organizationId: org, status: { in: ['issued', 'superseded', 'recalled'] }, OR: [{ personId }, { id: { in: offerLetters } }] }, orderBy: { issuedAt: 'desc' } });
    const srs = await tx.signatureRequest.findMany({ where: { organizationId: org, personId, letterIssueId: { in: rows.map((r) => r.id) } } });
    const consent = await tx.consentRecord.findFirst({ where: { organizationId: org, personId, purpose: 'esign', withdrawnAt: null }, select: { id: true } });
    const sizes = new Map((await tx.file.findMany({ where: { organizationId: org, id: { in: rows.flatMap((r) => (r.fileId ? [r.fileId] : [])) } }, select: { id: true, size: true } })).map((f) => [f.id, f.size]));
    return {
      letters: rows.map((r) => {
        const sr = srs.find((s) => s.letterIssueId === r.id);
        return { ...this.letterView(r, { signature: sr ? { status: sr.status, signedAt: sr.signedAt?.toISOString() ?? null } : null }), size: (r.fileId && sizes.get(r.fileId)) ?? null };
      }),
      esignAccepted: Boolean(consent),
    };
  }

  /** The issued PDF (or the acceptance copy) for the person or HR in scope. */
  async file(ctx: TenantContext, user: ScopeUser, id: string, which: 'letter' | 'acceptance' | 'paper') {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const l = await tx.letterIssue.findFirst({ where: { organizationId: c.organizationId, id } });
      if (!l) throw new NotFoundException('No such letter.');
      const own = await ownOf(tx, c, v);
      // A candidate's offer letter: only the joiner who accepted it reads it here (answer 2542); HR reads it on the offer.
      if (!l.personId) {
        if (!own.personId || v.actingForOther || !(await this.acceptedOfferLetterIds(tx, c.organizationId, own.personId)).includes(l.id)) throw new NotFoundException('No such letter.');
        return this.letterFile(tx, c, l, which, 'self');
      }
      const self = own.personId === l.personId;
      if (!self && !(await reachesPerson(tx, c, v, 'letter.issue', l.personId, own))) throw new ForbiddenException('You cannot see this letter.');
      if (self && !['issued', 'superseded'].includes(l.status)) throw new NotFoundException('No such letter.');
      // Item 106 (review 9): HR reading someone's letter that merges a capped field is refused, saying why.
      if (!self) {
        const t = await tx.letterTemplate.findFirst({ where: { organizationId: c.organizationId, id: l.templateId }, select: { fields: true } });
        await this.mustSeeMerged(tx, c, v, l.personId, l.employmentId, t?.fields ?? [], 'This letter shows');
      }
      return this.letterFile(tx, c, l, which, self ? 'self' : 'hr');
    });
  }

  async letterFile(tx: Tx, c: CompanyContext, l: Letter, which: 'letter' | 'acceptance' | 'paper', by: string) {
    const base = (l.referenceNo ?? 'letter').replace(/[^A-Za-z0-9]+/g, '-');
    if (which === 'paper') {
      // Answer 3325 (3): the scanned copy opens only once the virus check passed.
      const f = l.paperFileId ? await tx.file.findFirst({ where: { organizationId: c.organizationId, id: l.paperFileId } }) : null;
      if (!f) throw new NotFoundException('No paper-signed copy.');
      if (f.scanStatus !== 'clean') throw new ConflictException(f.scanStatus === 'pending' ? 'The paper-signed copy is still being checked for viruses. Try again in a minute.' : 'The paper-signed copy failed the virus check and cannot be opened.');
      if (by !== 'self') await audit(tx, c, 'letter.viewed', 'letter_issue', l.id, { which, by });
      return { file: await this.files.bytes(f), name: `${base}-signed-on-paper.${f.mime === 'application/pdf' ? 'pdf' : f.mime === 'image/png' ? 'png' : 'jpg'}`, contentType: f.mime };
    }
    // Answer 3327: once every extra signer signed, the accepted copy is the one with all their certificate pages.
    const fileId = which === 'acceptance' ? (l.finalFileId ?? l.acceptanceFileId) : l.fileId;
    if (!fileId) throw new NotFoundException(which === 'acceptance' ? 'Not accepted yet.' : 'Not issued yet.');
    if (by !== 'self') await audit(tx, c, 'letter.viewed', 'letter_issue', l.id, { which, by });
    return { file: await this.fileBytes(tx, c.organizationId, fileId), name: `${base}${which === 'acceptance' ? '-accepted' : ''}.pdf`, contentType: 'application/pdf' };
  }

  // ------------------------------------------------------------------------------------------ e-sign (LIFE-2.07)

  private otpKey = (org: string, letterId: string, personId: string) => `letter-sign:${org}:${letterId}:${personId}`;

  /**
   * Step 1 for an employee in the app: a one-time code to their email or, when the company chose text messages (answer
   * 3318 (2)), to their verified mobile (email when they have none or no text can go to the company now).
   */
  async signCode(ctx: TenantContext, user: ScopeUser, id: string, ip: string | null) {
    const v = await this.viewer(user);
    const { email, personId, org, mobile } = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const own = await ownOf(tx, c, v);
      const l = await tx.letterIssue.findFirst({ where: { organizationId: c.organizationId, id, personId: own.personId ?? undefined } });
      if (!own.personId || !l) throw new NotFoundException('No such letter.');
      const u = await tx.user.findFirstOrThrow({ where: { organizationId: c.organizationId, id: v.userId! }, select: { id: true, email: true, mobileNumber: true, mobileVerifiedAt: true } });
      const bySms = u.mobileNumber && u.mobileVerifiedAt && (await settingFor(tx, c, 'letters.accept.code_channel', { legalEntityId: l.legalEntityId })) === 'sms';
      return { email: u.email, personId: own.personId, org: c.organizationId, mobile: bySms ? { to: u.mobileNumber!, userId: u.id } : null };
    });
    return this.sendCode(org, id, personId, email, ip, mobile && (await this.otp.channelAvailable('sms', org)) ? mobile : null);
  }

  /** The code itself is never logged or stored: the OTP store keeps only its keyed hash, with the channel it went by. */
  async sendCode(org: string, letterId: string, personId: string, email: string, ip: string | null, sms: { to: string; userId: string } | null = null) {
    await this.otp.reserveSend(`letter-sign:${org}:${personId}`, ip);
    const code = await this.otp.issue(this.otpKey(org, letterId, personId), { email, channel: sms ? 'sms' : 'email' });
    if (sms) {
      // No email fallback: the evidence must say truly how the code went (a text that cannot go is never offered).
      this.otp.deliver('sms', sms.to, code, 'mfa', org, { userId: sms.userId });
      return { sent: true, channel: 'sms' as const, to: `${'•'.repeat(6)}${sms.to.slice(-4)}` };
    }
    this.otp.deliver('email', email, code, 'mfa', org, { userId: '' });
    return { sent: true, channel: 'email' as const, to: email.replace(/^(.).*(@.*)$/, '$1•••$2') };
  }

  async sign(ctx: TenantContext, user: ScopeUser, id: string, dto: { code: string; accept: boolean; disclosureAccepted?: boolean }, meta: { ip: string | null; device: string | null; assurance: string }) {
    const v = await this.viewer(user);
    const { org, personId, who } = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const own = await ownOf(tx, c, v);
      if (!own.personId) throw new NotFoundException('No such letter.');
      const p = await tx.person.findFirstOrThrow({ where: { organizationId: c.organizationId, id: own.personId } });
      return { org: c.organizationId, personId: own.personId, who: [p.givenName, p.familyName].filter(Boolean).join(' ') };
    });
    return this.signAs(org, personId, id, dto, { ...meta, channel: 'email', who });
  }

  /** Steps 2 for anyone (employee or pre-boarder, already authenticated): the code, "I accept", the sealed copy. */
  async signAs(org: string, personId: string, id: string, dto: { code: string; accept: boolean; disclosureAccepted?: boolean }, ev: SignEvidence) {
    if (!dto.accept) throw new BadRequestException('Tick "I accept" to accept the letter.');
    const ctx = { organizationId: org, isSuperAdmin: false } as CompanyContext;
    const l = await this.tenantPrisma.forTenant(ctx, async (tx) => {
      const row = await tx.letterIssue.findFirst({ where: { organizationId: org, id, personId } });
      const sr = row ? await tx.signatureRequest.findFirst({ where: { organizationId: org, letterIssueId: id, personId, status: 'open' } }) : null;
      if (!row || row.status !== 'issued' || !sr) throw new ConflictException('This letter is not waiting for your acceptance.');
      const consent = await tx.consentRecord.findFirst({ where: { organizationId: org, personId, purpose: 'esign', withdrawnAt: null } });
      if (!consent && !dto.disclosureAccepted) throw new BadRequestException({ statusCode: 400, code: 'ESIGN_DISCLOSURE', message: 'Read and accept how electronic acceptance works first.' });
      return row;
    });
    const data = await this.otp.check(this.otpKey(org, id, personId), dto.code);
    if (!data) throw new UnauthorizedException('That code is not right or has expired. Ask for a new one.');
    // Answer 3318 (2): the evidence and the certificate page say which way the code went.
    if (data.channel === 'sms') ev = { ...ev, channel: 'sms' };
    const at = new Date();
    const pdf = await this.tenantPrisma.forTenant(ctx, (tx) => this.fileBytes(tx, org, l.fileId!));
    let link: CosignLink | null = null;
    const copy = await acceptanceCopy(pdf, { title: l.title, referenceNo: l.referenceNo!, letterSha256: l.sha256!, who: ev.who, at: at.toISOString(), channel: ev.channel === 'email' ? 'email' : 'text message', ip: ev.ip, device: ev.device, assurance: ev.assurance });
    link = await this.tenantPrisma.forTenant(ctx, async (tx) => {
      if (!(await tx.consentRecord.findFirst({ where: { organizationId: org, personId, purpose: 'esign', withdrawnAt: null } }))) {
        await tx.consentRecord.create({ data: { organizationId: org, personId, purpose: 'esign', noticeVersion: ESIGN_NOTICE, itemsShown: ['Electronic records', 'One-time code acceptance', 'Your copy'], evidence: { ip: ev.ip, device: ev.device, at: at.toISOString() } } });
      }
      const file = await this.files.storeIn(tx, ctx, { area: 'letters', name: `${l.referenceNo!.replace(/[^A-Za-z0-9]+/g, '-')}-accepted.pdf`, data: copy, allowedMime: ['application/pdf'], maxMb: 25, via: 'system' });
      await tx.file.update({ where: { id: file.id }, data: { scanStatus: 'clean', scanDetail: 'generated by YukthiX', scannedAt: new Date() } });
      const evidence = { at: at.toISOString(), ip: ev.ip, device: ev.device, channel: ev.channel, assurance: ev.assurance, letterSha256: l.sha256, copySha256: sha256(copy) };
      const n = await tx.signatureRequest.updateMany({ where: { organizationId: org, letterIssueId: id, personId, status: 'open' }, data: { status: 'signed', evidence, signedAt: at } });
      if (!n.count) throw new ConflictException('This letter was accepted meanwhile.');
      await tx.letterIssue.update({ where: { id }, data: { acceptedAt: at, acceptanceFileId: file.id } });
      await audit(tx, ctx, 'letter.accepted', 'letter_issue', id, evidence);
      await tx.eventOutbox.create({ data: { organizationId: org, eventType: 'signature.completed', payload: { letterIssueId: id, personId } } });
      // Answer 3327: the first extra signer's link goes out now (none: the letter is final with the acceptance).
      return this.cosign.openStep(tx, org, id, 1);
    });
    await this.cosign.sendLink(link);
    if (l.requestedBy) await this.notifications.notifySystem(ctx, [l.requestedBy], 'letter.signed', { entityType: 'letter_issue', entityId: id, contextText: `${l.title} was accepted`, linkPath: '/yx/people/letters' }, { subject: 'A letter was accepted', html: '<p>A letter you issued was accepted in YukthiX.</p>' }).catch(() => undefined);
    return { accepted: true, acceptedAt: at.toISOString() };
  }

  // ------------------------------------------------------------------------------------------ public check (LIFE-2.06)

  /** For payroll's public verify page: company, letter, name, date, current / superseded; nothing else. */
  async verify(code: string) {
    if (!VERIFY_CODE.test(code)) return null;
    return this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, async (tx) => {
      const l = await tx.letterIssue.findFirst({ where: { verifyCode: code, status: { in: ['issued', 'superseded'] } }, select: { organizationId: true, legalEntityId: true, personId: true, candidateId: true, letterType: true, templateId: true, issuedAt: true, status: true } });
      if (!l) return null;
      const cand = l.candidateId ? await tx.candidate.findFirst({ where: { organizationId: l.organizationId, id: l.candidateId }, select: { name: true, erasedAt: true } }) : null;
      const [entity, p, t] = await Promise.all([
        // The legal entity that issued it, as printed on the letter (not the company group's name).
        tx.legalEntity.findFirst({ where: { organizationId: l.organizationId, id: l.legalEntityId }, select: { name: true } }),
        l.personId ? tx.person.findFirst({ where: { organizationId: l.organizationId, id: l.personId }, select: { givenName: true, familyName: true, preferredName: true } }) : null,
        tx.letterTemplate.findFirst({ where: { organizationId: l.organizationId, id: l.templateId }, select: { name: true } }),
      ]);
      return { company: entity?.name ?? '', kind: t?.name ?? 'Letter', name: p ? [p.preferredName ?? p.givenName, p.familyName].filter(Boolean).join(' ') : cand && !cand.erasedAt ? cand.name : '', issuedOn: localDate(l.issuedAt!, await entityTimeZone(tx, l.organizationId, l.legalEntityId)), status: (l.status === 'issued' ? 'current' : 'superseded') as 'current' | 'superseded' };
    });
  }
}
