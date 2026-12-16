// What the lifecycle batch-6a API returns (apps/api/src/lifecycle, apps/api/src/documents). The screens stay
// presentational; the API checks every call.

export type { LoadState } from '../../org/types';

export type TaskStatus = 'waiting' | 'open' | 'done' | 'skipped' | 'cancelled';
export type TaskKind = 'tick' | 'form' | 'document' | 'letter' | 'desk_request' | 'read' | 'watch' | 'survey';
/** 6f: life events run on the same engine as joining and leaving (design §7.5). */
export type LifeEventKind = 'new_manager' | 'transfer' | 'parental_leave' | 'return_to_work';
export type JourneyKind = 'onboarding' | 'offboarding' | LifeEventKind;
export const JOURNEY_KIND_LABEL: Record<JourneyKind, string> = { onboarding: 'Joining', offboarding: 'Leaving', new_manager: 'New manager', transfer: 'Transfer', parental_leave: 'Parental leave', return_to_work: 'Return to work' };
/** 6f read / watch / quick-survey content (the API checks it when a checklist is saved). */
export interface TaskContent {
  text?: string;
  url?: string;
  minutes?: number;
  questions?: string[];
}
export type OwnerType = 'hr' | 'it' | 'admin' | 'finance' | 'payroll' | 'manager' | 'person' | 'user' | 'group' | 'buddy';

export interface FormFieldDef {
  key: string;
  type: string;
  label: string;
  help?: string;
  required?: boolean;
  min?: number;
  max?: number;
  options?: { value: string; label: string }[];
}
export interface FormDef {
  sections: { id: string; title?: string; fields: FormFieldDef[] }[];
  rules: unknown[];
}

export interface JourneyTask {
  id: string;
  key: string;
  title: string;
  kind: TaskKind;
  ownerType: OwnerType;
  ownerLabel: string;
  assignee: string | null;
  dueOn: string;
  dueOffsetDays: number;
  status: TaskStatus;
  overdue: boolean;
  required: boolean;
  locked: boolean;
  form: FormDef | null;
  /** Document tasks: the document type asked for. */
  documentType: string | null;
  /** The person's document for a document task, when one is in: "uploaded" waits for HR to verify, "rejected" needs another file. */
  documentStatus?: string | null;
  /** Letter tasks: the letter type HR issues (6b: the task closes from the issued letter). */
  letterType?: string | null;
  answers: Record<string, unknown> | null;
  /** Read / watch / survey steps (6f). */
  content?: TaskContent | null;
  link: { type: string; id: string } | null;
  completedAt: string | null;
  completedBy: string | null;
  skipReason: string | null;
  canComplete: boolean;
  canSkip: boolean;
  version: number;
  /** My tasks only. */
  journeyId?: string;
  journeyKind?: JourneyKind;
  person?: string;
  /** My tasks only: whose checklist, so HR can upload or issue the letter from here (PPL-47). */
  personId?: string;
  subject?: { type: string; id: string };
  anchorOn?: string;
}

export interface Journey {
  id: string;
  kind: JourneyKind;
  person: string;
  personId: string;
  subjectType: string;
  subjectId: string;
  anchorOn: string;
  status: 'active' | 'done' | 'cancelled';
  progress: number;
  template: string;
  /** PPL-15: an onboarding's joiner: still to join, joined (marked so), or cancelled with the outcome. */
  joiner?: { status: string; outcome: string | null; joined: boolean } | null;
  owner: string | null;
  canManage: boolean;
  /** PPL-13: a task owner or the joiner's manager gets only their own tasks, out of `taskTotal`. */
  ownTasksOnly?: boolean;
  taskTotal?: number;
  today: string;
  tasks: JourneyTask[];
}

export interface MyTasks {
  today: string;
  tasks: JourneyTask[];
}

/** 6f "Your first 30 days" (design §7.6): the new hire's own steps by when they fall. */
export interface FirstThirtyDays {
  journeyId: string;
  joinedOn: string;
  date: string;
  day: number;
  manager: string | null;
  buddy: string | null;
  done: number;
  today: JourneyTask[];
  week: JourneyTask[];
  month: JourneyTask[];
}

/** 6f People › Life events. */
export interface LifeJourneyRow {
  id: string;
  kind: LifeEventKind;
  kindLabel: string;
  person: string;
  anchorOn: string;
  progress: number;
}

export interface Joiner {
  id: string;
  /** PPL-15: the accepted offer's requisition (its job) and whether it holds a headcount-plan slot (the joiner record only). */
  requisition?: { title: string; planned: boolean } | null;
  personId: string;
  name: string;
  email: string | null;
  joiningOn: string;
  status: 'invited' | 'joined' | 'cancelled';
  source: 'direct' | 'import' | 'offer';
  location: string;
  department: string | null;
  designation: string | null;
  manager: string | null;
  journeyId: string | null;
  departmentId: string | null;
  designationId: string | null;
  employmentTypeId: string | null;
  progress: number;
  openTasks: number;
  overdueTasks: number;
  version: number;
  /** The next open task (the board card's next step) and the day the joiner was added. */
  nextTask?: { title: string; dueOn: string; ownerType: OwnerType } | null;
  addedOn?: string;
  /** 6e */
  personType?: 'new' | 'rehire';
  batchId?: string | null;
  buddyEmployeeId?: string | null;
  managerEmployeeId?: string | null;
}

export interface JoinerBoard {
  today: string;
  canAdd: boolean;
  joiners: Joiner[];
}

export interface Choice {
  value: string;
  label: string;
}
/** Where a joiner can be placed: entities, their locations, and the structure masters. */
export interface JoinerPlaces {
  entities: Choice[];
  locations: (Choice & { entityId: string })[];
  departments: Choice[];
  designations: Choice[];
  employmentTypes: Choice[];
  managers: Choice[];
}

export interface JoinerInput {
  givenName: string;
  familyName: string | null;
  email: string | null;
  phone: string | null;
  joiningOn: string;
  legalEntityId: string;
  locationId: string;
  departmentId: string | null;
  designationId: string | null;
  employmentTypeId: string | null;
  managerEmployeeId: string | null;
}

export interface ImportResult {
  committed: boolean;
  added: number;
  rows: { line: number; name: string; joiningOn: string | null; ok: boolean; problem: string | null }[];
}

export interface QueueDocument {
  id: string;
  personId: string;
  person?: string;
  typeKey: string;
  typeName: string;
  sensitivity: string;
  status: 'requested' | 'uploaded' | 'verified' | 'rejected' | 'expired';
  expiresOn: string | null;
  rejectReason: string | null;
  file: { name: string; scanStatus: 'pending' | 'clean' | 'infected'; size: number } | null;
  uploadedAt?: string | null;
  /** Who uploaded the current file (HR or the person). */
  uploadedBy?: string | null;
  verifiedAt?: string | null;
  /** How many files were uploaded over time (a person's documents). */
  versions?: number;
  version: number;
  /** Answer 3067: on file, but field access keeps its file closed to this viewer. */
  masked?: boolean;
}

export interface TemplateTask {
  key: string;
  title: string;
  ownerType: OwnerType;
  ownerLabel?: string;
  ownerUserId: string | null;
  ownerGroupId: string | null;
  kind: TaskKind;
  config: Record<string, unknown>;
  dueOffsetDays: number;
  dependsOn: string[];
  required: boolean;
  locked: boolean;
}
export interface JourneyTemplate {
  id: string;
  kind: JourneyKind;
  name: string;
  legalEntityId: string | null;
  locationId: string | null;
  departmentId: string | null;
  /** T2-F item 43: the employment type it applies to (null = any). */
  employmentTypeId?: string | null;
  starterKey: string | null;
  active: boolean;
  version: number;
  tasks: TemplateTask[];
}
export interface JourneyTemplates {
  templates: JourneyTemplate[];
  starters: { key: string; kind: JourneyKind; name: string; summary: string; tasks: number; copied: boolean }[];
}

// ------------------------------------------------------------------------------------------ batch 6b

export type SectionKey = 'personal' | 'identity' | 'bank' | 'emergency' | 'nominees' | 'tax';

export interface PortalAnswers {
  personal: { dateOfBirth: string; gender: string; addressLine1: string; addressLine2?: string; city: string; stateCode: string; postalCode: string } | null;
  identity: { legalName: string; pan: string; aadhaar: string | null; uan: string | null } | null;
  bank: { holderName: string; account: string; ifsc: string } | null;
  emergency: { name: string; relation: string; phone: string } | null;
  nominees: PortalNominee[] | null;
  /** previousIncome: Form 12B, income from an earlier employer this financial year (whole rupees). */
  tax: { regime: 'new' | 'old'; previousIncome?: { grossSalary: number; tds: number } | null } | null;
}

/** A nominee's share per scheme (T9-01): PF, gratuity and group insurance; each scheme adds up to 100. */
export interface PortalNominee {
  name: string;
  relation: string;
  dateOfBirth?: string | null;
  pf: number;
  gratuity: number;
  insurance: number;
}

export interface Letter {
  id: string;
  title: string;
  letterType: string;
  personId: string;
  person?: string;
  referenceNo: string | null;
  verifyCode: string | null;
  status: 'draft' | 'discarded' | 'pending_approval' | 'rejected' | 'held' | 'rendering' | 'awaiting_signature' | 'issued' | 'superseded' | 'withdrawn' | 'recalled';
  /** PPL-28: a held letter (HR's register only): who held it, when and why. */
  hold?: { reason: string; by: string | null; at: string | null } | null;
  /** Answer 3325 (3): when a scanned paper-signed copy was kept (opened once its virus check passed). */
  paperAt?: string | null;
  /** Answer 3327: the extra signers after the person accepts (HR's register only), in signing order. */
  cosigners?: LetterCosigner[] | null;
  /** Answer 3327: when the last extra signer signed (the letter is then final). */
  completedAt?: string | null;
  /** Answer 3325 (1): a recalled letter (HR's register only): who recalled it, when and why. */
  recall?: { reason: string; by: string | null; at: string | null } | null;
  /** Why it could not be made, in plain words (only while it waits to be made). */
  renderError: string | null;
  issuedAt: string | null;
  personSigns: boolean;
  acceptedAt: string | null;
  /** Answer 3318 (1): the day it should be accepted by (YYYY-MM-DD), and whether that has passed with it still waiting. */
  acceptBy?: string | null;
  overdue?: boolean;
  signature: { status: 'open' | 'signed' | 'declined' | 'cancelled'; signedAt: string | null } | null;
  supersededById: string | null;
}

export interface PortalMe {
  company: string;
  employer: string;
  name: string;
  joiningOn: string;
  location: string;
  designation: string | null;
  manager: string | null;
  completion: number;
  sections: Record<SectionKey, 'done' | 'to_do'>;
  answers: PortalAnswers;
  steppedUp: boolean;
  documents: { typeKey: string; name: string; status: string; rejectReason: string | null; personUploads: boolean; dueOn?: string | null }[];
  bgv: { notice: string; items: string[]; consented: boolean; consentedAt: string | null } | null;
  letters: Letter[];
  esignAccepted: boolean;
  /** The joiner's own checklist tasks (HR's, IT's and the manager's are not sent). Dates are YYYY-MM-DD. */
  tasks: { id: string; title: string; dueOn: string; status: 'done' | 'to_do' }[];
  /** `bring`: what to bring on day one, as HR wrote it (setting joining.bring_on_day_one), one thing a line. */
  firstDay: { reportingTime: string; address: string | null; buddy: string | null; batch: string | null; bring: string };
  /** Set while the joining day is the one HR moved it to. */
  dateMoved: { from: string } | null;
  closed?: undefined;
}

/** A joining that closed: the outcome and the joiner's letters, read-only. `on` is the day it closed (YYYY-MM-DD). */
export interface PortalClosed {
  company: string;
  name: string;
  closed: { outcome: 'joined' | 'withdrawn' | 'reneged' | 'cancelled'; on: string | null };
  /** Founder 2 Nov 2026: a closed joining can still download its letters (never accept or change them). */
  letters: Letter[];
}

export interface JoinerForms {
  id: string;
  status: 'invited' | 'joined' | 'cancelled';
  outcome: string | null;
  completion: number;
  sections: Record<SectionKey, 'done' | 'to_do'>;
  answers: PortalAnswers;
  identityAttested: boolean;
  bgv: {
    requested: boolean;
    consent: { givenAt: string; withdrawnAt: string | null } | null;
    checks: { id: string; checkType: string; status: string; gate: string; note: string | null; resultDocumentId: string | null; version: number }[];
  } | null;
  version: number;
}

/** Answer 3327: one extra signer of a letter (waiting: their turn has not come; open: their link is out). */
export interface LetterCosigner {
  step: number;
  role: string;
  name: string;
  email: string;
  status: 'waiting' | 'open' | 'signed' | 'declined' | 'cancelled';
  signedAt: string | null;
  declineReason: string | null;
}

/** Answer 3327: an extra signer named at issue, in the template's order. */
export interface CosignerInput {
  name: string;
  email: string;
  mobile?: string | null;
}

export interface LetterTemplate {
  id: string;
  letterType: string;
  name: string;
  legalEntityId: string | null;
  language: string;
  source: 'upload' | 'starter' | 'editor';
  fields: string[];
  requiresApproval: boolean;
  personSigns: boolean;
  companyDsc: boolean;
  /** Company policy: a person holds one issued letter of this type; another is refused unless it is a correction. */
  onePerPerson: boolean;
  /** Answer 3327: up to 2 extra signers' roles, in signing order, after the person accepts. */
  cosignerRoles?: string[];
  version: number;
  status: 'draft' | 'active' | 'retired';
  previewViewed: boolean;
  createdAt: string;
}

/** PPL-28 bulk issue: who gets the letter ("no_appointment": current employees with no appointment letter in YukthiX). */
export interface BulkLetterQuery {
  templateId: string;
  source: 'people' | 'no_appointment';
  personIds?: string[];
}

/** The API's bulk preview: each person will get the letter, or why not. A null name is someone the issuer cannot reach. */
export interface BulkLetterCheck {
  letterType: string;
  rows: { personId: string; name: string | null; ready: boolean; reason: string | null }[];
}

export interface LetterTemplates {
  templates: LetterTemplate[];
  /** update: the company added an older revision of this starter; the new one is offered as a draft version. */
  starters: { letterType: string; name: string; onePerPerson: boolean; added: boolean; update: boolean }[];
  /** optional: blank when not recorded (wrapped in {{#field}} … {{/field}}); flag: a yes / no section. */
  fields: { key: string; label: string; cls: 'internal' | 'personal' | 'pay'; flag: boolean; optional: boolean }[];
  /** Answer 3325: the letter changes the company switched on (Settings › Signatories & e-sign). */
  switches?: { recall?: boolean; extend?: boolean; paperCopy?: boolean; cosigners?: boolean };
}

export interface Signatory {
  id: string;
  legalEntityId: string;
  userId: string;
  name: string;
  title: string;
  hasSignatureImage: boolean;
}

export interface ReadyOffer {
  offerId: string;
  name: string;
  email: string;
  phone: string | null;
  startDate: string;
  jobTitle: string;
  /** Where the job is (PPL-12). */
  location?: string | null;
  /** The day the offer was accepted (null for older offers). */
  acceptedOn?: string | null;
  personType: 'new' | 'ex_employee' | 'internal';
}

// ---- Batch 6c: exits, clearance, exit interviews, assets (apps/api/src/lifecycle/exits.service.ts, offboarding.service.ts)

export type ExitType = 'resignation' | 'termination' | 'probation_termination' | 'end_of_contract' | 'retirement' | 'death' | 'absconding' | 'retrenchment' | 'vrs';
export type ExitStatus = 'submitted' | 'accepted' | 'rejected' | 'withdrawn' | 'cleared' | 'exited' | 'closed';
export interface ExitCase {
  id: string;
  employeeId: string;
  personId?: string;
  exitType: ExitType;
  typeLabel: string;
  initiatedBy: 'employee' | 'company';
  reasonCode: string | null;
  reasonText: string | null;
  /** Why HR or the employee withdrew it (HR and the leaver only). */
  withdrawalReason?: string | null;
  /** Answer 3308 (6): HR recorded it from an email or letter (received on submittedOn); the employee's dispute. */
  recorded?: { via: 'email' | 'paper'; receivedOn: string; disputedAt: string | null; disputeReason: string | null } | null;
  submittedOn: string;
  requestedLwd: string | null;
  noticePeriod: string;
  noticeLabel: string;
  standardLwd: string;
  approvedLwd: string | null;
  lastDay: string;
  noticeArrangement: { kind: string; from: string; to: string; buyoutBy: string | null; buyoutDays: number | null; reason: string }[] | null;
  status: ExitStatus;
  pendingChange: { kind: string; lwd?: string; reason?: string } | null;
  lettersHeld: boolean;
  version: number;
}
export interface ExitRow extends ExitCase {
  name: string;
  employeeCode: string | null;
  clearance: { open: number; total: number };
  interview: 'sent' | 'submitted' | 'skipped' | null;
  /** The leaver's manager (the list's Manager column). */
  manager?: string | null;
  canManage: boolean;
}
export interface ClearanceItem {
  id: string;
  department: 'manager_handover' | 'it' | 'admin' | 'finance' | 'hr' | 'asset' | 'custom';
  title: string;
  owner: string;
  status: 'open' | 'cleared' | 'waived';
  note: string | null;
  recoveryAmount: string | null;
  recoveryReason: string | null;
  signedOffAt: string | null;
  /** PPL-20: an open item its owner marked blocked (the reason); absent or null when not blocked. */
  blockedReason?: string | null;
  /** Answer 3308 (4): due this many days after the last working day (null: no due day); why HR reopened it. */
  dueDays?: number | null;
  reopenReason?: string | null;
  version: number;
}
export interface MyClearanceItem extends ClearanceItem {
  exitCaseId: string;
  person: string;
  lastDay: string;
}
export interface ExitHrFacts {
  rehireEligible: boolean | null;
  rehireReason: string | null;
  regretted: boolean | null;
  backfillRequested: boolean;
  openCaseFlags: Record<string, string>;
  holdReason: string | null;
  holdReviewOn: string | null;
}
export interface ExitWorkspace extends ExitCase {
  name: string;
  employeeCode: string | null;
  journeyId: string | null;
  interview: 'sent' | 'submitted' | 'skipped' | null;
  clearance: ClearanceItem[];
  hr: ExitHrFacts | null;
  can: { manage: boolean; confidential: boolean; interview: boolean };
}
export interface MyResignation {
  today: string;
  notice: { period: string; label: string; standardLwd: string; onProbation: boolean } | null;
  reasons: string[];
  current: (ExitCase & { interview: 'sent' | 'submitted' | 'skipped' | null }) | null;
  last: { status: ExitStatus; submittedOn: string } | null;
}
export interface InterviewForm {
  form: FormDef;
  /** Answer 3308 (3): the company's introduction and thank-you text, and the form version. */
  intro?: string;
  thanks?: string;
  formVersion?: number;
  status: 'sent' | 'submitted' | 'skipped' | null;
  lastDay: string | null;
}
export interface InterviewAnswers {
  form: FormDef;
  status: string;
  submittedAt: string | null;
  answers: Record<string, unknown> | null;
  hrNotes: string | null;
}
export interface AssetRow {
  id: string;
  /** IT assets part 1 (answer 2712): the company category (null: an older asset not linked yet). */
  categoryId?: string | null;
  category: string;
  name: string;
  tag: string;
  serial: string | null;
  legalEntityId: string | null;
  locationId: string | null;
  purchasedOn: string | null;
  /** Answer 2714: when the warranty ends (null: no purchase date or warranty months). */
  warrantyEndsOn?: string | null;
  /** Answer 2711: absent when the viewer may not see money on this asset. */
  cost?: string | null;
  status: 'in_stock' | 'assigned' | 'in_repair' | 'retired' | 'lost';
  version: number;
  canManage: boolean;
  /**
   * leavingOn: the holder's last working day when they are leaving (the return can then carry an F&F recovery);
   * recoveryDefault: the amount that recovery starts from (Settings 2.8's basis; null: HR decides); ackNone: the company
   * asks no confirmation (Settings 2.8).
   */
  holder: { assignmentId: string; employeeId: string | null; name: string; issuedOn: string; condition: string; acknowledged: boolean; ackNone?: boolean; leavingOn?: string | null; recoveryDefault?: string | null } | null;
}
export interface MyAsset {
  assignmentId: string;
  name: string;
  category: string;
  tag: string;
  serial: string | null;
  issuedOn: string;
  condition: string;
  acknowledgedAt: string | null;
  /** Settings 2.8: the company asks no confirmation. */
  ackNone?: boolean;
}
/** IT assets answer 2718: a software licence seat given to me. */
export interface MySeat {
  seatId: string;
  software: string;
  softwareVersion: string | null;
  expiresOn: string | null;
  givenOn: string;
}

// ---- Batch 6d: exit steps, the payroll hand-off, the alumni vault

export interface ExitStep {
  handler: string;
  label: string;
  timing: 'at_lwd' | 't0' | 'cleared';
  status: 'pending' | 'held' | 'done' | 'failed' | 'manual';
  attempts: number;
  lastError: string | null;
  doneAt: string | null;
}
export interface Handoff {
  current: {
    revision: number;
    cause: string;
    lwd: string;
    wagesDueBy: string;
    noticePeriod: string;
    noticeServedDays: number | null;
    recoveries: { source: string; title: string; amount: string | null; reason: string | null; status: 'recorded' | 'open' }[];
    holds: { letters?: boolean };
    frozenAt: string;
  } | null;
  earlier: { revision: number; cause: string; frozenAt: string }[];
  settledOutside: { on: string; reason: string } | null;
  canSettle: boolean;
}
export interface AlumniMe {
  company: string;
  name: string;
  lastDay: string;
  accessUntil: string;
  /** A nominee or legal heir signed in (the payee's name). */
  nominee?: string | null;
  letters: Letter[];
}
export interface MyDocuments {
  documents: QueueDocument[];
}

// ---- Batch 6e: rehire, batches, buddy, payees, absconding, contracts, retrenchment, VRS, the letter editor

export interface RehireOption {
  key: string;
  label: string;
  choices: string[];
  policy: string;
  value: string;
  overridden: boolean;
  reason: string | null;
  meaning: string;
}
export interface RehireView {
  previous: { employeeCode: string; joinedOn: string; exitedOn: string; exitType: string | null; rehireEligible: boolean | null; breakMonths: number; sameEntityFy: boolean };
  options: RehireOption[];
  version: number;
}
export interface Batch {
  id: string;
  name: string;
  legalEntityId: string;
  joiningOn: string;
  touchpoints: { title: string; on: string }[];
  status: 'open' | 'closed';
  version: number;
  members: { id: string; personId: string; name: string; status: string; joiningOn: string }[];
  /** Members from an accepted offer or with an issued appointment letter; members still on a letter of intent only. */
  offersIssued?: number;
  lettersOfIntent?: number;
  /** Open checklist tasks of the members waiting to join (a new batch day moves them). */
  openTasks?: number;
  /** The viewer may change this batch (company-wide, or a legal-entity scope on its entity). */
  canManage?: boolean;
}
export interface Payee {
  id?: string;
  kind: 'nominee' | 'legal_heir';
  name: string;
  relation: string;
  sharePercent: string;
  email: string | null;
  documentId: string | null;
}
export interface Payees {
  payees: Payee[];
  total: string;
  complete: boolean;
}
export interface AbscondingStep {
  key: 'hold' | 'notice_1' | 'notice_2' | 'abandoned';
  label: string;
  day: number;
  dueOn: string;
  doneAt: string | null;
  note: string | null;
  dispatchRef: string | null;
}
export interface AbscondingRow {
  id: string;
  employeeId: string;
  name: string;
  designation: string | null;
  location: string | null;
  lastPresentOn: string;
  firstAbsentOn: string;
  /** The absconding policy that applies, e.g. "Starter template v1 (company-edited)". */
  policy: string;
  /** The day payroll put the salary on hold; null when it is not on hold. */
  salaryHeldSince: string | null;
  salaryReleased: boolean;
  status: 'running' | 'stopped' | 'abandoned';
  stoppedReason: string | null;
  exitCaseId: string | null;
  version: number;
  steps: AbscondingStep[];
}
export interface UpcomingExit {
  employeeId: string;
  name: string;
  kind: 'retirement' | 'contract_end';
  on: string;
}
export interface IrPermission {
  id: string;
  legalEntityId: string;
  kind: 'retrenchment' | 'layoff' | 'closure';
  workersAffected: number;
  reasons: string;
  appliedOn: string;
  authority: string;
  status: 'applied' | 'granted' | 'deemed' | 'refused';
  decidedOn: string | null;
  /** The government order number of a grant (optional). */
  orderNumber?: string | null;
  version: number;
}
export interface VrsSchemeRow {
  id: string;
  name: string;
  legalEntityId: string | null;
  opensOn: string;
  closesOn: string;
  minAge: number;
  minServiceYears: number;
  status: string;
}
export interface IrOverview {
  workers: Record<string, number>;
  requests: IrPermission[];
  schemes: VrsSchemeRow[];
}
export interface MyVrsScheme {
  id: string;
  name: string;
  closesOn: string;
  minAge: number;
  minServiceYears: number;
  eligible: boolean;
  /** PPL-40: the person's age (null: no date of birth on the record) and completed years of service today. */
  age?: number | null;
  serviceYears?: number;
  /** PPL-40 "Your estimate" (eligible only; null when no pay is on record): rupees as whole-number strings. */
  estimate?: { benefit: string; benefitBasis: string; gratuity: string; leaveDays: string; leaveEncashment: string } | null;
}
/** The letter editor's paragraphs (the API's documents/letters Block): colours, highlights and sizes are the editor's presets. */
export interface EditorRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: string;
  highlight?: string;
  /** Points. */
  size?: number;
  link?: string;
}
export interface EditorParagraph {
  kind: 'normal' | 'heading' | 'subheading' | 'bullet' | 'numbered' | 'quote';
  /** List items: 0 to 3. */
  level?: number;
  runs: EditorRun[];
}

/** PPL-23: what the death-in-service flow needs besides the case (GET /lifecycle/exits/:id/death). */
export interface DeathFacts {
  about: string | null;
  contactUserId: string | null;
  contacts: Choice[];
  certificate: { status: string } | null;
  claimItemIds: string[];
}
