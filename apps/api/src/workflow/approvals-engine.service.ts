import { BadRequestException, ConflictException, ForbiddenException, HttpException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { button, details, noticeEmail } from '../email/account-emails';
import { NotificationsService } from '../notifications/notifications.service';
import { CompanyContext, Tx } from '../org-structure/org-structure.service';
import { todayIst } from '../org-structure/org-validation';
import { FieldDef, Group, RecordValues, RuleError, evaluate, parseGroup } from '../rules-engine/conditions';
import { ApprovalCards } from './approval-channels';
import { type NoticeEvent, mergeNotice, noticeTextFor } from './approval-notices';
import { ApprovalPolicies, declaredFields, type ChosenRoute } from './approval-policies';
import { type ChainSpec, type KeyHoldersSpec, type Place, type Requirement, chainUntil, keyHolders, meets, placeOf } from './approver-kinds';

// P03 approvals engine (shared platform engine, built first for the Service Desk catalogue, SD-2.05; leave, expenses
// and the rest plug in later by registering a request type). A request freezes its route at submit (YX-WF-02): every
// step with the approvers resolved then, the quorum, reminders and the timeout action. Each approver gets a task; the
// action log is append-only; effects run in the same transaction as the final decision (YX-WF-10).
//
// Rules kept here, for every module:
//   - nobody approves their own request, and whoever raised it for someone else never approves it (YX-WF-04 / 18),
//     unless the step says self-approval is allowed; such an approval is logged as "self_approved" and audited;
//   - only the task's assignee decides (a delegate acts on behalf of the approver, never chained, YX-WF-07);
//   - approvers see only the summary the module chose for them (never the record itself, never sensitive answers);
//   - auto-approve / auto-reject after a timeout only for request types that allow it and are not high risk (P03 Q2).

export type ApproverSpec = { kind: 'manager'; level?: number } | { kind: 'hiring_manager' } | { kind: 'cost_centre_owner'; field: string } | { kind: 'app_owner'; field: string } | { kind: 'users'; userIds: string[] } | { kind: 'user_group'; groupId: string } | { kind: 'hr' } | KeyHoldersSpec | ChainSpec;
export interface StepSpec {
  name: string;
  approvers: ApproverSpec[];
  /** P03 Q1 / US-G-044: any one (default), all, at least N, or a percentage. */
  mode: 'any' | 'all' | 'count' | 'percent';
  count?: number;
  percent?: number;
  /** One reject stops the request (default), or only once the quorum can no longer be reached. */
  rejectOn?: 'one' | 'quorum_lost';
  remindAfterHours?: number;
  timeoutHours?: number;
  onTimeout?: 'escalate' | 'approve' | 'reject';
  /** P19 condition over the request's fields: the step is skipped when it holds. */
  skipIf?: Group;
  selfApproval?: 'never' | 'allowed';
  /**
   * E2 review item 1: a step the module always needs (a control, such as the cost-centre owner above an amount or the
   * payroll approver). A company's own steps never replace it: the engine adds it after them.
   */
  required?: boolean;
}
export interface FrozenStep extends StepSpec {
  approverIds: string[];
  need: number;
  /** E2 review item 7: what whoever decides this step must still hold (key or limit kinds), and who takes it if not. */
  requires?: Requirement[];
  fallbackIds?: string[];
  state: 'waiting' | 'open' | 'approved' | 'rejected' | 'skipped' | 'sent_back';
}

export type Outcome = 'approved' | 'rejected';
export interface RequestType {
  key: string;
  label: string;
  risk: 'low' | 'normal' | 'high';
  /** The company may turn on auto-approve / auto-reject after a timeout (never for high risk). */
  autoActions: boolean;
  /** Effects, run in the decision's own transaction (exactly once). Work outside the database (an email) goes to
   *  afterCommit: it runs only once the decision is saved, never when the transaction fails. */
  onDecided(tx: Tx, req: Prisma.WfRequestGetPayload<object>, outcome: Outcome, afterCommit?: (fn: () => Promise<void>) => void): Promise<void>;
  /** Where the requester follows the request. */
  requesterLink(req: Prisma.WfRequestGetPayload<object>): string;
  /**
   * SD-2.06: may the request's title and summary go out of the app (a Teams / Slack card, a push)? Anything but 'full'
   * keeps cards neutral and the request is decided only after signing in. Omitted = neutral.
   */
  cardPreview?(tx: Tx, req: Prisma.WfRequestGetPayload<object>): Promise<'full' | 'neutral'>;
  /** Answer 3259: the approval email carries a single-use decide link (only with a full preview; never high risk). Omitted = no. */
  emailLink?(tx: Tx, req: Prisma.WfRequestGetPayload<object>): Promise<boolean>;
  /**
   * Irreversible requests (P08 YX-AUD-09, e.g. reopening a locked pay period) are decided only on the module's own screen,
   * which asks for a fresh second sign-in step and stores what the approver confirmed. The shared inbox links there.
   */
  decideOnlyVia?: string;
  /** Maker ≠ checker across steps: whoever approved one step never approves a later one of the same request. */
  distinctSteps?: boolean;
  /**
   * Home's one-click Approve (PLT-02): the approver needs to give nothing and the request is simple to judge from its row
   * (leave, work from home, a timesheet). It only shows the button; the decision goes through decide() with every check.
   */
  quickApprove?: boolean;
  /** A short note per inbox row ("Over the policy limit…"), for this approver's open requests of the type, in one query. */
  inboxNotes?(tx: Tx, reqs: Prisma.WfRequestGetPayload<object>[]): Promise<Map<string, string>>;
  /**
   * "Send back for changes": only types that have it. `allowed` (a company setting) says whether this request may be sent
   * back now; `apply` runs in the decision's transaction and returns the request to the person who asked.
   */
  sendBack?: {
    allowed(tx: Tx, req: Prisma.WfRequestGetPayload<object>): Promise<boolean>;
    apply(tx: Tx, req: Prisma.WfRequestGetPayload<object>, reason: string): Promise<void>;
  };
}

/** decide() options: the module screen that may decide a decideOnlyVia request. */
export interface DecideOptions {
  via?: string;
  /** What the approver saw and confirmed (YX-AUD-09), kept in the decision's audit row. */
  evidence?: Record<string, unknown>;
}

export interface SubmitInput {
  type: string;
  subjectType: string;
  subjectId: string;
  title: string;
  summary: { label: string; value: string }[];
  /** The person the request is for (resolvers start here: their manager, P03 D5). */
  subjectPersonId: string | null;
  requesterUserId: string | null;
  raisedByUserId: string | null;
  steps: StepSpec[];
  /** Values skip conditions and the cost-centre resolver read. */
  payload: RecordValues;
  payloadFields: FieldDef[];
  /** Who approves a step nobody else can (e.g. the desk's leads). The company's HR Admins are told when it happens. */
  fallbackUserIds: string[];
  /**
   * How the HR Admins' notice names those people and what to check, per module. Default (HR fallbacks: leave, time,
   * performance, exits): "HR" and the person's manager.
   */
  fallbackWording?: { who: string; check: string };
  /** 'high' for this request only (e.g. a costly order): it then never auto-approves or auto-rejects on timeout. */
  risk?: 'high';
  /** E2: the company's policy for the type applies even when the module has no steps of its own (hiring once moved). */
  alwaysRoute?: boolean;
}

/** E2: a request's route, resolved but not saved (submit saves it; "Try it" shows it). */
export interface RouteResult {
  steps: FrozenStep[];
  /** Steps that went to the fallback people (nobody else could approve them). */
  noApprover: string[];
  /** Steps nobody at all can approve (submit refuses the request). */
  empty: string[];
  version: number | null;
  /** The company rule that matched ("Otherwise" for the default route), or null for the module's built-in steps. */
  rule: string | null;
}

/**
 * The email subject of an approval notice in plain words: who asks, and for what (founder review 19 Oct 2026), never the
 * step's internal name ("Leave: Manager: …"). `who` is the person the request is from; a title that already starts with
 * their name ("Arjun Kulkarni: Casual leave, 21 Oct (1 day)") is not repeated.
 */
export function approvalSubject(n: Pick<Notice, 'type' | 'title' | 'text' | 'reason'>, who: string | null, toRequester: boolean): string {
  const what = who && n.title.startsWith(`${who}: `) ? n.title.slice(who.length + 2) : n.title;
  // A request about the asker themself ("Resignation of Arjun Kulkarni") reads "Resignation from Arjun Kulkarni".
  const about = who && what.endsWith(` of ${who}`) ? `${what.slice(0, -(who.length + 4))} from ${who}` : null;
  const asks = about ?? (who ? `${who} asks for ${what}` : `A request waits for you: ${what}`);
  if (n.type === 'workflow.approval.reminder') return `Still waiting for your approval: ${asks}`;
  if (n.type === 'workflow.approval.needed') return n.text.startsWith('Escalated to you') ? `Escalated to you: ${asks}` : n.text.startsWith('Reassigned to you') ? `Reassigned to you: ${asks}` : asks;
  // To the person who asked: what was decided (and for whom, as the title says), then why it was turned down.
  if (n.type === 'workflow.approval.decided' && toRequester) return n.text === 'Approved' ? `${what} approved` : n.text === SENT_BACK ? `${what} sent back for changes${n.reason ? `: ${n.reason}` : ''}` : `${what} not approved${n.reason ? `: ${n.reason}` : ''}`;
  return `${n.text}: ${n.title}`;
}

export interface Notice {
  to: string[];
  requestId: string;
  type: 'workflow.approval.needed' | 'workflow.approval.reminder' | 'workflow.approval.decided' | 'workflow.approval.no_approver' | 'workflow.approval.reassigned';
  title: string;
  link: string;
  text: string;
  /** The person the request is from, shown on the bell row (founder review 19 Oct 2026); the approver sees them anyway. */
  actor?: string | null;
  /** The notice goes to the person who asked (their request was decided): named in the subject, no avatar of themselves. */
  toRequester?: string;
  /** Why it was not approved (the approver's reason, or the timeout), told to the person who asked. */
  reason?: string | null;
  /** Not a message: the request type's own after-commit work (RequestType.onDecided's afterCommit). */
  run?: () => Promise<void>;
}

const MAX = { steps: 6, approvers: 5, users: 25 };
/** The requester's notice text when an approver sends the request back. */
export const SENT_BACK = 'Sent back for changes';
/** The no-approver notice for modules whose fallback approvers are HR. */
export const DEFAULT_FALLBACK = { who: 'HR', check: "Check the person's manager on their record" };
const hours = (h: number) => h * 3_600_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** Checks steps from outside (an admin's catalogue item). Throws RuleError with a plain message. */
export function parseSteps(input: unknown, payloadFields: FieldDef[]): StepSpec[] {
  if (input === undefined || input === null) return [];
  if (!Array.isArray(input) || input.length > MAX.steps) throw new RuleError(`Use up to ${MAX.steps} approval steps.`);
  return input.map((x, i) => {
    if (!isObj(x)) throw new RuleError(`Approval step ${i + 1} is not in the expected shape.`);
    for (const k of Object.keys(x)) if (!['name', 'approvers', 'mode', 'count', 'percent', 'rejectOn', 'remindAfterHours', 'timeoutHours', 'onTimeout', 'skipIf', 'selfApproval'].includes(k)) throw new RuleError(`Approval step ${i + 1} has an unknown part "${k.slice(0, 20)}".`);
    const name = typeof x.name === 'string' ? x.name.trim() : '';
    if (!name || name.length > 80) throw new RuleError(`Name approval step ${i + 1} (up to 80 characters).`);
    if (!Array.isArray(x.approvers) || !x.approvers.length || x.approvers.length > MAX.approvers) throw new RuleError(`Choose who approves "${name}".`);
    const approvers = x.approvers.map((a): ApproverSpec => {
      if (!isObj(a)) throw new RuleError(`"${name}": an approver is not in the expected shape.`);
      if (a.kind === 'manager') {
        const level = a.level === undefined ? 1 : Number(a.level);
        if (!Number.isInteger(level) || level < 1 || level > 3) throw new RuleError(`"${name}": manager level is 1 to 3.`);
        return { kind: 'manager', level };
      }
      if (a.kind === 'cost_centre_owner') {
        if (typeof a.field !== 'string' || !payloadFields.some((f) => f.key === a.field)) throw new RuleError(`"${name}": choose the form field that holds the cost centre.`);
        return { kind: 'cost_centre_owner', field: a.field };
      }
      // Helpdesk plan item 3: the owner of the business application picked in the form.
      if (a.kind === 'app_owner') {
        if (typeof a.field !== 'string' || !payloadFields.some((f) => f.key === a.field)) throw new RuleError(`"${name}": choose the form field that holds the application.`);
        return { kind: 'app_owner', field: a.field };
      }
      if (a.kind === 'users') {
        if (!Array.isArray(a.userIds) || !a.userIds.length || a.userIds.length > MAX.users || a.userIds.some((u) => typeof u !== 'string' || !UUID.test(u))) throw new RuleError(`"${name}": choose 1 to ${MAX.users} people.`);
        return { kind: 'users', userIds: [...new Set(a.userIds as string[])] };
      }
      if (a.kind === 'user_group') {
        if (typeof a.groupId !== 'string' || !UUID.test(a.groupId)) throw new RuleError(`"${name}": choose a group.`);
        return { kind: 'user_group', groupId: a.groupId };
      }
      throw new RuleError(`"${name}": choose who approves.`);
    });
    const mode = (x.mode ?? 'any') as StepSpec['mode'];
    if (!['any', 'all', 'count', 'percent'].includes(mode)) throw new RuleError(`"${name}": choose how many must approve.`);
    const step: StepSpec = { name, approvers, mode };
    if (mode === 'count') {
      if (!Number.isInteger(x.count) || (x.count as number) < 1 || (x.count as number) > MAX.users) throw new RuleError(`"${name}": how many must approve (1 to ${MAX.users})?`);
      step.count = x.count as number;
    }
    if (mode === 'percent') {
      if (!Number.isInteger(x.percent) || (x.percent as number) < 1 || (x.percent as number) > 100) throw new RuleError(`"${name}": what share must approve (1 to 100 %)?`);
      step.percent = x.percent as number;
    }
    if (x.rejectOn !== undefined) {
      if (x.rejectOn !== 'one' && x.rejectOn !== 'quorum_lost') throw new RuleError(`"${name}": choose when a reject stops the request.`);
      step.rejectOn = x.rejectOn;
    }
    for (const k of ['remindAfterHours', 'timeoutHours'] as const) {
      if (x[k] === undefined || x[k] === null) continue;
      if (!Number.isInteger(x[k]) || (x[k] as number) < 1 || (x[k] as number) > 720) throw new RuleError(`"${name}": hours are 1 to 720.`);
      step[k] = x[k] as number;
    }
    if (x.onTimeout !== undefined) {
      if (!['escalate', 'approve', 'reject'].includes(x.onTimeout as string)) throw new RuleError(`"${name}": choose what happens when time runs out.`);
      if (!step.timeoutHours) throw new RuleError(`"${name}": set after how many hours time runs out.`);
      step.onTimeout = x.onTimeout as StepSpec['onTimeout'];
    }
    if (x.skipIf !== undefined && x.skipIf !== null) step.skipIf = parseGroup(x.skipIf, payloadFields);
    if (x.selfApproval !== undefined) {
      if (x.selfApproval !== 'never' && x.selfApproval !== 'allowed') throw new RuleError(`"${name}": choose whether people may approve their own request.`);
      step.selfApproval = x.selfApproval;
    }
    return step;
  });
}

/** How many approvals close a step (US-G-044). */
export function needOf(s: Pick<StepSpec, 'mode' | 'count' | 'percent'>, n: number): number {
  if (n === 0) return 0;
  if (s.mode === 'all') return n;
  if (s.mode === 'count') return Math.min(n, s.count ?? 1);
  if (s.mode === 'percent') return Math.max(1, Math.ceil((n * (s.percent ?? 100)) / 100));
  return 1;
}

/** The step's verdict from its tasks: approved, rejected, or still open. */
export function verdict(s: Pick<FrozenStep, 'need' | 'rejectOn'>, n: number, approved: number, rejected: number): 'approved' | 'rejected' | 'open' {
  if (approved >= s.need) return 'approved';
  if ((s.rejectOn ?? 'one') === 'one' ? rejected > 0 : n - rejected < s.need) return 'rejected';
  return 'open';
}

/** One row of "what waits for me" (GET /workflow/approvals/inbox). */
export interface InboxItem {
  taskId: string;
  requestId: string;
  type: string;
  title: string;
  /** Label / value pairs, as a request stores them. */
  summary: Prisma.JsonValue;
  requester: string;
  raisedBy: string | null;
  onBehalfOf: string | null;
  person: string;
  step: { index: number; of: number; name: string; need: number; approvers: number };
  dueAt: Date | null;
  submittedAt: Date;
  decideAt: string | null;
  /** The approver may send it back for changes (the type has it and the company allows it). */
  canSendBack?: boolean;
  /** One-click Approve on Home (the type is simple and is not decided on its own page). */
  quickApprove?: boolean;
  /** Short context for the row, from the type (inboxNotes). */
  note?: string | null;
  /** Answer 2500: who holds the task now (the overseer's list). */
  approver?: string;
  /** T2-E 49 (2872): the requester is in my direct team or my whole team (for the Asked by filter). */
  requesterTeam?: 'direct' | 'whole' | null;
  /** 3012: what the request is about (e.g. a timesheet week), so the inbox can list its files for the approver. */
  subject?: { type: string; id: string } | null;
}

/**
 * Approvals a module decides in its own flow rather than as a workflow request (e.g. job changes, P06), that still wait
 * for this person. Their rows join the inbox and its counts, and always link to the module's page to decide (decideAt).
 */
export type InboxSource = (tx: Tx, ctx: CompanyContext, userId: string) => Promise<InboxItem[]>;

@Injectable()
export class ApprovalsEngine {
  private readonly logger = new Logger(ApprovalsEngine.name);
  private readonly types = new Map<string, RequestType>();
  private readonly sources: InboxSource[] = [];

  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly notifications: NotificationsService,
    private readonly cards: ApprovalCards,
    private readonly policies?: ApprovalPolicies,
  ) {}

  /** SD-2.06: whether a request's words may leave the app (fails closed). */
  async previewOf(tx: Tx, req: Prisma.WfRequestGetPayload<object>): Promise<'full' | 'neutral'> {
    const t = this.typeOf(req.requestType);
    return t?.cardPreview ? t.cardPreview(tx, req).catch(() => 'neutral' as const) : 'neutral';
  }

  /** E2: whether the company has its own policy for the type (hiring then routes every requisition and offer by it). */
  async hasPolicy(tx: Tx, ctx: CompanyContext, type: string): Promise<boolean> {
    return this.policies ? this.policies.has(tx, ctx, type) : false;
  }

  /** A module registers its request types once, at start-up (P03 §4.1). */
  register(t: RequestType) {
    this.types.set(t.key, t);
  }

  /**
   * A registered type, or the family a module registered for keys like 'custom.<id>' (as 'custom.*'): platform tools
   * group 1, a company's own request types share one handler.
   */
  private typeOf(key: string): RequestType | undefined {
    return this.types.get(key) ?? (key.includes('.') ? this.types.get(`${key.slice(0, key.indexOf('.'))}.*`) : undefined);
  }

  /** A module adds what waits in its own approval flow to everyone's inbox (once, at start-up). */
  registerInboxSource(source: InboxSource) {
    this.sources.push(source);
  }

  /** The rows the registered sources hold for this person (the inbox and the side-menu count both use it). */
  async sourceItems(tx: Tx, ctx: CompanyContext, userId: string): Promise<InboxItem[]> {
    return (await Promise.all(this.sources.map((s) => s(tx, ctx, userId)))).flat();
  }

  /** The person-facing name of a request type ("Leave", "Expense claim"), for search results. */
  typeLabel(key: string): string {
    return this.typeOf(key)?.label ?? key.replace(/[._]/g, ' ');
  }

  private type(key: string): RequestType {
    const t = this.typeOf(key);
    if (!t) throw new Error(`Unknown request type ${key}`);
    return t;
  }

  /** Copilot part 2 (design 4.1): who a person's own request goes to first (their manager), by name; null: no one. */
  async firstApproverName(ctx: CompanyContext, userId: string): Promise<string | null> {
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      const m = await this.managerOf(tx, ctx.organizationId, null, userId, 1);
      return m ? ((await tx.user.findFirst({ where: { organizationId: ctx.organizationId, id: m }, select: { name: true } }))?.name ?? null) : null;
    });
  }

  // ------------------------------------------------------------------------------------------ resolving approvers

  private async managerOf(tx: Tx, org: string, personId: string | null, userId: string | null, level: number): Promise<string | null> {
    const today = new Date(`${todayIst()}T00:00:00Z`);
    let emp = await tx.employee.findFirst({ where: { organizationId: org, ...(personId ? { personId } : { userId: userId ?? '00000000-0000-0000-0000-000000000000' }) }, select: { id: true } });
    for (let i = 0; i < level && emp; i++) {
      const a = await tx.employeeAssignment.findFirst({
        where: { organizationId: org, employeeId: emp.id, supersededAt: null, validFrom: { lte: today }, OR: [{ validTo: null }, { validTo: { gte: today } }] },
        orderBy: { validFrom: 'desc' },
        select: { managerEmployeeId: true },
      });
      emp = a?.managerEmployeeId ? await tx.employee.findFirst({ where: { organizationId: org, id: a.managerEmployeeId }, select: { id: true } }) : null;
    }
    if (!emp) return null;
    return (await tx.employee.findFirst({ where: { organizationId: org, id: emp.id }, select: { userId: true } }))?.userId ?? null;
  }

  /** E2: what a key or limit approver kind needs of the person deciding, for this request; null for other kinds. */
  private requirementOf(a: ApproverSpec, place: Place, payload: RecordValues): Requirement | null {
    if (a.kind === 'key_holders') return { key: a.key, scope: a.scope, placeId: a.scope === 'entity' ? place.entityId : a.scope === 'department' ? place.departmentId : place.locationId };
    if (a.kind !== 'chain_until') return null;
    if (a.until === 'grade') return { rank: a.gradeRank, entityId: place.entityId };
    const amount = Number(payload.amount);
    return { family: a.family, amount: Number.isFinite(amount) && amount >= 0 ? amount.toFixed(2) : '999999999999.99', entityId: place.entityId };
  }

  private async resolve(tx: Tx, org: string, a: ApproverSpec, input: SubmitInput, place: Place, excluded: Set<string>): Promise<string[]> {
    if (a.kind === 'key_holders') return keyHolders(tx, org, a.key, a.scope, place);
    if (a.kind === 'chain_until') {
      const m = await chainUntil(tx, org, { personId: input.subjectPersonId, userId: input.requesterUserId }, excluded, this.requirementOf(a, place, input.payload)!);
      return m ? [m] : [];
    }
    if (a.kind === 'manager') {
      const m = await this.managerOf(tx, org, input.subjectPersonId, input.requesterUserId, a.level ?? 1);
      return m ? [m] : [];
    }
    if (a.kind === 'cost_centre_owner') {
      const cc = input.payload[a.field];
      if (typeof cc !== 'string' || !UUID.test(cc)) return [];
      const row = await tx.costCentre.findFirst({ where: { organizationId: org, id: cc, archivedAt: null }, select: { ownerUserId: true } });
      return row?.ownerUserId ? [row.ownerUserId] : [];
    }
    if (a.kind === 'app_owner') {
      const app = input.payload[a.field];
      if (typeof app !== 'string' || !UUID.test(app)) return [];
      const row = await tx.sdBusinessApp.findFirst({ where: { organizationId: org, id: app, status: 'active' }, select: { ownerUserId: true } });
      return row ? [row.ownerUserId] : [];
    }
    if (a.kind === 'users') return a.userIds;
    // Answer 2647: the job's hiring manager, as the module put it in the request's values.
    if (a.kind === 'hiring_manager') {
      const v = input.payload.hiring_manager_id;
      return typeof v === 'string' && UUID.test(v) ? [v] : [];
    }
    // S-6 (answer 1330): the company's HR Admins.
    if (a.kind === 'hr') return this.hrAdmins(tx, org);
    return (await tx.userGroupMember.findMany({ where: { organizationId: org, groupId: a.groupId }, select: { userId: true }, take: MAX.users })).map((m) => m.userId);
  }

  private async active(tx: Tx, org: string, ids: string[]): Promise<string[]> {
    if (!ids.length) return [];
    const ok = new Set((await tx.user.findMany({ where: { organizationId: org, id: { in: ids }, status: 'active' }, select: { id: true } })).map((u) => u.id));
    return [...new Set(ids)].filter((id) => ok.has(id));
  }

  /** Active people holding the HR Admin key set (org.settings.manage) through their profile or a role grant in force today. */
  async hrAdmins(tx: Tx, org: string): Promise<string[]> {
    const profiles = (await tx.permissionProfile.findMany({ where: { organizationId: org, permissionsJson: { contains: '"org.settings.manage"' } }, select: { id: true } })).map((p) => p.id);
    if (!profiles.length) return [];
    const today = new Date(`${todayIst()}T00:00:00Z`);
    const [byProfile, byGrant] = await Promise.all([
      tx.user.findMany({ where: { organizationId: org, permissionProfileId: { in: profiles } }, select: { id: true }, take: MAX.users }),
      tx.roleGrant.findMany({ where: { organizationId: org, permissionProfileId: { in: profiles }, status: 'active', validFrom: { lte: today }, OR: [{ validTo: null }, { validTo: { gte: today } }] }, select: { userId: true }, take: MAX.users }),
    ]);
    return this.active(tx, org, [...byProfile.map((u) => u.id), ...byGrant.map((g) => g.userId)]);
  }

  /** The delegate who holds tasks for this approver today (never chained), or null. */
  private async delegateOf(tx: Tx, org: string, userId: string, type: string): Promise<string | null> {
    const today = new Date(`${todayIst()}T00:00:00Z`);
    const d = await tx.wfDelegation.findFirst({
      where: { organizationId: org, userId, revokedAt: null, startsOn: { lte: today }, endsOn: { gte: today }, OR: [{ requestTypes: { isEmpty: true } }, { requestTypes: { has: type } }] },
      orderBy: { createdAt: 'desc' },
    });
    if (!d) return null;
    return (await this.active(tx, org, [d.delegateUserId]))[0] ?? null;
  }

  // ------------------------------------------------------------------------------------------ submit

  /**
   * Freezes the route and opens the first step, inside the caller's transaction. Returns the request id (and whether it
   * was decided at once: no steps, or every step skipped), plus notices to send after commit.
   */
  /**
   * E2: works out the route of a request: the company's policy (the first rule whose condition holds, else its
   * "otherwise" steps) or the module's built-in steps, each resolved to people. Reads only. submit() saves what it
   * returns; "Try it" (Settings › Approval policies) shows it, so both always route the same way. `chosen` replaces the
   * company's saved policy (a draft being tried); undefined reads the saved one.
   */
  async route(tx: Tx, ctx: CompanyContext, input: SubmitInput, chosen?: ChosenRoute | null): Promise<RouteResult> {
    const org = ctx.organizationId;
    this.type(input.type);
    const fields = input.payloadFields.length ? input.payloadFields : declaredFields(input.type);
    const excluded = new Set([input.requesterUserId, input.raisedByUserId].filter((x): x is string => Boolean(x)));
    const fallback = await this.active(tx, org, input.fallbackUserIds);
    let place: Place | null = null;
    const placeFor = async () => (place ??= await placeOf(tx, org, input.subjectPersonId, input.requesterUserId, input.payload));
    const steps: FrozenStep[] = [];
    const noApprover: string[] = [];
    const empty: string[] = [];
    // Settings S-6 (answer 1330) and E2: the company's own steps for this request type, when it set them (a request the
    // module decides at once, with no steps, stays that way unless the module asks for the company's route anyway).
    const policy = chosen !== undefined ? chosen : (input.steps.length || input.alwaysRoute) && this.policies ? await this.policies.stepsFor(tx, ctx, input.type, input.payload, fields) : null;
    // Answer 1765: built-in steps of a people request take the company's reminder and escalation hours too.
    const builtIn = (policy && !policy.addOn) || !this.policies ? input.steps : await this.policies.builtIn(tx, ctx, input.type, input.steps);
    // E2 review item 1: the module's required steps follow the company's own, so a saved policy can never drop a control.
    // Answer 2785: on add-on types (other pay types, exits, letters) the company's steps come after the module's.
    const all = !policy ? builtIn : policy.addOn ? [...builtIn, ...policy.steps] : [...policy.steps, ...input.steps.filter((x) => x.required)];
    for (const s of all) {
      const skip = s.skipIf ? evaluate(s.skipIf, input.payload, fields).pass : false;
      const derived = s.approvers.some((a) => a.kind === 'key_holders' || a.kind === 'chain_until');
      const p = derived ? await placeFor() : { entityId: null, departmentId: null, locationId: null };
      let ids = await this.active(tx, org, (await Promise.all(s.approvers.map((a) => this.resolve(tx, org, a, input, p, excluded)))).flat());
      // E2 review item 7: a step made only of key or limit kinds keeps what its deciders need, checked again later.
      const requires = derived && s.approvers.every((a) => a.kind === 'key_holders' || a.kind === 'chain_until') ? s.approvers.map((a) => this.requirementOf(a, p, input.payload)!) : undefined;
      const self = s.selfApproval === 'allowed';
      // YX-WF-04 / 18: the requester and the person who raised it for them are taken out (unless self-approval is allowed;
      // even then only the requester, never a proxy raiser).
      ids = ids.filter((id) => !(id === input.raisedByUserId && id !== input.requesterUserId) && (self || !excluded.has(id)));
      if (!ids.length && !skip) {
        ids = fallback.filter((id) => !excluded.has(id));
        if (ids.length) noApprover.push(s.name);
        else empty.push(s.name);
      }
      steps.push({ ...s, approverIds: ids, need: needOf(s, ids.length), state: skip ? 'skipped' : 'waiting', ...(requires ? { requires, fallbackIds: fallback.filter((id) => !excluded.has(id)) } : {}) });
    }
    return { steps, noApprover, empty, version: policy?.version ?? null, rule: policy?.rule ?? null };
  }

  async submit(tx: Tx, ctx: CompanyContext, input: SubmitInput): Promise<{ id: string; status: string; notices: Notice[] }> {
    const org = ctx.organizationId;
    const type = this.type(input.type);
    const { steps, noApprover, empty, version } = await this.route(tx, ctx, input);
    if (empty.length) throw new BadRequestException({ statusCode: 400, code: 'NO_APPROVER', message: `No one can approve the step "${empty[0]}" for this request. Ask the desk admin to check the approvers.` });
    const fields = input.payloadFields.length ? input.payloadFields : declaredFields(input.type);
    const req = await tx.wfRequest.create({
      data: {
        organizationId: org,
        requestType: input.type,
        subjectType: input.subjectType,
        subjectId: input.subjectId,
        title: input.title.slice(0, 200),
        summary: input.summary.slice(0, 40) as unknown as Prisma.InputJsonValue,
        requesterUserId: input.requesterUserId,
        raisedByUserId: input.raisedByUserId,
        subjectPersonId: input.subjectPersonId,
        steps: steps as unknown as Prisma.InputJsonValue,
        // E2 (review item 6): only the type's declared fields, as they routed it, and the policy version used.
        payload: Object.fromEntries(fields.filter((f) => input.payload[f.key] !== undefined).map((f) => [f.key, input.payload[f.key]])) as Prisma.InputJsonValue,
        policyVersion: version,
        risk: input.risk ?? type.risk,
      },
    });
    await this.log(tx, org, req.id, null, null, input.raisedByUserId ?? input.requesterUserId, null, 'submitted', null, 'web');
    for (const [i, s] of steps.entries()) if (s.state === 'skipped') await this.log(tx, org, req.id, null, i, null, null, 'skipped', 'The step condition held', 'system');
    await AuditService.recordIn(tx, ctx, { actorUserId: input.raisedByUserId ?? input.requesterUserId, action: 'workflow.request.submitted', entityType: 'wf_request', entityId: req.id, metadata: { type: input.type, subjectType: input.subjectType, subjectId: input.subjectId, steps: steps.map((s) => ({ name: s.name, approvers: s.approverIds, state: s.state })) } });
    const notices: Notice[] = [];
    // Founder decision 9 Oct 2026: the leads approve it, and HR Admins hear about it so they can fix the data behind it.
    if (noApprover.length) notices.push({ to: await this.hrAdmins(tx, org), requestId: req.id, type: 'workflow.approval.no_approver', title: req.title, link: '/yx/people/directory', text: `No approver found for "${noApprover.join('", "')}", so ${(input.fallbackWording ?? DEFAULT_FALLBACK).who} got it. ${(input.fallbackWording ?? DEFAULT_FALLBACK).check}` });
    const after = await this.advance(tx, ctx, req.id, notices);
    return { id: req.id, status: after.status, notices };
  }

  /** Opens the next waiting step, or finishes the request when none is left. */
  private async advance(tx: Tx, ctx: CompanyContext, requestId: string, notices: Notice[], now = new Date()) {
    const org = ctx.organizationId;
    const req = await tx.wfRequest.findFirstOrThrow({ where: { organizationId: org, id: requestId } });
    const steps = req.steps as unknown as FrozenStep[];
    const next = steps.findIndex((s) => s.state === 'waiting');
    if (next < 0) return this.finish(tx, ctx, req, 'approved', notices);
    steps[next].state = 'open';
    const s = steps[next];
    if (this.type(req.requestType).distinctSteps && next > 0) {
      // Whoever approved an earlier step does not get a task in this one (kept when no one else is left, so the
      // refusal in decide() says why instead of the request stalling silently).
      const earlier = new Set((await tx.wfAction.findMany({ where: { organizationId: org, requestId: req.id, action: { in: ['approved', 'self_approved'] } }, select: { actorUserId: true } })).map((a) => a.actorUserId));
      const others = s.approverIds.filter((id) => !earlier.has(id));
      if (others.length) {
        s.approverIds = others;
        s.need = needOf(s, others.length);
      }
    }
    for (const approver of s.approverIds) {
      const delegate = await this.delegateOf(tx, org, approver, req.requestType);
      // E2 review item 7: a delegate who lacks what the step needs does not take it; the approver keeps it.
      const holder = delegate && delegate !== req.requesterUserId && delegate !== req.raisedByUserId && !s.approverIds.includes(delegate) && (await meets(tx, org, delegate, s.requires)) ? delegate : approver;
      await tx.wfTask.create({
        data: {
          organizationId: org,
          requestId: req.id,
          step: next,
          assigneeUserId: holder,
          onBehalfOfUserId: holder === approver ? null : approver,
          dueAt: s.timeoutHours ? new Date(now.getTime() + hours(s.timeoutHours)) : null,
          remindAt: s.remindAfterHours ? new Date(now.getTime() + hours(s.remindAfterHours)) : null,
        },
      });
      if (holder !== approver) await this.log(tx, org, req.id, null, next, holder, approver, 'delegated', 'Delegated while away', 'system');
    }
    const updated = await tx.wfRequest.update({ where: { id: req.id }, data: { steps: steps as unknown as Prisma.InputJsonValue, currentStep: next, version: { increment: 1 }, updatedAt: now } });
    const holders = (await tx.wfTask.findMany({ where: { organizationId: org, requestId: req.id, step: next, status: 'open' }, select: { assigneeUserId: true } })).map((t) => t.assigneeUserId);
    notices.push({ to: holders, requestId: req.id, type: 'workflow.approval.needed', title: req.title, link: `/yx/approvals?request=${req.id}`, text: `${this.type(req.requestType).label}: ${s.name}`, actor: req.requesterUserId });
    return updated;
  }

  private async finish(tx: Tx, ctx: CompanyContext, req: Prisma.WfRequestGetPayload<object>, outcome: Outcome, notices: Notice[]) {
    const done = await tx.wfRequest.updateMany({ where: { id: req.id, status: 'pending' }, data: { status: outcome, decidedAt: new Date(), version: { increment: 1 }, updatedAt: new Date() } });
    if (!done.count) throw new ConflictException('This request was already decided.');
    const after = await tx.wfRequest.findFirstOrThrow({ where: { id: req.id } });
    await AuditService.recordIn(tx, ctx, { actorUserId: null, action: `workflow.request.${outcome}`, entityType: 'wf_request', entityId: req.id, metadata: { type: req.requestType, subjectId: req.subjectId } });
    await this.type(req.requestType).onDecided(tx, after, outcome, (run) => notices.push({ to: [], requestId: req.id, type: 'workflow.approval.decided', title: req.title, link: '', text: '', run }));
    const why = outcome === 'rejected' ? await tx.wfAction.findFirst({ where: { organizationId: req.organizationId, requestId: req.id, action: { in: ['rejected', 'auto_rejected'] } }, orderBy: { createdAt: 'desc' }, select: { reason: true } }) : null;
    if (req.requesterUserId) notices.push({ to: [req.requesterUserId], requestId: req.id, type: 'workflow.approval.decided', title: req.title, link: this.type(req.requestType).requesterLink(after), text: outcome === 'approved' ? 'Approved' : 'Not approved', toRequester: req.requesterUserId, reason: why?.reason ?? null });
    return after;
  }

  private log(tx: Tx, org: string, requestId: string, taskId: string | null, step: number | null, actor: string | null, behalf: string | null, action: string, reason: string | null, channel: string) {
    return tx.wfAction.create({ data: { organizationId: org, requestId, taskId, step, actorUserId: actor, onBehalfOfUserId: behalf, action, reason: reason?.slice(0, 1000) ?? null, channel } });
  }

  /** Closes a step's other open tasks and tells their holders (US-G-044 "others are told"). */
  private async closeOthers(tx: Tx, org: string, req: Prisma.WfRequestGetPayload<object>, step: number, why: string, notices: Notice[]) {
    const open = await tx.wfTask.findMany({ where: { organizationId: org, requestId: req.id, step, status: 'open' } });
    for (const t of open) {
      await tx.wfTask.update({ where: { id: t.id }, data: { status: 'closed', decidedAt: new Date(), version: { increment: 1 }, updatedAt: new Date() } });
      await this.log(tx, org, req.id, t.id, step, null, null, 'closed', why, 'system');
    }
    if (open.length) notices.push({ to: open.map((t) => t.assigneeUserId), requestId: req.id, type: 'workflow.approval.decided', title: req.title, link: `/yx/approvals?request=${req.id}`, text: why });
  }

  /** Applies a step verdict: next step, or the end of the request. */
  private async settle(tx: Tx, ctx: CompanyContext, req: Prisma.WfRequestGetPayload<object>, step: number, v: 'approved' | 'rejected', notices: Notice[], why: string) {
    const steps = req.steps as unknown as FrozenStep[];
    steps[step].state = v;
    await tx.wfRequest.update({ where: { id: req.id }, data: { steps: steps as unknown as Prisma.InputJsonValue, version: { increment: 1 }, updatedAt: new Date() } });
    await this.closeOthers(tx, ctx.organizationId, req, step, why, notices);
    if (v === 'rejected') return this.finish(tx, ctx, await tx.wfRequest.findFirstOrThrow({ where: { id: req.id } }), 'rejected', notices);
    return this.advance(tx, ctx, req.id, notices);
  }

  // ------------------------------------------------------------------------------------------ deciding

  /**
   * An approver's decision. Only the task's holder decides; a reject needs a reason (YX-WF-08). channel is the SD-2.06
   * seam (Teams / Slack / push arrive later with their own signed links).
   */
  async decide(ctx: CompanyContext, userId: string, taskId: string, decision: 'approve' | 'reject' | 'send_back', reason: string | null, channel: 'web' | 'mobile' | 'teams' | 'slack' | 'push' = 'web', opts: DecideOptions = {}) {
    const notices: Notice[] = [];
    const res = await this.tenantPrisma.forTenant(ctx, async (tx) => {
      const org = ctx.organizationId;
      const task = await tx.wfTask.findFirst({ where: { organizationId: org, id: taskId } });
      // Someone else's task is "not found": approvers never learn about requests that are not theirs.
      if (!task || task.assigneeUserId !== userId) throw new NotFoundException('No such approval.');
      await tx.$queryRaw`SELECT id FROM wf_requests WHERE organization_id = ${org}::uuid AND id = ${task.requestId}::uuid FOR UPDATE`;
      const req = await tx.wfRequest.findFirstOrThrow({ where: { organizationId: org, id: task.requestId } });
      const fresh = await tx.wfTask.findFirstOrThrow({ where: { id: task.id } });
      if (fresh.status !== 'open' || req.status !== 'pending' || fresh.step !== req.currentStep) throw new ConflictException('This approval is already closed.');
      if (decision === 'reject' && !reason?.trim()) throw new BadRequestException('Say why you are not approving it.');
      // An expense claim's reason is read by the employee: at least 3 letters here too, as on the claim page (founder, 2 Nov 2026).
      if (decision !== 'approve' && req.subjectType === 'expense_claim' && (reason?.trim().length ?? 0) < 3)
        throw new BadRequestException(decision === 'send_back' ? 'Say what the employee should change.' : 'Say why you are not approving it.');
      if (decision === 'send_back' && !reason?.trim()) throw new BadRequestException('Say what to change, so the person who asked knows.');
      const steps = req.steps as unknown as FrozenStep[];
      const s = steps[fresh.step];
      const own = userId === req.requesterUserId;
      if ((own && s.selfApproval !== 'allowed') || (userId === req.raisedByUserId && !own)) throw new ForbiddenException('You cannot approve a request you raised.');
      const type = this.type(req.requestType);
      // E2 review item 7: someone who lost the key or limit since the request was sent no longer decides it; the step goes to its fallback people.
      if (s.requires && !(await meets(tx, org, userId, s.requires))) return { moved: await this.moveToFallback(tx, ctx, req, fresh, userId, notices) };
      if (type.decideOnlyVia && opts.via !== type.key) throw new ConflictException({ statusCode: 409, code: 'DECIDE_ON_ITS_PAGE', message: `Decide this on its own page: ${type.label}.`, link: type.decideOnlyVia });
      if (decision === 'send_back') {
        if (!type.sendBack || !(await type.sendBack.allowed(tx, req))) throw new BadRequestException(`${type.label} requests cannot be sent back for changes here. Approve it, or do not approve it with a reason.`);
        await this.sendBackIn(tx, ctx, req, fresh, userId, reason!.trim(), channel, notices);
        return tx.wfRequest.findFirstOrThrow({ where: { id: req.id }, select: { id: true, status: true, currentStep: true } });
      }
      if (type.distinctSteps && decision === 'approve' && fresh.step > 0) {
        const before = await tx.wfAction.count({ where: { organizationId: org, requestId: req.id, actorUserId: userId, action: { in: ['approved', 'self_approved'] }, step: { lt: fresh.step } } });
        if (before) throw new ForbiddenException('You approved an earlier step of this request, so someone else must approve this one.');
      }
      await tx.wfTask.update({ where: { id: fresh.id }, data: { status: decision === 'approve' ? 'approved' : 'rejected', decidedAt: new Date(), version: { increment: 1 }, updatedAt: new Date() } });
      const action = decision === 'reject' ? 'rejected' : own ? 'self_approved' : 'approved';
      await this.log(tx, org, req.id, fresh.id, fresh.step, userId, fresh.onBehalfOfUserId, action, reason?.trim() || null, channel);
      await AuditService.recordIn(tx, ctx, { actorUserId: userId, action: `workflow.request.${action}`, entityType: 'wf_request', entityId: req.id, metadata: { step: fresh.step, onBehalfOf: fresh.onBehalfOfUserId, channel, selfApproval: own, ...(opts.evidence ? { confirmed: opts.evidence } : {}) } });
      const tasks = await tx.wfTask.findMany({ where: { organizationId: org, requestId: req.id, step: fresh.step }, select: { status: true, assigneeUserId: true, onBehalfOfUserId: true } });
      // A person counts once even if they hold two tasks (their own and one on behalf of someone).
      const v = verdict(s, s.approverIds.length, tasks.filter((t) => t.status === 'approved').length, tasks.filter((t) => t.status === 'rejected').length);
      if (v !== 'open') await this.settle(tx, ctx, req, fresh.step, v, notices, v === 'approved' ? `${s.name}: approved` : `${s.name}: not approved`);
      return tx.wfRequest.findFirstOrThrow({ where: { id: req.id }, select: { id: true, status: true, currentStep: true } });
    });
    await this.send(ctx, notices);
    if ('moved' in res) throw new ForbiddenException(`You no longer hold what this step needs, so it has gone to ${res.moved || 'the fallback approvers'}.`);
    return res;
  }

  /** E2 review item 7: closes a task whose holder no longer qualifies and hands the step to its fallback people. */
  private async moveToFallback(tx: Tx, ctx: CompanyContext, req: Prisma.WfRequestGetPayload<object>, task: Prisma.WfTaskGetPayload<object>, userId: string, notices: Notice[]): Promise<string> {
    const org = ctx.organizationId;
    const steps = req.steps as unknown as FrozenStep[];
    const s = steps[task.step];
    await tx.wfTask.update({ where: { id: task.id }, data: { status: 'closed', decidedAt: new Date(), version: { increment: 1 }, updatedAt: new Date() } });
    const from = task.onBehalfOfUserId ?? task.assigneeUserId;
    const holding = new Set((await tx.wfTask.findMany({ where: { organizationId: org, requestId: req.id, step: task.step, status: 'open' }, select: { assigneeUserId: true } })).map((t) => t.assigneeUserId));
    const to = (await this.active(tx, org, s.fallbackIds ?? [])).filter((id) => id !== req.requesterUserId && id !== req.raisedByUserId && id !== userId && !holding.has(id));
    for (const id of to) await tx.wfTask.create({ data: { organizationId: org, requestId: req.id, step: task.step, assigneeUserId: id } });
    s.approverIds = [...s.approverIds.filter((id) => id !== from && id !== userId), ...to];
    s.need = Math.min(s.need, Math.max(1, s.approverIds.length));
    await tx.wfRequest.update({ where: { id: req.id }, data: { steps: steps as unknown as Prisma.InputJsonValue, version: { increment: 1 }, updatedAt: new Date() } });
    await this.log(tx, org, req.id, task.id, task.step, null, null, 'reassigned', 'The approver no longer holds what the step needs', 'system');
    await AuditService.recordIn(tx, ctx, { actorUserId: userId, action: 'workflow.task.requirement_lost', entityType: 'wf_request', entityId: req.id, metadata: { taskId: task.id, step: task.step, to } });
    if (to.length) notices.push({ to, requestId: req.id, type: 'workflow.approval.needed', title: req.title, link: `/yx/approvals?request=${req.id}`, text: `${this.type(req.requestType).label}: ${s.name}`, actor: req.requesterUserId });
    return [...(await this.names(tx, org, to)).values()].join(', ');
  }

  /**
   * "Send back for changes": the request ends as sent_back (its other open tasks close), the module returns it to the
   * person who asked (who changes it and sends it again as a new request), and they are told what to change.
   */
  private async sendBackIn(tx: Tx, ctx: CompanyContext, req: Prisma.WfRequestGetPayload<object>, task: Prisma.WfTaskGetPayload<object>, userId: string, reason: string, channel: string, notices: Notice[]) {
    const org = ctx.organizationId;
    const now = new Date();
    await tx.wfTask.update({ where: { id: task.id }, data: { status: 'sent_back', decidedAt: now, version: { increment: 1 }, updatedAt: now } });
    await this.log(tx, org, req.id, task.id, task.step, userId, task.onBehalfOfUserId, 'sent_back', reason, channel);
    await AuditService.recordIn(tx, ctx, { actorUserId: userId, action: 'workflow.request.sent_back', entityType: 'wf_request', entityId: req.id, metadata: { step: task.step, onBehalfOf: task.onBehalfOfUserId, channel, reason } });
    const steps = req.steps as unknown as FrozenStep[];
    steps[task.step].state = 'sent_back';
    const done = await tx.wfRequest.updateMany({ where: { id: req.id, status: 'pending' }, data: { status: 'sent_back', steps: steps as unknown as Prisma.InputJsonValue, decidedAt: now, version: { increment: 1 }, updatedAt: now } });
    if (!done.count) throw new ConflictException('This request was already decided.');
    await this.closeOthers(tx, org, req, task.step, `${steps[task.step].name}: sent back for changes`, notices);
    const after = await tx.wfRequest.findFirstOrThrow({ where: { id: req.id } });
    const type = this.type(req.requestType);
    await type.sendBack!.apply(tx, after, reason);
    if (req.requesterUserId) notices.push({ to: [req.requesterUserId], requestId: req.id, type: 'workflow.approval.decided', title: req.title, link: type.requesterLink(after), text: SENT_BACK, toRequester: req.requesterUserId, reason });
  }

  /**
   * PLT-04 bulk decide: each task through decide(), one transaction each, so every check holds per task and one refusal
   * never undoes or hides the others. Every task gets a line: decided, or refused with the reason a single decision gives.
   */
  async decideMany(ctx: CompanyContext, userId: string, taskIds: string[], decision: 'approve' | 'reject', reason: string | null, channel: 'web' | 'mobile' = 'web') {
    if (decision === 'reject' && !reason?.trim()) throw new BadRequestException('Say why you are not approving them.');
    const results: BulkResult[] = [];
    for (const taskId of [...new Set(taskIds)]) {
      try {
        const r = await this.decide(ctx, userId, taskId, decision, reason, channel);
        results.push({ taskId, ok: true, requestStatus: r.status });
      } catch (e) {
        if (!(e instanceof HttpException)) this.logger.error(`bulk decide ${taskId}: ${(e as Error).message}`);
        results.push({ taskId, ok: false, message: e instanceof HttpException ? httpMessage(e) : 'Not decided. Try this one again.' });
      }
    }
    return { results };
  }

  /** The module withdraws a pending request (the requester cancelled what it was for). */
  async withdraw(tx: Tx, ctx: CompanyContext, requestId: string, byUserId: string | null, reason: string) {
    const org = ctx.organizationId;
    const req = await tx.wfRequest.findFirst({ where: { organizationId: org, id: requestId } });
    if (!req || req.status !== 'pending') return;
    await tx.wfRequest.update({ where: { id: req.id }, data: { status: 'withdrawn', decidedAt: new Date(), version: { increment: 1 }, updatedAt: new Date() } });
    const open = await tx.wfTask.findMany({ where: { organizationId: org, requestId, status: 'open' } });
    await tx.wfTask.updateMany({ where: { organizationId: org, requestId, status: 'open' }, data: { status: 'closed', decidedAt: new Date(), updatedAt: new Date() } });
    await this.log(tx, org, req.id, null, req.currentStep, byUserId, null, 'withdrawn', reason, 'web');
    await AuditService.recordIn(tx, ctx, { actorUserId: byUserId, action: 'workflow.request.withdrawn', entityType: 'wf_request', entityId: req.id, metadata: { reason, closedTasks: open.length } });
  }

  // ------------------------------------------------------------------------------------------ reminders and timeouts

  /** Job every 5 minutes: reminders (at most 3 per task) and the step's timeout action (P03 §4.6, US-G-043). */
  async tick(now = new Date()): Promise<number> {
    const due = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) =>
      tx.wfTask.findMany({ where: { status: 'open', OR: [{ remindAt: { lte: now } }, { dueAt: { lte: now } }] }, select: { id: true, organizationId: true }, take: 500 }),
    );
    let n = 0;
    for (const d of due) {
      const ctx: CompanyContext = { organizationId: d.organizationId, isSuperAdmin: false };
      const notices: Notice[] = [];
      try {
        n += await this.tenantPrisma.forTenant(ctx, (tx) => this.tickOne(tx, ctx, d.id, now, notices));
        await this.send(ctx, notices);
      } catch (e) {
        this.logger.warn(`approval tick ${d.id}: ${(e as Error).message}`);
      }
    }
    return n;
  }

  private async tickOne(tx: Tx, ctx: CompanyContext, taskId: string, now: Date, notices: Notice[]): Promise<number> {
    const org = ctx.organizationId;
    const t0 = await tx.wfTask.findFirst({ where: { organizationId: org, id: taskId } });
    if (!t0) return 0;
    await tx.$queryRaw`SELECT id FROM wf_requests WHERE organization_id = ${org}::uuid AND id = ${t0.requestId}::uuid FOR UPDATE`;
    const t = await tx.wfTask.findFirstOrThrow({ where: { id: taskId } });
    const req = await tx.wfRequest.findFirstOrThrow({ where: { id: t.requestId } });
    if (t.status !== 'open' || req.status !== 'pending' || t.step !== req.currentStep) return 0;
    const s = (req.steps as unknown as FrozenStep[])[t.step];
    const type = this.type(req.requestType);
    if (t.dueAt && t.dueAt <= now) {
      const action = s.onTimeout ?? 'escalate';
      // P03 Q2: auto-actions only where the type allows them and never for high-risk types; otherwise escalate.
      if ((action === 'approve' || action === 'reject') && type.autoActions && req.risk !== 'high') {
        await this.log(tx, org, req.id, t.id, t.step, null, null, action === 'approve' ? 'auto_approved' : 'auto_rejected', `No answer within ${s.timeoutHours} hours`, 'system');
        await AuditService.recordIn(tx, ctx, { actorUserId: null, action: `workflow.request.auto_${action === 'approve' ? 'approved' : 'rejected'}`, entityType: 'wf_request', entityId: req.id, metadata: { step: t.step, after: s.timeoutHours } });
        await this.settle(tx, ctx, req, t.step, action === 'approve' ? 'approved' : 'rejected', notices, `${s.name}: no answer in time`);
        return 1;
      }
      // Escalate once: the approver's manager also gets the task.
      // E2 review item 7: on a key or limit step the approver's manager must hold what it needs; else its fallback people.
      const need = (req.steps as unknown as FrozenStep[])[t.step];
      const up = await this.managerOf(tx, org, null, t.onBehalfOfUserId ?? t.assigneeUserId, 1);
      const boss = need?.requires && (!up || !(await meets(tx, org, up, need.requires))) ? (need.fallbackIds?.find((id) => id !== req.requesterUserId && id !== req.raisedByUserId && !need.approverIds.includes(id)) ?? null) : up;
      const ok = boss && boss !== req.requesterUserId && boss !== req.raisedByUserId && (await this.active(tx, org, [boss])).length;
      if (ok && !(await tx.wfTask.findFirst({ where: { organizationId: org, requestId: req.id, step: t.step, assigneeUserId: boss, status: 'open' } }))) {
        await tx.wfTask.create({ data: { organizationId: org, requestId: req.id, step: t.step, assigneeUserId: boss } });
        // The manager's approval counts as the approver's own.
        const steps = req.steps as unknown as FrozenStep[];
        if (!steps[t.step].approverIds.includes(boss)) steps[t.step].approverIds.push(boss);
        await tx.wfRequest.update({ where: { id: req.id }, data: { steps: steps as unknown as Prisma.InputJsonValue, version: { increment: 1 } } });
        notices.push({ to: [boss], requestId: req.id, type: 'workflow.approval.needed', title: req.title, link: `/yx/approvals?request=${req.id}`, text: `Escalated to you: ${s.name}`, actor: req.requesterUserId });
      }
      await tx.wfTask.update({ where: { id: t.id }, data: { dueAt: null, escalatedAt: now, version: { increment: 1 }, updatedAt: now } });
      await this.log(tx, org, req.id, t.id, t.step, null, null, 'escalated', ok ? 'No answer in time: sent to their manager too' : 'No answer in time (no manager to send it to)', 'system');
      return 1;
    }
    if (t.remindAt && t.remindAt <= now) {
      const more = t.reminders + 1 < 3 && s.remindAfterHours;
      await tx.wfTask.update({ where: { id: t.id }, data: { reminders: { increment: 1 }, remindAt: more ? new Date(now.getTime() + hours(s.remindAfterHours!)) : null, version: { increment: 1 }, updatedAt: now } });
      await this.log(tx, org, req.id, t.id, t.step, null, null, 'reminded', null, 'system');
      notices.push({ to: [t.assigneeUserId], requestId: req.id, type: 'workflow.approval.reminder', title: req.title, link: `/yx/approvals?request=${req.id}`, text: `Still waiting for you: ${s.name}`, actor: req.requesterUserId });
      return 1;
    }
    return 0;
  }

  /**
   * A module's own timeout (answer 2761: no answer in 5 working days goes to HR): the open step of a pending request is
   * also given to these people (never the requester or whoever raised it), like the engine's own escalation; any one of
   * them may decide it. Returns how many got it. The caller sends `notices` after its transaction.
   */
  async handOver(tx: Tx, ctx: CompanyContext, requestId: string, toUserIds: string[], why: string, notices: Notice[]): Promise<number> {
    const org = ctx.organizationId;
    await tx.$queryRaw`SELECT id FROM wf_requests WHERE organization_id = ${org}::uuid AND id = ${requestId}::uuid FOR UPDATE`;
    const req = await tx.wfRequest.findFirst({ where: { organizationId: org, id: requestId } });
    if (!req || req.status !== 'pending') return 0;
    const steps = req.steps as unknown as FrozenStep[];
    const s = steps[req.currentStep];
    const held = new Set((await tx.wfTask.findMany({ where: { organizationId: org, requestId, step: req.currentStep, status: 'open' }, select: { assigneeUserId: true } })).map((t) => t.assigneeUserId));
    const to = (await this.active(tx, org, toUserIds)).filter((u) => u !== req.requesterUserId && u !== req.raisedByUserId && !held.has(u));
    for (const u of to) await tx.wfTask.create({ data: { organizationId: org, requestId, step: req.currentStep, assigneeUserId: u } });
    s.approverIds = [...new Set([...s.approverIds, ...to])];
    await tx.wfRequest.update({ where: { id: requestId }, data: { steps: steps as unknown as Prisma.InputJsonValue, version: { increment: 1 } } });
    await this.log(tx, org, requestId, null, req.currentStep, null, null, 'escalated', to.length ? why : `${why} (nobody to send it to)`, 'system');
    if (to.length) notices.push({ to, requestId, type: 'workflow.approval.needed', title: req.title, link: `/yx/approvals?request=${requestId}`, text: `Escalated to you: ${s.name}`, actor: req.requesterUserId });
    return to.length;
  }

  // ------------------------------------------------------------------------------------------ delegation

  private async moveOpenTasks(tx: Tx, org: string, from: string, to: string, types: string[]) {
    // Never chained (YX-WF-07): only the person's own tasks move, not those they already hold for someone else.
    const open = await tx.wfTask.findMany({ where: { organizationId: org, assigneeUserId: from, onBehalfOfUserId: null, status: 'open' } });
    let moved = 0;
    for (const t of open) {
      const req = await tx.wfRequest.findFirstOrThrow({ where: { id: t.requestId } });
      if (types.length && !types.includes(req.requestType)) continue;
      // Never to the requester or the person who raised it, and never twice to the same person on one step.
      if (to === req.requesterUserId || to === req.raisedByUserId) continue;
      if (await tx.wfTask.findFirst({ where: { organizationId: org, requestId: t.requestId, step: t.step, assigneeUserId: to, status: 'open' } })) continue;
      if (!(await meets(tx, org, to, (req.steps as unknown as FrozenStep[])[t.step]?.requires))) continue;
      await tx.wfTask.update({ where: { id: t.id }, data: { assigneeUserId: to, onBehalfOfUserId: from, version: { increment: 1 }, updatedAt: new Date() } });
      await this.log(tx, org, t.requestId, t.id, t.step, to, from, 'delegated', 'Delegated while away', 'system');
      moved++;
    }
    return moved;
  }

  /** "I'm away from … to …, X approves for me" (P03 §4.4). Open tasks move at once when it starts today. */
  async delegate(ctx: CompanyContext, userId: string, input: { delegateUserId: string; startsOn: string; endsOn: string; requestTypes?: string[] }, source: 'manual' | 'leave' = 'manual') {
    return this.tenantPrisma.forTenant(ctx, (tx) => this.delegateIn(tx, ctx, userId, input, source, userId));
  }

  async delegateIn(tx: Tx, ctx: CompanyContext, userId: string, input: { delegateUserId: string; startsOn: string; endsOn: string; requestTypes?: string[] }, source: 'manual' | 'leave', by: string | null) {
    const org = ctx.organizationId;
    if (input.delegateUserId === userId) throw new BadRequestException('Choose someone other than yourself.');
    if (!(await this.active(tx, org, [input.delegateUserId])).length) throw new BadRequestException('Choose an active colleague.');
    if (input.endsOn < input.startsOn) throw new BadRequestException('The last day is before the first day.');
    if (Date.parse(input.endsOn) - Date.parse(input.startsOn) > 366 * 86_400_000) throw new BadRequestException('Delegate for up to a year at a time.');
    const types = (input.requestTypes ?? []).filter((k) => Boolean(this.typeOf(k)));
    const d = await tx.wfDelegation.create({ data: { organizationId: org, userId, delegateUserId: input.delegateUserId, startsOn: new Date(`${input.startsOn}T00:00:00Z`), endsOn: new Date(`${input.endsOn}T00:00:00Z`), requestTypes: types, source, createdBy: by } });
    const today = todayIst();
    const moved = input.startsOn <= today && input.endsOn >= today ? await this.moveOpenTasks(tx, org, userId, input.delegateUserId, types) : 0;
    await AuditService.recordIn(tx, ctx, { actorUserId: by, action: 'workflow.delegation.created', entityType: 'wf_delegation', entityId: d.id, metadata: { userId, delegateUserId: input.delegateUserId, startsOn: input.startsOn, endsOn: input.endsOn, source, moved } });
    return { id: d.id, moved };
  }

  /**
   * Seam for M02 (P03 Q3): approved leave hands the approver's tasks to the delegate they chose on the leave request,
   * else to their own manager. Called by the leave module inside its own transaction when leave is approved.
   */
  async delegateForLeave(tx: Tx, ctx: CompanyContext, userId: string, startsOn: string, endsOn: string, delegateUserId?: string | null) {
    const to = delegateUserId ?? (await this.managerOf(tx, ctx.organizationId, null, userId, 1));
    if (!to || to === userId) return null;
    return this.delegateIn(tx, ctx, userId, { delegateUserId: to, startsOn, endsOn }, 'leave', null);
  }

  /** M02 seam: cancelled leave takes back the delegation its approval made (never a manual one). */
  async revokeLeaveDelegations(tx: Tx, ctx: CompanyContext, userId: string, startsOn: string, endsOn: string) {
    const n = await tx.wfDelegation.updateMany({ where: { organizationId: ctx.organizationId, userId, source: 'leave', revokedAt: null, startsOn: new Date(`${startsOn}T00:00:00Z`), endsOn: new Date(`${endsOn}T00:00:00Z`) }, data: { revokedAt: new Date() } });
    if (n.count) await AuditService.recordIn(tx, ctx, { actorUserId: null, action: 'workflow.delegation.revoked', entityType: 'wf_delegation', entityId: userId, metadata: { source: 'leave', startsOn, endsOn, count: n.count } });
    return n.count;
  }

  async revokeDelegation(ctx: CompanyContext, userId: string, id: string) {
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      const n = await tx.wfDelegation.updateMany({ where: { organizationId: ctx.organizationId, id, userId, revokedAt: null }, data: { revokedAt: new Date() } });
      if (!n.count) throw new NotFoundException('No such delegation.');
      await AuditService.recordIn(tx, ctx, { actorUserId: userId, action: 'workflow.delegation.revoked', entityType: 'wf_delegation', entityId: id });
      return { revoked: true };
    });
  }

  async delegations(ctx: CompanyContext, userId: string) {
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      const rows = await tx.wfDelegation.findMany({ where: { organizationId: ctx.organizationId, revokedAt: null, endsOn: { gte: new Date(`${todayIst()}T00:00:00Z`) }, OR: [{ userId }, { delegateUserId: userId }] }, orderBy: { startsOn: 'asc' } });
      const names = await this.names(tx, ctx.organizationId, rows.flatMap((r) => [r.userId, r.delegateUserId]));
      return rows.map((r) => ({ id: r.id, mine: r.userId === userId, person: names.get(r.userId) ?? '', delegate: names.get(r.delegateUserId) ?? '', delegateUserId: r.delegateUserId, startsOn: r.startsOn.toISOString().slice(0, 10), endsOn: r.endsOn.toISOString().slice(0, 10), source: r.source, requestTypes: r.requestTypes }));
    });
  }

  // ------------------------------------------------------------------------------------------ reading

  private async names(tx: Tx, org: string, ids: (string | null)[]) {
    const list = [...new Set(ids.filter((x): x is string => Boolean(x)))];
    const rows = list.length ? await tx.user.findMany({ where: { organizationId: org, id: { in: list } }, select: { id: true, name: true, email: true } }) : [];
    return new Map(rows.map((u) => [u.id, u.name?.trim() || u.email]));
  }

  /** Active logins of the company by name (to pick a delegate or a named approver). Names only, 20 at most. */
  async people(ctx: CompanyContext, q: string) {
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      const rows = await tx.user.findMany({ where: { organizationId: ctx.organizationId, status: 'active', ...(q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { email: { startsWith: q, mode: 'insensitive' } }] } : {}) }, select: { id: true, name: true, email: true }, orderBy: { name: 'asc' }, take: 20 });
      return rows.map((u) => ({ id: u.id, label: u.name?.trim() || u.email.split('@')[0], detail: null }));
    });
  }

  /** What is waiting for me (YX-WF-14: the one query every count uses). */
  async inbox(ctx: CompanyContext, userId: string) {
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      const org = ctx.organizationId;
      const tasks = await tx.wfTask.findMany({ where: { organizationId: org, assigneeUserId: userId, status: 'open' }, orderBy: { createdAt: 'asc' }, take: 200 });
      const items = await this.items(tx, org, tasks);
      // T2-E 49 (2872): who asked, against my team, for the Asked by filter (never who is in it).
      const team = await this.teamOf(tx, org, userId);
      const reqs = new Map((await tx.wfRequest.findMany({ where: { organizationId: org, id: { in: items.map((i) => i.requestId) } }, select: { id: true, requesterUserId: true } })).map((r) => [r.id, r.requesterUserId]));
      return [...items.map((i) => ({ ...i, requesterTeam: team.get(reqs.get(i.requestId) ?? '') ?? null })), ...(await this.sourceItems(tx, ctx, userId))];
    });
  }

  /** Inbox rows for open tasks at their request's current step. */
  private async items(tx: Tx, org: string, tasks: Prisma.WfTaskGetPayload<object>[]): Promise<InboxItem[]> {
      const reqs = new Map((await tx.wfRequest.findMany({ where: { organizationId: org, id: { in: tasks.map((t) => t.requestId) }, status: 'pending' } })).map((r) => [r.id, r]));
      const names = await this.names(tx, org, [...reqs.values()].flatMap((r) => [r.requesterUserId, r.raisedByUserId]).concat(tasks.flatMap((t) => [t.onBehalfOfUserId, t.assigneeUserId])));
      const personIds = [...new Set([...reqs.values()].map((r) => r.subjectPersonId).filter((x): x is string => Boolean(x)))];
      const persons = new Map((personIds.length ? await tx.person.findMany({ where: { organizationId: org, id: { in: personIds } }, select: { id: true, givenName: true, familyName: true, preferredName: true } }) : []).map((p) => [p.id, p.preferredName?.trim() || [p.givenName, p.familyName].filter(Boolean).join(' ')]));
      // Send back is offered where the type has it and the company allows it for this request.
      const backable = new Set<string>();
      for (const r of reqs.values()) {
        const sb = this.typeOf(r.requestType)?.sendBack;
        if (sb && (await sb.allowed(tx, r))) backable.add(r.id);
      }
      const notes = new Map<string, string>();
      const byType = new Map<string, Prisma.WfRequestGetPayload<object>[]>();
      for (const r of reqs.values()) byType.set(r.requestType, [...(byType.get(r.requestType) ?? []), r]);
      for (const [key, rs] of byType) for (const [id, n] of (await this.typeOf(key)?.inboxNotes?.(tx, rs)) ?? []) notes.set(id, n);
      return tasks
        .filter((t) => reqs.get(t.requestId)?.currentStep === t.step)
        .map((t) => {
          const r = reqs.get(t.requestId)!;
          const steps = r.steps as unknown as FrozenStep[];
          return {
            taskId: t.id,
            requestId: r.id,
            type: this.typeOf(r.requestType)?.label ?? r.requestType,
            title: r.title,
            summary: r.summary,
            requester: r.requesterUserId ? (names.get(r.requesterUserId) ?? '') : '',
            raisedBy: r.raisedByUserId && r.raisedByUserId !== r.requesterUserId ? (names.get(r.raisedByUserId) ?? '') : null,
            onBehalfOf: t.onBehalfOfUserId ? (names.get(t.onBehalfOfUserId) ?? '') : null,
            // Who the request is about (the inbox row's person); the requester when the request names no one.
            person: (r.subjectPersonId && persons.get(r.subjectPersonId)) || (r.requesterUserId ? (names.get(r.requesterUserId) ?? '') : ''),
            step: { index: t.step + 1, of: steps.length, name: steps[t.step].name, need: steps[t.step].need, approvers: steps[t.step].approverIds.length },
            dueAt: t.dueAt,
            submittedAt: r.submittedAt,
            // Irreversible requests are decided on their own page (decideOnlyVia): the inbox links there.
            decideAt: this.typeOf(r.requestType)?.decideOnlyVia ?? null,
            canSendBack: backable.has(r.id),
            quickApprove: Boolean(this.typeOf(r.requestType)?.quickApprove && !this.typeOf(r.requestType)?.decideOnlyVia),
            note: notes.get(r.id) ?? null,
            approver: names.get(t.assigneeUserId) ?? '',
            subject: r.subjectType && r.subjectId ? { type: r.subjectType, id: r.subjectId } : null,
          };
        });
  }

  /**
   * Answer 2500: everyone's open approvals, for whoever holds workflow.approvals.oversee. `reach` keeps the requests in
   * the overseer's scope (the caller works it out from their grants). Oldest due first; at most 500.
   */
  async pendingAll(ctx: CompanyContext, reach: (tx: Tx, reqs: Prisma.WfRequestGetPayload<object>[]) => Promise<Set<string>>) {
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      const org = ctx.organizationId;
      const reqs = await tx.wfRequest.findMany({ where: { organizationId: org, status: 'pending' }, orderBy: { submittedAt: 'asc' }, take: 2000 });
      const ok = await reach(tx, reqs);
      const tasks = await tx.wfTask.findMany({ where: { organizationId: org, status: 'open', requestId: { in: reqs.filter((r) => ok.has(r.id)).map((r) => r.id) } }, orderBy: [{ dueAt: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }], take: 500 });
      return this.items(tx, org, tasks);
    });
  }

  /**
   * Answers 2501 / 2502: an open task moves to another approver. The task's holder may do it, or an overseer whose scope
   * reaches the request (`mayOversee`). The new approver must pass the step's own checks: an active login of the company,
   * never the requester or whoever raised it, never someone who approved an earlier step of a maker-checker type, and
   * not already holding this step. A reason is required; it is logged and audited; both approvers are told.
   */
  async reassign(ctx: CompanyContext, actorId: string, taskId: string, toUserId: string, reason: string, mayOversee: (tx: Tx, req: Prisma.WfRequestGetPayload<object>) => Promise<boolean>) {
    const why = reason.trim();
    // Answer 2525: at least 10 characters, as for late-mark waivers.
    if (why.length < 10) throw new BadRequestException('Say why you are moving it in at least 10 characters, so both approvers know.');
    const notices: Notice[] = [];
    const out = await this.tenantPrisma.forTenant(ctx, async (tx) => {
      const org = ctx.organizationId;
      const task = await tx.wfTask.findFirst({ where: { organizationId: org, id: taskId } });
      if (!task) throw new NotFoundException('No such approval.');
      await tx.$queryRaw`SELECT id FROM wf_requests WHERE organization_id = ${org}::uuid AND id = ${task.requestId}::uuid FOR UPDATE`;
      const req = await tx.wfRequest.findFirstOrThrow({ where: { organizationId: org, id: task.requestId } });
      // Someone who neither holds the task nor oversees the request learns nothing about it.
      if (task.assigneeUserId !== actorId && !(await mayOversee(tx, req))) throw new NotFoundException('No such approval.');
      const fresh = await tx.wfTask.findFirstOrThrow({ where: { id: task.id } });
      if (fresh.status !== 'open' || req.status !== 'pending' || fresh.step !== req.currentStep) throw new ConflictException('This approval is already closed.');
      if (toUserId === fresh.assigneeUserId) throw new BadRequestException('They already hold this approval. Choose someone else.');
      if (toUserId === req.requesterUserId || toUserId === req.raisedByUserId) throw new BadRequestException('The person who asked cannot approve their own request. Choose someone else.');
      if (!(await this.active(tx, org, [toUserId])).length) throw new BadRequestException('Choose an active colleague.');
      if (await tx.wfTask.findFirst({ where: { organizationId: org, requestId: req.id, step: fresh.step, assigneeUserId: toUserId, status: 'open' } })) throw new BadRequestException('They already hold this step of the request. Choose someone else.');
      if (!(await meets(tx, org, toUserId, (req.steps as unknown as FrozenStep[])[fresh.step]?.requires))) throw new BadRequestException('They do not hold what this step needs (its key or approval limit). Choose someone who does.');
      if (this.type(req.requestType).distinctSteps && fresh.step > 0 && (await tx.wfAction.count({ where: { organizationId: org, requestId: req.id, actorUserId: toUserId, action: { in: ['approved', 'self_approved'] }, step: { lt: fresh.step } } })))
        throw new BadRequestException('They approved an earlier step of this request, so someone else must approve this one.');
      const from = fresh.onBehalfOfUserId ?? fresh.assigneeUserId;
      const steps = req.steps as unknown as FrozenStep[];
      steps[fresh.step].approverIds = steps[fresh.step].approverIds.map((id) => (id === from ? toUserId : id));
      const n = await tx.wfTask.updateMany({ where: { id: fresh.id, version: fresh.version, status: 'open' }, data: { assigneeUserId: toUserId, onBehalfOfUserId: null, version: { increment: 1 }, updatedAt: new Date() } });
      if (!n.count) throw new ConflictException('Someone acted on this approval meanwhile. Reload and try again.');
      await tx.wfRequest.update({ where: { id: req.id }, data: { steps: steps as unknown as Prisma.InputJsonValue, version: { increment: 1 }, updatedAt: new Date() } });
      await this.log(tx, org, req.id, fresh.id, fresh.step, actorId, null, 'reassigned', why, 'web');
      await AuditService.recordIn(tx, ctx, { actorUserId: actorId, action: 'workflow.task.reassigned', entityType: 'wf_request', entityId: req.id, metadata: { taskId: fresh.id, step: fresh.step, from: fresh.assigneeUserId, onBehalfOf: fresh.onBehalfOfUserId, to: toUserId, reason: why, asOverseer: fresh.assigneeUserId !== actorId } });
      const names = await this.names(tx, org, [toUserId, actorId]);
      const s = steps[fresh.step];
      notices.push({ to: [toUserId], requestId: req.id, type: 'workflow.approval.needed', title: req.title, link: `/yx/approvals?request=${req.id}`, text: `Reassigned to you: ${s.name}`, actor: req.requesterUserId });
      const by = fresh.assigneeUserId === actorId ? '' : ` by ${names.get(actorId) ?? 'HR'}`;
      notices.push({ to: [...new Set([fresh.assigneeUserId, from])], requestId: req.id, type: 'workflow.approval.reassigned', title: req.title, link: '/yx/approvals', text: `Moved to ${names.get(toUserId) ?? 'someone else'}${by} (${why.slice(0, 120)})`, actor: actorId });
      return { taskId: fresh.id, to: toUserId, toName: names.get(toUserId) ?? '' };
    });
    await this.send(ctx, notices);
    return out;
  }

  /** A request's route and log, for its requester, the person who raised it, or anyone who held one of its tasks. */
  async view(ctx: CompanyContext, userId: string, requestId: string) {
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      const org = ctx.organizationId;
      const r = await tx.wfRequest.findFirst({ where: { organizationId: org, id: requestId } });
      const holder = r && (await tx.wfTask.findFirst({ where: { organizationId: org, requestId, OR: [{ assigneeUserId: userId }, { onBehalfOfUserId: userId }] }, select: { id: true } }));
      if (!r || !(r.requesterUserId === userId || r.raisedByUserId === userId || holder)) throw new NotFoundException('No such request.');
      return this.viewIn(tx, org, r);
    });
  }

  /** The route and log of a request (the module checks who may see it). */
  async viewIn(tx: Tx, org: string, r: Prisma.WfRequestGetPayload<object>) {
    const actions = await tx.wfAction.findMany({ where: { organizationId: org, requestId: r.id }, orderBy: { createdAt: 'asc' } });
    const tasks = await tx.wfTask.findMany({ where: { organizationId: org, requestId: r.id }, orderBy: { createdAt: 'asc' } });
    const steps = r.steps as unknown as FrozenStep[];
    const names = await this.names(tx, org, [...actions.flatMap((a) => [a.actorUserId, a.onBehalfOfUserId]), ...tasks.flatMap((t) => [t.assigneeUserId, t.onBehalfOfUserId]), ...steps.flatMap((s) => s.approverIds)]);
    return {
      id: r.id,
      type: this.typeOf(r.requestType)?.label ?? r.requestType,
      title: r.title,
      status: r.status,
      summary: r.summary,
      submittedAt: r.submittedAt,
      decidedAt: r.decidedAt,
      steps: steps.map((s, i) => ({
        name: s.name,
        state: s.state,
        rule: s.mode === 'any' ? 'Any one' : s.mode === 'all' ? 'All' : `${s.need} of ${s.approverIds.length}`,
        approvers: tasks.filter((t) => t.step === i).map((t) => ({ name: names.get(t.assigneeUserId) ?? '', onBehalfOf: t.onBehalfOfUserId ? (names.get(t.onBehalfOfUserId) ?? '') : null, status: t.status })),
        waitingFor: s.state === 'waiting' ? s.approverIds.map((id) => names.get(id) ?? '') : [],
      })),
      log: actions.map((a) => ({ action: a.action, by: a.actorUserId ? (names.get(a.actorUserId) ?? '') : null, onBehalfOf: a.onBehalfOfUserId ? (names.get(a.onBehalfOfUserId) ?? '') : null, step: a.step === null ? null : a.step + 1, reason: a.reason, channel: a.channel, at: a.createdAt })),
    };
  }

  /** T2-E 49 (2872): the people under me today (user id → 'direct' for my direct reports, 'whole' below them). */
  private async teamOf(tx: Tx, org: string, userId: string): Promise<Map<string, 'direct' | 'whole'>> {
    const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
    const rows = await tx.$queryRaw<{ user_id: string; depth: number }[]>`
      WITH RECURSIVE down(id, depth) AS (
        SELECT a.employee_id, 1 FROM employee_assignments a JOIN employees m ON m.organization_id = a.organization_id AND m.id = a.manager_employee_id
        WHERE a.organization_id = ${org}::uuid AND m.user_id = ${userId}::uuid AND a.superseded_at IS NULL AND ${today}::date <@ daterange(a.valid_from, a.valid_to, '[]')
        UNION
        SELECT a.employee_id, down.depth + 1 FROM down JOIN employee_assignments a
          ON a.organization_id = ${org}::uuid AND a.manager_employee_id = down.id AND a.superseded_at IS NULL AND ${today}::date <@ daterange(a.valid_from, a.valid_to, '[]')
        WHERE down.depth < 50
      )
      SELECT e.user_id::text AS user_id, min(d.depth)::int AS depth FROM down d JOIN employees e ON e.organization_id = ${org}::uuid AND e.id = d.id
      WHERE e.user_id IS NOT NULL AND e.user_id <> ${userId}::uuid GROUP BY e.user_id`;
    return new Map(rows.map((r) => [r.user_id, r.depth === 1 ? 'direct' : 'whole']));
  }

  /**
   * My decisions and the requests I sent. T2-E 50 (answer 2873): "Decided by me" lists every request I approved, did not
   * approve or sent back in the period (30, 90 or 365 days; 90 by default), newest first, with the request's present
   * status; decisions I made for someone else (delegation) are included and say for whom.
   */
  async history(ctx: CompanyContext, userId: string, days: 30 | 90 | 365 = 90) {
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      const org = ctx.organizationId;
      const decided = await tx.wfTask.findMany({ where: { organizationId: org, assigneeUserId: userId, status: { in: ['approved', 'rejected', 'sent_back'] }, decidedAt: { gte: new Date(Date.now() - days * 86_400_000) } }, orderBy: { decidedAt: 'desc' }, take: 500 });
      const mine = await tx.wfRequest.findMany({ where: { organizationId: org, OR: [{ requesterUserId: userId }, { raisedByUserId: userId }] }, orderBy: { submittedAt: 'desc' }, take: 50 });
      const reqs = new Map((await tx.wfRequest.findMany({ where: { organizationId: org, id: { in: decided.map((t) => t.requestId) } }, select: { id: true, title: true, requestType: true, status: true, requesterUserId: true, submittedAt: true } })).map((r) => [r.id, r]));
      const names = await this.names(tx, org, [...decided.map((t) => t.onBehalfOfUserId), ...[...reqs.values()].map((r) => r.requesterUserId)]);
      const team = await this.teamOf(tx, org, userId);
      return {
        days,
        decided: decided.map((t) => {
          const r = reqs.get(t.requestId);
          return { taskId: t.id, requestId: t.requestId, title: r?.title ?? '', type: this.typeOf(r?.requestType ?? '')?.label ?? '', decision: t.status, at: t.decidedAt, requestStatus: r?.status ?? '', requester: r?.requesterUserId ? (names.get(r.requesterUserId) ?? '') : '', requesterTeam: team.get(r?.requesterUserId ?? '') ?? null, submittedAt: r?.submittedAt ?? null, onBehalfOf: t.onBehalfOfUserId ? (names.get(t.onBehalfOfUserId) ?? '') : null };
        }),
        sent: mine.map((r) => ({ requestId: r.id, title: r.title, type: this.typeOf(r.requestType)?.label ?? r.requestType, status: r.status, submittedAt: r.submittedAt, decidedAt: r.decidedAt })),
      };
    });
  }

  /**
   * PLT-04 "Team history": every decision (by anyone, newest first) on requests this person holds or held a task for,
   * as approver or as the one a delegate acts for. The same requests view() already opens to them; requests they only
   * sent are under "Sent by me".
   */
  async teamHistory(ctx: CompanyContext, userId: string) {
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      const org = ctx.organizationId;
      const held = await tx.wfTask.findMany({ where: { organizationId: org, OR: [{ assigneeUserId: userId }, { onBehalfOfUserId: userId }] }, select: { requestId: true }, distinct: ['requestId'], orderBy: { requestId: 'asc' }, take: 1000 });
      const actions = await tx.wfAction.findMany({ where: { organizationId: org, requestId: { in: held.map((h) => h.requestId) }, action: { in: ['approved', 'self_approved', 'rejected', 'sent_back'] } }, orderBy: { createdAt: 'desc' }, take: 200 });
      const reqs = new Map((await tx.wfRequest.findMany({ where: { organizationId: org, id: { in: [...new Set(actions.map((a) => a.requestId))] } } })).map((r) => [r.id, r]));
      const names = await this.names(tx, org, [...actions.flatMap((a) => [a.actorUserId, a.onBehalfOfUserId]), ...[...reqs.values()].map((r) => r.requesterUserId)]);
      const team = await this.teamOf(tx, org, userId);
      return actions.map((a) => {
        const r = reqs.get(a.requestId)!;
        return {
          requesterTeam: team.get(r.requesterUserId ?? '') ?? null,
          id: a.id,
          requestId: a.requestId,
          title: r.title,
          type: this.typeOf(r.requestType)?.label ?? r.requestType,
          requester: r.requesterUserId ? (names.get(r.requesterUserId) ?? '') : '',
          decision: a.action === 'rejected' ? 'rejected' : a.action === 'sent_back' ? 'sent_back' : 'approved',
          by: a.actorUserId ? (names.get(a.actorUserId) ?? '') : null,
          byMe: a.actorUserId === userId,
          onBehalfOf: a.onBehalfOfUserId ? (names.get(a.onBehalfOfUserId) ?? '') : null,
          reason: a.reason,
          step: a.step === null ? null : a.step + 1,
          at: a.createdAt,
          submittedAt: r.submittedAt,
          requestStatus: r.status,
        };
      });
    });
  }

  /**
   * PLT-06 My requests: what the person asked for (also when HR or a manager raised it for them), newest first, with
   * where each one is: the step it waits on and who holds it.
   */
  async mine(ctx: CompanyContext, userId: string) {
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      const org = ctx.organizationId;
      const rows = await tx.wfRequest.findMany({ where: { organizationId: org, requesterUserId: userId }, orderBy: { submittedAt: 'desc' }, take: 200 });
      const open = await tx.wfTask.findMany({ where: { organizationId: org, requestId: { in: rows.filter((r) => r.status === 'pending').map((r) => r.id) }, status: 'open' }, select: { requestId: true, step: true, assigneeUserId: true } });
      const names = await this.names(tx, org, [...rows.map((r) => r.raisedByUserId), ...open.map((t) => t.assigneeUserId)]);
      return rows.map((r) => {
        const steps = r.steps as unknown as FrozenStep[];
        const step = r.status === 'pending' ? steps[r.currentStep] : undefined;
        return {
          requestId: r.id,
          type: this.typeOf(r.requestType)?.label ?? r.requestType,
          requestType: r.requestType,
          title: r.title,
          status: r.status,
          submittedAt: r.submittedAt,
          decidedAt: r.decidedAt,
          step: step ? { name: step.name, index: r.currentStep + 1, of: steps.length } : null,
          waitingOn: open.filter((t) => t.requestId === r.id && t.step === r.currentStep).map((t) => names.get(t.assigneeUserId) ?? '').filter(Boolean),
          raisedBy: r.raisedByUserId && r.raisedByUserId !== userId ? (names.get(r.raisedByUserId) ?? null) : null,
          // Platform tools group 1: a company request opens its own record (its answers); built-in rows keep their drawer.
          ...(r.subjectType === 'custom_request' ? { link: this.typeOf(r.requestType)?.requesterLink(r) ?? null } : {}),
        };
      });
    });
  }

  /** Bell notices and email, after the transaction committed (never inside it). */
  async send(ctx: TenantContext, notices: Notice[]) {
    for (const n of notices) {
      if (n.run) {
        await n.run().catch((e) => this.logger.warn(`after-commit work failed: ${(e as Error).message}`));
        continue;
      }
      const to = [...new Set(n.to)];
      if (!to.length) continue;
      try {
        const url = `${(process.env.WEB_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '')}${n.link}`;
        const from = n.actor ?? n.toRequester ?? null;
        const { who, company, own } = await this.tenantPrisma.forTenant(ctx, async (tx) => ({
          who: from ? ((await this.names(tx, ctx.organizationId as string, [from])).get(from) ?? null) : null,
          company: (await tx.organization.findUnique({ where: { id: ctx.organizationId as string }, select: { name: true } }))?.name ?? null,
          // E2 part 7: the company's own text for this event (requisitions and offers only).
          own: await noticeTextFor(tx, ctx.organizationId as string, (await tx.wfRequest.findFirst({ where: { organizationId: ctx.organizationId as string, id: n.requestId }, select: { requestType: true } }))?.requestType ?? '', noticeEvent(n)),
        }));
        const step = n.text.split(': ').pop() ?? n.text;
        // Answer 3259: a single-use "decide from the email" link per approver where the request type allows it.
        const asks = n.type === 'workflow.approval.needed' || n.type === 'workflow.approval.reminder';
        const reqType = asks ? (await this.tenantPrisma.forTenant(ctx, (tx) => tx.wfRequest.findFirst({ where: { organizationId: ctx.organizationId as string, id: n.requestId }, select: { requestType: true } })))?.requestType : null;
        const linkOk = reqType ? this.typeOf(reqType)?.emailLink : undefined;
        const act = linkOk ? await this.cards.emailLinks(ctx, n.requestId, to, linkOk, (tx, req) => this.previewOf(tx, req)) : new Map<string, string>();
        // Review item 11: title, requester, step and link only, never the summary; the renderer HTML-escapes them.
        const vars = { title: n.title, requester: who ?? 'Someone', step: n.toRequester ? '' : step, link: url };
        const subject = (own ? mergeNotice(own.subject, vars) : approvalSubject(n, who, Boolean(n.toRequester))).replace(/\s+/g, ' ').slice(0, 150);
        // The designed YukthiX email (as the sign-in and account emails), one per recipient so its footer names them.
        const email = (address: string) =>
          noticeEmail({
            to: address,
            company,
            subject,
            heading: subject,
            // The step's own name ("Manager"), never the internal "Leave: Manager" label.
            blocks: [
              ...(own ? mergeNotice(own.body, vars).split(/\n\s*\n/).map((text) => ({ kind: 'text' as const, text: text.trim() })).filter((b) => b.text) : []),
              details([['Request', n.title], ...(n.toRequester ? [] : [['Step', step] as [string, string]])]),
              act.has(address.toLowerCase()) ? button('Approve or not approve', act.get(address.toLowerCase())!) : button(n.link.startsWith('/yx/approvals') ? 'Review in YukthiX' : 'Open in YukthiX', url),
            ],
          });
        await this.notifications.notifySystem(ctx, to, n.type, { entityType: 'wf_request', entityId: n.requestId, contextText: subject.slice(0, 300), linkPath: n.link }, email, n.actor ?? null);
      } catch (e) {
        this.logger.warn(`approval notice not sent: ${(e as Error).message}`);
      }
      // SD-2.06: a card to the linked chat apps and phones of whoever must decide.
      if (n.type === 'workflow.approval.needed' || n.type === 'workflow.approval.reminder') await this.cards.deliver(ctx, n.requestId, to, (tx, req) => this.previewOf(tx, req));
    }
  }
}

/** E2 part 7: which company-editable notice a notice is (answer 2648), or null for notices with no own text. */
export function noticeEvent(n: Pick<Notice, 'type' | 'text' | 'toRequester'>): NoticeEvent | null {
  if (n.type === 'workflow.approval.reminder') return 'reminder';
  if (n.type === 'workflow.approval.needed') return n.text.startsWith('Escalated to you') ? 'escalated' : 'requested';
  if (n.type === 'workflow.approval.decided' && n.toRequester) return n.text === 'Approved' ? 'approved' : n.text === SENT_BACK ? 'sent_back' : 'turned_down';
  return null;
}

/** One task of a bulk decision: decided (and where its request now is), or refused and why. */
export type BulkResult = { taskId: string; ok: true; requestStatus: string } | { taskId: string; ok: false; message: string };

/** The sentence an HTTP refusal carries ("This approval is already closed."). */
export function httpMessage(e: HttpException): string {
  const r = e.getResponse();
  const m = typeof r === 'string' ? r : (r as { message?: unknown }).message;
  return Array.isArray(m) ? m.join(' ') : typeof m === 'string' && m ? m : e.message;
}

export const isRuleError =(e: unknown): e is RuleError => e instanceof RuleError;
