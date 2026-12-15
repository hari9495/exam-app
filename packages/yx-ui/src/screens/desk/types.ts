import type { TicketPlace } from './facilities';
import type { DeskField, TicketFieldView } from './ticket-fields';
// Service Desk (M14 phase 3b-1): the shapes the /api/v1/desk routes return and accept. Dates arrive as ISO strings.
export type { LoadState } from '../org/types';

export type SystemState = 'new' | 'open' | 'pending' | 'on_hold' | 'solved' | 'closed';
export type DeskRole = 'agent' | 'lead' | 'admin' | 'collaborator';
export type DeskKind = 'hr' | 'it' | 'admin' | 'facilities' | 'finance' | 'legal' | 'security' | 'customer_support' | 'custom';

export interface DeskSummary {
  id: string;
  key: string;
  name: string;
  kind: DeskKind;
  audience: 'employee' | 'customer';
  billingClass: 'hrms_included' | 'service_desk';
  privacy: 'standard' | 'restricted';
  calendarId: string | null;
  numberPrefix: string;
  numberSuffix: string;
  attachmentTypes: string[];
  attachmentMaxMb: number;
  vipRaisesPriority: boolean;
  resolutionRequired?: boolean;
  reopenWindowDays?: number;
  requesterCanReopen?: boolean;
  autoCloseDays?: number | null;
  /** Batch F GLPI 4 (answer 2571): chase a requester who does not answer (default on, 3 reminders, solved after 5 business days). */
  chaseEnabled?: boolean;
  chaseMax?: number;
  chaseSolveDays?: number;
  /** Minutes a new ticket waits for its best-matched agent before routing falls back (default 2). */
  routingWaitMinutes?: number;
  /** HLP-05b: a clock is at risk once this share (%) of its target is used (50, 60, 70, 80 or 90; default 80). */
  atRiskPercent?: number;
  /** Answer 1643: the preset reasons a requester may pick after the stars (empty: none asked). */
  ratingReasons?: string[];
  /** Answer 1646: what the help centre and portal say while the desk is closed ({opens}: the next opening time). */
  closedMessage?: string;
  status: 'active' | 'archived';
  version: number;
  myRole?: DeskRole | null;
  canSetUp?: boolean;
  canWork?: boolean;
  /** SD-2.10: desks this desk may move tickets to. */
  forwardTo?: string[];
}

export interface DeskType {
  id: string;
  /** Change and problem: IT desks only (ITSM answer 1931). */
  kind: 'incident' | 'request' | 'question' | 'change' | 'problem';
  name: string;
  active: boolean;
  sortOrder: number;
}
export interface DeskStatus {
  id: string;
  label: string;
  systemState: SystemState;
  ticketTypeId: string | null;
  sortOrder: number;
  active: boolean;
}
export interface DeskCategory {
  id: string;
  name: string;
  parentId: string | null;
  sensitive: boolean;
  defaultGroupId: string | null;
  defaultPriority: number | null;
  active: boolean;
  sortOrder: number;
  /** Batch F item 33 (answer 2573): who answers its tickets (absent on an older API: the desk). */
  answeredBy?: 'desk' | 'manager' | 'owner';
  /** T2-G 44 (answer 2745): the module the category is about (its named owner answers with answeredBy 'owner'). */
  module?: string | null;
  privateByDefault?: boolean;
}
export interface DeskGroup {
  id: string;
  name: string;
  tier: string | null;
  assignmentMethod: 'manual' | 'round_robin' | 'load';
  maxOpenPerAgent: number | null;
  /** GLPI 7 (answer 2719): the team's cost of an hour of ticket work in rupees, shown to set-up people (IT desks). */
  hourlyRate?: string | null;
  active: boolean;
  memberIds: string[];
}
export interface DeskMember {
  id: string;
  userId: string;
  name: string;
  email: string | null;
  role: DeskRole;
  tier: string | null;
  skills: string[];
  validFrom: string;
  validTo: string | null;
  active: boolean;
}
export interface Scenario {
  id: string;
  name: string;
  active: boolean;
  actions: { statusId?: string; priority?: number; groupId?: string; assignee?: string | null; addTags?: string[]; note?: string; reply?: string };
}
export interface DeskDetail {
  desk: DeskSummary;
  types: DeskType[];
  statuses: DeskStatus[];
  categories: DeskCategory[];
  groups: DeskGroup[];
  matrix: { impact: number; urgency: number; priority: number }[];
  members: DeskMember[];
  scenarios: Scenario[];
  myRole: DeskRole | null;
  canSetUp: boolean;
  canManageMembers: boolean;
  /** Answers 1641, 1650: the desk's own ticket fields (set-up sees all; a seat those its role may see). */
  fields?: DeskField[];
}

export interface CannedResponse {
  id: string;
  title: string;
  bodyHtml: string;
  personal: boolean;
  active: boolean;
}

export interface Calendar {
  id: string;
  name: string;
  timeZone: string;
  halfDayOpenHalf?: 'first' | 'second';
  version: number;
  hours: { id: string; weekday: number; startMinute: number; endMinute: number; validFrom: string; validTo: string | null }[];
  holidays: { id: string; on: string; name: string; halfDay: boolean }[];
}

export interface SeatCost {
  paid: boolean;
  reason: string;
}

export interface Attachment {
  id: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  scanStatus: 'pending' | 'clean' | 'blocked' | 'infected';
  side: 'agent' | 'requester';
  messageId: string | null;
  createdAt: string;
}

export interface TicketRow {
  id: string;
  number: string;
  subject: string;
  deskId: string;
  desk: string;
  type: string;
  statusId: string;
  status: string;
  systemState: SystemState;
  priority: number;
  category: string | null;
  group: string | null;
  requester: string | null;
  requestedFor: string | null;
  assigneeUserId: string | null;
  assignee: string | null;
  tags: string[];
  vip: boolean;
  sensitive: boolean;
  private: boolean;
  version: number;
  tier?: string;
  sla?: { dueAt: string | null; breached: boolean; paused: boolean } | null;
  /** HLP-02: the live first response and resolution clocks (business minutes used of the target). */
  firstResponse?: { usedMinutes: number; targetMinutes: number; paused: boolean; atRiskPercent?: number } | null;
  resolution?: { usedMinutes: number; targetMinutes: number; paused: boolean; atRiskPercent?: number } | null;
  firstResponseAt?: string | null;
  /** Batch F item 34: once answered, whether the first response was on time (null: no target, or not answered yet). */
  firstResponseOutcome?: 'met' | 'breached' | null;
  createdAt: string;
  updatedAt: string;
  canBulk: boolean;
  channel?: string;
  customerAccountId?: string | null;
  /** False when an email's sender could not be proven (SPF / DKIM / DMARC). */
  senderVerified?: boolean;
}

export interface TicketPage {
  items: TicketRow[];
  total: number;
  nextCursor: string | null;
}

export interface TicketFilters {
  deskIds?: string[];
  states?: SystemState[];
  statusIds?: string[];
  priorities?: number[];
  assignee?: string;
  groupIds?: string[];
  categoryIds?: string[];
  tags?: string[];
  vip?: boolean;
  search?: string;
  snoozed?: 'show' | 'only';
  breaching?: boolean;
  /** T2-F 77: the rating band after closing (any of them). */
  satisfaction?: Satisfaction[];
  /** HLP-02 "Raised": days (yyyy-mm-dd), both included. */
  createdFrom?: string;
  createdTo?: string;
  /** Answers 1641, 1650: one desk field and the values it may have. */
  fieldKey?: string;
  fieldValues?: string[];
}

export type Satisfaction = 'low' | 'neutral' | 'high' | 'none';

export interface SavedTicketView {
  id: string;
  name: string;
  deskId: string | null;
  shared: boolean;
  mine: boolean;
  filters: TicketFilters;
  columns: string[];
  sort: string | null;
  layout: 'list' | 'board';
}

export interface TicketMessage {
  id: string;
  fromTicketId?: string | null;
  kind: 'reply' | 'note' | 'system';
  side: 'agent' | 'requester' | 'system';
  author: string;
  mine: boolean;
  bodyHtml: string;
  channel: string;
  createdAt: string;
  editedAt: string | null;
  senderVerified?: boolean;
}

export interface TicketDetail {
  id: string;
  number: string;
  deskId: string;
  subject: string;
  kind: string;
  systemState: SystemState;
  statusId: string;
  typeId: string;
  categoryId: string | null;
  groupId: string | null;
  priority: number;
  impact: number | null;
  urgency: number | null;
  assigneeUserId: string | null;
  channel: string;
  /** Answer 1646: raised while the desk was closed. */
  raisedOutsideHours?: boolean;
  sensitive: boolean;
  private: boolean;
  vip: boolean;
  tags: string[];
  firstResponseAt: string | null;
  resolvedAt: string | null;
  resolutionCode?: string | null;
  resolutionNote?: string | null;
  tier?: string;
  parentId?: string | null;
  mergedIntoId?: string | null;
  tracker?: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
  access: 'agent' | 'observer' | 'collaborator';
  canWork: boolean;
  canNote: boolean;
  canAssignOthers: boolean;
  /** HLP-03: a solved ticket closes by itself on this day (the desk's setting); the requester's rating once given. */
  closesOn?: string | null;
  rating?: number | null;
  /** Answer 1643: the reason the requester picked with the rating. */
  ratingReason?: string | null;
  /** Answers 1661, 1662: the device it is about, and whether this person may set it (an IT desk's agent). */
  device?: { id: string; label: string; detail: string | null } | null;
  canSetDevice?: boolean;
  /** ITSM answer 2057: the business application an IT ticket is about; the choices when this person may set it. */
  app?: { id: string; name: string } | null;
  appOptions?: { id: string; name: string }[] | null;
  /** Helpdesk plan item 4: the building, area and equipment a facilities ticket names, and whether this person sets them. */
  place?: TicketPlace;
  canSetPlace?: boolean;
  /** Answers 1641, 1650: the desk's own fields this person may see, and whether they may change them. */
  deskFields?: TicketFieldView[];
  canSetFields?: boolean;
  desk: { id: string; key: string; name: string; audience: 'employee' | 'customer' };
  type: { id: string; name: string } | null;
  status: { id: string; label: string } | null;
  category: { id: string; name: string } | null;
  group: { id: string; name: string } | null;
  requester: { id: string; name: string; email: string | null } | null;
  requestedFor: { id: string; name: string; email: string | null } | null;
  assignee: { id: string; name: string } | null;
  openedBy: string | null;
  messages: TicketMessage[];
  attachments: Attachment[];
  watchers: { id: string; personId: string; name: string; email: string | null; external: boolean }[];
  collaborators: { userId: string; name: string }[];
  time: { totalMinutes: number; entries: { id: string; minutes: number; note: string | null; workedOn: string; who: string; mine: boolean }[] };
  /** GLPI 7 (answer 2719): an IT ticket's costs, for its desk's agents only. */
  costs?: TicketCosts;
  /** Batch 3: false when we could not prove who sent the email. */
  senderVerified?: boolean;
  customer?: { account: { id: string; name: string }; plan: string | null } | null;
  product?: { id: string; name: string } | null;
  /** The screen the in-app help drawer was opened on. */
  screen?: string | null;
  /** Values read from the email by rules (e.g. order_number); may also hold `screen`. */
  fields?: Record<string, unknown> | null;
}

export interface TimelineEntry {
  id: string;
  kind: string;
  from: string | null;
  to: string | null;
  reason: string | null;
  by: string;
  at: string;
}

export interface RequesterContext {
  person: { id: string; name: string; email: string | null } | null;
  vip: boolean;
  employee: { code: string | null; designation: string | null; department: string | null; location: string | null } | null;
  otherTickets: { id: string; number: string; subject: string; systemState: SystemState; createdAt: string }[];
  /** Helpdesk item 2: the requester's devices now, from the People asset register. */
  assets: { id: string; name: string; tag: string; category: string }[];
}

export interface Presence {
  userId: string;
  name: string;
  typing: boolean;
}

export interface Person {
  id: string;
  name: string;
  email: string | null;
}

/** What the update form sends (PATCH /desk/tickets/:id). */
export interface TicketChange {
  statusId?: string;
  priority?: number;
  priorityReason?: string;
  categoryId?: string | null;
  groupId?: string | null;
  tags?: string[];
  private?: boolean;
  subject?: string;
}

// ---- the requester's side ----

/** Answer 1646: the desk's calendar is closed now; it opens again at `opensAt`. */
export interface DeskClosed {
  message: string;
  opensAt: string | null;
}

export interface RaiseDesk {
  /** Answer 1646: set while the desk is closed. */
  closed?: DeskClosed | null;
  /** Answer 1662: an IT desk asks "Which device?" when the person has one assigned. */
  askDevice?: boolean;
  /** Answer 1842: the desk's fields everyone sees, filled on the raise form. */
  fields?: TicketFieldView[];
  /** Answer 1911: a facilities desk asks which building and area. */
  askPlace?: boolean;
  /** ITSM answer 2057: an IT desk offers "Which application?" from the company's list. */
  apps?: { id: string; name: string }[];
  id: string;
  name: string;
  key: string;
  attachmentTypes: string[];
  attachmentMaxMb: number;
  types: { id: string; name: string }[];
  /** Batch F item 33: answeredBy 'manager' — the person's manager answers (the form says so). */
  categories: { id: string; name: string; parentId: string | null; sensitive: boolean; answeredBy?: 'desk' | 'manager' }[];
}

/** Batch F item 33 (answer 2573): a question from my team that I answer as their manager (GET /desk/my/asked). */
export interface AskedQuestion {
  id: string;
  number: string;
  subject: string;
  person: string;
  category: string | null;
  answered: boolean;
  done: boolean;
  createdAt: string;
}
export interface AskedQuestionDetail {
  id: string;
  number: string;
  subject: string;
  done: boolean;
  messages: { id: string; fromMe: boolean; text: string; /** The message as formatted (answer 3328); older clients read text. */ html?: string; at: string }[];
}

export interface MyTicketRow {
  id: string;
  number: string;
  subject: string;
  desk: string;
  status: string;
  systemState: SystemState;
  private: boolean;
  role: 'requester' | 'requested_for' | 'watcher';
  createdAt: string;
  updatedAt: string;
  /** HLP-01: the resolution promise of an open ticket (business minutes used of the target). */
  clock?: { usedMinutes: number; targetMinutes: number; paused: boolean; atRiskPercent?: number } | null;
  resolvedAt?: string | null;
  closedAt?: string | null;
  /** A solved ticket closes on this day without a reply (the desk's setting). */
  closesOn?: string | null;
  /** Until then a reply reopens a solved ticket (the desk's setting); after it a reply starts a new ticket. */
  reopenUntil?: string | null;
  rating?: number | null;
  /** The person who raised it can still rate it. */
  canRate?: boolean;
  /** Answer 1643: the desk's preset reasons, offered after the stars. */
  ratingReasons?: string[];
}

export interface MyTicket {
  id: string;
  number: string;
  subject: string;
  desk: { name: string; attachmentTypes: string[]; attachmentMaxMb: number };
  status: string;
  systemState: SystemState;
  private: boolean;
  createdAt: string;
  requester: string | null;
  requestedFor: string | null;
  assignee: string | null;
  canReply: boolean;
  /** A reply now starts a follow-up ticket (closed, or past the reopen window). */
  replyStartsFollowUp?: boolean;
  reopenUntil?: string | null;
  mergedInto?: string | null;
  /** US-G-016: only when it should be resolved, never internal reasons. */
  resolveBy?: string | null;
  targetPaused?: boolean;
  messages: { id: string; side: 'agent' | 'requester' | 'system'; author: string; mine: boolean; bodyHtml: string; createdAt: string }[];
  attachments: Attachment[];
  /** GLPI 4: `note` is a reminder while the desk waits for the person (no status change). */
  history: { at: string; from: string | null; to: string | null; note?: string | null }[];
  /** SD-1.26: the person's rating (1–5), and whether they may rate it now. */
  rating?: number | null;
  canRate?: boolean;
  /** Answer 1643: the desk's preset reasons, offered after the stars. */
  ratingReasons?: string[];
  /** Answers 1641, 1650: the filled desk fields the requester may see. */
  deskFields?: { label: string; value: string | null }[];
}

export interface RaiseInput {
  deskId: string;
  typeId?: string;
  categoryId?: string;
  subject: string;
  description: string;
  impact?: number;
  urgency?: number;
  private?: boolean;
  /** Answer 1647: raised from this help article, or after this knowledge search. */
  originArticleId?: string;
  originQuery?: string;
  /** Answer 1662: one of the person's own devices (IT desks). */
  assetId?: string;
  /** ITSM answer 2057: the application it is about (IT desks). */
  appId?: string;
  /** Answer 1801: raised for this colleague (the on-behalf right is checked by the server). */
  requestedForPersonId?: string;
  /** Answer 1842: the desk's fields everyone sees, by key (only the filled ones). */
  fields?: Record<string, string | number>;
  /** Answer 1911: the building and an area of it (facilities desks). */
  locationId?: string;
  areaId?: string;
}

// ---- batch 2 (SD-1.09 to SD-1.17) ----

export interface TicketBrief {
  id: string;
  number: string;
  subject: string;
  systemState: SystemState;
  deskId: string;
  tracker: boolean;
}

export interface SlaTimerView {
  id: string;
  kind: 'sla' | 'ola';
  metric: string;
  label: string;
  state: 'running' | 'paused' | 'met' | 'cancelled';
  breached: boolean;
  startedAt: string;
  dueAt: string | null;
  breachedAt: string | null;
  metAt: string | null;
  targetSeconds: number;
  usedSeconds: number;
  /** HLP-05b: the desk's at-risk point (%). */
  atRiskPercent?: number;
  percent: number;
  pauseReason: string | null;
  breachReason: string | null;
  excluded: boolean;
  exclusionReason: string | null;
  cancelReason: string | null;
  segments: { from: string; to: string; state: 'running' | 'paused' | 'breached'; reason: string | null }[];
}

export interface TaskView {
  id: string;
  ticketId: string | null;
  deskId: string;
  title: string;
  note: string | null;
  checklist: boolean;
  state: 'open' | 'in_progress' | 'done' | 'cancelled';
  assigneeUserId: string | null;
  assignee: string | null;
  groupId: string | null;
  dueAt: string | null;
  version: number;
  doneAt: string | null;
  ticket?: { id: string; number: string; subject: string | null } | null;
}

/** Answer 1648: the ticket's timing in business time (the SLA engine's clock). */
export interface TicketTiming {
  /** Average wait from the opening or a requester message to the next agent reply; null before any agent reply. */
  averageReplySeconds: number | null;
  agentReplies: number;
  onHoldSeconds: number;
  /** Queue changes and hand-overs. */
  moves: number;
  agents: string[];
}

export interface TicketWork {
  parent: TicketBrief | null;
  children: TicketBrief[];
  merged: TicketBrief[];
  mergedInto: TicketBrief | null;
  links: { id: string; kind: string; words: string; ticket: TicketBrief; direction: 'in' | 'out' }[];
  sideConversations: { id: string; channel: 'note_thread' | 'child_ticket'; subject: string; withWhom: string | null; state: 'open' | 'closed'; createdBy: string; createdAt: string; childTicket: TicketBrief | null; messages: { id: string; author: string; bodyHtml: string; createdAt: string }[] }[];
  tasks: TaskView[];
  sla: SlaTimerView[];
  /** Answer 1648: fuller timing for agents (null for observers and collaborators; absent from an older API). */
  timing?: TicketTiming | null;
  reminders: { id: string; kind: 'remind' | 'snooze'; remindAt: string; note: string | null }[];
  maskedValues: { id: string; kind: string; masked: string; messageId: string | null }[];
  canUnmask: boolean;
  canSeeReads: boolean;
  canExclude: boolean;
  canMerge: boolean;
}

export interface DeskTemplates {
  templates: { id: string; name: string; ticketTypeId: string | null; defaults: { categoryId?: string; groupId?: string; priority?: number; tags?: string[] }; checklist: string[]; active: boolean; /** ITSM answer 1935: a standard change. */ preApproved?: boolean }[];
  resolutionCodes: { id: string; code: string; label: string; active: boolean }[];
}

export interface CalendarItem {
  id: string;
  kind: 'reminder' | 'snooze' | 'task' | 'sla';
  at: string;
  title: string;
  ticketId: string | null;
}

export interface SlaTarget {
  metric: string;
  minutes: (number | null)[];
  milestones?: { percent: number; actions: { type: string; groupId?: string }[] }[];
}

export interface SlaPolicyView {
  id: string;
  name: string;
  kind: 'sla' | 'ola';
  sortOrder: number;
  active: boolean;
  version: number;
  versions: { id: string; version: number; validFrom: string; scope: { match: 'all' | 'any'; rules: { field: string; op: string; values: string[] }[] }; calendarSource: string; calendarId: string | null; targets: SlaTarget[]; pauseStates: string[]; recount: string }[];
}

export interface SlaSetup {
  policies: SlaPolicyView[];
  complianceTargets: { metric: string; priority: number | null; targetPercent: number }[];
}

export interface ComplianceReport {
  month: string;
  lines: { metric: string; label: string; priority: number | null; kept: number; missed: number; open: number; excluded: number; percent: number | null; target: number | null; atRisk: boolean }[];
}

export interface DuplicatePerson {
  personId: string;
  name: string;
  loginEmail: string;
  tickets: number;
  possibleMatch: { personId: string; name: string; employeeCode: string | null };
}

// ---- batch 3 (SD-1.18 to SD-1.23, SD-1.28): email, portals, banners, customers ----

export type MailboxKind = 'hosted' | 'forward' | 'm365_oauth' | 'gmail_oauth' | 'imap';

export interface Mailbox {
  id: string;
  deskId: string;
  address: string;
  kind: MailboxKind;
  displayName: string | null;
  sendingDomainId: string | null;
  defaultCategoryId: string | null;
  defaultTypeId: string | null;
  defaultTemplateId: string | null;
  autoAck: boolean;
  ackText: string | null;
  trustedForwarders: string[];
  status: 'active' | 'paused';
  lastPolledAt: string | null;
  lastError: string | null;
  config?: Record<string, unknown> | null;
  version: number;
  sendsMail?: boolean;
  sendsFromOwnDomain?: boolean;
}

export interface MailboxInput {
  address?: string;
  kind?: MailboxKind;
  displayName?: string;
  sendingDomainId?: string | null;
  defaultCategoryId?: string | null;
  defaultTypeId?: string | null;
  autoAck?: boolean;
  ackText?: string;
  trustedForwarders?: string[];
  status?: 'active' | 'paused';
  config?: Record<string, string | number>;
}

/** Shown once, right after a hosted or forward mailbox is made or its address is replaced. */
export interface WebhookSecret {
  webhookUrl: string;
  signingSecret: string;
}

export type RuleField = 'from' | 'domain' | 'to' | 'subject' | 'body' | 'header';
export type RuleOp = 'contains' | 'equals' | 'starts_with' | 'ends_with';
export type RuleAction = 'route' | 'tag' | 'priority' | 'reject' | 'spam' | 'parse_field';

export interface MailRuleInput {
  name: string;
  field: RuleField;
  headerName?: string;
  op: RuleOp;
  value: string;
  action: RuleAction;
  actionValue?: { categoryId?: string; tag?: string; priority?: number; key?: string; field?: string };
  stop?: boolean;
  active?: boolean;
  sortOrder?: number;
}
export interface MailRule extends MailRuleInput {
  id: string;
}

export type InboundVerdict = 'held' | 'spam' | 'rejected' | 'loop' | 'bounce' | 'accepted';

export interface InboundEmail {
  id: string;
  receivedAt: string;
  from: string;
  fromName: string | null;
  subject: string | null;
  verdict: InboundVerdict;
  reason: string | null;
  checks: { spf?: string | null; dkim?: string | null; dmarc?: string | null; dmarcPolicy?: string | null; arc?: string | null; verified?: boolean; signed?: boolean } | null;
  flags: string[];
  ticketId: string | null;
  released: boolean;
}

export interface InboundEmailDetail {
  id: string;
  from: string;
  fromName: string | null;
  to: string;
  subject: string | null;
  verdict: InboundVerdict;
  reason: string | null;
  flags: string[];
  receivedAt: string;
  text: string;
  files: string[];
}

export interface SendingDomain {
  id: string;
  domain: string;
  status: 'pending' | 'verified' | 'failed';
  lastCheckedAt: string | null;
  records: { type: 'TXT'; host: string; value: string; ok: boolean; what: string }[];
}

export interface Bounce {
  id: string;
  address: string;
  kind: 'bounce' | 'complaint';
  reason: string | null;
  createdAt: string;
}

export type PortalSignUp = 'closed' | 'allowed_domains' | 'open';

export interface PortalInput {
  slug: string;
  name: string;
  deskIds: string[];
  signUp: PortalSignUp;
  allowedDomains?: string[];
  openRequests?: boolean;
  accentColour?: string;
  loginTitle?: string;
  loginText?: string;
  readingAids?: boolean;
  status?: 'active' | 'off';
}
export interface PortalView {
  id: string;
  slug: string;
  name: string;
  deskIds: string[];
  signUp: PortalSignUp;
  allowedDomains: string[];
  openRequests: boolean;
  accentColour: string | null;
  loginTitle: string | null;
  loginText: string | null;
  readingAids: boolean;
  status: 'active' | 'off';
  version: number;
  address: string;
}

export type BannerSeverity = 'info' | 'warning' | 'outage';
export type BannerAudience = 'everyone' | 'employees' | 'customers';

export interface BannerInput {
  text: string;
  severity: BannerSeverity;
  audience: BannerAudience;
  ticketId?: string | null;
  locationId?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
}
export interface Banner {
  id: string;
  deskId: string;
  text: string;
  severity: BannerSeverity;
  audience: BannerAudience;
  locationId: string | null;
  ticketId: string | null;
  startsAt: string | null;
  endsAt: string | null;
  endedAt: string | null;
  live: boolean;
  meToo: number;
  ticket: { id: string; number: string; systemState: SystemState } | null;
}

/** A live banner as a requester (employee or outside customer) sees it. */
export interface PublicBanner {
  id: string;
  text: string;
  severity: BannerSeverity;
  canMeToo: boolean;
  meToo: boolean;
}

export interface CustomerPlan {
  plan: string;
  tier: string;
  inherited: boolean;
}

export interface CustomerAccountRow {
  id: string;
  name: string;
  emailDomains: string[];
  parentId: string | null;
  parent: string | null;
  status: 'active' | 'inactive';
  contacts: number;
  plan: CustomerPlan | null;
  version: number;
}

export type ContactRole = 'primary' | 'billing' | 'technical' | 'member';

export interface CustomerContact {
  id: string;
  personId: string;
  name: string;
  email: string;
  role: ContactRole;
  seesAccountTickets: boolean;
  status: 'active' | 'inactive';
}

export interface Entitlement {
  id: string;
  plan: string;
  tier: string;
  ticketsAllowed: number | null;
  hoursAllowed: number | null;
  channels: string[];
  whenUsedUp: 'flag' | 'hold';
  validFrom: string;
  validTo: string | null;
}

export interface CustomerAccount {
  id: string;
  name: string;
  emailDomains: string[];
  status: 'active' | 'inactive';
  version: number;
  owner: { id: string; name: string } | null;
  parent: { id: string; name: string } | null;
  children: { id: string; name: string }[];
  plan: CustomerPlan | null;
  contacts: CustomerContact[];
  entitlements: Entitlement[];
}

export interface Product {
  id: string;
  name: string;
  deskId: string | null;
  active: boolean;
}

// ---- the outside portal (no YukthiX sign-in) ----

export interface PortalHome {
  company: string;
  portal: { name: string; accentColour: string | null; loginTitle: string | null; loginText: string | null; readingAids: boolean; openRequests: boolean; signUp: PortalSignUp };
  desks: { id: string; name: string; closed?: DeskClosed | null; categories: { id: string; name: string; parentId: string | null }[]; products: { id: string; name: string }[]; fields?: TicketFieldView[] }[];
  banners: PublicBanner[];
}

export interface PortalMe {
  name: string;
  email: string;
  account: string | null;
  seesAccountTickets: boolean;
}

export interface PortalTicketRow {
  id: string;
  number: string;
  subject: string;
  status: string;
  systemState: SystemState;
  mine: boolean;
  raisedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PortalTicket {
  /** SD-1.26: the person's rating (1–5), and whether they may rate it now. */
  rating?: number | null;
  canRate?: boolean;
  /** Answer 1643: the desk's preset reasons, offered after the stars. */
  ratingReasons?: string[];
  /** Answers 1641, 1650: the filled desk fields the requester may see. */
  deskFields?: { label: string; value: string | null }[];
  id: string;
  number: string;
  subject: string;
  desk: string;
  status: string;
  systemState: SystemState;
  createdAt: string;
  raisedBy: string | null;
  mine: boolean;
  canReply: boolean;
  resolveBy: string | null;
  messages: { id: string; side: 'agent' | 'requester' | 'system'; author: string; mine: boolean; bodyHtml: string; createdAt: string }[];
  files: { id: string; fileName: string; scanStatus: string }[];
}

export interface PortalRaiseInput {
  /** Answer 1842: the desk's fields everyone sees, by key (only the filled ones). */
  fields?: Record<string, string | number>;
  deskId: string;
  categoryId?: string;
  productId?: string;
  subject: string;
  description: string;
  /** Answer 1647: raised from this help article, or after this search. */
  originArticleId?: string;
  originQuery?: string;
}

/** GLPI 7 (answer 2719): time at the team's rate plus fixed and material lines, charged to the requester's department. */
export interface TicketCosts {
  hourlyRate: string | null;
  timeCost: string;
  uncostedMinutes: number;
  /** 2810: the day the ticket was opened (IST); a cost line is dated from then to today. */
  openedOn: string;
  /** 2811: removed lines stay listed, struck through, with who took them off and why (agents only). */
  lines: { id: string; kind: 'fixed' | 'material'; description: string; amount: string; costOn: string; who: string; canRemove: boolean; removed: { by: string; on: string; reason: string } | null }[];
  total: string;
  departments: string[];
}
export interface CostLineInput {
  kind: 'fixed' | 'material';
  description: string;
  amount: string;
  costOn?: string;
}
/** Each department's yearly IT budget (financial year from April) with what IT desks spent and what is left. */
export interface ItBudgets {
  year: number;
  rows: { departmentId: string; department: string; budget: string | null; time: string; lines: string; spent: string; left: string | null }[];
  noDepartment: { time: string; lines: string; spent: string } | null;
  departments: { value: string; label: string }[];
}
