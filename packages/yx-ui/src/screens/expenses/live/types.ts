// What the expenses batch-E1 API returns (apps/api/src/expenses). The screens stay presentational; the API checks
// every call (M05-BUILD-DESIGN §18 "Setup").

export type { LoadState } from '../../org/types';

export type CategoryKind = 'spend' | 'mileage' | 'per_diem' | 'company_paid_only';
export type Taxable = 'never' | 'always' | 'above_limit';
export type OverLimit = 'justify_and_approve' | 'block';

export interface ExpenseCategory {
  id: string;
  code: string;
  name: string;
  /** The reader's own-language name when the company translated it (G1). */
  shownName?: string;
  kind: CategoryKind;
  receiptAbove: string | null;
  gstEligible: boolean;
  itcBlockedReason: string | null;
  taxable: Taxable;
  ledgerCode: string | null;
  active: boolean;
  /** Answer 3303 (9): every bill in the category needs a description. */
  descriptionRequired?: boolean;
  /** Answer 3303 (8): lines may name who attended. */
  askAttendees?: boolean;
  /** Answer 3303 (12): the per diem covers this category on trips. */
  perDiemCovers?: boolean;
  version: number;
}

export interface CityTier {
  id: string;
  name: string;
  rank: number;
  country: string | null;
  cities: string[];
  active: boolean;
  version: number;
}

export interface PolicyRule {
  categoryCode: string;
  tierId: string | null;
  perLine: string | null;
  perDay: string | null;
  perTrip: string | null;
  perMonth: string | null;
  overLimit: OverLimit;
}

/** A P19 condition group as the API stores it. */
export interface ServerGroup {
  id: string;
  join: 'and' | 'or';
  items: unknown[];
}

export interface ExpensePolicy {
  id: string;
  name: string;
  appliesIf: ServerGroup | null;
  priority: number;
  validFrom: string;
  validTo: string | null;
  status: 'active' | 'retired';
  version: number;
  rules: PolicyRule[];
}

export interface AppliesField {
  key: string;
  label: string;
  type: 'choice';
  options: { value: string; label: string }[];
}

export interface Policies {
  policies: ExpensePolicy[];
  fields: AppliesField[];
  today: string;
}

export interface MileageRate {
  id: string;
  vehicle: string;
  ratePerKm: string;
  currency: string;
  monthlyKmCap: number | null;
  validFrom: string;
  validTo: string | null;
}

export interface PerDiemRate {
  id: string;
  tierId: string | null;
  country: string | null;
  ratePerDay: string;
  currency: string;
  partialDayRule: 'full' | 'half_after_hours';
  /** Answer 3303 (12): a percent of the day rate or an amount per day, under a name. */
  supplement?: { label: string; pct?: number; amount?: string } | null;
  validFrom: string;
  validTo: string | null;
}

export interface Rates {
  mileage: MileageRate[];
  perDiem: PerDiemRate[];
}

export interface GstRegistration {
  id: string;
  legalEntityId: string;
  state: string;
  gstin: string;
  validFrom: string;
  validTo: string | null;
}

export interface SetupCheck {
  ready: boolean;
  problems: { key: string; text: string; count?: number }[];
}

export interface Choice {
  value: string;
  label: string;
}

/** What a policy save sends: in place (not in force yet) or a new version from a date (already in force). */
export type PolicySave = { mode: 'update'; policy: ExpensePolicy } | { mode: 'version'; policy: ExpensePolicy; from: string } | { mode: 'create'; policy: Omit<ExpensePolicy, 'id' | 'version'> };

// ------------------------------------------------------------------------------------------ batch E2: claims

export type ClaimStatus = 'draft' | 'submitted' | 'sent_back' | 'approved' | 'partly_approved' | 'rejected' | 'withdrawn';
export type PaymentStatus = 'not_due' | 'approved_unpaid' | 'in_payroll' | 'payout_queued' | 'paid' | 'payment_failed';

export interface ClaimSummary {
  id: string;
  title: string;
  person: string;
  currency: string;
  status: ClaimStatus;
  paymentStatus: PaymentStatus;
  claimedTotal: string;
  approvedTotal: string | null;
  advanceAdjusted: string;
  /** YX-EXP-06: the headline figure. */
  netPayable: string;
  risk: 'none' | 'low' | 'high';
  tripId?: string | null;
  advanceId?: string | null;
  submittedAt: string | null;
  decidedAt: string | null;
  version: number;
  /** Batch E A4 (2551, 2556): who the claim waits on ("Asha Rao", "Asha Rao and 2 more", "HR", "Finance (payment)", "You"); null: no one. */
  waitingOn?: string | null;
  /** Batch E A7: when it was paid (my claims list only). */
  paidAt?: string | null;
}

/** Batch E A7 (2553): one page of my own claims, filtered (GET /expenses/me/claims). */
export interface MyClaimsPage {
  claims: ClaimSummary[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ExpenseHome {
  claims: ClaimSummary[];
  waitingForMe: number;
  toReview: number | null;
  toReceive: string;
  /** EXP-01: my direct reports' claims by the month they were sent (null when I have no reports). */
  team?: { people: number; month: string; spend: string; previous: string | null; trend: string[]; overLimit: number; overLimitPrevious: number | null } | null;
  /** EXP-01: the company's payroll cut-off day and the payroll a claim approved today goes to. */
  payroll?: { cutoffDay: number; month: string };
}

/** Round 2 (founder answer 1): a manager's read-only list of their direct reports' sent claims in one IST month. */
export interface TeamClaims {
  month: string;
  people: number;
  claims: (ClaimSummary & { overLimit: number; canOpen: boolean })[];
}

export interface Suggested {
  value: string;
  confidence: number;
}

export interface ClaimLine {
  id: string;
  lineNo: number;
  categoryCode: string;
  /** Answer 3313 (2): the parts of one itemized bill share the first line's id and the bill's total. */
  billGroupId?: string | null;
  billTotal?: string | null;
  /** Projects P-5 (answer 1419): the project the spend is for, and whether it is re-billed to the client. */
  projectId?: string | null;
  rebill?: boolean;
  spentOn: string;
  merchant: string | null;
  city: string | null;
  country: string;
  tierId: string | null;
  payMode: 'personal' | 'company_card' | 'company_paid';
  description: string | null;
  /** Answer 3303 (8): who attended. */
  attendees?: string[];
  hasReceipt: boolean;
  /** Round 2: what the receipt thumbnail shows: the photo itself, or a PDF tile (no PDF page is drawn). */
  receiptType?: 'image' | 'pdf' | null;
  selfDeclared: boolean;
  claimed: string;
  approved: string | null;
  reduceReason: string | null;
  justification: string | null;
  policy: { outcome: 'ok' | 'over_justify' | 'blocked' | 'not_allowed'; overBy: string; limit: { kind: string; amount: string } | null; receipt: 'required' | 'declaration' | 'none'; policy: string | null; reason?: string } | null;
  flags: string[];
  mileage: { vehicle: string; km: number; from: string | null; to: string | null; ratePerKm: string } | null;
  /** maxDays (answer 3303 (3)): a per diem made from the trip can be lowered to it, not raised. */
  perDiem: { fullDays: number; partialDays: number; meals: Record<string, number>; ratePerDay: string; maxDays?: number; supplement?: { label: string; amount: string } } | null;
  ocr: { adapter: string | null; fields: Partial<Record<'amount' | 'date' | 'merchant' | 'gstin' | 'invoiceNo' | 'taxableValue' | 'cgst' | 'sgst' | 'igst', Suggested>>; lowConfidence: string[]; confirmed: boolean; einvoice: string | null } | null;
  gst: { supplierGstin: string | null; invoiceNo: string | null; invoiceDate: string | null; placeOfSupply: string | null; taxableValue: string | null; cgst: string | null; sgst: string | null; igst: string | null; cess: string | null; billedToGstin: string | null; itcStatus: string | null; einvoiceVerified: boolean } | null;
  /** E5: a bill in another currency, and how it became the pay-currency amount. */
  /** markupPct (answer 3303 (11)): the company's forex mark-up added on top of the company rate. */
  fx?: { currency: string; amount: string | null; rate: string; source: string | null; rateDate: string | null; variancePct: string | null; markupPct?: string | null; hasProof: boolean } | null;
  /** E5: 'field_day' lines are drafts from a field-force duty day, paid only once confirmed. */
  origin?: 'employee' | 'field_day' | 'trip';
  confirmed?: boolean;
  version: number;
}

export interface ClaimFlag {
  id: string;
  lineId: string | null;
  kind: string;
  detail: string;
  status: 'open' | 'cleared' | 'confirmed';
  note: string | null;
}

export interface ClaimDetail extends ClaimSummary {
  decisionNote: string | null;
  /** Answer 3305 (6): finance who added the claim for someone without a login (null: the person's own). */
  addedBy?: string | null;
  lines: ClaimLine[];
  /** Answer 3303 (12): the per diem supplements the employee may add (names). */
  perDiemSupplements?: string[];
  /** Answer 1419: the projects a line can name (absent or null: the company has it off). */
  projects?: { id: string; code: string; name: string; client: boolean }[] | null;
  changes: { lineId: string; from: string; to: string; reason: string; at: string }[];
  flags: ClaimFlag[];
  route: { status: string; currentStep: number; steps: { name: string; state: string; approvers?: string[]; decidedAt?: string | null }[] } | null;
  /** E3: how and when an approved claim is paid. */
  payment?: { route: 'payroll' | 'payout'; month: string | null; paidOn: string | null } | null;
  /** Answer 3303 (1): withdrawLocked: an approver has approved and the company stops withdrawing after that. */
  can: { own?: boolean; edit: boolean; perDiemFromTrip?: boolean; /** Answer 3303 (10): may download the claim PDF. */ pdf?: boolean; /** Answer 3313 (2): may split a bill into parts. */ itemize?: boolean; /** Answer 3313 (3): may add several lines from a grid. */ bulk?: boolean; withdraw: boolean; withdrawLocked?: boolean; decide: boolean; changeAmounts: boolean; review: boolean };
}

/** What a line save sends (the API works out mileage and per diem). */
export interface LineInput {
  categoryCode: string;
  /** Answer 1419: only when the company lets lines name a project. */
  projectId?: string | null;
  rebill?: boolean;
  spentOn: string;
  merchant: string | null;
  city: string | null;
  payMode: 'personal' | 'company_card' | 'company_paid';
  description: string | null;
  attendees?: string[];
  amount?: string;
  selfDeclared?: boolean;
  justification: string | null;
  mileage?: { vehicle: string; km: number; from?: string; to?: string };
  perDiem?: { fullDays: number; partialDays: number; meals?: { breakfast?: number; lunch?: number; dinner?: number }; supplement?: boolean };
  gst?: { supplierGstin: string | null; invoiceNo: string | null; taxableValue: string | null; cgst: string | null; sgst: string | null; igst: string | null; billedToGstin: string | null };
  fx?: { currency: string; amount: string; rate?: string };
  version?: number;
}

// ------------------------------------------------------------------------------------------ E4: trips and advances

export type TripStatus = 'draft' | 'submitted' | 'approved' | 'rejected' | 'cancelled' | 'closed';
export type AdvanceStatus = 'requested' | 'approved' | 'rejected' | 'paid' | 'settled' | 'to_fnf' | 'cancelled';
export type TravelMode = 'air' | 'rail' | 'road' | 'other';
export type Route = { status: string; currentStep: number; steps: { name: string; state: string }[] } | null;

export interface TripSummary {
  id: string;
  purpose: string;
  person: string;
  fromOn: string;
  toOn: string;
  currency: string;
  estimate: string;
  advanceRequested: string;
  advanceCurrency?: string;
  bookingNeeded: boolean;
  status: TripStatus;
  version: number;
}

export interface AdvanceSummary {
  id: string;
  kind: 'trip' | 'imprest';
  tripId: string | null;
  purpose: string;
  currency: string;
  requested: string;
  amount: string | null;
  /** E5: a forex advance's loading rate (pay currency per unit). */
  fxRate?: string | null;
  changeReason: string | null;
  status: AdvanceStatus;
  paidOn: string | null;
  settleBy: string | null;
  balance: string;
  overdue: boolean;
  version: number;
  person?: string;
}

export interface TripDetail extends TripSummary {
  decisionNote: string | null;
  /** Answer 3303 (6): sent with less notice than the company asks for (flagged, never blocked). */
  lateNotice?: { kind: 'domestic' | 'international'; needed: number; given: number } | null;
  closedAt?: string | null;
  closeReason?: string | null;
  legs: { seq: number; fromCity: string; toCity: string; country: string; departOn: string; mode: TravelMode; stayNights: number }[];
  bookings: { id: string; kind: string; title: string; amount: string; paidBy: 'company' | 'employee'; provider: string | null; providerRef: string | null; hasFile: boolean }[];
  /** Hidden from the travel desk (it books; it does not see the money). */
  budget: { estimate: string; companyPaid: string; claimed: string; used: string; left: string } | null;
  claims: { id: string; title: string; status: ClaimStatus; claimedTotal: string; approvedTotal: string | null; advanceAdjusted: string }[];
  advance: AdvanceSummary | null;
  route: Route;
  can: { edit: boolean; submit: boolean; cancel: boolean; book: boolean; partner: boolean; decide: string | null; claim: boolean; close?: boolean };
}

export interface TripInput {
  purpose: string;
  fromOn: string;
  toOn: string;
  estimate: string;
  advanceRequested: string;
  advanceCurrency?: string;
  bookingNeeded: boolean;
  legs: { fromCity: string; toCity: string; departOn: string; mode: TravelMode; stayNights: number }[];
}

export interface BookingInput {
  kind: 'ticket' | 'hotel' | 'cab' | 'visa' | 'other';
  title: string;
  amount: string;
  paidBy: 'company' | 'employee';
  file: File | null;
}

export interface AdvanceDetail extends AdvanceSummary {
  person: string;
  payCurrency?: string;
  /** EXP-05: the company's settle-by days and how many salary instalments recover an overdue balance. */
  policy?: { settleDays: number; recoveryInstalments: number };
  /**
   * Round 2 (EXP-05 recovery): the salary instalments of an overdue balance, in the pay currency: `scheduled` once the
   * daily job has made the recovery loan (the loan engine's schedule), else what it will recover. Only for the employee
   * and finance; null when nothing is recovered from salary.
   */
  recovery?: { scheduled: boolean; total: string; instalments: { month: string; amount: string; status: 'recovered' | 'paused' | 'scheduled' }[] } | null;
  ledger: { id: string; on: string; kind: string; text: string; amount: string; amountPay?: string; claimId: string | null }[];
  can: { changeAmount: boolean; decide: string | null; pay: boolean; recordReturn: boolean; claim: boolean };
}

// ------------------------------------------------------------------------------------------ E5: rates and reports

export interface FxRateRow {
  id: string;
  source: 'company' | 'fbil' | 'ecb';
  base: string;
  quote: string;
  rateDate: string;
  rate: string;
}

export type ReportKind = 'summary' | 'unpaid' | 'advance-ageing' | 'over-limit' | 'gst-input' | 'approver-patterns';

export interface ExpenseReport {
  kind: ReportKind;
  from: string;
  to: string;
  columns: { key: string; label: string }[];
  rows: Record<string, string | number | null>[];
  /** EXP-09: the chart figures (exact decimal strings) and the department filter's choices. */
  charts?: { byCategory?: ReportBar[]; paidThrough?: ReportBar[]; ageing?: ReportBar[] };
  departments?: { id: string; name: string }[];
}

export interface ReportBar {
  label: string;
  amount: string;
  count?: number;
}

// ------------------------------------------------------------------------------------------ E3: To pay (EXP-06)

export interface ToPayClaim {
  id: string;
  employeeId: string;
  employeeName: string;
  legalEntityId: string;
  title: string;
  approvedTotal: string;
  advanceAdjusted: string;
  netPayable: string;
  route: 'payroll' | 'payout' | null;
  paymentStatus: PaymentStatus;
  payMonth: string | null;
  ref: string | null;
  reason: string | null;
  batchId: string | null;
  paidOn: string | null;
}

export interface PayoutBatchRow {
  id: string;
  legalEntityId: string;
  rows: number;
  total: string;
  status: 'draft' | 'released' | 'confirmed' | 'cancelled';
  sha256: string;
  madeByMe: boolean;
  createdAt: string;
  releasedAt: string | null;
}

export interface ToPayData {
  /** EXP-06: the payroll cut-off day and the payroll a claim approved today goes to. */
  payroll?: { cutoffDay: number; month: string };
  entities: { id: string; name: string }[];
  claims: ToPayClaim[];
  batches: PayoutBatchRow[];
}

export interface ExpenseJournalView {
  month: string;
  lines: { accountCode: string; accountName: string; debit: string; credit: string }[];
  unmapped: { componentCode: string; amount: string }[];
  balanced: boolean;
  exports: { id: string; status: 'exported' | 'posted'; sha256: string; createdAt: string; postedAt: string | null }[];
}

export interface PayoutResultInput {
  claimId: string;
  status: 'paid' | 'failed' | 'returned';
  ref?: string;
  reason?: string;
}

// EXP-08 card statements (apps/api/src/expenses/cards.service.ts). Only the last 4 digits of a card ever arrive.
export type CardDateFormat = 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD' | 'DD-MMM-YYYY';
export interface CardMapping {
  date: string;
  dateFormat: CardDateFormat;
  description: string;
  amountMode: 'signed' | 'split' | 'indicator';
  amount?: string;
  negativeIs?: 'credit' | 'debit';
  debit?: string;
  credit?: string;
  indicator?: string;
  card?: string;
  merchant?: string;
  currency?: string;
}
export interface CardBank {
  bankName: string;
  mapping: CardMapping;
  version: number;
}
export interface CardPreview {
  fileName: string;
  columns: string[];
  sample: string[][];
  rows: number;
  mapping: CardBank | null;
}
export type CardStatementStatus = 'open' | 'closed' | 'replaced';
export interface CardStatementHead {
  id: string;
  bankName: string;
  revision: number;
  periodFrom: string;
  periodTo: string;
  fileName: string;
  rowCount: number;
  debitTotal: string;
  creditTotal: string;
  fullNumbersDropped: number;
  status: CardStatementStatus;
  note: string | null;
  version: number;
  importedAt: string;
}
export interface CardStatements {
  statements: (CardStatementHead & { open: number; toChase: number })[];
  banks: CardBank[];
  rules: { within: string; days: number; recoveryInstalments: number };
}
export type CardLineStatus = 'open' | 'matched' | 'to_chase' | 'personal' | 'refund' | 'replaced';
export interface CardLineRow {
  id: string;
  rowNo: number;
  txnOn: string;
  description: string;
  merchant: string | null;
  amount: string;
  direction: 'debit' | 'credit';
  currency: string;
  cardLast4: string | null;
  holders: { id: string; name: string }[];
  status: CardLineStatus;
  matchGone: boolean;
  matchedTo: { lineId: string; claimId: string; text: string } | null;
  suggestion: { lineId: string; claimId: string; text: string; amount: string; spentOn: string } | null;
  chasedOn: string | null;
  own: boolean;
  version: number;
}
export interface CardCandidate {
  lineId: string;
  claimId: string;
  employeeId: string;
  text: string;
  amount: string;
  currency: string;
  spentOn: string;
  payMode: 'personal' | 'company_card';
}
export interface CardStatementView {
  statement: CardStatementHead;
  rules: { within: string; days: number };
  lines: CardLineRow[];
  candidates: CardCandidate[];
}
/** A refusal of an import: the rows to fix, the same file, or the same bank and period. */
export type CardImportProblem =
  | { kind: 'rows'; message: string; problems: { rowNo: number; problems: string[] }[] }
  | { kind: 'duplicate'; message: string; statementId: string | null }
  | { kind: 'period'; message: string; statementId: string | null; revision: number | null }
  | { kind: 'other'; message: string };
export interface MyCardLine {
  id: string;
  txnOn: string;
  description: string;
  merchant: string | null;
  amount: string;
  currency: string;
  cardLast4: string | null;
  bankName: string;
  periodFrom: string;
  periodTo: string;
  suggestion: { claimId: string; text: string } | null;
  version: number;
}
export interface MyCardLines {
  lines: MyCardLine[];
  recoveryInstalments: number;
}

/* ---------------- Answer 3303 (7): petty cash ---------------- */
export interface PettyCashBoxSummary {
  id: string;
  name: string;
  holder: { id: string; name: string };
  currency: string;
  status: 'open' | 'closed';
  balance: string;
  topUpsWaiting: number;
  /** The last month counted, YYYY-MM. */
  lastReconciled: string | null;
}
export interface PettyCashList {
  enabled: boolean;
  /** Finance (expense.payout.manage company-wide): sees every box and opens new ones. */
  finance: boolean;
  boxes: PettyCashBoxSummary[];
}
export interface PettyCashEntry {
  id: string;
  kind: 'top_up' | 'spend' | 'reconcile';
  status: 'pending' | 'approved' | 'rejected' | 'recorded';
  amount: string;
  onDate: string;
  categoryCode: string | null;
  description: string | null;
  hasBill: boolean;
  period: string | null;
  expected: string | null;
  difference: string | null;
  reason: string | null;
  requestedBy: string | null;
  decidedBy: string | null;
  /** Finance, not the holder and not the one who asked. */
  canDecide: boolean;
}
export interface PettyCashBox extends Omit<PettyCashBoxSummary, 'topUpsWaiting' | 'lastReconciled'> {
  /** The month to count next and what the box should hold at its end. */
  reconcile: { period: string; expected: string } | null;
  entries: PettyCashEntry[];
  can: { topUp: boolean; spend: boolean; reconcile: boolean };
}
export interface PettySpendInput {
  amount: string;
  onDate: string;
  categoryCode: string;
  description: string;
}

/** Answer 3313 (1): one budget against actual. */
export interface ExpenseBudgetRow {
  id: string;
  scopeType: 'category' | 'department' | 'cost_centre' | 'employee';
  scopeKey: string;
  label: string;
  fromOn: string;
  toOn: string;
  amount: string;
  currency: string;
  used: string;
  left: string;
  pct: number;
  version: number;
}

export interface ExpenseBudgetList {
  mode: 'off' | 'warn' | 'block';
  warnPct: number;
  canEdit: boolean;
  options: { category: { value: string; label: string }[]; department: { value: string; label: string }[]; cost_centre: { value: string; label: string }[] } | null;
  budgets: ExpenseBudgetRow[];
}

export interface ExpenseBudgetInput {
  scopeType: ExpenseBudgetRow['scopeType'];
  scopeKey: string;
  fromOn: string;
  toOn: string;
  amount: string;
}

/** Answer 3313 (2): one part of an itemized bill. */
export interface BillItemInput {
  categoryCode: string;
  amount: string;
  description?: string;
  gst?: { taxableValue?: string; cgst?: string; sgst?: string; igst?: string };
}

/** Answer 3313 (3): what the grid added, and the rows refused with their reason (row numbers from 1). */
export interface BulkResult {
  added: number;
  failed: { row: number; message: string }[];
}

