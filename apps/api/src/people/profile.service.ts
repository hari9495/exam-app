import { FieldAccessService } from '../field-access/field-access.service';
import { GOVERNED_FIELDS, SPECIAL_FIELDS_KEY, fieldOf, maskFor, maskValue, type Level } from '../field-access/field-access-rules';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { assertNotHeld } from '../platform/containment';
import { Prisma } from '@prisma/client';
import { OrgSecretsCryptoService, TenantContext, maskShaped, maskTail } from '@exam-platform/shared';
import { audit, CompanyContext, Tx } from '../org-structure/org-structure.service';
import { asDate, isCountry, isSubdivisionOf, isoDate, todayIst } from '../org-structure/org-validation';
import { covers, has } from '../access/scope';
import { openCustomValue, sealCustomValue, serializeCustomFieldValues, upsertCustomFieldValues, type CustomFieldDefinitionLite } from '../custom-fields/custom-field-values';
import type { CustomFieldDataClass } from '../custom-fields/dto/create-custom-field.dto';
import { displayName, EmployeeHistoryService, Viewer } from '../employee-history/employee-history.service';
import { EmailService } from '../email/email.service';
import { e164 } from './persons';
import { withPayScope } from '../payroll/pay-access';

/** Child and Adolescent Labour Act 1986: nobody under 14 works (no company setting for a minimum age exists). */
const MIN_WORKING_AGE = 14;
const minBirthDate = (today: string) => `${Number(today.slice(0, 4)) - MIN_WORKING_AGE}${today.slice(4)}`;
const PERSONAL_LABEL = { dateOfBirth: 'Date of birth', gender: 'Gender', maritalStatus: 'Marital status', personalEmail: 'Personal email', personalPhone: 'Personal phone', addressLine1: 'Address', addressLine2: 'Address line 2', city: 'City', stateCode: 'State', postalCode: 'PIN code' } as const;
import { settingFor } from './probation';
import { CustomFieldValuesDto, EmergencyContactsDto, FamilyDto, KIND_FIELDS, nominationProblem, PersonalDetailsDto, PrivacyNomineeDto, ProfileRequestDto, ProposedValueDto, RequestKind } from './profile.dto';
import { splitAmounts, splitText, SPLIT_LABEL, type SplitAccount, type SplitLine } from './pay-split';

// The employee's own data beyond job facts (P02 §4.4–4.5; P01 §4.4; M01 §3.1, Q4):
//   Personal      the person and HR holding employee.personal.view in scope; the person edits it directly,
//                 HR with employee.profile.edit (§4.5)
//   Confidential  PAN, UAN, ESIC, legal name, bank accounts: masked to the last four for the person and
//                 employee.identity.view in scope; the full value only through an audited reveal (YX-SEC-09)
//   Special       Aadhaar: masked always; full only to employee.aadhaar.view, each view audited (YX-SEC-08)
// Identity and bank values change only through a request approved by someone other than the requester and the
// person (YX-SEC-11/13), with step-up; the old contact is told, and a new bank account is used for pay only
// after the company's cooling period. Values are encrypted at rest and bound to the company and person.
// Nothing is shown while acting for someone else (P02 YX-SEC-20).

type Kind = RequestKind;
type Identifier = 'pan' | 'aadhaar' | 'uan' | 'esic' | 'passport';
const INTL = 'bank_international';
const IDENTIFIERS: readonly Identifier[] = ['pan', 'aadhaar', 'uan', 'esic', 'passport'];
const BANK: Record<string, 'salary' | 'reimbursement'> = { bank_salary: 'salary', bank_reimbursement: 'reimbursement' };
const LABEL: Record<Kind, string> = { pan: 'PAN', aadhaar: 'Aadhaar', uan: 'UAN', esic: 'ESIC IP number', legal_name: 'Legal name', bank_salary: 'Salary bank account', bank_reimbursement: 'Reimbursement bank account', passport: 'Passport', bank_international: 'Salary account abroad', correction: 'Correction to my data', pay_split: 'Pay split' };
/** PPL-33: the "What we hold" rows a correction can be about (by class). */
const CORRECTION_LABEL: Record<string, string> = { public: 'Name, photo, designation, work contact', internal: 'Joining date, grade, birthday', personal: 'Address, personal phone, family, emergency contacts', confidential: 'Salary, bank account, PAN, UAN, payslips', special: 'Aadhaar, background check reports' };
const SPLIT = 'pay_split';
/** Item 106: the governed field a change request is about (a correction is the person's own free text). */
const KIND_FIELD: Record<Kind, string | null> = { pan: 'pan', aadhaar: 'aadhaar', uan: 'uan', esic: 'esic', legal_name: 'legalName', bank_salary: 'bankAccount', bank_reimbursement: 'bankAccount', passport: 'passport', bank_international: 'bankAccount', correction: null, pay_split: 'bankAccount' };
/** PPL-32: the document type that proves each kind of change (UAN and ESIC have none). */
export const PROOF_TYPE: Partial<Record<Kind, string>> = { bank_salary: 'bank_proof', bank_reimbursement: 'bank_proof', pan: 'pan_card', aadhaar: 'aadhaar', legal_name: 'name_change_proof', passport: 'passport' };
const FIELD_LABEL: Record<string, string> = { pan: 'PAN', uan: 'UAN', esic: 'ESIC IP number', bank_salary: 'Salary bank account', bank_reimbursement: 'Reimbursement bank account' };
/** Views of someone's Confidential / Special data, shown to them in "Who accessed my data" (P02 §7, P08). */
export const SENSITIVE_VIEW_ACTIONS = ['employee.pay.viewed', 'employee.identity.viewed', 'employee.aadhaar.viewed', 'employee.identity_checks.viewed', 'employee.disability.viewed', 'compliance.declaration.viewed', 'employee.custom_fields.special_viewed'] as const;
/** PPL-33 Context: where the look happened, from what each view records. */
const PAY_CONTEXT: Record<string, string> = { as_of: 'Your record, as on a date', history: 'Your job history', segments: 'Your pay history', change: 'A change to your job or pay', batch: 'A bulk change', impact: 'Checking a change before it was made' };

type Proposal = { [K in keyof ProposedValueDto]?: string };
type PersonalRow = Prisma.EmployeePersonalDetailsGetPayload<object>;
type RequestRow = Prisma.EmployeeProfileRequestGetPayload<object>;

const last4 = (s: string) => s.slice(-4);

/** AES-256-GCM, bound to the company and person so a row copied to another record will not open. */
export const sealValue = (crypto: OrgSecretsCryptoService, organizationId: string, employeeId: string, value: string) => crypto.encrypt(`${organizationId}:${employeeId}:${value}`);
/** Keyed hash per kind for duplicate checks (YX-EMP-02); the company id keeps companies apart. */
export const hashValue = (crypto: OrgSecretsCryptoService, organizationId: string, kind: string, value: string) => crypto.hmac(`employee.${kind}`, `${organizationId}:${value}`);

/** Item 106: the personal details as this viewer may see them: Hidden fields left out, Masked to the last four. */
const PERSONAL_GOVERNED: Record<string, string> = { dateOfBirth: 'dateOfBirth', gender: 'gender', personalEmail: 'personalEmail', personalPhone: 'personalPhone', addressLine1: 'address', addressLine2: 'address', city: 'address', stateCode: 'address', postalCode: 'address', country: 'address' };
const governedOfPersonal = (k: string): string | null => PERSONAL_GOVERNED[k] ?? null;
function gatePersonal<T extends Record<string, unknown>>(view: T, levels: Record<string, Level>): T {
  const out: Record<string, unknown> = { ...view };
  for (const [k, g] of Object.entries(PERSONAL_GOVERNED)) {
    const l = levels[g];
    if (l === 'hidden') out[k] = null;
    // Masked: a date, a choice and an address show a fixed mark (an address only on its first line); text its last four.
    else if (l === 'masked') out[k] = g === 'address' ? (k === 'addressLine1' && out[k] != null ? '••••' : null) : maskFor(g, out[k] == null ? null : String(out[k]));
  }
  return out as T;
}
/** Item 106: a change request's before or after: Hidden none; Masked a legal name to its last four (the rest are masked already). */
function gatedDisplay<T>(d: T | null, level: Level): T | null {
  if (level === 'hidden' || d === null || d === undefined) return null;
  if (level === 'masked' && typeof d === 'object' && 'legalName' in (d as object)) return { ...(d as object), legalName: maskValue((d as unknown as { legalName: string | null }).legalName) } as T;
  return d;
}
/** Item 106: identity and bank as this viewer may see them (they are masked already; Hidden leaves them out). */
function gateIdentity<T extends { legalName: string | null; pan: string | null; aadhaar: string | null; uan: string | null; esic: string | null; passport: string | null; passportExpiresOn: string | null; bankAccounts: unknown[]; internationalAccount: unknown }>(view: T, levels: Record<string, Level>): T {
  const hide = (g: string) => levels[g] === 'hidden';
  return {
    ...view,
    legalName: hide('legalName') ? null : levels.legalName === 'masked' ? maskValue(view.legalName) : view.legalName,
    pan: hide('pan') ? null : view.pan,
    aadhaar: hide('aadhaar') ? null : view.aadhaar,
    uan: hide('uan') ? null : view.uan,
    esic: hide('esic') ? null : view.esic,
    passport: hide('passport') ? null : view.passport,
    passportExpiresOn: hide('passport') ? null : view.passportExpiresOn,
    bankAccounts: hide('bankAccount') ? [] : view.bankAccounts,
    internationalAccount: hide('bankAccount') ? null : view.internationalAccount,
  };
}

@Injectable()
export class ProfileService {
  private readonly logger = new Logger(ProfileService.name);

  constructor(
    private readonly history: EmployeeHistoryService,
    private readonly crypto: OrgSecretsCryptoService,
    private readonly email: EmailService,
    private readonly fieldGate: FieldAccessService,
  ) {}

  // ---- sealed values ----

  private seal(c: CompanyContext, employeeId: string, value: string): string {
    return sealValue(this.crypto, c.organizationId, employeeId, value);
  }

  private open(c: CompanyContext, employeeId: string, blob: string): string {
    const prefix = `${c.organizationId}:${employeeId}:`;
    const plain = this.crypto.decrypt(blob);
    if (!plain.startsWith(prefix)) throw new ConflictException('A stored value does not belong to this record.');
    return plain.slice(prefix.length);
  }

  private hash(c: CompanyContext, kind: Identifier | 'bank' | 'iban', value: string): string {
    return hashValue(this.crypto, c.organizationId, kind, value);
  }

  private async can(tx: Tx, c: CompanyContext, v: Viewer, key: Parameters<EmployeeHistoryService['reaches']>[3], employeeId: string) {
    return !v.actingForOther && (await this.history.reaches(tx, c, v, key, employeeId, todayIst()));
  }

  // ================= reading the record by class =================

  /** The record by class, each part only where the viewer's grants reach the person today (YX-SEC-07). */
  profile(ctx: TenantContext, v: Viewer, employeeId: string) {
    return this.history.run(ctx, async (tx, c) => {
      const a = await this.history.access(tx, c, v, employeeId);
      const today = todayIst();
      const employee = await tx.employee.findFirstOrThrow({ where: { id: employeeId, organizationId: c.organizationId } });
      const internal = a.self || covers(a.periods, today);
      const personal = a.self || (await this.can(tx, c, v, 'employee.personal.view', employeeId));
      const identity = a.self || (await this.can(tx, c, v, 'employee.identity.view', employeeId));
      const employment = internal ? await tx.employment.findFirst({ where: { organizationId: c.organizationId, employeeId }, orderBy: { joinedOn: 'desc' } }) : null;
      const details = personal ? await tx.employeePersonalDetails.findFirst({ where: { organizationId: c.organizationId, employeeId } }) : null;
      // Item 106: the ONE field access step. Each governed field gets the lower of what the keys open and the company cap.
      const aadhaarView = await this.can(tx, c, v, 'employee.aadhaar.view', employeeId);
      const editPersonal = !v.actingForOther && (a.self || (await this.can(tx, c, v, 'employee.profile.edit', employeeId)));
      const levels = await this.fieldLevels(tx, c, v, employeeId, { self: a.self, personal, identity, aadhaarView, editPersonal });
      return {
        employeeId,
        personId: employee.personId,
        name: displayName(employee),
        self: a.self,
        employeeCode: employment?.employeeCode ?? null,
        joinedOn: employment ? isoDate(employment.joinedOn) : null,
        classes: {
          internal,
          personal,
          identity,
          aadhaar: aadhaarView && levels.aadhaar === 'view',
          pay: covers(a.payPeriods, today),
        },
        personal: personal ? gatePersonal(this.personalView(details), levels) : null,
        // The company's required personal details (Settings › Company rules), for the form to mark.
        personalRequired: personal ? await this.personalRequired(tx, c) : null,
        // PPL-03 family, nominations and emergency contacts: Personal class, like the details above.
        family: personal ? await this.familyView(tx, c, employeeId) : null,
        identity: identity ? gateIdentity(await this.identityView(tx, c, employeeId), levels) : null,
        // Item 106: what this viewer gets on each governed field (the page offers Reveal and edits by it).
        fields: levels,
        // Internal class: the work phone and email (PPL-03 key facts, Message).
        work: internal ? { phone: employee.workPhone ?? null, email: employee.workEmail ?? null } : null,
        // Answer 3227: for HR who may set it, the confirmed sign-in mobile and one waiting for the person's code.
        signInMobile: !v.actingForOther && !a.self && employee.userId && (await this.can(tx, c, v, 'employee.profile.edit', employeeId)) ? await this.signInMobileOf(tx, c, employee.userId) : null,
        // T2-F 87 (answer 2888): the person's own About me, for anyone who may open the record (Internal).
        aboutMe: internal ? (employee.aboutMe ?? null) : null,
        // Internal: the birthday as the directory shows it (day and month), unless the person hides it.
        // Answer 3069: not where the company caps the date of birth below View for this viewer (the person sees their own).
        birthday: internal && (a.self || ['view', 'edit'].includes((await this.fieldGate.gate(tx, c, v, employeeId))('dateOfBirth', 'view'))) ? await this.birthday(tx, c, employeeId) : null,
        can: {
          editPersonal,
          requestChange: !v.actingForOther && (a.self || (await this.can(tx, c, v, 'employee.identity.manage', employeeId))),
          reveal: !v.actingForOther && identity,
          editWork: !v.actingForOther && !a.self && (await this.can(tx, c, v, 'employee.profile.edit', employeeId)),
          // About me: the person writes it (no approval); HR with employee.profile.edit may only clear it, with a reason.
          editAbout: !v.actingForOther && a.self,
          clearAbout: !v.actingForOther && !a.self && Boolean(employee.aboutMe) && (await this.can(tx, c, v, 'employee.profile.edit', employeeId)),
          // Family and nominations decide who is paid (YX-LC-16): HR changes them, the person asks HR.
          editFamily: !v.actingForOther && !a.self && (await this.can(tx, c, v, 'employee.profile.edit', employeeId)),
        },
      };
    });
  }

  private async signInMobileOf(tx: Tx, c: CompanyContext, userId: string) {
    const u = await tx.user.findFirst({ where: { id: userId, organizationId: c.organizationId }, select: { mobileNumber: true, mobileVerifiedAt: true, pendingMobileNumber: true, pendingMobileSetAt: true } });
    if (!u) return null;
    return { confirmed: u.mobileVerifiedAt ? u.mobileNumber : null, pending: u.pendingMobileNumber, pendingSince: u.pendingMobileSetAt?.toISOString() ?? null };
  }

  private async birthday(tx: Tx, c: CompanyContext, employeeId: string) {
    const d = await tx.employeePersonalDetails.findFirst({ where: { organizationId: c.organizationId, employeeId }, select: { dateOfBirth: true, hideBirthday: true } });
    return d?.dateOfBirth && !d.hideBirthday ? isoDate(d.dateOfBirth).slice(5) : null;
  }

  private async personalRequired(tx: Tx, c: CompanyContext) {
    const v = await settingFor(tx, c, 'employee.personal.required', { legalEntityId: '' });
    return v ? (v.split(',') as (keyof typeof PERSONAL_LABEL)[]) : [];
  }

  /** Item 106: the level this viewer gets on each governed field of the record (keys first, then the company cap). */
  private async fieldLevels(tx: Tx, c: CompanyContext, v: Viewer, employeeId: string, o: { self: boolean; personal: boolean; identity: boolean; aadhaarView: boolean; editPersonal: boolean }): Promise<Record<string, Level>> {
    const gate = await this.fieldGate.gate(tx, c, v, employeeId);
    const personalBase: Level = o.personal ? (o.editPersonal ? 'edit' : 'view') : 'hidden';
    // The person raises a change request for their identity details (answer 3060: Edit only asks).
    const identityBase: Level = o.self ? 'edit' : o.identity ? 'view' : 'hidden';
    const aadhaarBase: Level = o.aadhaarView ? 'view' : o.self || o.identity ? 'masked' : 'hidden';
    const out: Record<string, Level> = {};
    for (const f of GOVERNED_FIELDS) out[f.key] = gate(f.key, f.key === 'aadhaar' ? aadhaarBase : f.cls === 'personal' ? personalBase : identityBase);
    return out;
  }

  private personalView(d: PersonalRow | null) {
    return {
      dateOfBirth: d?.dateOfBirth ? isoDate(d.dateOfBirth) : null,
      gender: d?.gender ?? null,
      personalEmail: d?.personalEmail ?? null,
      personalPhone: d?.personalPhone ?? null,
      addressLine1: d?.addressLine1 ?? null,
      addressLine2: d?.addressLine2 ?? null,
      city: d?.city ?? null,
      stateCode: d?.stateCode ?? null,
      postalCode: d?.postalCode ?? null,
      country: d?.country ?? null,
      hideBirthday: d?.hideBirthday ?? false,
      maritalStatus: d?.maritalStatus ?? null,
    };
  }

  /** Masked identity and bank (last four), Aadhaar always masked (YX-SEC-08). */
  private async identityView(tx: Tx, c: CompanyContext, employeeId: string) {
    const ids = await tx.employeeIdentifiers.findFirst({ where: { organizationId: c.organizationId, employeeId } });
    const banks = await tx.employeeBankAccount.findMany({ where: { organizationId: c.organizationId, employeeId, validTo: null }, orderBy: { purpose: 'asc' } });
    const abroad = await tx.employeeIntlBankAccount.findFirst({ where: { organizationId: c.organizationId, employeeId, validTo: null } });
    const pending = await tx.employeeProfileRequest.findMany({ where: { organizationId: c.organizationId, employeeId, status: 'pending' }, select: { id: true, kind: true } });
    return {
      legalName: ids?.legalName ?? null,
      pan: maskTail(ids?.panLast4),
      aadhaar: maskTail(ids?.aadhaarLast4),
      uan: maskTail(ids?.uanLast4),
      esic: maskTail(ids?.esicLast4),
      passport: maskTail(ids?.passportLast4),
      passportExpiresOn: ids?.passportExpiresOn ? isoDate(ids.passportExpiresOn) : null,
      bankAccounts: banks.map((b) => ({ purpose: b.purpose, holderName: b.holderName, ifsc: b.ifsc, account: maskTail(b.accountLast4), usableFrom: b.usableFrom })),
      // PPL-46: the salary account abroad, the IBAN masked like any account number.
      internationalAccount: abroad ? { country: abroad.country, iban: maskShaped('account', abroad.ibanLast4), bic: abroad.bic, currency: abroad.currency, usableFrom: abroad.usableFrom } : null,
      pending: pending.map((p) => ({ requestId: p.id, kind: p.kind })),
    };
  }

  /**
   * The full value of one identifier: the person (not Aadhaar), employee.identity.view in scope, or for
   * Aadhaar employee.aadhaar.view. Someone else's value is audited (YX-SEC-08/09).
   */
  reveal(ctx: TenantContext, v: Viewer, employeeId: string, field: Identifier | 'bank_salary' | 'bank_reimbursement') {
    return this.history.run(ctx, async (tx, c) => {
      const a = await this.history.access(tx, c, v, employeeId);
      const allowed = field === 'aadhaar' ? await this.can(tx, c, v, 'employee.aadhaar.view', employeeId) : a.self || (await this.can(tx, c, v, 'employee.identity.view', employeeId));
      if (!allowed) throw new ForbiddenException(field === 'aadhaar' ? 'Aadhaar is shown in full only to employee.aadhaar.view (YX-SEC-08).' : 'Viewing identity details needs employee.identity.view for this person.');
      // Item 106: the company's field access may show this field masked (or not at all) to this viewer.
      const governed = field === 'bank_salary' || field === 'bank_reimbursement' ? 'bankAccount' : field;
      const gate = await this.fieldGate.gate(tx, c, v, employeeId);
      if (gate(governed, 'view') !== 'view' && gate(governed, 'view') !== 'edit') throw new ForbiddenException("Your company's field access shows this to you masked, not in full.");
      let value: string | null = null;
      if (field === 'bank_salary' || field === 'bank_reimbursement') {
        const b = await tx.employeeBankAccount.findFirst({ where: { organizationId: c.organizationId, employeeId, purpose: BANK[field], validTo: null } });
        value = b ? this.open(c, employeeId, b.accountEnc) : null;
      } else {
        const ids = await tx.employeeIdentifiers.findFirst({ where: { organizationId: c.organizationId, employeeId } });
        const blob = ids?.[`${field}Enc`];
        value = blob ? this.open(c, employeeId, blob) : null;
      }
      if (value === null) throw new NotFoundException('Nothing on file');
      if (field === 'aadhaar') await audit(tx, c, 'employee.aadhaar.viewed', 'employee', employeeId, { self: a.self });
      else if (!a.self) await audit(tx, c, 'employee.identity.viewed', 'employee', employeeId, { field });
      return { field, value };
    });
  }

  // ================= Personal: edited directly (§4.5) =================

  async updatePersonal(ctx: TenantContext, v: Viewer, employeeId: string, dto: PersonalDetailsDto) {
    const out = await this.history.run(ctx, async (tx, c) => {
      const a = await this.history.access(tx, c, v, employeeId);
      if (!a.self && !(await this.can(tx, c, v, 'employee.profile.edit', employeeId))) throw new ForbiddenException('Editing personal details needs employee.profile.edit for this person.');
      const today = todayIst();
      if (dto.dateOfBirth && (dto.dateOfBirth > today || dto.dateOfBirth < '1900-01-01')) throw new BadRequestException('The date of birth must be a real past date.');
      if (dto.dateOfBirth && dto.dateOfBirth > minBirthDate(today)) throw new BadRequestException(`The person must be at least ${MIN_WORKING_AGE} years old.`);
      const current = await tx.employeePersonalDetails.findFirst({ where: { organizationId: c.organizationId, employeeId } });
      const data: Record<string, unknown> = {};
      const set = (k: keyof PersonalDetailsDto, value: unknown) => {
        if (dto[k] !== undefined) data[k] = value;
      };
      set('dateOfBirth', dto.dateOfBirth ? new Date(`${dto.dateOfBirth}T00:00:00Z`) : null);
      set('gender', dto.gender ?? null);
      set('personalEmail', dto.personalEmail?.trim().toLowerCase() || null);
      if (dto.personalPhone) {
        // An Indian mobile: 10 digits from 6 to 9, with or without +91 or a leading 0 (the form checks the same).
        const phone = dto.personalPhone.replace(/[\s-]/g, '');
        if (!/^(\+?91|0)?[6-9]\d{9}$/.test(phone)) throw new BadRequestException('Enter a 10-digit mobile number starting with 6, 7, 8 or 9.');
        data.personalPhone = e164(phone);
      } else set('personalPhone', null);
      for (const k of ['addressLine1', 'addressLine2', 'city', 'postalCode'] as const) set(k, dto[k]?.trim() || null);
      set('country', dto.country ?? null);
      set('stateCode', dto.stateCode ?? null);
      set('hideBirthday', dto.hideBirthday ?? false);
      set('maritalStatus', dto.maritalStatus ?? null);
      const country = (data.country !== undefined ? data.country : current?.country) as string | null;
      const state = (data.stateCode !== undefined ? data.stateCode : current?.stateCode) as string | null;
      if (country && !isCountry(country)) throw new BadRequestException('Unknown country');
      if (state && (!country || !isSubdivisionOf(state, country))) throw new BadRequestException('The state is not a subdivision of the country.');
      // The company's required details may not be left empty (checked on every save: the form shows them all).
      const missing = (await this.personalRequired(tx, c)).filter((k) => ((data[k] !== undefined ? data[k] : (current as Record<string, unknown> | null)?.[k]) ?? '') === '');
      if (missing.length) throw new BadRequestException(`Fill in the required personal details: ${missing.map((k) => PERSONAL_LABEL[k]).join(', ')}.`);
      const fields = Object.keys(data).filter((k) => JSON.stringify(data[k]) !== JSON.stringify((current as Record<string, unknown> | null)?.[k] ?? null));
      // Item 106: a field the company's field access does not let this viewer edit stays as it is (refused, with the field named).
      const gate = await this.fieldGate.gate(tx, c, v, employeeId);
      const locked = [...new Set(fields.map(governedOfPersonal).filter((g): g is string => Boolean(g)))].filter((g) => gate(g, 'edit') !== 'edit');
      if (locked.length) throw new ForbiddenException(`Your company's field access does not let you change: ${locked.map((g) => fieldOf(g)?.label ?? g).join(', ')}.`);
      // What is sent back goes through the same gate as a read (review 3): a capped field never comes back in full.
      const levels = Object.fromEntries(GOVERNED_FIELDS.map((f) => [f.key, gate(f.key, 'edit')]));
      if (!fields.length) return { view: gatePersonal(this.personalView(current), levels), tell: [] as string[], organizationId: c.organizationId };
      const row = await tx.employeePersonalDetails.upsert({
        where: { organizationId_employeeId: { organizationId: c.organizationId, employeeId } },
        create: { organizationId: c.organizationId, employeeId, ...data, updatedBy: c.userId ?? null },
        update: { ...data, updatedBy: c.userId ?? null },
      });
      // P08: which fields changed and by whom, never the values (Personal data stays out of the log).
      await audit(tx, c, 'employee.personal.updated', 'employee', employeeId, { fields, by: a.self ? 'self' : 'hr' });
      // YX-SEC-13: a new personal email is a new "previous contact" for later identity / bank notices, so the
      // contacts on file before it (the old personal and the work address) are told.
      const tell = fields.includes('personalEmail') ? (await this.contactsOnFile(tx, c, employeeId, current?.personalEmail ?? null)).filter((x) => x !== row.personalEmail) : [];
      return { view: gatePersonal(this.personalView(row), levels), tell, organizationId: c.organizationId };
    });
    const html = `<p>The personal email on your work record was changed on ${todayIst()}.</p><p>If you did not do this, contact HR at once.</p>`;
    await Promise.allSettled(out.tell.map((to) => this.email.send({ to, subject: 'Your personal email at work was changed', html, organizationId: out.organizationId }))).catch((e) => this.logger.error(e));
    return out.view;
  }

  // ================= family, nominations, emergency contacts (PPL-03; Personal) =================

  /** The family, the current nominations and the emergency contacts; nominee names follow the family member. */
  private async familyView(tx: Tx, c: CompanyContext, employeeId: string) {
    const o = { organizationId: c.organizationId, employeeId };
    const members = await tx.employeeFamilyMember.findMany({ where: { ...o, removedAt: null }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] });
    const nominations = await tx.employeeNomination.findMany({ where: { ...o, supersededAt: null }, orderBy: { createdAt: 'asc' } });
    const contacts = await tx.employeeEmergencyContact.findMany({ where: o, orderBy: { position: 'asc' } });
    const statutory = await tx.employeeStatutory.findFirst({ where: { ...o, validTo: null }, orderBy: { validFrom: 'desc' }, select: { pf: true, eps: true } });
    const marital = await tx.auditLog.findFirst({
      where: { organizationId: c.organizationId, entityType: 'employee', entityId: employeeId, action: 'employee.personal.updated', metadataJson: { contains: '"maritalStatus"' } },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    const reviewedAt = nominations.reduce<Date | null>((m, n) => (!m || n.createdAt > m ? n.createdAt : m), null);
    return {
      members: members.map((m) => ({ id: m.id, name: m.name, relation: m.relation, dateOfBirth: m.dateOfBirth ? isoDate(m.dateOfBirth) : null, dependant: m.dependant })),
      nominations: nominations.map((n) => {
        const m = members.find((x) => x.id === n.familyMemberId);
        return { scheme: n.scheme, familyMemberId: n.familyMemberId, name: m?.name ?? n.name, relation: m?.relation ?? n.relation, sharePercent: Number(n.sharePercent) };
      }),
      // Schemes the person should name a nominee for: gratuity always; PF and EPS only while covered.
      expectedSchemes: ['gratuity', ...(statutory?.pf === 'yes' ? ['pf', ...(statutory.eps ? ['eps'] : [])] : [])],
      contacts: contacts.map((x) => ({ name: x.name, relation: x.relation, phone: x.phone })),
      maritalChangedAt: marital?.createdAt.toISOString() ?? null,
      nominationsReviewedAt: reviewedAt?.toISOString() ?? null,
    };
  }

  /** Family and nominations together (nominees are family members; each scheme's shares total 100). HR only. */
  updateFamily(ctx: TenantContext, v: Viewer, employeeId: string, dto: FamilyDto) {
    return this.history.run(ctx, async (tx, c) => {
      const a = await this.history.access(tx, c, v, employeeId);
      if (a.self) throw new ForbiddenException('HR keeps your family and nominations. Ask HR to change them.');
      if (!(await this.can(tx, c, v, 'employee.profile.edit', employeeId))) throw new ForbiddenException('Changing family and nominations needs employee.profile.edit for this person.');
      const problem = nominationProblem(dto.members.length, dto.nominations);
      if (problem) throw new BadRequestException(problem);
      const today = todayIst();
      if (dto.members.some((m) => m.dateOfBirth && (m.dateOfBirth > today || m.dateOfBirth < '1900-01-01'))) throw new BadRequestException('A date of birth must be a real past date.');
      const o = { organizationId: c.organizationId, employeeId };
      const current = await tx.employeeFamilyMember.findMany({ where: { ...o, removedAt: null }, select: { id: true } });
      if (dto.members.some((m) => m.id && !current.some((x) => x.id === m.id))) throw new BadRequestException('A family member is not on this record.');
      const by = c.userId ?? null;
      const ids: string[] = [];
      for (const [position, m] of dto.members.entries()) {
        const data = { name: m.name.trim(), relation: m.relation.trim(), dateOfBirth: m.dateOfBirth ? new Date(`${m.dateOfBirth}T00:00:00Z`) : null, dependant: m.dependant, position, updatedBy: by };
        ids.push(m.id ? (await tx.employeeFamilyMember.update({ where: { id: m.id }, data })).id : (await tx.employeeFamilyMember.create({ data: { ...o, ...data } })).id);
      }
      const removed = current.filter((x) => !ids.includes(x.id)).map((x) => x.id);
      if (removed.length) await tx.employeeFamilyMember.updateMany({ where: { ...o, id: { in: removed } }, data: { removedAt: new Date(), updatedBy: by } });
      // Nominations are replaced only when they changed, so "reviewed" stays the date they were last decided.
      const key = (r: { scheme: string; familyMemberId: string | null; sharePercent: unknown }) => `${r.scheme}:${r.familyMemberId}:${Number(r.sharePercent).toFixed(2)}`;
      const before = await tx.employeeNomination.findMany({ where: { ...o, supersededAt: null } });
      const next = dto.nominations.map((n) => ({ scheme: n.scheme, familyMemberId: ids[n.member], sharePercent: n.sharePercent, member: dto.members[n.member] }));
      const nominationsChanged = before.map(key).sort().join('|') !== next.map(key).sort().join('|');
      if (nominationsChanged) {
        await tx.employeeNomination.updateMany({ where: { ...o, supersededAt: null }, data: { supersededAt: new Date() } });
        if (next.length) await tx.employeeNomination.createMany({ data: next.map((n) => ({ ...o, scheme: n.scheme, familyMemberId: n.familyMemberId, name: n.member.name.trim(), relation: n.member.relation.trim(), sharePercent: n.sharePercent, source: 'hr' })) });
      }
      // P08: what changed and by whom, never the values (Personal data stays out of the log).
      await audit(tx, c, 'employee.family.updated', 'employee', employeeId, { members: ids.length, removed: removed.length, nominationsChanged, by: 'hr' });
      return this.familyView(tx, c, employeeId);
    });
  }

  /** Emergency contacts, in calling order: the person edits their own directly; HR with employee.profile.edit. */
  setEmergencyContacts(ctx: TenantContext, v: Viewer, employeeId: string, dto: EmergencyContactsDto) {
    return this.history.run(ctx, async (tx, c) => {
      const a = await this.history.access(tx, c, v, employeeId);
      if (!a.self && !(await this.can(tx, c, v, 'employee.profile.edit', employeeId))) throw new ForbiddenException('Changing emergency contacts needs employee.profile.edit for this person.');
      const o = { organizationId: c.organizationId, employeeId };
      const rows = dto.contacts.map((x, position) => ({ ...o, name: x.name.trim(), relation: x.relation.trim(), phone: e164(x.phone), position, updatedBy: c.userId ?? null }));
      await tx.employeeEmergencyContact.deleteMany({ where: o });
      if (rows.length) await tx.employeeEmergencyContact.createMany({ data: rows });
      await audit(tx, c, 'employee.emergency_contacts.updated', 'employee', employeeId, { count: rows.length, by: a.self ? 'self' : 'hr' });
      return (await this.familyView(tx, c, employeeId)).contacts;
    });
  }

  /** T2-F 87 (answer 2888): the person writes their own About me (500 at most, no approval); blank clears it. */
  setAboutMe(ctx: TenantContext, v: Viewer, employeeId: string, text: string) {
    return this.history.run(ctx, async (tx, c) => {
      const a = await this.history.access(tx, c, v, employeeId);
      if (!a.self || v.actingForOther) throw new ForbiddenException('Only the person writes their About me.');
      const aboutMe = text.trim() || null;
      await tx.employee.update({ where: { id: employeeId }, data: { aboutMe } });
      await audit(tx, c, 'employee.about_me.updated', 'employee', employeeId, { length: aboutMe?.length ?? 0 });
      return { aboutMe };
    });
  }

  /** HR with employee.profile.edit for the person clears their About me with a reason (the text is not kept). */
  clearAboutMe(ctx: TenantContext, v: Viewer, employeeId: string, reason: string) {
    return this.history.run(ctx, async (tx, c) => {
      const a = await this.history.access(tx, c, v, employeeId);
      if (a.self || v.actingForOther || !(await this.can(tx, c, v, 'employee.profile.edit', employeeId))) throw new ForbiddenException('Clearing About me needs employee.profile.edit for this person.');
      await tx.employee.update({ where: { id: employeeId }, data: { aboutMe: null } });
      await audit(tx, c, 'employee.about_me.cleared', 'employee', employeeId, { reason: reason.trim() });
      return { aboutMe: null };
    });
  }

  /**
   * T2-G 2903: the person's tags (HR's grouping words). HR who may view or edit the record in scope read them; only
   * employee.profile.edit changes them (the person cannot). canEdit tells the page whether to offer Edit.
   */
  tags(ctx: TenantContext, v: Viewer, employeeId: string) {
    return this.history.run(ctx, async (tx, c) => {
      await this.history.access(tx, c, v, employeeId);
      const canEdit = await this.can(tx, c, v, 'employee.profile.edit', employeeId);
      if (!canEdit && !(await this.can(tx, c, v, 'employee.profile.view', employeeId))) throw new ForbiddenException('Tags are for HR who may open this record.');
      return { tags: await this.tagsOf(tx, c, employeeId), canEdit };
    });
  }

  private async tagsOf(tx: Tx, c: CompanyContext, employeeId: string) {
    const rows = await tx.employeeTag.findMany({ where: { organizationId: c.organizationId, employeeId }, select: { tagId: true } });
    if (!rows.length) return [];
    const tags = await tx.personTag.findMany({ where: { organizationId: c.organizationId, id: { in: rows.map((r) => r.tagId) } }, orderBy: { name: 'asc' }, select: { id: true, name: true, archivedAt: true } });
    return tags.map((t) => ({ id: t.id, name: t.name, archived: t.archivedAt !== null }));
  }

  /** Sets the person's tags: the company's own, active (one already on the person may stay archived), open to the
   * person's legal entity today; audited with what was added and removed. */
  setTags(ctx: TenantContext, v: Viewer, employeeId: string, tagIds: string[]) {
    return this.history.run(ctx, async (tx, c) => {
      await this.history.access(tx, c, v, employeeId);
      if (!(await this.can(tx, c, v, 'employee.profile.edit', employeeId))) throw new ForbiddenException('Changing tags needs employee.profile.edit for this person.');
      const want = [...new Set(tagIds)];
      const now = new Set((await tx.employeeTag.findMany({ where: { organizationId: c.organizationId, employeeId }, select: { tagId: true } })).map((r) => r.tagId));
      const added = want.filter((t) => !now.has(t));
      const removed = [...now].filter((t) => !want.includes(t));
      if (added.length) {
        const job = await tx.employeeAssignment.findFirst({ where: { organizationId: c.organizationId, employeeId, supersededAt: null, validFrom: { lte: asDate(todayIst()) } }, orderBy: { validFrom: 'desc' }, select: { legalEntityId: true } });
        const tags = await tx.personTag.findMany({ where: { organizationId: c.organizationId, id: { in: added } } });
        if (tags.length !== added.length) throw new BadRequestException("Choose the company's own tags.");
        const shut = tags.find((t) => t.archivedAt || (job && ((t.ownerLegalEntityId && t.ownerLegalEntityId !== job.legalEntityId) || (!t.ownerLegalEntityId && t.appliesToEntities.length && !t.appliesToEntities.includes(job.legalEntityId)))));
        if (shut) throw new BadRequestException(shut.archivedAt ? `${shut.name} is archived; choose an active tag.` : `${shut.name} is not open to this person's legal entity.`);
        await tx.employeeTag.createMany({ data: added.map((tagId) => ({ organizationId: c.organizationId, employeeId, tagId, createdBy: c.userId ?? null })) });
      }
      if (removed.length) await tx.employeeTag.deleteMany({ where: { organizationId: c.organizationId, employeeId, tagId: { in: removed } } });
      if (added.length || removed.length) await audit(tx, c, 'employee.tags.updated', 'employee', employeeId, { added, removed });
      return { tags: await this.tagsOf(tx, c, employeeId), canEdit: true };
    });
  }

  /**
   * Answer 3227: whose account HR may set a sign-in mobile for. HR with employee.profile.edit for the person, never their
   * own (that is Me > Security), never while acting for someone else, and only an active account in this company.
   */
  signInMobileTarget(ctx: TenantContext, v: Viewer, employeeId: string) {
    return this.history.run(ctx, async (tx, c) => {
      const a = await this.history.access(tx, c, v, employeeId);
      if (a.self) throw new BadRequestException('Add your own mobile number in Me › Security.');
      if (!(await this.can(tx, c, v, 'employee.profile.edit', employeeId))) throw new ForbiddenException('Setting a mobile for sign-in needs employee.profile.edit for this person.');
      const employee = await tx.employee.findFirstOrThrow({ where: { id: employeeId, organizationId: c.organizationId }, select: { userId: true } });
      const user = employee.userId ? await tx.user.findFirst({ where: { id: employee.userId, organizationId: c.organizationId }, select: { id: true, status: true } }) : null;
      if (!user || user.status !== 'active') throw new BadRequestException('This person has no active YukthiX account to sign in with.');
      return { userId: user.id, organizationId: c.organizationId };
    });
  }

  /** Work phone (Internal): HR with employee.profile.edit for the person; the person asks HR (it is the company's line). */
  setWorkPhone(ctx: TenantContext, v: Viewer, employeeId: string, workPhone: string | null) {
    return this.history.run(ctx, async (tx, c) => {
      await this.history.access(tx, c, v, employeeId);
      if (v.actingForOther || !(await this.can(tx, c, v, 'employee.profile.edit', employeeId))) throw new ForbiddenException('Changing the work phone needs employee.profile.edit for this person.');
      let phone: string | null = null;
      if (workPhone?.trim()) {
        try {
          phone = e164(workPhone);
        } catch {
          throw new BadRequestException('That phone number is not valid.');
        }
      }
      await tx.employee.update({ where: { id: employeeId }, data: { workPhone: phone } });
      await audit(tx, c, 'employee.work_phone.updated', 'employee', employeeId, { cleared: phone === null });
      return { workPhone: phone };
    });
  }

  /**
   * PPL-03 Activity: who did what on this person's record, newest first, each kind only where the viewer may see it:
   * job changes (raised, decided; never pay values) for anyone who may open the record; identity and bank change
   * requests (the kind, never values) for the person and identity keys; documents for the person and document keys;
   * letters for the person and letter.issue. Twenty at most.
   */
  activity(ctx: TenantContext, v: Viewer, employeeId: string) {
    return this.history.run(ctx, async (tx, c) => {
      const a = await this.history.access(tx, c, v, employeeId);
      const org = c.organizationId;
      const may = async (keys: Parameters<ProfileService['can']>[3][]) => a.self || (await Promise.all(keys.map((k) => this.can(tx, c, v, k, employeeId)))).some(Boolean);
      const emp = await tx.employee.findFirstOrThrow({ where: { organizationId: org, id: employeeId }, select: { personId: true } });
      const out: { id: string; kind: 'change' | 'approval' | 'comment'; actorId: string | null; at: Date; text: string }[] = [];
      const TYPE: Record<string, string> = { join: 'the joining', promotion: 'a promotion', transfer: 'a transfer', redesignation: 'a new designation', manager_change: 'a manager change', salary_revision: 'a salary revision', employment_type_change: 'an employment type change', confirmation: 'a confirmation', correction: 'a correction', notice: 'a notice period', notice_withdrawal: 'a resignation withdrawal', exit: 'the exit' };
      const day = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
      const changes = await tx.employeeChange.findMany({ where: { organizationId: org, employeeId }, orderBy: { requestedAt: 'desc' }, take: 20 });
      for (const ch of changes) {
        const what = `${TYPE[ch.changeType] ?? 'a change'} from ${day(ch.effectiveDate)}`;
        out.push({ id: `ch-r-${ch.id}`, kind: 'change', actorId: ch.requestedBy, at: ch.requestedAt, text: `Raised ${what}` });
        if (ch.decidedAt && ['approved', 'scheduled', 'effective', 'rejected'].includes(ch.status)) out.push({ id: `ch-d-${ch.id}`, kind: 'approval', actorId: ch.decidedBy, at: ch.decidedAt, text: `${ch.status === 'rejected' ? 'Rejected' : 'Approved'} ${what}` });
      }
      if (await may(['employee.identity.view', 'employee.identity.manage', 'employee.identity.approve'])) {
        const reqs = await tx.employeeProfileRequest.findMany({ where: { organizationId: org, employeeId }, orderBy: { createdAt: 'desc' }, take: 10 });
        for (const r of reqs) {
          const label = (LABEL[r.kind as Kind] ?? r.kind).toLowerCase();
          out.push({ id: `pr-r-${r.id}`, kind: 'change', actorId: r.requestedBy, at: r.createdAt, text: `Asked to change the ${label}` });
          if (r.decidedAt && (r.status === 'approved' || r.status === 'rejected')) out.push({ id: `pr-d-${r.id}`, kind: 'approval', actorId: r.decidedBy, at: r.decidedAt, text: `${r.status === 'approved' ? 'Approved' : 'Rejected'} the ${label} change` });
        }
      }
      if (await may(['document.view', 'document.manage'])) {
        // Only document classes the viewer may see: Personal with employee.personal.view, Confidential / Special with identity.
        const classes = a.self ? null : ['public', 'internal', ...((await this.can(tx, c, v, 'employee.personal.view', employeeId)) ? ['personal'] : []), ...((await this.can(tx, c, v, 'employee.identity.view', employeeId)) ? ['confidential', 'special'] : [])];
        const allTypes = await tx.documentType.findMany({ where: { OR: [{ organizationId: org }, { organizationId: null }] }, select: { key: true, name: true, sensitivity: true, governedField: true } });
        // Answer 3067: a document that proves a field field access hides from this viewer is not mentioned either.
        const gate = a.self ? null : await this.fieldGate.gate(tx, c, v, employeeId);
        const closed = new Set(allTypes.filter((t) => gate && t.governedField && gate(t.governedField, 'view') === 'hidden').map((t) => t.key));
        const seen = allTypes.filter((t) => (!classes || classes.includes(t.sensitivity)) && !closed.has(t.key)).map((t) => t.key);
        const docs = await tx.document.findMany({ where: { organizationId: org, personId: emp.personId, typeKey: { in: seen } }, orderBy: { createdAt: 'desc' }, take: 10 });
        const name = (k: string) => (allTypes.find((t) => t.key === k)?.name ?? k.replace(/_/g, ' ')).toLowerCase();
        const versions = await tx.documentVersion.findMany({ where: { organizationId: org, documentId: { in: docs.map((d) => d.id) } }, orderBy: { createdAt: 'desc' } });
        for (const d of docs) {
          for (const ver of versions.filter((x) => x.documentId === d.id)) out.push({ id: `dv-${ver.id}`, kind: 'comment', actorId: ver.uploadedBy, at: ver.createdAt, text: `Uploaded the ${name(d.typeKey)}` });
          if (d.verifiedAt) out.push({ id: `dk-${d.id}`, kind: 'approval', actorId: d.verifiedBy, at: d.verifiedAt, text: `${d.status === 'rejected' ? 'Sent back' : 'Verified'} the ${name(d.typeKey)}` });
        }
      }
      if (await may(['letter.issue'])) {
        const letters = await tx.letterIssue.findMany({ where: { organizationId: org, personId: emp.personId, status: { in: ['issued', 'superseded'] } }, orderBy: { issuedAt: 'desc' }, take: 10 });
        for (const l of letters) if (l.issuedAt) out.push({ id: `li-${l.id}`, kind: 'approval', actorId: l.issuedBy, at: l.issuedAt, text: `Issued the ${l.title.split(':')[0].toLowerCase()}${l.referenceNo ? ` (${l.referenceNo})` : ''}` });
      }
      out.sort((x, y) => y.at.getTime() - x.at.getTime());
      const top = out.slice(0, 20);
      const users = await tx.user.findMany({ where: { organizationId: org, id: { in: top.flatMap((e) => (e.actorId ? [e.actorId] : [])) } }, select: { id: true, name: true, email: true } });
      return { entries: top.map((e) => ({ id: e.id, kind: e.kind, actor: e.actorId ? (users.find((u) => u.id === e.actorId)?.name || users.find((u) => u.id === e.actorId)?.email || 'Someone') : null, at: e.at.toISOString(), text: e.text })) };
    });
  }

  // ================= identity / bank / legal name: change with approval (§4.5, YX-SEC-13) =================

  private proposal(kind: Kind, value: ProposedValueDto): Proposal {
    const allowed = KIND_FIELDS[kind];
    const given = (Object.keys(value) as (keyof ProposedValueDto)[]).filter((k) => value[k] !== undefined);
    const extra = given.filter((k) => !allowed.includes(k));
    const missing = allowed.filter((k) => value[k] === undefined);
    if (extra.length || missing.length) throw new BadRequestException(`${LABEL[kind]} takes ${allowed.join(', ')}${extra.length ? `, not ${extra.join(', ')}` : ''}.`);
    const out: Proposal = {};
    // PPL-46: the split's lines are kept as JSON in the sealed proposal.
    for (const k of allowed) out[k] = k === 'split' ? JSON.stringify((value.split ?? []).map((l) => ({ account: l.account, rule: l.rule, value: l.rule === 'remainder' ? 0 : l.value }))) : String(value[k]).trim();
    return out;
  }

  /** What lists show: masked, never the value (P02 §4.4). */
  private display(kind: Kind, p: Proposal): Record<string, string | null> {
    if (kind === 'legal_name') return { legalName: p.legalName ?? null };
    if (BANK[kind]) return { holderName: p.holderName ?? null, ifsc: p.ifsc ?? null, account: maskTail(last4(p.accountNumber ?? '')) };
    if (kind === 'passport') return { value: maskTail(last4(p.passport ?? '')), expiresOn: p.passportExpiresOn ?? null };
    if (kind === INTL) return { country: p.country ?? null, iban: maskShaped('account', last4(p.iban ?? '')), bic: p.bic ?? null, currency: p.currency ?? null };
    if (kind === 'correction') return { field: CORRECTION_LABEL[p.correctionField ?? ''] ?? null, value: p.correctionText ?? null };
    if (kind === SPLIT) return { split: splitText(JSON.parse(p.split ?? '[]') as SplitLine[]) };
    return { value: maskTail(last4(p[kind as Identifier] ?? '')) };
  }

  private async currentDisplay(tx: Tx, c: CompanyContext, employeeId: string, kind: Kind) {
    if (kind === 'correction') return null;
    if (kind === SPLIT) {
      const s = await this.currentSplit(tx, c, employeeId);
      return s ? { split: splitText(s.lines) } : null;
    }
    if (BANK[kind]) {
      const b = await tx.employeeBankAccount.findFirst({ where: { organizationId: c.organizationId, employeeId, purpose: BANK[kind], validTo: null } });
      return b ? { holderName: b.holderName, ifsc: b.ifsc, account: maskTail(b.accountLast4) } : null;
    }
    if (kind === INTL) {
      const b = await tx.employeeIntlBankAccount.findFirst({ where: { organizationId: c.organizationId, employeeId, validTo: null } });
      return b ? { country: b.country, iban: maskShaped('account', b.ibanLast4), bic: b.bic, currency: b.currency } : null;
    }
    const ids = await tx.employeeIdentifiers.findFirst({ where: { organizationId: c.organizationId, employeeId } });
    if (!ids) return null;
    if (kind === 'legal_name') return ids.legalName ? { legalName: ids.legalName } : null;
    const tail = ids[`${kind as Identifier}Last4`];
    if (kind === 'passport') return tail ? { value: maskTail(tail), expiresOn: ids.passportExpiresOn ? isoDate(ids.passportExpiresOn) : null } : null;
    return tail ? { value: maskTail(tail) } : null;
  }

  /** The person themselves, or HR holding employee.identity.manage in scope (raising on their behalf). Step-up at the route. */
  requestChange(ctx: TenantContext, v: Viewer, employeeId: string, dto: ProfileRequestDto) {
    const p = this.proposal(dto.kind, dto.value);
    if (dto.kind === INTL && !p.iban!.startsWith(p.country!)) throw new BadRequestException('The IBAN must be from the country of the account.');
    return this.history.run(ctx, async (tx, c) => {
      const a = await this.history.access(tx, c, v, employeeId);
      if (dto.kind === 'correction' && !a.self) throw new ForbiddenException('A correction is asked for by the person themselves, from their Privacy page.');
      if (!a.self && !(await this.can(tx, c, v, 'employee.identity.manage', employeeId))) throw new ForbiddenException('Raising an identity or bank change for someone else needs employee.identity.manage.');
      // Item 106 (answer 3060): Edit is what lets someone raise this change; a lower cap refuses it.
      const governed = KIND_FIELD[dto.kind];
      if (governed && (await this.fieldGate.gate(tx, c, v, employeeId))(governed, 'edit') !== 'edit') throw new ForbiddenException(`Your company's field access does not let you change: ${fieldOf(governed)?.label ?? governed}.`);
      if (dto.kind === SPLIT) await this.checkSplit(tx, c, employeeId, JSON.parse(p.split!) as SplitLine[]);
      if (await this.sameAsOnFile(tx, c, employeeId, dto.kind, p)) throw new BadRequestException('That is already the value on file.');
      await this.checkProof(tx, c, employeeId, a.self, dto);
      if (dto.effectiveOn && (dto.kind !== 'legal_name' || dto.effectiveOn > todayIst())) throw new BadRequestException('The effective date is for a legal name, on or before today.');
      let row: RequestRow;
      try {
        row = await tx.employeeProfileRequest.create({
          data: {
            organizationId: c.organizationId,
            employeeId,
            kind: dto.kind,
            proposedEnc: this.seal(c, employeeId, JSON.stringify(p)),
            proposedDisplay: this.display(dto.kind, p),
            currentDisplay: (await this.currentDisplay(tx, c, employeeId, dto.kind)) ?? Prisma.DbNull,
            reason: dto.reason?.trim() || null,
            proofDocumentId: dto.proofDocumentId ?? null,
            effectiveOn: dto.effectiveOn ? new Date(`${dto.effectiveOn}T00:00:00Z`) : null,
            requestedBy: c.userId!,
            // YX-SEC-13: the "previous contact" is the one on file now, before anything else changes.
            notifyContacts: await this.contactsOnFile(tx, c, employeeId),
          },
        });
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException(dto.kind === 'correction' ? 'A correction request is already waiting for HR. Wait for the answer in Change requests.' : `A ${LABEL[dto.kind]} change is already waiting for approval.`);
        throw e;
      }
      await audit(tx, c, 'employee.profile_change.requested', 'employee', employeeId, { requestId: row.id, kind: dto.kind, by: a.self ? 'self' : 'hr', proof: Boolean(dto.proofDocumentId) });
      return this.requestView(row, new Map(), new Map(), v, new Map());
    });
  }

  /**
   * PPL-32: the proof must be the person's own document of the kind's type; the company decides whether the person must
   * add one (employee.profile_change.proof). HR raising a change for someone has seen the proof and may attach it.
   */
  private async checkProof(tx: Tx, c: CompanyContext, employeeId: string, self: boolean, dto: ProfileRequestDto) {
    const type = PROOF_TYPE[dto.kind];
    if (!dto.proofDocumentId) {
      if (!self || !type) return;
      const employment = await tx.employment.findFirst({ where: { organizationId: c.organizationId, employeeId }, orderBy: { joinedOn: 'desc' } });
      if ((await settingFor(tx, c, 'employee.profile_change.proof', { legalEntityId: employment?.legalEntityId ?? '' })) === 'required') throw new BadRequestException(`Add the proof for the ${LABEL[dto.kind].toLowerCase()} change.`);
      return;
    }
    const e = await tx.employee.findFirstOrThrow({ where: { organizationId: c.organizationId, id: employeeId }, select: { personId: true } });
    const doc = type && e.personId ? await tx.document.findFirst({ where: { organizationId: c.organizationId, id: dto.proofDocumentId, personId: e.personId, typeKey: type } }) : null;
    if (!doc) throw new BadRequestException('That proof is not a document of this kind on the person\'s record.');
  }

  /** PPL-32: my own page: what is on file now (masked), whether proof is required, how long a new bank account waits. */
  myChangeForm(ctx: TenantContext, v: Viewer) {
    return this.history.run(ctx, async (tx, c) => {
      const own = await this.history.ownEmployeeId(tx, c, v);
      if (!own || v.actingForOther) throw new NotFoundException('You have no employee record in this company.');
      const e = await tx.employee.findFirstOrThrow({ where: { organizationId: c.organizationId, id: own }, select: { personId: true } });
      const employment = await tx.employment.findFirst({ where: { organizationId: c.organizationId, employeeId: own }, orderBy: { joinedOn: 'desc' } });
      const scope = { legalEntityId: employment?.legalEntityId ?? '' };
      const kinds = Object.keys(LABEL) as Kind[];
      const current: Record<string, Awaited<ReturnType<ProfileService["currentDisplay"]>>> = {};
      const gate = await this.fieldGate.gate(tx, c, v, own);
      for (const k of kinds) current[k] = gatedDisplay(await this.currentDisplay(tx, c, own, k), KIND_FIELD[k] ? gate(KIND_FIELD[k]!, 'view') : 'view');
      return {
        employeeId: own,
        personId: e.personId,
        proofRequired: (await settingFor(tx, c, 'employee.profile_change.proof', scope)) === 'required',
        proofTypes: PROOF_TYPE,
        coolingHours: Number(await settingFor(tx, c, 'employee.bank_change.cooling_hours', scope)),
        current,
      };
    });
  }

  /**
   * Lifecycle 6b: identity and bank details a joiner gave in pre-boarding become ordinary change requests on their new
   * record on the joining day, inside that transaction, so the usual approval (maker ≠ checker, cooling hours) applies.
   */
  async raiseIn(tx: Tx, c: CompanyContext, employeeId: string, kind: RequestKind, value: ProposedValueDto, reason: string) {
    // Answer 1050: no bank-detail change while YukthiX has the company contained.
    if (BANK[kind]) await assertNotHeld(tx, c.organizationId, 'bank');
    const p = this.proposal(kind, value);
    if (await this.sameAsOnFile(tx, c, employeeId, kind, p)) return null;
    const row = await tx.employeeProfileRequest.create({
      data: {
        organizationId: c.organizationId,
        employeeId,
        kind,
        proposedEnc: this.seal(c, employeeId, JSON.stringify(p)),
        proposedDisplay: this.display(kind, p),
        currentDisplay: (await this.currentDisplay(tx, c, employeeId, kind)) ?? Prisma.DbNull,
        reason,
        requestedBy: c.userId!,
        notifyContacts: await this.contactsOnFile(tx, c, employeeId),
      },
    });
    await audit(tx, c, 'employee.profile_change.requested', 'employee', employeeId, { requestId: row.id, kind, by: 'preboarding' });
    return row.id;
  }

  private async sameAsOnFile(tx: Tx, c: CompanyContext, employeeId: string, kind: Kind, p: Proposal) {
    if (kind === 'correction') return false;
    // jsonb keeps its own key order: compare the lines rebuilt in one shape.
    if (kind === SPLIT) {
      const shape = (ls: SplitLine[] | undefined) => JSON.stringify((ls ?? []).map((l) => [l.account, l.rule, Number(l.value)]));
      return shape((await this.currentSplit(tx, c, employeeId))?.lines) === shape(JSON.parse(p.split!) as SplitLine[]);
    }
    if (BANK[kind]) {
      const b = await tx.employeeBankAccount.findFirst({ where: { organizationId: c.organizationId, employeeId, purpose: BANK[kind], validTo: null } });
      return Boolean(b && b.accountHash === this.hash(c, 'bank', `${p.ifsc}:${p.accountNumber}`) && b.holderName === p.holderName);
    }
    if (kind === INTL) {
      const b = await tx.employeeIntlBankAccount.findFirst({ where: { organizationId: c.organizationId, employeeId, validTo: null } });
      return Boolean(b && b.ibanHash === this.hash(c, 'iban', p.iban!) && b.bic === p.bic && b.currency === p.currency);
    }
    const ids = await tx.employeeIdentifiers.findFirst({ where: { organizationId: c.organizationId, employeeId } });
    if (kind === 'legal_name') return ids?.legalName === p.legalName;
    // A renewed passport may keep its number: the expiry is part of what is on file.
    if (kind === 'passport') return ids?.passportHash === this.hash(c, 'passport', p.passport!) && (ids?.passportExpiresOn ? isoDate(ids.passportExpiresOn) : null) === p.passportExpiresOn;
    return ids?.[`${kind as Identifier}Hash`] === this.hash(c, kind as Identifier, p[kind as Identifier]!);
  }

  /** P02 §4.3: the queue shows one's own requests and those of the people one's identity keys reach. */
  listRequests(ctx: TenantContext, v: Viewer, status: string | undefined) {
    return this.history.run(ctx, async (tx, c) => {
      const own = await this.history.ownEmployeeId(tx, c, v);
      const today = Prisma.sql`${todayIst()}::date`;
      const reach = (k: 'employee.identity.approve' | 'employee.identity.manage') => this.history.scopeFilter(tx, c, v, k, Prisma.sql`r.employee_id`, today);
      const ids = await tx.$queryRaw<{ id: string }[]>`
        SELECT r.id::text FROM employee_profile_requests r
        WHERE r.organization_id = ${c.organizationId}::uuid ${status ? Prisma.sql`AND r.status = ${status}` : Prisma.empty}
          AND (r.employee_id = ${own}::uuid OR r.requested_by = ${v.userId}::uuid
               OR (${!v.actingForOther} AND (${await reach('employee.identity.approve')} OR ${await reach('employee.identity.manage')})))
        ORDER BY r.created_at DESC LIMIT 300`;
      const rows = await tx.employeeProfileRequest.findMany({ where: { organizationId: c.organizationId, id: { in: ids.map((r) => r.id) } }, orderBy: { createdAt: 'desc' } });
      const people = await tx.employee.findMany({ where: { organizationId: c.organizationId, id: { in: rows.map((r) => r.employeeId) } } });
      const users = await tx.user.findMany({ where: { organizationId: c.organizationId, id: { in: rows.flatMap((r) => [r.requestedBy, r.decidedBy].filter((x): x is string => Boolean(x))) } }, select: { id: true, name: true, email: true } });
      // A new bank account's first pay day after the cooling period (PPL-32 timeline).
      const banks = [
        ...(await tx.employeeBankAccount.findMany({ where: { organizationId: c.organizationId, requestId: { in: rows.map((r) => r.id) } }, select: { requestId: true, usableFrom: true } })),
        ...(await tx.employeeIntlBankAccount.findMany({ where: { organizationId: c.organizationId, requestId: { in: rows.map((r) => r.id) } }, select: { requestId: true, usableFrom: true } })),
      ];
      // Item 106: the queue's before and after values follow the same field access as the record (review 8).
      const gates = await this.fieldGate.gates(tx, c, v, rows.map((r) => r.employeeId));
      return {
        rows: rows.map((r) => {
          const governed = KIND_FIELD[r.kind as Kind];
          const level = governed ? (gates.get(r.employeeId)?.(governed, 'view') ?? 'view') : 'view';
          return this.requestView(
            r,
            new Map(people.map((p) => [p.id, displayName(p)])),
            new Map(users.map((u) => [u.id, u.name || u.email])),
            v,
            new Map(banks.map((b) => [b.requestId!, b.usableFrom])),
            level,
          );
        }),
      };
    });
  }

  private requestView(r: RequestRow, names: Map<string, string>, users: Map<string, string>, v: Viewer, usable: Map<string, Date>, level: Level = 'view') {
    const shown = (d: Prisma.JsonValue | null) => gatedDisplay(d, level);
    return {
      id: r.id,
      employeeId: r.employeeId,
      employeeName: names.get(r.employeeId) ?? null,
      kind: r.kind,
      label: LABEL[r.kind as Kind],
      proposed: shown(r.proposedDisplay),
      current: shown(r.currentDisplay),
      reason: r.reason,
      status: r.status,
      requestedBy: users.get(r.requestedBy) ?? null,
      requestedAt: r.createdAt,
      mine: r.requestedBy === v.userId,
      decidedBy: r.decidedBy ? (users.get(r.decidedBy) ?? null) : null,
      decidedAt: r.decidedAt,
      decisionNote: r.decisionNote,
      overrideReason: r.overrideReason,
      proofDocumentId: r.proofDocumentId,
      effectiveOn: r.effectiveOn ? isoDate(r.effectiveOn) : null,
      usableFrom: usable.get(r.id) ?? null,
    };
  }

  private async pendingRequest(tx: Tx, c: CompanyContext, id: string) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`profile-request:${c.organizationId}:${id}`}))`;
    const r = await tx.employeeProfileRequest.findFirst({ where: { id, organizationId: c.organizationId } });
    if (!r) throw new NotFoundException('Request not found');
    return r;
  }

  /**
   * Decided by HR (founder 21 Oct 2026: bank and identity changes are approved by HR only): the approval grant and HR's
   * identity grant both reach the person; never the requester or the person (YX-SEC-11). Payroll keeps read access.
   */
  private async mayDecide(tx: Tx, c: CompanyContext, v: Viewer, r: RequestRow) {
    if (!(await this.can(tx, c, v, 'employee.identity.approve', r.employeeId)) || !(await this.can(tx, c, v, 'employee.identity.manage', r.employeeId))) throw new NotFoundException('Request not found');
    if (r.requestedBy === c.userId) throw new ForbiddenException('You raised this change, so someone else decides it (YX-SEC-11).');
    if ((await this.history.ownEmployeeId(tx, c, v)) === r.employeeId) throw new ForbiddenException('A change to your own details is decided by someone else (YX-SEC-11).');
    if (r.status !== 'pending') throw new ConflictException(`This request is ${r.status}.`);
  }

  /**
   * Approve: the new value goes on file (a new bank account becomes usable for pay after the cooling period),
   * the person's contact on file is told (YX-SEC-13). A value another active employee already has blocks
   * approval unless a reason is given (YX-EMP-02).
   */
  async approve(ctx: TenantContext, v: Viewer, id: string, note: string | undefined, overrideReason: string | undefined) {
    const result = await this.history.run(ctx, async (tx, c) => {
      const r = await this.pendingRequest(tx, c, id);
      await this.mayDecide(tx, c, v, r);
      const kind = r.kind as Kind;
      const p = JSON.parse(this.open(c, r.employeeId, r.proposedEnc)) as Proposal;
      const conflicts = await this.duplicates(tx, c, v, r.employeeId, kind, p);
      if (conflicts.length && !overrideReason) {
        const who = conflicts.map((x) => (x.employeeCode ? `${x.name} (${x.employeeCode})` : x.name)).join(', ');
        throw new ConflictException({ statusCode: 409, code: 'DUPLICATE_IDENTIFIER', message: `${who} already ${conflicts.length > 1 ? 'have' : 'has'} this ${LABEL[kind]}. Check it, or give a reason to approve anyway.`, conflicts });
      }
      const now = new Date();
      if (BANK[kind]) {
        await assertNotHeld(tx, c.organizationId, 'bank');
        const purpose = BANK[kind];
        const old = await tx.employeeBankAccount.findFirst({ where: { organizationId: c.organizationId, employeeId: r.employeeId, purpose, validTo: null } });
        if (old) await tx.employeeBankAccount.update({ where: { id: old.id }, data: { validTo: now } });
        const employment = await tx.employment.findFirst({ where: { organizationId: c.organizationId, employeeId: r.employeeId }, orderBy: { joinedOn: 'desc' } });
        const hours = Number(await settingFor(tx, c, 'employee.bank_change.cooling_hours', { legalEntityId: employment?.legalEntityId ?? '' }));
        await tx.employeeBankAccount.create({
          data: {
            organizationId: c.organizationId,
            employeeId: r.employeeId,
            purpose,
            holderName: p.holderName!,
            ifsc: p.ifsc!,
            accountEnc: this.seal(c, r.employeeId, p.accountNumber!),
            accountHash: this.hash(c, 'bank', `${p.ifsc}:${p.accountNumber}`),
            accountLast4: last4(p.accountNumber!),
            validFrom: now,
            // The first account has nothing to protect; a replacement waits out the cooling period (§4.5).
            usableFrom: old ? new Date(now.getTime() + hours * 3_600_000) : now,
            requestId: r.id,
          },
        });
      } else if (kind === INTL) {
        const old = await tx.employeeIntlBankAccount.findFirst({ where: { organizationId: c.organizationId, employeeId: r.employeeId, validTo: null } });
        if (old) await tx.employeeIntlBankAccount.update({ where: { id: old.id }, data: { validTo: now } });
        const employment = await tx.employment.findFirst({ where: { organizationId: c.organizationId, employeeId: r.employeeId }, orderBy: { joinedOn: 'desc' } });
        const hours = Number(await settingFor(tx, c, 'employee.bank_change.cooling_hours', { legalEntityId: employment?.legalEntityId ?? '' }));
        await tx.employeeIntlBankAccount.create({
          data: {
            organizationId: c.organizationId,
            employeeId: r.employeeId,
            country: p.country!,
            ibanEnc: this.seal(c, r.employeeId, p.iban!),
            ibanHash: this.hash(c, 'iban', p.iban!),
            ibanLast4: last4(p.iban!),
            bic: p.bic!,
            currency: p.currency!,
            validFrom: now,
            usableFrom: old ? new Date(now.getTime() + hours * 3_600_000) : now,
            requestId: r.id,
          },
        });
      } else if (kind === SPLIT) {
        // PPL-46: the accounts must still be on file; the new split is paid after the cooling period, the old one until then.
        const lines = JSON.parse(p.split!) as SplitLine[];
        await this.checkSplit(tx, c, r.employeeId, lines);
        const employment = await tx.employment.findFirst({ where: { organizationId: c.organizationId, employeeId: r.employeeId }, orderBy: { joinedOn: 'desc' } });
        const hours = Number(await settingFor(tx, c, 'employee.bank_change.cooling_hours', { legalEntityId: employment?.legalEntityId ?? '' }));
        const usableFrom = new Date(now.getTime() + hours * 3_600_000);
        await tx.employeePaySplit.updateMany({ where: { organizationId: c.organizationId, employeeId: r.employeeId, validTo: null }, data: { validTo: usableFrom } });
        await tx.employeePaySplit.create({ data: { organizationId: c.organizationId, employeeId: r.employeeId, lines: lines as unknown as Prisma.InputJsonValue, validFrom: now, usableFrom, requestId: r.id } });
      } else if (kind === 'correction') {
        // PPL-33: HR fixes the data where it lives (its own audited change); approving records that it is done.
      } else {
        const data: Record<string, unknown> =
          kind === 'legal_name'
            ? { legalName: p.legalName }
            : { [`${kind}Enc`]: this.seal(c, r.employeeId, p[kind as Identifier]!), [`${kind}Hash`]: this.hash(c, kind as Identifier, p[kind as Identifier]!), [`${kind}Last4`]: last4(p[kind as Identifier]!), ...(kind === 'passport' ? { passportExpiresOn: new Date(`${p.passportExpiresOn}T00:00:00Z`) } : {}) };
        await tx.employeeIdentifiers.upsert({
          where: { organizationId_employeeId: { organizationId: c.organizationId, employeeId: r.employeeId } },
          create: { organizationId: c.organizationId, employeeId: r.employeeId, ...data },
          update: data,
        });
      }
      await tx.employeeProfileRequest.update({ where: { id }, data: { status: 'approved', decidedBy: c.userId, decidedAt: now, decisionNote: note?.trim() || null, overrideReason: overrideReason?.trim() || null } });
      // YX-SEC-13: the contacts on file when it was raised (a personal email changed since cannot redirect it), and today's.
      const contacts = [...new Set([...r.notifyContacts, ...(await this.contactsOnFile(tx, c, r.employeeId))])];
      await audit(tx, c, 'employee.profile_change.approved', 'employee', r.employeeId, { requestId: id, kind, duplicateOverride: conflicts.length > 0, notified: contacts.length });
      return { id, status: 'approved' as const, kind, contacts, organizationId: c.organizationId };
    });
    // YX-SEC-13: tell the person through the contacts on file before the change (best effort, after commit).
    const corrected = result.kind === 'correction';
    const subject = corrected ? 'Your correction request was done' : `Your ${LABEL[result.kind].toLowerCase()} on file was changed`;
    const html = corrected
      ? `<p>HR finished the correction you asked for on ${todayIst()}. Open Privacy in YukthiX to download your data and check it.</p>`
      : `<p>Your ${LABEL[result.kind].toLowerCase()} on file at work was changed on ${todayIst()} after an approved request.</p><p>If you did not ask for this, contact HR at once.</p>`;
    await Promise.allSettled(result.contacts.map((to) => this.email.send({ to, subject, html, organizationId: result.organizationId }))).catch((e) => this.logger.error(e));
    return { id: result.id, status: result.status };
  }

  /** Work and personal email on file (the "previous contact"); `personal` overrides the stored personal email. */
  private async contactsOnFile(tx: Tx, c: CompanyContext, employeeId: string, personal?: string | null): Promise<string[]> {
    const e = await tx.employee.findFirstOrThrow({ where: { id: employeeId, organizationId: c.organizationId }, select: { workEmail: true } });
    const d = personal === undefined ? await tx.employeePersonalDetails.findFirst({ where: { organizationId: c.organizationId, employeeId }, select: { personalEmail: true } }) : { personalEmail: personal };
    return [...new Set([e.workEmail, d?.personalEmail].filter((x): x is string => Boolean(x)))];
  }

  /** YX-EMP-02: other employees with an open employment holding the same value. Names only for people the approver's view reaches. */
  private async duplicates(tx: Tx, c: CompanyContext, v: Viewer, employeeId: string, kind: Kind, p: Proposal) {
    if (kind === 'legal_name' || kind === 'esic' || (!BANK[kind] && kind !== INTL && !IDENTIFIERS.includes(kind as Identifier))) return [];
    const others = kind === INTL
      ? await tx.$queryRaw<{ id: string }[]>`
          SELECT DISTINCT b.employee_id::text AS id FROM employee_intl_bank_accounts b
          WHERE b.organization_id = ${c.organizationId}::uuid AND b.valid_to IS NULL AND b.employee_id <> ${employeeId}::uuid
            AND b.iban_hash = ${this.hash(c, 'iban', p.iban!)}`
      : BANK[kind]
      ? await tx.$queryRaw<{ id: string }[]>`
          SELECT DISTINCT b.employee_id::text AS id FROM employee_bank_accounts b
          WHERE b.organization_id = ${c.organizationId}::uuid AND b.valid_to IS NULL AND b.employee_id <> ${employeeId}::uuid
            AND b.account_hash = ${this.hash(c, 'bank', `${p.ifsc}:${p.accountNumber}`)}`
      : await tx.$queryRaw<{ id: string }[]>`
          SELECT i.employee_id::text AS id FROM employee_identifiers i
          WHERE i.organization_id = ${c.organizationId}::uuid AND i.employee_id <> ${employeeId}::uuid
            AND ${Prisma.raw(`i.${kind}_hash`)} = ${this.hash(c, kind as Identifier, p[kind as Identifier]!)}`;
    if (!others.length) return [];
    const active = await tx.employment.findMany({ where: { organizationId: c.organizationId, employeeId: { in: others.map((o) => o.id) }, exitedOn: null }, select: { employeeId: true, employeeCode: true } });
    const visible = await this.history.reachedIds(tx, c, v, 'employee.profile.view', active.map((x) => x.employeeId));
    const people = await tx.employee.findMany({ where: { organizationId: c.organizationId, id: { in: [...visible] } } });
    return active.map((x) => {
      const person = people.find((p2) => p2.id === x.employeeId);
      return person ? { employeeId: x.employeeId, name: displayName(person), employeeCode: x.employeeCode } : { employeeId: null, name: 'Another employee', employeeCode: null };
    });
  }

  reject(ctx: TenantContext, v: Viewer, id: string, reason: string) {
    return this.history.run(ctx, async (tx, c) => {
      const r = await this.pendingRequest(tx, c, id);
      await this.mayDecide(tx, c, v, r);
      await tx.employeeProfileRequest.update({ where: { id }, data: { status: 'rejected', decidedBy: c.userId, decidedAt: new Date(), decisionNote: reason.trim() } });
      await audit(tx, c, 'employee.profile_change.rejected', 'employee', r.employeeId, { requestId: id, kind: r.kind });
      return { id, status: 'rejected' };
    });
  }

  /** Withdrawn by whoever raised it, or by the person it is about, while it waits. */
  cancel(ctx: TenantContext, v: Viewer, id: string, reason: string) {
    return this.history.run(ctx, async (tx, c) => {
      const r = await this.pendingRequest(tx, c, id);
      const own = await this.history.ownEmployeeId(tx, c, v);
      if (r.requestedBy !== c.userId && own !== r.employeeId) throw new NotFoundException('Request not found');
      if (r.status !== 'pending') throw new ConflictException(`This request is ${r.status}.`);
      await tx.employeeProfileRequest.update({ where: { id }, data: { status: 'cancelled', decidedBy: c.userId, decidedAt: new Date(), decisionNote: reason.trim() } });
      await audit(tx, c, 'employee.profile_change.cancelled', 'employee', r.employeeId, { requestId: id, kind: r.kind });
      return { id, status: 'cancelled' };
    });
  }

  // ================= Additional details: the company's own employee fields (PPL-03, P18) =================
  /**
   * Which data classes of the company's employee fields the viewer reads and edits on this person (P02 §4.4), the
   * same rules as the record's own fields: Public to anyone the directory serves (colleagues too); Internal to the
   * person and those who may open the record (HR in scope, managers); Personal to the person and
   * employee.personal.view; Confidential to the person and employee.identity.view, masked. HR edits with
   * employee.profile.edit what they read; the person edits their own Personal fields (§4.5). Anyone else: 404.
   */
  private async fieldAccess(tx: Tx, c: CompanyContext, v: Viewer, employeeId: string) {
    let a: Awaited<ReturnType<EmployeeHistoryService['access']>> | null = null;
    try {
      a = await this.history.access(tx, c, v, employeeId);
    } catch (e) {
      if (!(e instanceof NotFoundException)) throw e;
      // A colleague: the person must exist and the viewer be served by the directory (HR or an employee here).
      const exists = await tx.employee.findFirst({ where: { id: employeeId, organizationId: c.organizationId }, select: { id: true } });
      if (!exists || !(has(v, 'employee.profile.view') || (await this.history.ownEmployeeId(tx, c, v)))) throw e;
    }
    const self = Boolean(a?.self);
    const read = new Set<CustomFieldDataClass>(['public']);
    if (a && (self || covers(a.periods, todayIst()))) read.add('internal');
    if (self || (await this.can(tx, c, v, 'employee.personal.view', employeeId))) read.add('personal');
    if (self || (await this.can(tx, c, v, 'employee.identity.view', employeeId))) read.add('confidential');
    // Question 3080: Special company fields need their own key over the person (the person sees their own masked).
    if (self || (await this.can(tx, c, v, SPECIAL_FIELDS_KEY as Parameters<EmployeeHistoryService['reaches']>[3], employeeId))) read.add('special');
    const edit = new Set<CustomFieldDataClass>();
    if (!v.actingForOther) {
      if (self) edit.add('personal');
      else if (await this.can(tx, c, v, 'employee.profile.edit', employeeId)) read.forEach((k) => edit.add(k));
    }
    return { self, read, edit };
  }

  private async employeeFields(tx: Tx, c: CompanyContext) {
    return tx.customFieldDefinition.findMany({ where: { organizationId: c.organizationId, entityType: 'employee', archivedAt: null }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] });
  }

  /**
   * YX-EMP-03: what the viewer gets on each company field (P02 applies by data class, as on built-in fields): the baseline from its data class (edit, view, or masked for
   * Confidential), then the company's field access cap (item 106, answer 3061) through the one gate.
   */
  private async customLevels(tx: Tx, c: CompanyContext, v: Viewer, employeeId: string, access: { self: boolean; read: Set<CustomFieldDataClass>; edit: Set<CustomFieldDataClass> }) {
    const gate = await this.fieldGate.gate(tx, c, v, employeeId);
    const defs = await this.employeeFields(tx, c);
    return defs
      .map((d) => {
        const cls = d.dataClass as CustomFieldDataClass;
        // Special: the person their own masked (as Aadhaar); in full only with the key (the floor holds the rest).
        const baseline: Level = !access.read.has(cls) ? 'hidden' : cls === 'special' && access.self ? 'masked' : access.edit.has(cls) ? 'edit' : cls === 'confidential' ? 'masked' : 'view';
        return { d, level: gate(`custom:${d.id}`, baseline) };
      })
      .filter((x) => x.level !== 'hidden');
  }

  private async fieldsView(tx: Tx, c: CompanyContext, v: Viewer, employeeId: string, access: { self: boolean; read: Set<CustomFieldDataClass>; edit: Set<CustomFieldDataClass> }) {
    const levels = await this.customLevels(tx, c, v, employeeId, access);
    const defs = levels.map((x) => x.d);
    if (!defs.length) return { fields: [] };
    // Only the values of the fields the viewer may read are fetched at all.
    const rows = await tx.customFieldValue.findMany({ where: { organizationId: c.organizationId, entityType: 'employee', entityId: employeeId, definitionId: { in: defs.map((d) => d.id) } } });
    const values = serializeCustomFieldValues(rows, defs as CustomFieldDefinitionLite[]);
    // Question 3080: a Special value is opened only for a viewer who reads it in full; anyone else gets its mask.
    const sealed = (d: (typeof defs)[number], level: Level) => {
      const r = rows.find((x) => x.definitionId === d.id);
      if (!r?.valueEncrypted) return null;
      return level === 'masked' ? r.valueMask : openCustomValue(this.crypto, c.organizationId, d.id, employeeId, r.valueEncrypted);
    };
    const opened = defs.filter((d, i) => d.dataClass === 'special' && levels[i].level !== 'masked' && rows.some((r) => r.definitionId === d.id && r.valueEncrypted));
    if (opened.length && !access.self) await audit(tx, c, 'employee.custom_fields.special_viewed', 'employee', employeeId, { fields: opened.map((d) => d.key) });
    return {
      fields: defs.map((d, i) => {
        if (d.dataClass === 'special') {
          return { id: d.id, label: d.label, fieldType: d.fieldType, options: d.optionsJson ? (JSON.parse(d.optionsJson) as string[]) : null, required: d.required, dataClass: d.dataClass, value: sealed(d, levels[i].level), canEdit: levels[i].level === 'edit' };
        }
        const value = values[i].value;
        return {
          id: d.id,
          label: d.label,
          fieldType: d.fieldType,
          options: d.optionsJson ? (JSON.parse(d.optionsJson) as string[]) : null,
          required: d.required,
          dataClass: d.dataClass,
          // Confidential (always), or capped to Masked: the last four only, like PAN and bank (P02 §4.4 masked level).
          // A date or a choice shows a fixed mark (its last four would give it away).
          value: value === null || !(d.dataClass === 'confidential' || levels[i].level === 'masked') ? value : d.fieldType === 'date' || d.fieldType === 'select' ? '••••' : maskTail(last4(String(value))),
          canEdit: levels[i].level === 'edit',
        };
      }),
    };
  }

  customFields(ctx: TenantContext, v: Viewer, employeeId: string) {
    return this.history.run(ctx, async (tx, c) => this.fieldsView(tx, c, v, employeeId, await this.fieldAccess(tx, c, v, employeeId)));
  }

  /** Sets the given fields only; each must be one the viewer edits. Audited with the field keys, never values (P08). */
  setCustomFields(ctx: TenantContext, v: Viewer, employeeId: string, dto: CustomFieldValuesDto) {
    return this.history.run(ctx, async (tx, c) => {
      const ids = Object.keys(dto.values);
      // Security review (3080): the definitions are locked while the values are written, so a field made Special at the
      // same moment waits, and this save then reads its new class (and seals the value).
      const uuids = ids.filter((x) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x));
      if (uuids.length) await tx.$queryRaw`SELECT id FROM custom_field_definitions WHERE organization_id = ${c.organizationId}::uuid AND id = ANY(${uuids}::uuid[]) FOR SHARE`;
      const access = await this.fieldAccess(tx, c, v, employeeId);
      const defs = (await this.customLevels(tx, c, v, employeeId, access)).filter((x) => ids.includes(x.d.id) && x.level === 'edit').map((x) => x.d);
      // Unknown, archived, hidden and read-only fields get one answer, so a field's existence is not leaked.
      if (!ids.length || defs.length !== ids.length) throw new ForbiddenException('You may not change one or more of these fields.');
      await upsertCustomFieldValues(tx, c.organizationId, 'employee', employeeId, defs as CustomFieldDefinitionLite[], dto.values, (d, v) => (defs.find((x) => x.id === d.id)?.dataClass === 'special' ? sealCustomValue(this.crypto, c.organizationId, d, employeeId, v) : null));
      await audit(tx, c, 'employee.custom_fields.updated', 'employee', employeeId, { fields: defs.map((d) => d.key), by: access.self ? 'self' : 'hr' });
      return this.fieldsView(tx, c, v, employeeId, access);
    });
  }

  // ================= my data (PPL-33) =================

  /**
   * My data as a file: what my record holds about me (identifiers masked, as the record shows them; the full value is a
   * recorded reveal on the record), my documents and letters (not their files), my change requests and who viewed my
   * sensitive data. Recorded in the audit log.
   */
  async myData(ctx: TenantContext, v: Viewer) {
    const own = await this.history.run(ctx, (tx, c) => this.history.ownEmployeeId(tx, c, v));
    if (!own || v.actingForOther) throw new NotFoundException('You have no employee record in this company.');
    const p = await this.profile(ctx, v, own);
    const requests = (await this.listRequests(ctx, v, undefined)).rows.filter((r) => r.employeeId === own);
    const access = await this.accessLog(ctx, v);
    return this.history.run(ctx, async (tx, c) => {
      const org = c.organizationId;
      const docs = p.personId ? await tx.document.findMany({ where: { organizationId: org, personId: p.personId }, orderBy: { createdAt: 'asc' }, select: { typeKey: true, status: true, expiresOn: true, createdAt: true } }) : [];
      const types = await this.docTypeNames(tx, org, docs.map((d) => d.typeKey));
      const letters = p.personId ? await tx.letterIssue.findMany({ where: { organizationId: org, personId: p.personId, status: 'issued' }, orderBy: { issuedAt: 'asc' }, select: { title: true, referenceNo: true, issuedAt: true } }) : [];
      // Answer check 3109: the private notes this person wrote about colleagues are their own data, so they get them.
      // Notes others wrote about them are not included (whether the subject must get them is open with the lawyer).
      const notes = c.userId ? await tx.perfPersonNote.findMany({ where: { organizationId: org, authorUserId: c.userId }, orderBy: { createdAt: 'asc' }, select: { employeeId: true, text: true, createdAt: true, updatedAt: true } }) : [];
      const about = new Map((await tx.employee.findMany({ where: { organizationId: org, id: { in: [...new Set(notes.map((n) => n.employeeId))] } }, select: { id: true, givenName: true, familyName: true, preferredName: true } })).map((e) => [e.id, [e.preferredName ?? e.givenName, e.familyName].filter(Boolean).join(' ')]));
      await audit(tx, c, 'employee.data.exported', 'employee', own, {});
      return {
        company: access.company,
        exportedOn: todayIst(),
        name: p.name,
        employeeCode: p.employeeCode,
        joinedOn: p.joinedOn,
        work: p.work ?? null,
        personal: p.personal,
        identity: p.identity,
        documents: docs.map((d) => ({ type: types.get(d.typeKey) ?? d.typeKey, status: d.status, addedOn: isoDate(d.createdAt), expiresOn: d.expiresOn ? isoDate(d.expiresOn) : null })),
        letters: letters.map((l) => ({ title: l.title, reference: l.referenceNo, issuedOn: l.issuedAt ? isoDate(l.issuedAt) : null })),
        changeRequests: requests.map((r) => ({ change: r.label, status: r.status, askedOn: isoDate(r.requestedAt), decidedOn: r.decidedAt ? isoDate(r.decidedAt) : null })),
        privateNotesIWrote: notes.map((n) => ({ about: about.get(n.employeeId) ?? 'Someone who has left', note: n.text, writtenOn: isoDate(n.createdAt), changedOn: n.updatedAt > n.createdAt ? isoDate(n.updatedAt) : null })),
        viewedBy: access.entries.map((e) => ({ who: e.who, role: e.role, what: e.what, context: e.context, at: e.at.toISOString() })),
      };
    });
  }

  /** Document type names: the shared types, then the company's own (which win). */
  private async docTypeNames(tx: Tx, org: string, keys: string[]) {
    const rows = await tx.documentType.findMany({ where: { key: { in: keys }, OR: [{ organizationId: null }, { organizationId: org }] }, orderBy: { organizationId: { sort: 'asc', nulls: 'first' } }, select: { key: true, name: true } });
    return new Map(rows.map((t) => [t.key, t.name]));
  }

  // ================= PPL-46 split pay =================

  /** The split paid now or next (the newest row; usableFrom says from when). */
  private async currentSplit(tx: Tx, c: CompanyContext, employeeId: string) {
    const s = await tx.employeePaySplit.findFirst({ where: { organizationId: c.organizationId, employeeId, validTo: null } });
    return s ? { lines: s.lines as unknown as SplitLine[], usableFrom: s.usableFrom } : null;
  }

  /** The person's accounts a split can use: the salary and reimbursement accounts in India and the account abroad. */
  private async splitAccounts(tx: Tx, c: CompanyContext, employeeId: string) {
    const org = c.organizationId;
    const banks = await tx.employeeBankAccount.findMany({ where: { organizationId: org, employeeId, validTo: null } });
    const abroad = await tx.employeeIntlBankAccount.findFirst({ where: { organizationId: org, employeeId, validTo: null } });
    const out: { account: SplitAccount; label: string; usableFrom: Date }[] = [];
    for (const purpose of ['salary', 'reimbursement'] as const) {
      const b = banks.find((x) => x.purpose === purpose);
      if (b) out.push({ account: purpose, label: `${SPLIT_LABEL[purpose]} · ${b.ifsc} · ${maskTail(b.accountLast4)}`, usableFrom: b.usableFrom });
    }
    if (abroad) out.push({ account: 'abroad', label: `${SPLIT_LABEL.abroad} · ${maskShaped('account', abroad.ibanLast4)} · ${abroad.currency}`, usableFrom: abroad.usableFrom });
    return out;
  }

  /** The last approved payslip's net pay (a server-side check: the pay guard opens to the person's entity only for it). */
  private async lastNet(tx: Tx, c: CompanyContext, employeeId: string) {
    const job = await tx.employment.findFirst({ where: { organizationId: c.organizationId, employeeId }, orderBy: { joinedOn: 'desc' }, select: { legalEntityId: true } });
    if (!job) return null;
    const s = await withPayScope(tx, [job.legalEntityId], () => tx.payslip.findFirst({ where: { organizationId: c.organizationId, employeeId, status: 'approved' }, orderBy: { periodStart: 'desc' }, select: { net: true } }));
    return s?.net ?? null;
  }

  /** Every account of the split is on file, and the split fits the last net pay (the designed OverSplit message). */
  private async checkSplit(tx: Tx, c: CompanyContext, employeeId: string, lines: SplitLine[]) {
    const on = await this.splitAccounts(tx, c, employeeId);
    const missing = lines.find((l) => !on.some((a) => a.account === l.account));
    if (missing) throw new BadRequestException(`There is no ${SPLIT_LABEL[missing.account].toLowerCase()} on file. Add it first, then split pay.`);
    const net = await this.lastNet(tx, c, employeeId);
    // No payslip yet: only the shape is checked; payroll never pays more than the net (fixed amounts in order).
    const r = splitAmounts(net ?? Number.MAX_SAFE_INTEGER, lines, true);
    if (!r.ok) throw new BadRequestException({ statusCode: 400, code: r.error.startsWith('Fixed amounts') ? 'OVER_SPLIT' : 'BAD_SPLIT', message: r.error });
  }

  /** PPL-46: the split page: the accounts a split can use, the split now, and (for the person, or pay keys) the last net. */
  paySplit(ctx: TenantContext, v: Viewer, employeeId: string) {
    return this.history.run(ctx, async (tx, c) => {
      const a = await this.history.access(tx, c, v, employeeId);
      if (v.actingForOther || (!a.self && !(await this.can(tx, c, v, 'employee.identity.manage', employeeId)))) throw new NotFoundException('Not found');
      const pay = a.self || (await this.can(tx, c, v, 'employee.salary.view', employeeId));
      const net = pay ? await this.lastNet(tx, c, employeeId) : null;
      if (net && !a.self) await audit(tx, c, 'employee.pay.viewed', 'employee', employeeId, { what: 'split' });
      const current = await this.currentSplit(tx, c, employeeId);
      const waiting = await tx.employeeProfileRequest.count({ where: { organizationId: c.organizationId, employeeId, kind: SPLIT, status: 'pending' } });
      return { accounts: await this.splitAccounts(tx, c, employeeId), current, waiting: waiting > 0, net: net ? Number(net) : null };
    });
  }

  // ================= PPL-33 nominee for my data rights =================

  private async ownRecord(tx: Tx, c: CompanyContext, v: Viewer) {
    const own = await this.history.ownEmployeeId(tx, c, v);
    if (!own || v.actingForOther) throw new NotFoundException('You have no employee record in this company.');
    return own;
  }

  private nomineeView(n: Prisma.PrivacyNomineeGetPayload<object> | null) {
    return n ? { name: n.name, relation: n.relation, email: n.email, phone: n.phone, since: n.createdAt.toISOString() } : null;
  }

  /** My nominee (DPDP Act 2023, s.14: who acts for me on my data if I die or cannot act). */
  myNominee(ctx: TenantContext, v: Viewer) {
    return this.history.run(ctx, async (tx, c) => {
      const own = await this.ownRecord(tx, c, v);
      return { nominee: this.nomineeView(await tx.privacyNominee.findFirst({ where: { organizationId: c.organizationId, employeeId: own, endedAt: null } })) };
    });
  }

  /** Name (or replace) my nominee: the old row ends, never deleted; audited without the contact details. */
  setNominee(ctx: TenantContext, v: Viewer, dto: PrivacyNomineeDto) {
    if (!dto.email && !dto.phone) throw new BadRequestException('Give an email or a phone number to reach your nominee.');
    return this.history.run(ctx, async (tx, c) => {
      const own = await this.ownRecord(tx, c, v);
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`privacy-nominee:${c.organizationId}:${own}`}))`;
      const me = await tx.employee.findFirstOrThrow({ where: { organizationId: c.organizationId, id: own } });
      if (displayName(me).toLowerCase() === dto.name.trim().toLowerCase()) throw new BadRequestException('Nominate someone other than yourself.');
      const ended = await tx.privacyNominee.updateMany({ where: { organizationId: c.organizationId, employeeId: own, endedAt: null }, data: { endedAt: new Date(), endedBy: v.userId } });
      const n = await tx.privacyNominee.create({ data: { organizationId: c.organizationId, employeeId: own, name: dto.name.trim(), relation: dto.relation.trim(), email: dto.email?.trim() || null, phone: dto.phone?.trim() || null, createdBy: v.userId! } });
      await audit(tx, c, 'privacy.nominee.set', 'employee', own, { replaced: ended.count > 0 });
      return { nominee: this.nomineeView(n) };
    });
  }

  removeNominee(ctx: TenantContext, v: Viewer) {
    return this.history.run(ctx, async (tx, c) => {
      const own = await this.ownRecord(tx, c, v);
      const n = await tx.privacyNominee.updateMany({ where: { organizationId: c.organizationId, employeeId: own, endedAt: null }, data: { endedAt: new Date(), endedBy: v.userId } });
      if (!n.count) throw new NotFoundException('You have no nominee to remove.');
      await audit(tx, c, 'privacy.nominee.removed', 'employee', own, {});
      return { nominee: null };
    });
  }

  // ================= who accessed my data (P02 §7, P08) =================

  /** Views of the signed-in person's Confidential / Special data by others; the company may hide the list (never the recording). */
  accessLog(ctx: TenantContext, v: Viewer) {
    return this.history.run(ctx, async (tx, c) => {
      const own = await this.history.ownEmployeeId(tx, c, v);
      if (!own) throw new NotFoundException('You have no employee record in this company.');
      const org = c.organizationId;
      const company = (await tx.organization.findUniqueOrThrow({ where: { id: org }, select: { name: true } })).name;
      const enabled = (await settingFor(tx, c, 'privacy.who_accessed', { legalEntityId: '' })) === 'on';
      // PPL-33: how long each class is kept after the person leaves (company policy, per legal entity), in years.
      const entity = (await tx.employment.findFirst({ where: { organizationId: org, employeeId: own }, orderBy: { joinedOn: 'desc' }, select: { legalEntityId: true } }))?.legalEntityId ?? '';
      const years = async (key: string) => Number(await settingFor(tx, c, key, { legalEntityId: entity }));
      const retention = { internal: await years('privacy.retention.internal_years'), personal: await years('privacy.retention.personal_years'), confidential: await years('payroll.document_retention_years'), special: await years('privacy.retention.special_years') };
      if (!enabled) return { enabled, company, retention, entries: [] };
      // PPL-33: looks at my Confidential documents (PAN card, bank proof…) count too.
      const me = await tx.employee.findFirstOrThrow({ where: { organizationId: org, id: own }, select: { personId: true } });
      const docs = me.personId ? await tx.document.findMany({ where: { organizationId: org, personId: me.personId }, select: { id: true, typeKey: true } }) : [];
      const types = await this.docTypeNames(tx, org, docs.map((d) => d.typeKey));
      const rows = await tx.auditLog.findMany({
        where: {
          organizationId: org,
          OR: [
            { entityType: 'employee', entityId: own, action: { in: [...SENSITIVE_VIEW_ACTIONS] } },
            { entityType: 'document', entityId: { in: docs.map((d) => d.id) }, action: 'document.viewed' },
          ],
          NOT: { actorUserId: v.userId },
        },
        orderBy: { createdAt: 'desc' },
        take: 200,
      });
      // Who they are to me: my manager, else their designation today.
      const actors = [...new Set(rows.map((r) => r.actorUserId).filter((x): x is string => Boolean(x)))];
      const staff = await tx.employee.findMany({ where: { organizationId: org, userId: { in: actors } }, select: { id: true, userId: true } });
      const mine = await tx.employment.findFirst({ where: { organizationId: org, employeeId: own, exitedOn: null }, select: { id: true } });
      const myManager = mine ? (await tx.employeeAssignment.findFirst({ where: { organizationId: org, employmentId: mine.id, supersededAt: null }, orderBy: { validFrom: 'desc' }, select: { managerEmployeeId: true } }))?.managerEmployeeId : null;
      const jobs = await tx.employment.findMany({ where: { organizationId: org, employeeId: { in: staff.map((s) => s.id) }, exitedOn: null }, select: { id: true, employeeId: true } });
      const now = await tx.employeeAssignment.findMany({ where: { organizationId: org, employmentId: { in: jobs.map((j) => j.id) }, supersededAt: null }, orderBy: { validFrom: 'asc' }, select: { employmentId: true, designationId: true } });
      const titles = new Map((await tx.designation.findMany({ where: { organizationId: org, id: { in: now.map((a) => a.designationId).filter((x): x is string => Boolean(x)) } }, select: { id: true, name: true } })).map((d) => [d.id, d.name]));
      // The latest assignment wins (ordered oldest first).
      const titleOf = new Map(now.map((a) => [jobs.find((j) => j.id === a.employmentId)!.employeeId, a.designationId ? (titles.get(a.designationId) ?? null) : null]));
      const roleOf = (userId: string | null) => {
        const s = staff.find((x) => x.userId === userId);
        if (!s) return null;
        return s.id === myManager ? 'Your manager' : (titleOf.get(s.id) ?? null);
      };
      const docType = new Map(docs.map((d) => [d.id, types.get(d.typeKey) ?? 'A document']));
      return {
        enabled,
        company,
        retention,
        entries: rows.map((r) => {
          const meta = r.metadataJson ? (JSON.parse(r.metadataJson) as Record<string, unknown>) : {};
          const doc = r.entityType === 'document';
          return {
            id: r.id,
            at: r.createdAt,
            who: r.actorName || r.actorEmail || 'YukthiX system',
            role: roleOf(r.actorUserId),
            what: doc ? docType.get(r.entityId!)! : r.action === 'employee.pay.viewed' ? 'Pay' : r.action === 'employee.aadhaar.viewed' ? 'Aadhaar' : r.action === 'employee.identity_checks.viewed' ? 'Identity checks' : r.action === 'employee.disability.viewed' ? 'Disability declaration' : r.action === 'compliance.declaration.viewed' ? 'Annual declaration (holdings and related persons)' : r.action === 'employee.custom_fields.special_viewed' ? 'Special company fields' : (FIELD_LABEL[String(meta.field)] ?? 'Identity details'),
            context: doc ? 'Your documents' : r.action === 'employee.pay.viewed' ? (PAY_CONTEXT[String(meta.what)] ?? 'Your record') : r.action === 'employee.identity_checks.viewed' ? 'The identity panel on your record' : r.action === 'employee.disability.viewed' ? 'Disability declarations list' : r.action === 'compliance.declaration.viewed' ? 'Compliance review' : 'Shown in full on your record',
            className: ['employee.aadhaar.viewed', 'employee.identity_checks.viewed', 'employee.disability.viewed', 'employee.custom_fields.special_viewed'].includes(r.action) ? 'special' : 'confidential',
          };
        }),
      };
    });
  }
}
