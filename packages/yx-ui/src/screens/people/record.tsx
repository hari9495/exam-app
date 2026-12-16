// PPL-03 Person record workspace (DESIGN-SYSTEM §13, M01 §3.1, P06 §7, P05 §7) with
// PPL-34 Identity panel · PPL-35 Person roles panel · PPL-45 Work authorisations tab · PPL-46 International bank details.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { getCountries } from 'libphonenumber-js';
import { AlertTriangle, Download, FileText, History, IdCard, Landmark, Mail, MessageSquare, Phone, Plus, ShieldCheck, Upload } from 'lucide-react';
import { PhoneFrame } from '../_kit/frames';
import { Button, IconButton } from '../../components/button';
import { Breadcrumbs, Card, FillBody, FillPage, ObjectHeader, PageHeader, Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/shell';
import { CustomButtonBar, type RecordButton } from '../platform-b/custom-buttons-screens';
import { Badge, type BadgeTone } from '../../components/display';
import { EmptyState, ErrorState, InlineAlert, Meter, NoAccessState, Skeleton } from '../../components/feedback';
import { MenuItem } from '../../components/menu';
import { ConfirmDialog } from '../../components/overlay';
import { DataTable, type TableColumn } from '../../components/table';
import { DatePicker } from '../../components/date';
import { Select } from '../../components/select';
import { ErrorSummary, FormField, useSaveErrors, useTooEarly, type FormErrorItem } from '../../components/field';
import { PlainTable } from '../../components/plain-table';
import { Drawer } from '../../components/drawer';
import { TextArea, TextField, NumberField } from '../../components/inputs';
import { ActivityFeed, type ActivityEntry } from '../../components/timeline';
import { Icon, Text } from '../../components/foundations';
import { formatDate, formatINR, formatMoney, formatPhone } from '../../lib/format';
import { dayKey } from '../../lib/dates';
import { useTerm } from '../../lib/terms';
import { errorText } from '../org/org-kit';
import { canSeePay, daysBetween, fieldVisibility, ibanProblem, isBic, isIban, splitNetPay, type FieldClass, type PaySplit, type Persona, type Relation } from './people-logic';
import { SPLITS, ARJUN, ARJUN_ASSETS, ARJUN_SEATS, ARJUN_DOCS, ARJUN_HISTORY, ARJUN_ROLES, ARJUN_WORK_AUTH, IDENTITY, type FieldRow, type JobChange } from './people-data';
import { ClassBadge, FactRail, FieldList, ListSkeleton, MeFrame, PeopleFrame, SplitLayout, StatusBadge, useSay } from './people-kit';
import { FamilyCards, type RecordFamily } from './family';
import { PayAccessDialog, PayAccessNote, type PayAccessRow } from './pay-access';
import { richTextPlain } from '../../components/editor';

export type RecordTab = 'overview' | 'job' | 'pay' | 'time' | 'documents' | 'performance' | 'learning' | 'assets' | 'history' | 'work-auth';
export type RecordPanel = 'activity' | 'identity' | 'roles';

/** A document on the person's checklist (Documents tab). */
export interface RecordDoc {
  /** Live document id; the sample uses the type. */
  id?: string;
  type: string;
  cls: FieldClass;
  status: string;
  on: Date | null;
  versions: number;
  by?: string;
  expires?: Date | null;
  /** Answer 3067: on file, but the company's field access keeps its file closed to this viewer. */
  masked?: boolean;
}
export interface RecordAsset {
  tag: string;
  name: string;
  issued: Date;
  condition: string;
  ack: string;
}
/** IT assets answer 2826: a software licence seat given to the person. */
export interface RecordSeat {
  seatId: string;
  software: string;
  version: string | null;
  given: Date;
  expires: Date | null;
}
export interface RecordRole {
  role: string;
  from: Date;
  to: Date | null;
  link: string;
}
export interface RecordFact {
  label: string;
  value: ReactNode;
}
export interface RecordEvent {
  label: string;
  date?: Date;
  tone?: BadgeTone;
  note?: string;
}

/** Pay tab, live: no pay access; pay access but not yet asked ("Show pay", founder rule R1); or shown. */
export type LiveRecordPay =
  | { kind: 'none'; grantedBy: string; note?: string }
  | { kind: 'ask'; onShow: () => void; busy?: boolean; error?: string | null }
  | {
      kind: 'shown';
      ctc: number;
      currency: string;
      from: Date;
      /** e.g. "₹7,80,000 from 1 Oct 2026 (scheduled)". */
      next?: string;
      /** The lines the CTC counts: the table's total is `ctc`, so the header and the table always agree. */
      lines: { label: string; monthly: number }[];
      /** Employer costs outside the CTC (e.g. a gratuity provision the template keeps out), shown under the total. */
      outside?: { label: string; monthly: number }[];
      banks: FieldRow[];
      /** null: no payslip yet. */
      lastNet?: { amount: number; note: string } | null;
      /** null: no regime chosen for the tax year yet. */
      taxRegime?: { label: string; note: string } | null;
    };

/** The Performance tab: the current goal period's goals, the last shared review and the next 1:1. */
export interface RecordPerformance {
  period: string | null;
  goals: { id: string; title: string; status: string; tone: BadgeTone }[];
  lastReview: string | null;
  nextOneOnOne: string | null;
  /** "3 received · 1 given" this quarter; null while unknown (the line is then left out). */
  feedback?: string | null;
  onOpenGoals?: () => void;
  /** Founder answer 9: feedback colleagues shared "with them, their manager and HR", for HR with review access for the
   * person; undefined hides the card (anyone else never gets it). Reading it is recorded. */
  sharedFeedback?: SharedFeedback[];
}

export interface SharedFeedback {
  id: string;
  from: string;
  /** 3306 (3): one of the company's feedback categories. */
  kind: string;
  text: string;
  at: Date;
  goal?: string | null;
}

const SAMPLE_SHARED: SharedFeedback[] = [
  { id: 's1', from: 'Manoj Patil', kind: 'Praise', text: 'The label-printer mock means we no longer stop the line to test.', at: new Date(2026, 8, 2) },
  { id: 's2', from: 'Karthik Subramanian', kind: 'Suggestion', text: 'Share the test plan earlier with the plant team so they can book the line.', at: new Date(2026, 7, 11), goal: 'Automate regression tests' },
];

function SharedFeedbackCard({ items }: { items: SharedFeedback[] }) {
  return (
    <Card title="Feedback shared with HR" actions={<Badge tone="info">Reading this is recorded</Badge>}>
      {items.length ? (
        <ul className="yx-ppl__successors">
          {items.map((f) => (
            <li key={f.id}>
              <span>
                <Text as="span" weight="medium">{f.from}</Text> · {formatDate(f.at)}
                {f.goal ? ` · goal: ${f.goal}` : ''}
                <Text as="p" size="sm">{richTextPlain(f.text)}</Text>
              </span>
              <Badge tone={f.kind === 'Praise' ? 'success' : 'info'}>{f.kind}</Badge>
            </li>
          ))}
        </ul>
      ) : (
        <Text size="sm" tone="secondary" as="p">No colleague has shared feedback with HR.</Text>
      )}
    </Card>
  );
}

/** PPL-34 Identity panel, live: HR's identity checks on the person (Special class; opening it is recorded). */
export interface LiveIdentity {
  state: 'idle' | 'loading' | 'error' | 'ready';
  /** Opening the panel loads it (each load is a recorded view). */
  onOpen: () => void;
  onRetry: () => void;
  checks: { kind: 'day1' | 'attested' | 'requested'; at: Date; by: string | null; note: string | null }[];
  /** The photo IDs HR may ask a fresh copy of. */
  idTypes: { key: string; name: string }[];
  /** Only with the right to change identity details; the page shows the success toast. */
  onReverify?: (typeKey: string) => Promise<void>;
  onAttest?: (note: string) => Promise<void>;
}

export const WORK_AUTH_KINDS = ['employment_visa', 'residence_visa', 'work_permit', 'national_id'] as const;
export type WorkAuthKind = (typeof WORK_AUTH_KINDS)[number];
const WORK_AUTH_KIND: Record<WorkAuthKind | 'passport', string> = { employment_visa: 'Employment visa', residence_visa: 'Residence visa', work_permit: 'Work permit', national_id: 'National ID', passport: 'Passport' };
const REGION = new Intl.DisplayNames(['en'], { type: 'region' });
const COUNTRY_OPTIONS = getCountries()
  .map((c) => ({ value: c as string, label: REGION.of(c) ?? c }))
  .sort((a, b) => a.label.localeCompare(b.label));

/** PPL-45 Work authorisations tab, live (HR with identity access; numbers masked to the last four). */
export interface LiveWorkAuth {
  rows: { id: string; kind: WorkAuthKind | 'passport'; country: string | null; number: string; sponsor: string | null; occupation: string | null; expires: Date; remindedDays: number[] }[];
  /** Today's designation: an employment visa or permit for another occupation is flagged. */
  designation: string | null;
  /** The company's reminder days, largest first. */
  reminderDays: number[];
  /** Only with the right to change identity details; the page shows the success toast. */
  onAdd?: (input: { kind: WorkAuthKind; country: string; number: string; sponsor?: string; occupation?: string; issuedOn?: string; expiresOn: string }) => Promise<void>;
}

/** The live app's data and actions for PPL-03 (design audit step 3). Stories leave it out and keep the sample record. */
export interface LiveRecord {
  directoryHref: string;
  name: string;
  role: string;
  department: string;
  location: string;
  code: string;
  manager: string;
  joined: Date | null;
  grade: string | null;
  badges: { label: string; tone: BadgeTone }[];
  facts: RecordFact[];
  events: RecordEvent[];
  /** Personal fields (null: the viewer may not see them). */
  personal: FieldRow[] | null;
  identity: FieldRow[] | null;
  /** Identity and bank changes waiting for approval. */
  pending: { id: string; label: string; detail: string; onWithdraw?: () => void }[];
  onEditPersonal?: () => void;
  onRequestChange?: () => void;
  /** Family, nominees and emergency contacts (Personal; null: the viewer may not see them). */
  family?: RecordFamily | null;
  /** T2-F 87 (answer 2888): the person's own About me, for anyone who opens the record; onEdit for the person,
   * onClear for HR who may edit the record (with a reason). */
  about?: { text: string | null; onEdit?: () => void; onClear?: () => void } | null;
  /** Additional details: the company's own fields the viewer may see (none: no card); onEdit when one is theirs to change. */
  custom?: { rows: CustomField[]; onEdit?: () => void } | null;
  job: [string, string][] | null;
  /** T2-G 2903: the person's tags, for HR who may open the record (null: no card); onEdit for employee.profile.edit. */
  tags?: { names: string[]; onEdit?: () => void } | null;
  scheduled: { title: string; body: string }[];
  pastChanges: number;
  pay: LiveRecordPay;
  /** PPL-50: a manager's access to this person's pay (their newest request covering them; onRequest when they may ask). */
  payAccess?: { latest: PayAccessRow | null; onRequest?: () => void } | null;
  /** null: no Time tab (no leave access). */
  time: { balances: { type: string; used: number; total: number }[]; unpaid: number | null; attendance?: { title: string; rows: [string, string][] } | null } | null;
  documents: { rows: RecordDoc[]; hidden: number; /** Answer 3300 (10): files in the person's private locker (HR sees the count only). */ lockerCount?: number | null; onUpload?: () => void; onRequest?: () => void; onVerify?: (d: RecordDoc) => void; onReject?: (d: RecordDoc) => void; onDownload?: (d: RecordDoc) => void } | null;
  assets: { rows: RecordAsset[]; seats?: RecordSeat[]; onIssue?: () => void } | null;
  /** `company` names the company in the Person roles panel (PPL-35). */
  history: { rows: JobChange[]; roles: RecordRole[]; company?: string } | null;
  asOf: Date | null;
  onAsOf: (d: Date | null) => void;
  onStartChange?: () => void;
  /** Header "Message": writes to the person (their work email). Not on one's own record. */
  onMessage?: () => void;
  /** Answer 3332: the custom buttons this person sees on this record (the API checks each press again). */
  customButtons?: { buttons: RecordButton[]; onPress: (id: string) => Promise<unknown> };
  /** PPL-46: the salary account abroad (HR menu, or the person's Pay tab). */
  onBankAbroad?: () => void;
  /** PPL-46 OnPayTab: the account abroad and the split, shown on the Pay tab when either is on file (read only). */
  abroad?: LiveIntlBank | null;
  /** HR menu: change the work phone (Internal). */
  onEditWorkPhone?: () => void;
  /** Rail "Activity": who did what on the record (null: none the viewer may see yet). */
  activity?: ActivityEntry[] | null;
  /** Work authorisations tab (HR with identity access). */
  workAuth?: LiveWorkAuth | null;
  /** HR menu "Identity panel" (only for HR holding the Special key for the person). */
  identityPanel?: LiveIdentity;
  /** Performance tab (only for viewers who may see this person's goals or reviews). */
  performance?: RecordPerformance | null;
  /** Learning tab: the person's courses (the person, their manager or training reports in scope; null: no tab). */
  learning?: RecordLearning[] | null;
  onIssueLetter?: () => void;
  onRetry?: () => void;
  /** Dialogs and drawers the page opens. */
  children?: ReactNode;
}

export interface PersonWorkspaceProps {
  persona: Persona;
  relation: Relation;
  today: Date;
  defaultTab?: RecordTab;
  /** Manager holds the P02 Q3 salary grant. */
  payGrant?: boolean;
  /** PPL-50 (design): the manager's newest team pay access request covering this person. */
  payAccess?: PayAccessRow | null;
  defaultAsOf?: Date | null;
  panel?: RecordPanel;
  /** Person works abroad: shows the Work authorisations tab and international bank details (P21). */
  international?: boolean;
  identityState?: 'consented' | 'refused' | 'mismatch';
  state?: 'ready' | 'loading' | 'error' | 'not-found';
  live?: LiveRecord;
}

/** Role as it was (or will be) on a date, from the dated history (P06 §4.7). */
export function roleAsOf(asOf: Date): string {
  if (asOf >= new Date(2026, 9, 1)) return 'Quality Lead';
  if (asOf >= new Date(2024, 7, 1)) return 'Senior Quality Inspector';
  return 'Quality Inspector';
}

const ACTIVITY: ActivityEntry[] = [
  { id: 'ac1', kind: 'approval', actor: { name: 'Karthik Subramanian' }, at: new Date(2026, 8, 24, 11, 5), text: 'Approved the promotion to Quality Lead from 1 Oct 2026' },
  { id: 'ac2', kind: 'change', actor: { name: 'Divya Raghunathan' }, at: new Date(2026, 8, 22, 15, 40), text: 'Proposed a promotion', changes: [{ field: 'Designation', from: 'Senior Quality Inspector', to: 'Quality Lead' }, { field: 'Grade', from: 'G5', to: 'G6' }] },
  { id: 'ac3', kind: 'comment', actor: { name: 'Lakshmi Venkatesan' }, at: new Date(2026, 8, 21, 10, 12), text: 'Experience letter uploaded; verification pending with the previous employer.' },
  { id: 'ac4', kind: 'change', actor: { name: 'Arjun Kulkarni' }, at: new Date(2026, 8, 12, 18, 2), text: 'Updated emergency contact', changes: [{ field: 'Emergency contact 2', from: 'Suman Kulkarni', to: 'Vinod Kulkarni' }] },
];

const SAMPLE_JOB: [string, string][] = [
  ['Designation', ARJUN.role],
  ['Grade', ARJUN.grade],
  ['Department', ARJUN.department],
  ['Location', ARJUN.location],
  ['Manager', ARJUN.manager],
  ['Secondary manager', ARJUN.dottedManager],
  ['Employment type', ARJUN.type],
  ['Probation', 'Confirmed on 12 Sep 2021'],
  ['Holiday calendar', 'Tamil Nadu 2026'],
  ['Shift pattern', 'Rotational (A / B / C)'],
  ['Cost centre', 'QA-HSR-01'],
  ['Notice period', '60 days'],
];

// PPL-03
export function PersonWorkspace({ persona, relation, today, defaultTab = 'overview', payGrant = false, payAccess = null, defaultAsOf = null, panel = 'activity', international = false, identityState = 'consented', state = 'ready', live }: PersonWorkspaceProps) {
  const [tab, setTab] = useState<RecordTab>(defaultTab);
  const [asking, setAsking] = useState(false);
  const [payShown, setPayShown] = useState(false);
  const [ownAsOf, setOwnAsOf] = useState<Date | null>(defaultAsOf);
  const asOf = live ? live.asOf : ownAsOf;
  const setAsOf = live ? live.onAsOf : setOwnAsOf;
  const [revealed, setRevealed] = useState<string[]>([]);
  // Live: Activity once it has loaded (when the viewer may see any), else the person's roles; the menu switches.
  const [chosenSide, setSide] = useState<RecordPanel | null>(live ? null : panel);
  const side: RecordPanel = chosenSide ?? (live?.activity ? 'activity' : 'roles');
  const self = relation === 'self';
  const name = live?.name ?? ARJUN.name;
  const first = name.split(' ')[0];
  const role = live ? live.role : asOf ? roleAsOf(asOf) : ARJUN.role;
  const probationDone = true;

  if (state === 'not-found')
    return (
      <PeopleFrame active="Directory" persona={persona}>
        <EmptyState title="Not found" description="This record doesn't exist or you can't open it. Check the link or search the directory." action={<Button onClick={live ? () => window.location.assign(live.directoryHref) : undefined}>Back to directory</Button>} />
      </PeopleFrame>
    );
  if (state === 'error')
    return (
      <PeopleFrame active="Directory" persona={persona}>
        <ErrorState title={live ? "We couldn't load this record" : "We couldn't load Arjun Kulkarni's record"} description="Retry in a moment. Nothing you entered was lost." onRetry={live?.onRetry ?? (() => {})} reference={live ? undefined : 'REF-PPL03-19C4'} />
      </PeopleFrame>
    );

  const changeButton = live ? (
    persona === 'hr' && live.onStartChange ? (
      <Button variant="primary" onClick={live.onStartChange}>Start change</Button>
    ) : persona === 'mgr' && live.onStartChange ? (
      <Button variant="primary" onClick={live.onStartChange}>Propose a change</Button>
    ) : self && live.onRequestChange ? (
      <Button variant="primary" onClick={live.onRequestChange}>Request a change</Button>
    ) : null
  ) : null;
  // Message writes to the person at their work email (there is no in-app chat).
  const actions = live ? (
    <>
      {live.customButtons && <CustomButtonBar buttons={live.customButtons.buttons} onPress={live.customButtons.onPress} />}
      {live.onMessage && (
        <Button icon={MessageSquare} onClick={live.onMessage}>
          Message
        </Button>
      )}
      {changeButton}
    </>
  ) : persona === 'hr' ? (
    <>
      <Button icon={MessageSquare}>Message</Button>
      <Button variant="primary">Start change</Button>
    </>
  ) : persona === 'mgr' ? (
    <>
      <Button icon={MessageSquare}>Message</Button>
      <Button variant="primary">Propose a change</Button>
    </>
  ) : (
    <Button variant="primary">Request a change</Button>
  );

  const docCount = live ? live.documents?.rows.length || undefined : ARJUN_DOCS.length;
  const assetCount = live ? (live.assets?.rows.length ?? 0) + (live.assets?.seats?.length ?? 0) || undefined : ARJUN_ASSETS.length + ARJUN_SEATS.length;
  const tabs: { id: RecordTab; label: string; count?: number }[] = [
    { id: 'overview', label: 'Overview' },
    ...(!live || live.job ? [{ id: 'job' as const, label: 'Job' }] : []),
    { id: 'pay', label: 'Pay' },
    ...(!live || live.time ? [{ id: 'time' as const, label: 'Time' }] : []),
    ...(!live || live.documents ? [{ id: 'documents' as const, label: 'Documents', count: docCount }] : []),
    ...(!live || live.performance ? [{ id: 'performance' as const, label: 'Performance' }] : []),
    ...(!live || live.learning ? [{ id: 'learning' as const, label: 'Learning' }] : []),
    ...(!live || live.assets ? [{ id: 'assets' as const, label: 'Assets', count: assetCount }] : []),
    ...(!live || live.history ? [{ id: 'history' as const, label: 'History' }] : []),
    ...(live ? (live.workAuth ? [{ id: 'work-auth' as const, label: 'Work authorisations', count: live.workAuth.rows.length || undefined }] : []) : international && persona === 'hr' ? [{ id: 'work-auth' as const, label: 'Work authorisations', count: ARJUN_WORK_AUTH.length }] : []),
  ];

  const header = live ? (
    <ObjectHeader
      breadcrumbs={<Breadcrumbs items={[{ label: 'People', href: live.directoryHref }, { label: 'Directory', href: live.directoryHref }, { label: name }]} />}
      name={name}
      person
      secondary={[role, live.department, live.location].filter(Boolean).join(' · ')}
      status={
        <span className="yx-ppl__header-extra">
          {live.badges.map((b) => (
            <Badge key={b.label} tone={b.tone}>
              {b.label}
            </Badge>
          ))}
          {asOf && <Badge tone="neutral">As on {formatDate(asOf)}</Badge>}
        </span>
      }
      facts={[
        { label: 'Employee ID', value: <span className="yx-mono">{live.code}</span> },
        ...(live.manager ? [{ label: 'Manager', value: live.manager }] : []),
        ...(live.joined ? [{ label: 'Joined', value: formatDate(live.joined) }] : []),
        ...(live.grade ? [{ label: 'Grade', value: live.grade }] : []),
      ]}
      actions={actions}
      menu={
        persona === 'hr' ? (
          <>
            {live.onIssueLetter && (
              <MenuItem icon={FileText} onSelect={live.onIssueLetter}>
                Issue letter
              </MenuItem>
            )}
            {live.onEditWorkPhone && (
              <MenuItem icon={Phone} onSelect={live.onEditWorkPhone}>
                Change work phone
              </MenuItem>
            )}
            {live.onBankAbroad && (
              <MenuItem icon={Landmark} onSelect={live.onBankAbroad}>
                International bank details
              </MenuItem>
            )}
            {live.history && (
              <MenuItem icon={History} onSelect={() => setTab('history')}>
                View as on a date
              </MenuItem>
            )}
            {live.identityPanel && (
              <MenuItem icon={IdCard} onSelect={() => (live.identityPanel!.onOpen(), setSide('identity'))}>
                Identity panel
              </MenuItem>
            )}
            {live.history && (
              <MenuItem icon={ShieldCheck} onSelect={() => setSide('roles')}>
                All roles of this person
              </MenuItem>
            )}
          </>
        ) : undefined
      }
    />
  ) : (
    <ObjectHeader
      breadcrumbs={<Breadcrumbs items={[{ label: 'People', href: '#' }, { label: 'Directory', href: '#' }, { label: ARJUN.name }]} />}
      name={ARJUN.name}
      person
      secondary={`${role} · ${ARJUN.department} · ${ARJUN.location}`}
      status={
        <span className="yx-ppl__header-extra">
          <Badge tone="success">Active</Badge>
          {!asOf && <Badge tone="info">Promotion from 1 Oct 2026</Badge>}
          {international && <Badge tone="warning">Deputation · Dubai to 31 Oct 2026</Badge>}
          {asOf && <Badge tone="neutral">As on {formatDate(asOf)}</Badge>}
        </span>
      }
      facts={[
        { label: 'Employee ID', value: <span className="yx-mono">{ARJUN.code}</span> },
        { label: 'Manager', value: ARJUN.manager },
        { label: 'Joined', value: formatDate(ARJUN.joined) },
        ...(persona !== 'emp' || self ? [{ label: 'Grade', value: asOf && asOf >= new Date(2026, 9, 1) ? 'G6' : ARJUN.grade }] : []),
      ]}
      actions={actions}
      menu={
        persona === 'hr' ? (
          <>
            <MenuItem icon={FileText}>Issue letter</MenuItem>
            <MenuItem icon={Phone}>Change work phone</MenuItem>
            <MenuItem icon={History} onSelect={() => setTab('history')}>
              View as on a date
            </MenuItem>
            <MenuItem icon={IdCard} onSelect={() => setSide('identity')}>
              Identity panel
            </MenuItem>
            <MenuItem icon={ShieldCheck} onSelect={() => setSide('roles')}>
              All roles of this person
            </MenuItem>
          </>
        ) : undefined
      }
    />
  );

  const rail = live ? (
    <div className="yx-ppl__stack">
      <FactRail facts={live.facts} events={live.events} />
      {side === 'activity' && live.activity && (
        <Card title="Activity">
          {live.activity.length ? <ActivityFeed entries={live.activity} today={today} /> : <Text size="sm" tone="secondary" as="p">Nothing yet.</Text>}
        </Card>
      )}
      {side === 'identity' && live.identityPanel && <IdentityPanel live={live.identityPanel} name={first} onClose={() => setSide(live.activity ? 'activity' : 'roles')} />}
      {side === 'roles' && live.history && live.history.roles.length > 0 && <PersonRolesPanel roles={live.history.roles} company={live.history.company} onClose={live.activity ? () => setSide('activity') : undefined} />}
    </div>
  ) : (
    <div className="yx-ppl__stack">
      <FactRail
        facts={[
          { label: 'Work email', value: ARJUN.workEmail },
          { label: 'Work phone', value: formatPhone(ARJUN.workPhone) },
          { label: 'Secondary manager', value: ARJUN.dottedManager },
          { label: 'Employment type', value: ARJUN.type },
          { label: 'Legal entity', value: ARJUN.entity },
        ]}
        events={[
          { label: 'Promotion effective', date: new Date(2026, 9, 1), tone: 'info' },
          { label: 'Forklift licence expires', date: new Date(2026, 9, 24), tone: 'warning' },
          { label: 'Re-verification due', date: new Date(2026, 9, 20), tone: 'warning' },
          { label: 'Work anniversary (6 years)', date: new Date(2027, 2, 12) },
          ...(probationDone ? [] : [{ label: 'Probation ends', date: new Date(2026, 9, 5), tone: 'warning' as const }]),
          { label: '1 pending request', note: 'Profile change: bank account' },
        ]}
      />
      {side === 'activity' && (
        <Card title="Activity">
          <ActivityFeed entries={ACTIVITY} today={today} />
        </Card>
      )}
      {side === 'identity' && <IdentityPanel state={identityState} onClose={() => setSide('activity')} />}
      {side === 'roles' && <PersonRolesPanel onClose={() => setSide('activity')} />}
    </div>
  );

  const payVisible = live ? live.pay.kind !== 'none' : canSeePay(persona, relation, payGrant);

  return (
    <PeopleFrame active="Directory" persona={persona}>
      {/* Fits 1278 x 635 (no page scroll): the header and notices stay put; the record and its side rail scroll inside. */}
      <FillPage>
      {header}
      {asOf && (
        <InlineAlert tone="info" title={`You're viewing this profile as on ${formatDate(asOf)}`} actions={<Button size="sm" onClick={() => setAsOf(null)}>Back to today</Button>}>
          {daysBetween(today, asOf) > 0 ? 'Scheduled changes up to that date are shown as if they were effective.' : 'Values are as the record held them on that date, including later corrections.'}
        </InlineAlert>
      )}
      {revealed.length > 0 && (
        <InlineAlert tone="warning">
          You viewed {revealed.join(', ')}. This view is recorded and {first} can see it in "Who accessed my data".
        </InlineAlert>
      )}
      <FillBody label={`${name}'s record`}>
      <SplitLayout aside={rail}>
        <Tabs value={tab} onValueChange={(v) => setTab(v as RecordTab)}>
          <TabsList aria-label="Record sections">
            {tabs.map((t) => (
              <TabsTrigger key={t.id} value={t.id} count={t.count}>
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
          {state === 'loading' ? (
            tabs.map((t) => (
              <TabsContent key={t.id} value={t.id}>
                <div className="yx-ppl__stack" role="status" aria-label={`Loading ${t.label}`}>
                  <Skeleton height={24} width="40%" />
                  <Skeleton height={160} />
                  <Skeleton height={160} />
                </div>
              </TabsContent>
            ))
          ) : (
            <>
              <TabsContent value="overview">
                {live ? (
                  <OverviewTab persona={persona} relation={relation} name={name} today={today} about={live.about ?? undefined} personal={live.personal} identity={live.identity} family={live.family ?? undefined} custom={live.custom?.rows} onEditCustom={live.custom?.onEdit} pending={live.pending} onEdit={live.onEditPersonal} onRequestChange={live.onRequestChange} onReveal={(l) => setRevealed((r) => (r.includes(l) ? r : [...r, l]))} />
                ) : (
                  <OverviewTab persona={persona} relation={relation} name={ARJUN.name} today={today} about={{ text: SAMPLE_ABOUT, ...(self ? { onEdit: () => {} } : persona === 'hr' ? { onClear: () => {} } : {}) }} personal={ARJUN.personal} identity={ARJUN.identity} family={{ members: ARJUN.family, nominations: ARJUN.nominations, expected: ARJUN.expectedSchemes, contacts: ARJUN.emergency, note: ARJUN.familyNote, ...(persona === 'hr' ? { onEdit: () => {} } : {}), ...(self || persona === 'hr' ? { onEditContacts: () => {} } : {}) }} custom={ARJUN.custom} onEditCustom={self || persona === 'hr' ? () => {} : undefined} onEdit={self ? () => {} : undefined} onRequestChange={self ? () => {} : undefined} onReveal={(l) => setRevealed((r) => (r.includes(l) ? r : [...r, l]))} />
                )}
              </TabsContent>
              <TabsContent value="job">
                {live ? (
                  live.job && <JobTab canChange={persona !== 'emp' && !!live.onStartChange} onStartChange={live.onStartChange} rows={live.job} tags={live.tags ?? undefined} scheduled={live.scheduled} past={live.pastChanges} />
                ) : (
                  <JobTab canChange={persona !== 'emp'} rows={SAMPLE_JOB} tags={persona === 'hr' ? { names: ['First aider', 'Kannada speaker'], onEdit: () => {} } : undefined} scheduled={[{ title: 'Scheduled: promotion to Quality Lead from 1 Oct 2026', body: `Grade G6, CTC ${formatINR(780000)} a year. Approved by Karthik Subramanian on 24 Sep 2026. Letter KF/HR/2026/0418 accepted.` }]} past={ARJUN_HISTORY.filter((h) => h.state !== 'scheduled').length} />
                )}
              </TabsContent>
              <TabsContent value="pay">
                <PayTab
                  {...(live
                    ? { pay: live.pay, access: live.payAccess ?? null, onRequestChange: live.onRequestChange, onBankAbroad: self ? live.onBankAbroad : undefined, intl: live.abroad ?? undefined, onChangeAbroad: live.onBankAbroad }
                    : {
                        pay: !payVisible ? { kind: 'none' as const, grantedBy: 'HR', note: 'Pay needs a salary grant for your team.' } : payShown ? SAMPLE_PAY : { kind: 'ask' as const, onShow: () => setPayShown(true) },
                        // As live: every viewer, the employee too, asks to see pay each time (R1).
                        access: payVisible ? (payAccess?.state === 'active' ? { latest: payAccess } : null) : { latest: payAccess, onRequest: () => setAsking(true) },
                        international,
                        onRequestChange: self ? () => undefined : undefined,
                      })}
                  name={name}
                  persona={persona}
                  self={self}
                />
                {!live && asking && <PayAccessDialog person={{ id: 'e-arjun', name: ARJUN.name }} teamSize={6} defaultScope="team" days={30} onSubmit={async () => undefined} onClose={() => setAsking(false)} />}
              </TabsContent>
              <TabsContent value="time">{live ? live.time && <TimeTab balances={live.time.balances} unpaid={live.time.unpaid} attendance={live.time.attendance ?? null} /> : <TimeTab />}</TabsContent>
              <TabsContent value="documents">
                {live ? (
                  live.documents && <DocumentsTab persona={persona} rows={live.documents.rows} hidden={live.documents.hidden} actions={live.documents} />
                ) : (
                  <DocumentsTab persona={persona} rows={ARJUN_DOCS.filter((d) => fieldVisibility(d.cls, persona, relation) !== 'hidden')} hidden={ARJUN_DOCS.filter((d) => fieldVisibility(d.cls, persona, relation) === 'hidden').length} />
                )}
              </TabsContent>
              <TabsContent value="performance">{live ? live.performance && <PerformanceTab persona={persona} data={live.performance} /> : <PerformanceTab persona={persona} />}</TabsContent>
              <TabsContent value="learning">{live ? live.learning && <LearningTab rows={live.learning} /> : <LearningTab />}</TabsContent>
              <TabsContent value="assets">{live ? live.assets && <AssetsTab name={name} rows={live.assets.rows} seats={live.assets.seats ?? []} onIssue={persona === 'hr' ? live.assets.onIssue : undefined} /> : <AssetsTab name={ARJUN.name} rows={ARJUN_ASSETS} seats={ARJUN_SEATS} onIssue={persona === 'hr' ? () => {} : undefined} />}</TabsContent>
              <TabsContent value="history">
                {live ? live.history && <HistoryTab asOf={asOf} onAsOf={setAsOf} today={today} rows={live.history.rows} roles={live.history.roles} /> : <HistoryTab asOf={asOf} onAsOf={setAsOf} today={today} rows={ARJUN_HISTORY} roles={ARJUN_ROLES} />}
              </TabsContent>
              {live ? (
                live.workAuth && (
                  <TabsContent value="work-auth">
                    <WorkAuthTab today={today} live={live.workAuth} />
                  </TabsContent>
                )
              ) : (
                international &&
                persona === 'hr' && (
                  <TabsContent value="work-auth">
                    <WorkAuthTab rows={ARJUN_WORK_AUTH} today={today} />
                  </TabsContent>
                )
              )}
            </>
          )}
        </Tabs>
      </SplitLayout>
      </FillBody>
      </FillPage>
      {live?.children}
    </PeopleFrame>
  );
}

/* ------------------------------------------------------------------ tabs */

export interface CustomField {
  label: string;
  /** null: "Not set". */
  value: string | null;
  cls: FieldClass;
  selfEdit: boolean;
}

const SAMPLE_ABOUT = 'I look after incoming quality at the Hosur plant. Ask me about supplier audits and gauge calibration. Best reached on Teams before 4 pm.';

/** T2-F 87: the person's About me (Internal: anyone who opens the record). */
function AboutCard({ about, first, self }: { about: NonNullable<LiveRecord['about']>; first: string; self: boolean }) {
  const actions = about.onEdit ? <Button size="sm" onClick={about.onEdit}>{about.text ? 'Edit' : 'Write'}</Button> : about.onClear && about.text ? <Button size="sm" variant="secondary" onClick={about.onClear}>Clear</Button> : undefined;
  if (!about.text && !about.onEdit) return null;
  return (
    <Card title="About me" actions={actions}>
      {about.text ? (
        <Text as="p" className="yx-ppl__about">{about.text}</Text>
      ) : (
        <Text size="sm" tone="secondary" as="p">{self ? 'Say a little about yourself: what you work on, how to reach you best. Anyone who can open your profile sees it.' : `${first} has not written anything yet.`}</Text>
      )}
    </Card>
  );
}

function OverviewTab({ persona, relation, name, today, about, personal, identity, family, custom: allCustom = [], pending = [], onEdit, onEditCustom, onRequestChange, onReveal }: { persona: Persona; relation: Relation; name: string; today: Date; about?: LiveRecord['about']; personal: FieldRow[] | null; identity: FieldRow[] | null; family?: RecordFamily; custom?: CustomField[]; pending?: LiveRecord['pending']; onEdit?: () => void; onEditCustom?: () => void; onRequestChange?: () => void; onReveal: (label: string) => void }) {
  const familyVis = fieldVisibility('Personal', persona, relation);
  const custom = allCustom.filter((c) => fieldVisibility(c.cls, persona, relation) !== 'hidden');
  const first = name.split(' ')[0];
  // T2-H (answer 2930): the sections have anchors (#rec-personal, #rec-identity, #rec-family) so the phone profile can
  // open one; the address's anchor scrolls into view once the record has loaded.
  useEffect(() => {
    const id = typeof window !== 'undefined' ? window.location.hash.slice(1) : '';
    if (id.startsWith('rec-')) document.getElementById(id)?.scrollIntoView({ block: 'start' });
  }, []);
  return (
    <div className="yx-ppl__stack">
      {about && <AboutCard about={about} first={first} self={relation === 'self'} />}
      {personal && (
        <Card id="rec-personal" title="Personal" actions={onEdit ? <Button size="sm" onClick={onEdit}>Edit</Button> : undefined}>
          <FieldList rows={personal} persona={persona} relation={relation} onReveal={onReveal} />
        </Card>
      )}
      {identity && (
        <Card id="rec-identity" title="Identity and bank" actions={onRequestChange ? <Button size="sm" onClick={onRequestChange}>Request a change</Button> : undefined}>
          <FieldList rows={identity} persona={persona} relation={relation} onReveal={onReveal} />
          {relation === 'self' && (
            <Text size="sm" tone="secondary" as="p">
              Changes to PAN, bank account and legal name need HR approval. We tell your old contact when the bank account changes.
            </Text>
          )}
          {pending.map((p) => (
            <InlineAlert key={p.id} tone="info" title={`Waiting for approval: ${p.label}`} actions={p.onWithdraw ? <Button size="sm" onClick={p.onWithdraw}>Withdraw</Button> : undefined}>
              {p.detail}
            </InlineAlert>
          ))}
        </Card>
      )}
      {family && familyVis !== 'hidden' ? (
        <div id="rec-family" className="yx-ppl__stack">
          <FamilyCards family={family} today={today} />
        </div>
      ) : family ? (
        <Text size="sm" tone="secondary" as="p">
          Family, nominees and emergency contacts are Personal fields. Only {first} and HR see them.
        </Text>
      ) : null}
      {!personal && !identity && (
        <Text size="sm" tone="secondary" as="p">
          Personal, identity and bank details are for {first}, HR and payroll.
        </Text>
      )}
      {custom.length > 0 && (
        <Card title="Additional details" actions={onEditCustom ? <Button size="sm" onClick={onEditCustom}>Edit</Button> : undefined}>
          <dl className="yx-ppl__dl">
            {custom.map((c) => (
              <div key={c.label} className="yx-ppl__dl-row">
                <dt>
                  {c.label} <ClassBadge cls={c.cls} />
                  {relation === 'self' && !c.selfEdit && <Badge tone="neutral">HR edits</Badge>}
                </dt>
                <dd>{c.value ?? <Text tone="secondary">Not set</Text>}</dd>
              </div>
            ))}
          </dl>
        </Card>
      )}
    </div>
  );
}

function JobTab({ canChange, onStartChange, rows, tags, scheduled, past }: { canChange: boolean; onStartChange?: () => void; rows: [string, string][]; tags?: LiveRecord['tags']; scheduled: { title: string; body: string }[]; past: number }) {
  const term = useTerm();
  return (
    <div className="yx-ppl__stack">
      <Card title="Current assignment" actions={canChange ? <Button size="sm" onClick={onStartChange}>Start change</Button> : undefined}>
        <dl className="yx-ppl__dl">
          {rows.map(([l, v]) => (
            <div key={l} className="yx-ppl__dl-row">
              <dt>{term(l)}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </Card>
      {tags && (
        <Card title="Tags" actions={tags.onEdit ? <Button size="sm" onClick={tags.onEdit}>Edit</Button> : undefined}>
          {tags.names.length ? (
            <div className="yx-ppl__tags">{tags.names.map((n) => <Badge key={n} tone="neutral">{n}</Badge>)}</div>
          ) : (
            <Text size="sm" tone="secondary" as="p">No tags yet. HR adds tags such as First aider; groups can be worked out from them.</Text>
          )}
        </Card>
      )}
      {scheduled.map((s) => (
        <InlineAlert key={s.title} tone="info" title={s.title}>
          {s.body}
        </InlineAlert>
      ))}
      <Text size="sm" tone="secondary" as="p">
        {past} past change{past === 1 ? '' : 's'}. See History for the full dated timeline.
      </Text>
    </div>
  );
}

const PAY_LINES = [
  { label: 'Basic', monthly: 23000 },
  { label: 'House rent allowance', monthly: 11500 },
  { label: 'Special allowance', monthly: 20094 },
  { label: 'Employer PF (12% of ₹15,000)', monthly: 1800 },
  { label: 'Gratuity provision (4.81% of basic)', monthly: 1106 },
];

function SalaryTable({ lines, money, ctc, outside = [] }: { lines: { label: string; monthly: number }[]; money: (n: number) => string; ctc?: number; outside?: { label: string; monthly: number }[] }) {
  const monthly = ctc !== undefined ? ctc / 12 : lines.reduce((s, l) => s + l.monthly, 0);
  return (
    <Card title="Salary structure (monthly)">
      <div className="yx-scroll-x" tabIndex={0} role="region" aria-label="Table, scrolls sideways on small screens">
      <table className="yx-ppl__impact">
        <thead>
          <tr>
            <th scope="col">Component</th>
            <th scope="col">Monthly</th>
            <th scope="col">Annual</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.label}>
              <td>{l.label}</td>
              <td className="yx-ppl__num">{money(l.monthly)}</td>
              <td className="yx-ppl__num">{money(l.monthly * 12)}</td>
            </tr>
          ))}
          <tr>
            <th scope="row">Total CTC</th>
            <td className="yx-ppl__num">{money(monthly)}</td>
            <td className="yx-ppl__num">{money(monthly * 12)}</td>
          </tr>
          {outside.map((l) => (
            <tr key={l.label}>
              <td>
                {l.label} <Text size="sm" tone="secondary">(not in CTC)</Text>
              </td>
              <td className="yx-ppl__num">{money(l.monthly)}</td>
              <td className="yx-ppl__num">{money(l.monthly * 12)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </Card>
  );
}

const PAY_MONTHLY = PAY_LINES.reduce((s, l) => s + l.monthly, 0);
/** Arjun's pay as the API gives it, for the design (PPL-03, PPL-50). */
export const SAMPLE_PAY: Extract<LiveRecordPay, { kind: 'shown' }> = {
  kind: 'shown',
  ctc: PAY_MONTHLY * 12,
  currency: 'INR',
  from: new Date(2025, 3, 1),
  next: `${formatINR(780000)} from 1 Oct 2026 (scheduled)`,
  lines: PAY_LINES,
  banks: [
    { label: 'Salary account', value: 'Canara Bank · XXXX XXXX 6789 · penny drop verified', cls: 'Confidential', mono: true },
    { label: 'Reimbursement account', value: 'Same as salary account', cls: 'Confidential' },
  ],
  lastNet: { amount: 49812, note: 'August 2026 · paid 31 Aug 2026' },
  taxRegime: { label: 'New', note: 'FY 2026–27 · 2 proofs pending' },
};

/** Founder rule R1: pay shows only after "Show pay" (each view is recorded). */
function PayReveal({ name, self, onShow, busy, error }: { name: string; self: boolean; onShow: () => void; busy?: boolean; error?: string | null }) {
  return (
    <Card title="Pay">
      <div className="yx-ppl__stack">
        <Text as="p" tone="secondary">
          {self ? 'Your pay is shown when you ask.' : `${name.split(' ')[0]} can see each time someone else looks at their pay.`}
        </Text>
        <div>
          <Button onClick={onShow} loading={busy}>
            Show pay
          </Button>
        </div>
        {error && <InlineAlert tone="danger" title={error} />}
      </div>
    </Card>
  );
}

/** Pay tab: the person's current pay, last approved payslip and tax regime (live from the API, the design from SAMPLE_PAY). */
export function PayTab({ pay, name, persona, self, access, international = false, onRequestChange, onBankAbroad, intl, onChangeAbroad }: { pay: LiveRecordPay; name: string; persona: Persona; self: boolean; access: LiveRecord['payAccess']; international?: boolean; onRequestChange?: () => void; onBankAbroad?: () => void; intl?: LiveIntlBank; onChangeAbroad?: () => void }) {
  if (pay.kind === 'none')
    return access ? (
      <div className="yx-ppl__stack">
        <NoAccessState what={`pay details for ${name}`} grantedBy={pay.grantedBy} note={pay.note} />
        <PayAccessNote latest={access.latest} onRequest={access.onRequest} />
      </div>
    ) : (
      <NoAccessState what={`pay details for ${name}`} grantedBy={pay.grantedBy} note={pay.note} />
    );
  // PPL-50: a manager with time-limited access sees until when, above the pay.
  const until = access?.latest?.state === 'active' ? <PayAccessNote latest={access.latest} /> : null;
  if (until) return (
    <div className="yx-ppl__stack">
      {until}
      <PayTab pay={pay} name={name} persona={persona} self={self} access={null} international={international} onRequestChange={onRequestChange} onBankAbroad={onBankAbroad} intl={intl} onChangeAbroad={onChangeAbroad} />
    </div>
  );
  if (pay.kind === 'ask') return <PayReveal name={name} self={self} onShow={pay.onShow} busy={pay.busy} error={pay.error} />;
  // Whole rupees on screen, as the design (stored amounts keep their paise).
  const money = (n: number) => formatMoney(Math.round(n), pay.currency);
  return (
    <div className="yx-ppl__stack">
      <div className="yx-ppl__grid3">
        <Card title="Annual CTC">
          <span className="yx-ppl__num yx-figure" data-size="lg">{money(pay.ctc)}</span>
          <Text size="sm" tone="secondary" as="p">
            From {formatDate(pay.from)}
            {pay.next ? ` · ${pay.next}` : ''}
          </Text>
        </Card>
        <Card title="Last net pay">
          {pay.lastNet ? (
            <>
              <span className="yx-ppl__num yx-figure" data-size="lg">{money(pay.lastNet.amount)}</span>
              <Text size="sm" tone="secondary" as="p">{pay.lastNet.note}</Text>
            </>
          ) : (
            <Text size="sm" tone="secondary" as="p">No payslip yet.</Text>
          )}
        </Card>
        <Card title="Tax regime">
          {pay.taxRegime ? (
            <>
              <span className="yx-figure" data-size="lg">{pay.taxRegime.label}</span>
              <Text size="sm" tone="secondary" as="p">{pay.taxRegime.note}</Text>
            </>
          ) : (
            <Text size="sm" tone="secondary" as="p">Not chosen for this tax year yet.</Text>
          )}
        </Card>
      </div>
      {pay.lines.length > 0 && <SalaryTable lines={pay.lines} money={money} ctc={pay.ctc} outside={pay.outside} />}
      {intl ? (
        <InternationalBankTab persona={persona} splits={[]} net={0} live={intl} embedded onChange={onChangeAbroad} />
      ) : international ? (
        <InternationalBankTab persona={persona} splits={SPLITS} net={pay.lastNet?.amount ?? 0} embedded />
      ) : pay.banks.length > 0 && (
        <Card
          title="Bank accounts"
          actions={
            self && (onRequestChange || onBankAbroad) ? (
              <span className="yx-ppl__row">
                {onBankAbroad && <Button size="sm" onClick={onBankAbroad}>Account abroad</Button>}
                {onRequestChange && <Button size="sm" onClick={onRequestChange}>Request a change</Button>}
              </span>
            ) : undefined
          }
        >
          <FieldList rows={pay.banks} persona={persona} relation={self ? 'self' : 'other'} />
        </Card>
      )}
      {persona === 'mgr' && <Text size="sm" tone="secondary" as="p">You see pay because HR gave you a salary grant for your team. Each view is recorded.</Text>}
    </div>
  );
}

const SAMPLE_BALANCES = [
  { type: 'Casual leave', used: 5, total: 8 },
  { type: 'Sick leave', used: 2, total: 8 },
  { type: 'Earned leave', used: 6.5, total: 15 },
];

const SAMPLE_ATTENDANCE = {
  title: 'Attendance, September 2026',
  rows: [
    ['Present', '20 days'],
    ['Late marks', '2 (7 Sep, 18 Sep)'],
    ['Missing punch', '1 (23 Sep, regularisation pending)'],
    ['Shift', 'Rotational · week of 28 Sep: B shift, 2 pm to 10 pm'],
  ] as [string, string][],
};

function AttendanceCard({ attendance }: { attendance: { title: string; rows: [string, string][] } }) {
  return (
    <Card title={attendance.title}>
      <dl className="yx-ppl__dl">
        {attendance.rows.map(([l, v]) => (
          <div key={l} className="yx-ppl__dl-row">
            <dt>{l}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function TimeTab({ balances = SAMPLE_BALANCES, unpaid, attendance }: { balances?: { type: string; used: number; total: number }[]; unpaid?: number | null; attendance?: { title: string; rows: [string, string][] } | null }) {
  const live = unpaid !== undefined;
  return (
    <div className="yx-ppl__stack">
      <div className="yx-ppl__grid3">
        {balances.map((b) => (
          <Card key={b.type} title={b.type}>
            <Meter value={b.used} max={b.total} label={`${b.type} used`} valueText={`${b.total - b.used} of ${b.total} days left`} />
          </Card>
        ))}
      </div>
      {live ? (
        <>
          {unpaid !== null && (
            <Card title="Unpaid leave">
              <Text as="p">{unpaid === 0 ? 'None taken this year.' : `${unpaid} day${unpaid === 1 ? '' : 's'} taken this year.`}</Text>
            </Card>
          )}
          {attendance && <AttendanceCard attendance={attendance} />}
        </>
      ) : (
        <>
          <Card title="Unpaid leave">
            <Text as="p">2 days taken this year (11 and 12 Jun 2026).</Text>
          </Card>
          <AttendanceCard attendance={SAMPLE_ATTENDANCE} />
        </>
      )}
    </div>
  );
}

function DocumentsTab({ persona, rows: docs, hidden, actions }: { persona: Persona; rows: RecordDoc[]; hidden: number; actions?: NonNullable<LiveRecord['documents']> }) {
  const done = docs.filter((d) => d.status === 'Verified').length;
  const total = docs.length + hidden;
  // The sample record shows every button; live, only the ones the server allows.
  const upload = actions ? actions.onUpload : () => {};
  const request = actions ? actions.onRequest : () => {};
  return (
    <div className="yx-ppl__stack">
      <div className="yx-ppl__row yx-ppl__row--between">
        {/* Nothing to count: no "0 of 0" bar. */}
        {total > 0 ? <Meter value={done} max={total} label="Checklist complete" valueText={`${done} of ${total} verified`} warnAt={101} dangerAt={101} /> : <span />}
        <div className="yx-ppl__row">
          {persona === 'hr' && request && (
            <Button icon={Mail} onClick={request}>
              Request upload
            </Button>
          )}
          {upload && (
            <Button icon={Upload} onClick={upload}>
              Upload
            </Button>
          )}
        </div>
      </div>
      {docs.length === 0 ? (
        persona === 'mgr' ? (
          // A manager sees Public and Internal documents only (founder, 22 Oct 2026); the others exist but are not theirs to see.
          <EmptyState title="No documents you can see" description="Personal and confidential documents stay with HR and the person." />
        ) : (
          <EmptyState title="No documents yet" description="Uploaded and requested documents appear here." />
        )
      ) : (
        <ul className="yx-ppl__checklist" aria-label="Document checklist">
          {docs.map((d) => (
            <li key={d.id ?? d.type} className="yx-ppl__check-row">
              <div className="yx-ppl__check-main">
                <span className="yx-ppl__check-title">
                  {d.type} <ClassBadge cls={d.cls} />
                </span>
                <Text size="sm" tone="secondary">
                  {d.masked ? "On file; your company's field access keeps its file closed to you" : d.on ? `Uploaded ${formatDate(d.on)} · ${d.versions} version${d.versions > 1 ? 's' : ''}` : 'Not uploaded'}
                  {d.by ? ` · verified by ${d.by}` : ''}
                  {d.expires ? ` · expires ${formatDate(d.expires)}` : ''}
                </Text>
              </div>
              <StatusBadge status={d.status} />
              {persona === 'hr' && d.status === 'Pending verification' && !d.masked && (!actions || actions.onVerify) && (
                <div className="yx-ppl__check-action">
                  <Button size="sm" onClick={() => actions?.onReject?.(d)}>
                    Reject
                  </Button>
                  <Button size="sm" onClick={() => actions?.onVerify?.(d)}>
                    Verify
                  </Button>
                </div>
              )}
              {d.on && !d.masked && (!actions || actions.onDownload) && <IconButton icon={Download} label={`Download ${d.type}`} size="sm" onClick={() => actions?.onDownload?.(d)} />}
            </li>
          ))}
        </ul>
      )}
      {hidden > 0 && (
        <Text size="sm" tone="secondary" as="p">
          {hidden} documents are Confidential or Special and not shown to you.
        </Text>
      )}
      {actions?.lockerCount != null && actions.lockerCount > 0 && (
        <Text size="sm" tone="secondary" as="p">
          {actions.lockerCount === 1 ? '1 file' : `${actions.lockerCount} files`} in their private locker. Only they can open {actions.lockerCount === 1 ? 'it' : 'them'}.
        </Text>
      )}
    </div>
  );
}

export function PerformanceTab({ persona, data }: { persona: Persona; data?: RecordPerformance }) {
  if (data)
    return (
      <div className="yx-ppl__grid2">
        <Card title={data.period ? `Goals, ${data.period}` : 'Goals'} actions={data.onOpenGoals ? <Button size="sm" onClick={data.onOpenGoals}>Open goals</Button> : undefined}>
          {data.goals.length ? (
            <ul className="yx-ppl__successors">
              {data.goals.map((g) => (
                <li key={g.id}>
                  <span>{g.title}</span>
                  <Badge tone={g.tone}>{g.status}</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <Text size="sm" tone="secondary" as="p">No goals in this period yet.</Text>
          )}
        </Card>
        <Card title="Reviews">
          <dl className="yx-ppl__rail-facts">
            <div><dt>Last review</dt><dd>{data.lastReview ?? 'None shared yet'}</dd></div>
            <div><dt>Next 1:1</dt><dd>{data.nextOneOnOne ?? 'None scheduled'}</dd></div>
            {data.feedback != null && <div><dt>Feedback this quarter</dt><dd>{data.feedback}</dd></div>}
          </dl>
        </Card>
        {data.sharedFeedback && <SharedFeedbackCard items={data.sharedFeedback} />}
      </div>
    );
  return (
    <div className="yx-ppl__grid2">
      <Card title="Goals, 2026–27" actions={<Button size="sm">Open goals</Button>}>
        <ul className="yx-ppl__successors">
          <li><span>Cut line rejection rate to 1.2%</span><Badge tone="success">On track</Badge></li>
          <li><span>Certify 4 inspectors on the new tablet flow</span><Badge tone="warning">At risk</Badge></li>
          <li><span>Close 90% of CAPAs within 14 days</span><Badge tone="success">On track</Badge></li>
        </ul>
      </Card>
      <Card title="Reviews">
        <dl className="yx-ppl__rail-facts">
          <div><dt>Last review (2025–26)</dt><dd>{persona === 'emp' ? 'Meets expectations (shared on 20 Apr 2026)' : 'Meets expectations · calibrated'}</dd></div>
          <div><dt>Next 1:1</dt><dd>Thu 1 Oct 2026, 4:00 pm with Divya Raghunathan</dd></div>
          <div><dt>Feedback this quarter</dt><dd>3 received · 1 given</dd></div>
        </dl>
      </Card>
      {persona === 'hr' && <SharedFeedbackCard items={SAMPLE_SHARED} />}
    </div>
  );
}

/** One course on the person's record (PPL-03 Learning tab), from Learning. */
export interface RecordLearning {
  id: string;
  course: string;
  status: 'Requested' | 'Enrolled' | 'In progress' | 'Completed' | 'Overdue';
  due: Date | null;
  completed: Date | null;
  validUntil: Date | null;
  progress: number;
}

const LEARNING_SAMPLE: RecordLearning[] = [
  { id: 'l1', course: 'Food safety (FSSC 22000) basics', status: 'Completed', due: null, completed: new Date(2026, 2, 10), validUntil: new Date(2027, 2, 10), progress: 100 },
  { id: 'l2', course: 'Forklift refresher', status: 'Enrolled', due: new Date(2026, 9, 24), completed: null, validUntil: null, progress: 0 },
  { id: 'l3', course: 'Tablet inspection app', status: 'In progress', due: null, completed: null, validUntil: null, progress: 60 },
  { id: 'l4', course: 'POSH awareness 2026', status: 'Completed', due: null, completed: new Date(2026, 3, 4), validUntil: null, progress: 100 },
];

/** The badge for a course: what is valid, what is due, what is in progress (words, never colour only). */
function learningBadge(r: RecordLearning): { label: string; tone: BadgeTone } {
  if (r.status === 'Completed') return r.validUntil ? { label: `Valid to ${formatDate(r.validUntil)}`, tone: 'success' } : { label: `Completed ${formatDate(r.completed)}`, tone: 'success' };
  if (r.status === 'Overdue') return { label: `Overdue · was due ${formatDate(r.due)}`, tone: 'danger' };
  if (r.status === 'Requested') return { label: 'Waiting for approval', tone: 'info' };
  if (r.status === 'In progress') return { label: `In progress · ${r.progress}%`, tone: 'info' };
  return r.due ? { label: `Due by ${formatDate(r.due)}`, tone: 'warning' } : { label: 'Enrolled', tone: 'neutral' };
}

function LearningTab({ rows = LEARNING_SAMPLE }: { rows?: RecordLearning[] }) {
  return (
    <Card title="Learning">
      {rows.length === 0 ? (
        <EmptyState compact title="No courses yet" description="Courses assigned to this person, and the ones they take, show here." />
      ) : (
        <ul className="yx-ppl__successors">
          {rows.map((r) => {
            const b = learningBadge(r);
            return (
              <li key={r.id}>
                <span>{r.course}</span>
                <Badge tone={b.tone}>{b.label}</Badge>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function AssetsTab({ name, rows, seats, onIssue }: { name: string; rows: RecordAsset[]; seats: RecordSeat[]; onIssue?: () => void }) {
  return (
    <div className="yx-ppl__stack">
      {onIssue && (
        <div className="yx-ppl__row">
          <Button icon={Plus} onClick={onIssue}>
            Issue asset
          </Button>
        </div>
      )}
      {rows.length === 0 ? (
        seats.length === 0 && <EmptyState title={`No assets with ${name}`} description="Assets issued to this person and their licence seats appear here." />
      ) : (
        <PlainTable
          label={`Assets with ${name}`}
          columns={[
            { key: 'tag', header: 'Tag', cell: (a: (typeof rows)[number]) => <span className="yx-mono">{a.tag}</span> },
            { key: 'name', header: 'Asset', cell: (a: (typeof rows)[number]) => a.name },
            { key: 'issued', header: 'Issued', date: true, cell: (a: (typeof rows)[number]) => formatDate(a.issued) },
            { key: 'cond', header: 'Condition', cell: (a: (typeof rows)[number]) => a.condition },
            { key: 'ack', header: 'Acknowledgement', cell: (a: (typeof rows)[number]) => <StatusBadge status={a.ack === 'Waiting' ? 'Waiting for confirmation' : 'Confirmed'} /> },
          ]}
          rows={rows}
          getRowId={(a) => a.tag}
        />
      )}
      {seats.length > 0 && (
        <Card title="Licence seats">
          <PlainTable
            label={`Licence seats of ${name}`}
            columns={[
              { key: 'software', header: 'Software', cell: (x: RecordSeat) => (x.version ? `${x.software} ${x.version}` : x.software) },
              { key: 'given', header: 'Given', date: true, cell: (x: RecordSeat) => formatDate(x.given) },
              { key: 'expires', header: 'Expires', date: true, cell: (x: RecordSeat) => (x.expires ? formatDate(x.expires) : 'No expiry') },
            ]}
            rows={seats}
            getRowId={(x) => x.seatId}
          />
        </Card>
      )}
    </div>
  );
}

const FACT_FILTER = [
  { value: 'all', label: 'All changes' },
  { value: 'Promotion', label: 'Designation and grade' },
  { value: 'Salary revision', label: 'Pay' },
  { value: 'Transfer', label: 'Location' },
  { value: 'Correction', label: 'Corrections' },
];

function HistoryTab({ asOf, onAsOf, today, rows: all, roles }: { asOf: Date | null; onAsOf: (d: Date | null) => void; today: Date; rows: JobChange[]; roles: RecordRole[] }) {
  const [fact, setFact] = useState<string | null>('all');
  const rows = useMemo(() => all.filter((h) => fact === 'all' || h.type === fact || (fact === 'Promotion' && h.type === 'Joining')), [fact, all]);
  return (
    <div className="yx-ppl__stack">
      <div className="yx-ppl__row">
        <FormField label="View as on">
          <DatePicker value={asOf} onChange={onAsOf} max={new Date(today.getFullYear() + 1, 11, 31)} />
        </FormField>
        <FormField label="Show">
          <Select options={FACT_FILTER} value={fact} onChange={setFact} />
        </FormField>
      </div>
      {rows.length === 0 ? (
        <EmptyState title="No changes of this kind" description="Pick All changes to see the whole timeline." />
      ) : (
        <ol className="yx-ppl__history" aria-label="Dated changes, newest first">
          {rows.map((h: JobChange) => (
            <li key={h.id} data-state={h.state} data-after-asof={asOf && h.effective > asOf ? true : undefined}>
              <span className="yx-ppl__history-date">{formatDate(h.effective)}</span>
              <span>
                <strong>{h.type}</strong> · {h.summary}
                {asOf && h.effective > asOf && (
                  <Text size="sm" as="div">
                    Not yet effective on {formatDate(asOf)}
                  </Text>
                )}
                {(h.by || h.letter) && (
                  <Text size="sm" tone="secondary" as="div">
                    {[h.by && `By ${h.by}`, h.letter && `letter ${h.letter}`].filter(Boolean).join(' · ')}
                  </Text>
                )}
              </span>
              <StatusBadge status={h.state === 'scheduled' ? 'Scheduled' : h.state === 'correction' ? 'Correction' : h.state === 'current' ? 'Current' : 'Past'} />
            </li>
          ))}
        </ol>
      )}
      {roles.length > 0 && (
        <Card title="All roles of this person">
          <RolesList roles={roles} />
        </Card>
      )}
    </div>
  );
}

function RolesList({ roles = ARJUN_ROLES }: { roles?: RecordRole[] }) {
  return (
    <ol className="yx-ppl__roles" aria-label="Roles over time">
      {[...roles].sort((a, b) => a.from.getTime() - b.from.getTime()).map((r) => (
        <li key={r.role + r.from.getTime()}>
          <span>
            <strong>{r.role}</strong> · {formatDate(r.from)} to {r.to ? formatDate(r.to) : 'now'}
          </span>
          <Text size="sm" tone="secondary">
            {r.link}
          </Text>
        </li>
      ))}
    </ol>
  );
}

/* ================================================================== PPL-35 roles panel */

// PPL-35
export function PersonRolesPanel({ onClose, roles, company }: { onClose?: () => void; roles?: RecordRole[]; company?: string }) {
  return (
    <Card title="Person roles" actions={onClose && <Button size="sm" onClick={onClose}>Close</Button>}>
      <Text size="sm" tone="secondary" as="p">
        {roles ? `One person record links every role in ${company ?? 'the company'}.` : 'One person record links every role in Kaveri Foods. The contract service before 12 Mar 2021 is history only; it does not count for probation or seniority (company setting).'}
      </Text>
      <RolesList roles={roles} />
    </Card>
  );
}

/* ================================================================== PPL-34 identity panel */

// PPL-34
export function IdentityPanel({ state = 'consented', onClose, live, name }: { state?: 'consented' | 'refused' | 'mismatch'; onClose?: () => void; live?: LiveIdentity; name?: string }) {
  const [dialog, setDialog] = useState<'reverify' | 'attest' | null>(null);
  const [idType, setIdType] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [note, setNote] = useState('');
  // Live: the checks HR made (no face match runs in the app yet, so the attestation is always on offer).
  const checks = live
    ? live.checks.map((c) => ({ at: c.at, point: LIVE_CHECK[c.kind][0], result: LIVE_CHECK[c.kind][1], by: [c.by ? `HR: ${c.by}` : null, c.note].filter(Boolean).join(' · ') }))
    : state === 'refused'
      ? IDENTITY.checks.map((c) => ({ ...c, result: c.point === 'Application verification' ? 'ID check only (face consent refused)' : 'Attested', by: c.by === 'System' ? 'Proctor: Kavitha Rao' : c.by }))
      : state === 'mismatch'
        ? [...IDENTITY.checks.slice(0, 3), { at: new Date(2021, 2, 12), point: 'Day-1 identity check', result: 'Mismatch: HR review', by: 'System' }]
        : IDENTITY.checks;
  const close = onClose && <Button size="sm" onClick={onClose}>Close</Button>;
  if (live && live.state !== 'ready')
    return (
      <Card title="Identity" actions={close}>
        {live.state === 'error' ? <ErrorState title="We couldn't load the identity checks" description="Retry in a moment." onRetry={live.onRetry} /> : <ListSkeleton rows={4} label="Loading the identity checks" />}
      </Card>
    );
  return (
    <Card title="Identity" actions={close}>
      <div className="yx-ppl__stack">
        <Text size="sm" tone="secondary" as="p">
          Special class. No face image is shown here. Views are recorded.
        </Text>
        <PlainTable
          label="Consent by jurisdiction"
          caption="Consent by jurisdiction"
          rows={live ? [] : IDENTITY.consent}
          getRowId={(c) => c.jurisdiction}
          empty="No face-match consent on file. Identity is checked against the original ID."
          columns={[
            { key: 'where', header: 'Jurisdiction', cell: (c) => c.jurisdiction },
            { key: 'status', header: 'Status', cell: (c) => <StatusBadge status={state === 'refused' && c.jurisdiction.startsWith('India') ? 'Refused' : c.status === 'Given' ? 'Approved' : c.status} /> },
            { key: 'at', header: 'Captured at', cell: (c) => `${c.point}, ${formatDate(c.on)}` },
          ]}
        />
        <PlainTable
          label="Checks across hiring and joining"
          caption="Checks across hiring and joining"
          rows={checks.map((c, i) => ({ c, id: `${c.point}-${i}` }))}
          getRowId={(r) => r.id}
          empty="No identity checks recorded yet."
          columns={[
            { key: 'date', header: 'Date', cell: ({ c }) => formatDate(c.at) },
            {
              key: 'point',
              header: 'Point',
              cell: ({ c }) => (
                <>
                  {c.point}
                  {c.by && <Text size="sm" tone="secondary" as="div">{c.by}</Text>}
                </>
              ),
            },
            { key: 'result', header: 'Result', cell: ({ c }) => <Badge tone={c.result.startsWith('Mismatch') ? 'danger' : c.result === 'Match' || c.result.startsWith('Captured') ? 'success' : 'neutral'}>{c.result}</Badge> },
          ]}
        />
        {state === 'mismatch' && !live && (
          <InlineAlert tone="warning" title="Identity flag for HR review">
            A mismatch never blocks joining. Ask for a fresh ID and selfie, or attest against the original ID.
          </InlineAlert>
        )}
        {!live ? (
          <div className="yx-ppl__row">
            <Button icon={IdCard}>Request re-verification</Button>
            {state !== 'consented' && <Button>Record HR attestation</Button>}
          </div>
        ) : (
          (live.onReverify || live.onAttest) && (
            <div className="yx-ppl__row">
              {live.onReverify && <Button icon={IdCard} onClick={() => (setIdType(null), setTried(false), setDialog('reverify'))}>Request re-verification</Button>}
              {live.onAttest && <Button onClick={() => (setNote(''), setDialog('attest'))}>Record HR attestation</Button>}
            </div>
          )
        )}
      </div>
      {live?.onReverify && (
        <ConfirmDialog
          open={dialog === 'reverify'}
          onOpenChange={(o) => !o && setDialog(null)}
          title={`Ask ${name} for a fresh ID?`}
          consequence={`${name} is told in the app and by email to upload a fresh copy in My documents. You verify it in the documents queue.`}
          confirmLabel="Send request"
          onConfirm={async () => {
            setTried(true);
            if (!idType) return false;
            await live.onReverify!(idType);
          }}
        >
          <FormField label="ID to upload" required error={tried && !idType ? 'Choose the ID to upload.' : null}>
            <Select aria-label="ID to upload" value={idType} onChange={setIdType} options={live.idTypes.map((t) => ({ value: t.key, label: t.name }))} />
          </FormField>
        </ConfirmDialog>
      )}
      {live?.onAttest && (
        <ConfirmDialog
          open={dialog === 'attest'}
          onOpenChange={(o) => !o && setDialog(null)}
          title={`Record HR attestation for ${name}?`}
          consequence={`Confirm you checked ${name}'s original ID against them in person. It is recorded with your name.`}
          confirmLabel="Record attestation"
          onConfirm={() => live.onAttest!(note.trim())}
        >
          <FormField label="Note" optional helper="Which ID you checked, for example the passport.">
            <TextArea value={note} onChange={setNote} rows={3} maxLength={500} />
          </FormField>
        </ConfirmDialog>
      )}
    </Card>
  );
}

const LIVE_CHECK: Record<LiveIdentity['checks'][number]['kind'], [string, string]> = {
  day1: ['Day-1 identity check', 'Attested'],
  attested: ['HR attestation', 'Attested'],
  requested: ['Re-verification', 'Fresh ID asked for'],
};

/* ================================================================== PPL-45 work authorisations */

// PPL-45
export function WorkAuthTab({ rows: sample = [], today, live }: { rows?: typeof ARJUN_WORK_AUTH; today: Date; live?: LiveWorkAuth }) {
  const [adding, setAdding] = useState(false);
  type Row = { id: string; type: string; country: string; number: string; sponsor: string; occupation: string; expires: Date; status: string; differs: boolean; kind: string; reminded: number[] };
  const soon = live?.reminderDays[0] ?? 90;
  const rows: Row[] = live
    ? live.rows.map((r) => {
        const left = daysBetween(today, r.expires);
        return {
          id: r.id,
          type: r.kind === 'national_id' && r.country === 'AE' ? 'Emirates ID' : WORK_AUTH_KIND[r.kind],
          country: r.country ? REGION.of(r.country) ?? r.country : '',
          number: r.number,
          sponsor: r.sponsor ?? '—',
          occupation: r.occupation ?? '—',
          expires: r.expires,
          status: left < 0 ? 'Expired' : left <= soon ? 'Expiring' : 'Valid',
          differs: (r.kind === 'employment_visa' || r.kind === 'work_permit') && Boolean(r.occupation && live.designation && r.occupation.trim().toLowerCase() !== live.designation.trim().toLowerCase()),
          kind: r.kind,
          reminded: r.remindedDays,
        };
      })
    : sample.map((r) => ({ ...r, id: r.type + r.country, differs: r.occupation !== '—' && r.occupation !== 'Quality Lead' && r.type === 'Employment visa', kind: '', reminded: [90, 60] }));
  const cols: TableColumn<Row>[] = [
    { key: 'type', header: 'Document', value: (r) => r.type, render: (r) => <span>{r.type}{r.country && <Text size="sm" tone="secondary" as="div">{r.country}</Text>}</span>, width: 200 },
    { key: 'number', header: 'Number', type: 'id', value: (r) => r.number, width: 170 },
    { key: 'sponsor', header: 'Sponsor', value: (r) => r.sponsor, width: 160 },
    {
      key: 'occupation',
      header: 'Occupation on permit',
      value: (r) => r.occupation,
      render: (r) => (r.differs ? <span>{r.occupation} <Badge tone="warning">Differs from designation</Badge></span> : r.occupation),
      width: 260,
    },
    { key: 'expires', header: 'Expires', type: 'date', value: (r) => r.expires, width: 130 },
    { key: 'left', header: 'Days left', type: 'number', value: (r) => daysBetween(today, r.expires), width: 110 },
    { key: 'status', header: 'Status', type: 'status', value: (r) => r.status, statusTone: (v) => (v === 'Expired' ? 'danger' : v === 'Expiring' ? 'warning' : 'success'), width: 120 },
  ];
  // The soonest to lapse: what went, what goes next, and what an expired permit stops.
  const due = rows.filter((r) => r.status !== 'Valid').sort((a, b) => a.expires.getTime() - b.expires.getTime())[0];
  const left = due ? daysBetween(today, due.expires) : 0;
  const went = due ? [...due.reminded].sort((a, b) => b - a) : [];
  const next = live && due ? live.reminderDays.filter((d) => d < left && !went.includes(d))[0] : 30;
  const add = live ? (live.onAdd ? () => setAdding(true) : undefined) : () => {};
  return (
    <div className="yx-ppl__stack">
      {due && (
        <InlineAlert tone={due.status === 'Expired' ? 'danger' : 'warning'} title={`${due.type} ${due.status === 'Expired' ? 'expired' : 'expires'} on ${formatDate(due.expires)}`}>
          {!live
            ? 'Reminders went at 90 and 60 days. The next goes at 30 days. WPS salary files fail pre-flight once it expires.'
            : [
                went.length ? `Reminders went at ${listDays(went)} days.` : due.kind === 'passport' ? '' : 'No reminder has gone yet.',
                next ? `The next goes at ${next} days.` : '',
                due.kind === 'employment_visa' || due.kind === 'work_permit' ? `Payroll approval is held once it ${due.status === 'Expired' ? 'has expired' : 'expires'}.` : '',
              ]
                .filter(Boolean)
                .join(' ')}
        </InlineAlert>
      )}
      <DataTable
        label="Work authorisations"
        columns={cols}
        rows={rows}
        getRowId={(r) => r.id}
        empty={<EmptyState title="No work authorisations" description="Add visas, permits or national IDs for people who work outside their home country." action={add && <Button variant="primary" onClick={add}>Add document</Button>} />}
        toolbar={add && <Button icon={Plus} size="sm" onClick={add}>Add document</Button>}
      />
      {adding && live?.onAdd && <AddWorkAuthDrawer today={today} onAdd={live.onAdd} onClose={() => setAdding(false)} />}
    </div>
  );
}

const listDays = (days: number[]) => (days.length > 1 ? `${days.slice(0, -1).join(', ')} and ${days[days.length - 1]}` : String(days[0]));

/** Add a visa, permit or national ID (HR, with the right to change identity details). */
function AddWorkAuthDrawer({ today, onAdd, onClose }: { today: Date; onAdd: NonNullable<LiveWorkAuth['onAdd']>; onClose: () => void }) {
  const [kind, setKind] = useState<WorkAuthKind | null>(null);
  const [country, setCountry] = useState<string | null>(null);
  const [number, setNumber] = useState('');
  const [sponsor, setSponsor] = useState('');
  const [occupation, setOccupation] = useState('');
  const [issued, setIssued] = useState<Date | null>(null);
  const [expires, setExpires] = useState<Date | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const permit = kind === 'employment_visa' || kind === 'work_permit';
  const errors: FormErrorItem[] = [
    ...(!kind ? [{ fieldId: 'wa-kind', message: 'Choose the document.' }] : []),
    ...(!country ? [{ fieldId: 'wa-country', message: 'Choose the country.' }] : []),
    ...(!/^[A-Za-z0-9][A-Za-z0-9 /-]{3,29}$/.test(number.trim()) ? [{ fieldId: 'wa-number', message: 'Enter the number as printed: 4 to 30 letters or digits.' }] : []),
    ...(!expires ? [{ fieldId: 'wa-expires', message: 'Choose the expiry date.' }] : issued && expires <= issued ? [{ fieldId: 'wa-expires', message: 'The expiry date must be after the issue date.' }] : []),
  ];
  const sv = useSaveErrors(errors);
  const save = async () => {
    if (errors.length) return sv.reveal();
    setSaving(true);
    setFailed(null);
    try {
      await onAdd({ kind: kind!, country: country!, number: number.trim(), ...(sponsor.trim() ? { sponsor: sponsor.trim() } : {}), ...(permit && occupation.trim() ? { occupation: occupation.trim() } : {}), ...(issued ? { issuedOn: dayKey(issued) } : {}), expiresOn: dayKey(expires!) });
      onClose();
    } catch (e) {
      setFailed(errorText(e));
      setSaving(false);
    }
  };
  return (
    <Drawer open onOpenChange={(o) => !o && onClose()} title="Add work authorisation" size="lg" dirty={Boolean(kind || country || number || sponsor || occupation || issued || expires)} notice={failed && <InlineAlert tone="danger" title="Not saved">{failed}</InlineAlert>} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={saving} onClick={() => void save()}>Add document</Button></>}>
      <div className="yx-ppl__stack">
        {sv.showErrors && <ErrorSummary errors={sv.shownErrors} />}
        <div className="yx-ppl__form">
          <FormField id="wa-kind" label="Document" required error={sv.errorOf('wa-kind')}>
            <Select aria-label="Document" value={kind} onChange={setKind} options={WORK_AUTH_KINDS.map((k) => ({ value: k, label: WORK_AUTH_KIND[k] }))} />
          </FormField>
          <FormField id="wa-country" label="Country" required error={sv.errorOf('wa-country')}>
            <Select aria-label="Country" value={country} onChange={setCountry} options={COUNTRY_OPTIONS} searchable />
          </FormField>
          <FormField id="wa-number" label="Number" required error={sv.errorOf('wa-number')} helper="Only the last four are shown on the record.">
            <TextField value={number} onChange={setNumber} maxLength={30} className="yx-mono" />
          </FormField>
          <FormField id="wa-sponsor" label="Sponsor" optional>
            <TextField value={sponsor} onChange={setSponsor} maxLength={120} />
          </FormField>
          {permit && (
            <FormField id="wa-occupation" label="Occupation on permit" optional helper="As printed. We flag it when it differs from the designation.">
              <TextField value={occupation} onChange={setOccupation} maxLength={120} />
            </FormField>
          )}
          <FormField id="wa-issued" label="Issued on" optional>
            <DatePicker value={issued} onChange={setIssued} max={today} aria-label="Issued on" />
          </FormField>
          <FormField id="wa-expires" label="Expires on" required error={sv.errorOf('wa-expires')}>
            <DatePicker value={expires} onChange={setExpires} aria-label="Expires on" />
          </FormField>
        </div>
      </div>
    </Drawer>
  );
}

/* ================================================================== PPL-46 international bank details */

const RULES = [
  { value: 'remainder', label: 'Remainder' },
  { value: 'fixed', label: 'Fixed amount' },
  { value: 'percent', label: 'Percentage' },
];

/** PPL-46 live: the salary account abroad, changed through approval (HR for someone, or the person themselves). */
export interface LiveIntlBank {
  name: string;
  /** On file now (IBAN masked), or null. */
  current: { country: string; iban: string; bic: string; currency: string; usableFrom: Date } | null;
  /** A change is already waiting for approval. */
  waiting: boolean;
  /** The page shows the success toast and goes back. */
  onSend: (value: { country: string; iban: string; bic: string; currency: string }) => Promise<void>;
  onCancel: () => void;
  /** PPL-46: split pay over the accounts on file (salary and reimbursement in India, the account abroad). */
  split?: LiveSplit;
}

/** One line of a split as the API keeps it (`account`: salary, reimbursement or abroad). */
export interface SplitLineInput {
  account: string;
  rule: PaySplit['rule'];
  value: number;
}
export interface LiveSplit {
  /** The accounts a split can use, masked ("Salary account · HDFC0001234 · XXXX 2333"). */
  accounts: { account: string; label: string }[];
  /** The split in force or next (usableFrom: paid from then, after the cooling period). */
  current: { lines: SplitLineInput[]; usableFrom: Date } | null;
  /** A split change is already waiting for approval. */
  waiting: boolean;
  /** The last net pay (the person, or a pay key); null: "This month" is not shown. */
  net: number | null;
  /** Sends the split for approval; the page shows the toast. Absent: read only (the Pay tab card). */
  onSend?: (lines: SplitLineInput[]) => Promise<void>;
}

/** The split's rows (PaySplit) from the API's lines; none yet: everything to the first account. */
const splitRows = (s: LiveSplit): PaySplit[] =>
  (s.current?.lines ?? (s.accounts[0] ? [{ account: s.accounts[0].account, rule: 'remainder' as const, value: 0 }] : [])).map((l) => ({ id: l.account, label: s.accounts.find((a) => a.account === l.account)?.label ?? l.account, rule: l.rule, value: l.value }));

/** PPL-46 · the designed "Split net pay" card: up to 3 accounts, a rule and a value each, this month's amounts. */
function SplitPayCard({ rows, setRows, net, accounts, readOnly = false }: { rows: PaySplit[]; setRows?: (fn: (xs: PaySplit[]) => PaySplit[]) => void; net: number | null; accounts: { id: string; label: string }[]; readOnly?: boolean }) {
  const result = rows.length ? splitNetPay(net ?? Number.MAX_SAFE_INTEGER, rows) : null;
  const next = accounts.find((a) => !rows.some((r) => r.id === a.id));
  const ruleText = (s: PaySplit) => (s.rule === 'remainder' ? 'The rest' : s.rule === 'fixed' ? formatINR(s.value) : `${s.value}%`);
  return (
    <Card title={net != null ? `Split net pay (${formatINR(net)} this month)` : 'Split net pay'}>
      <PlainTable
        label="Split net pay"
        rows={rows}
        getRowId={(s) => s.id}
        columns={[
          { key: 'account', header: 'Account', cell: (s) => <span className="yx-mono">{s.label}</span> },
          readOnly
            ? { key: 'rule', header: 'Rule', cell: (s) => ruleText(s) }
            : {
                key: 'rule',
                header: 'Rule',
                cell: (s) => <Select aria-label={`Rule for ${s.label}`} size="sm" options={RULES} value={s.rule} onChange={(v) => setRows?.((xs) => xs.map((x) => (x.id === s.id ? { ...x, rule: v as PaySplit['rule'] } : x)))} />,
              },
          ...(readOnly
            ? []
            : [
                {
                  key: 'value',
                  header: 'Value',
                  cell: (s: PaySplit) => (s.rule === 'remainder' ? '—' : <NumberField aria-label={`Value for ${s.label}`} size="sm" value={s.value} onChange={(v) => setRows?.((xs) => xs.map((x) => (x.id === s.id ? { ...x, value: v ?? 0 } : x)))} />),
                },
              ]),
          ...(net != null ? [{ key: 'month', header: 'This month', num: true, cell: (s: PaySplit) => <span className="yx-ppl__num">{result?.ok ? formatINR(result.amounts[s.id]) : '—'}</span> }] : []),
          ...(readOnly || rows.length < 2 ? [] : [{ key: 'remove', header: '', cell: (s: PaySplit) => <Button size="sm" onClick={() => setRows?.((xs) => xs.filter((x) => x.id !== s.id))}>Remove</Button> }]),
        ]}
      />
      {result && !result.ok && (
        <InlineAlert tone="danger" title="This split can't be saved">
          {result.error}
        </InlineAlert>
      )}
      {!readOnly && (
        <div className="yx-ppl__row">
          <Button icon={Plus} size="sm" onClick={() => (next && rows.length < 3 ? setRows?.((xs) => [...xs, { id: next.id, label: next.label, rule: 'fixed', value: 0 }]) : undefined)}>
            Add account
          </Button>
          <Text size="sm" tone="secondary">
            {next || rows.length >= 3 ? 'Up to 3 accounts: fixed amounts first, then percentages, remainder to the primary.' : 'Every account on file is in the split. Add an account abroad or a reimbursement account first.'}
          </Text>
        </div>
      )}
    </Card>
  );
}

const CURRENCY = new Intl.DisplayNames(['en'], { type: 'currency' });
const CURRENCY_OPTIONS = Intl.supportedValuesOf('currency').map((c) => ({ value: c, label: `${c} · ${CURRENCY.of(c) ?? c}` }));
const compact = (v: string) => v.replace(/\s+/g, '').toUpperCase();

/** The form both live pages share: what is wrong, and the value to send once nothing is. */
function useIntlBankForm(live: LiveIntlBank, fixedCountry: boolean) {
  const [country, setCountry] = useState<string | null>(live.current?.country ?? null);
  const [iban, setIban] = useState('');
  const [bic, setBic] = useState('');
  const [currency, setCurrency] = useState<string | null>(live.current?.currency ?? null);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const cc = fixedCountry ? compact(iban).slice(0, 2) || null : country;
  const ibanError = iban.trim() ? ibanProblem(iban, cc) : null;
  const bicError = bic.trim() && !isBic(bic) ? 'Enter an 8 or 11 character BIC, like ECBKAEAD.' : null;
  const early = useTooEarly([
    ...(!cc && !fixedCountry ? [{ fieldId: 'ib-country', message: 'Choose the country of the account.' }] : []),
    ...(!iban.trim() || ibanError ? [{ fieldId: 'ib-iban', message: ibanError ?? 'Enter the IBAN.' }] : []),
    ...(!bic.trim() || bicError ? [{ fieldId: 'ib-bic', message: bicError ?? 'Enter the BIC.' }] : []),
    ...(!currency ? [{ fieldId: 'ib-cur', message: 'Choose the payout currency.' }] : []),
  ]);
  const { say } = useSay();
  const send = async () => {
    if (live.waiting) return say('A change is already waiting for approval. Wait for the decision, or withdraw it first.');
    if (early.stop()) return;
    setSending(true);
    setFailed(null);
    try {
      await live.onSend({ country: cc!, iban: compact(iban), bic: compact(bic), currency: currency! });
    } catch (e) {
      setFailed(errorText(e));
    }
    setSending(false);
  };
  return { country, setCountry, iban, setIban, bic, setBic, currency, setCurrency, ibanError, bicError, errorOf: early.errorOf, send, sending, failed };
}

function IntlBankOnFile({ current }: { current: NonNullable<LiveIntlBank['current']> }) {
  const later = current.usableFrom > new Date();
  return (
    <>
      <Text as="p" className="yx-mono">
        {REGION.of(current.country) ?? current.country} · {current.iban} · {current.bic} · {current.currency}
      </Text>
      <Badge tone={later ? 'warning' : 'success'}>{later ? `Used for pay from ${formatDate(current.usableFrom)}` : 'In use'}</Badge>
    </>
  );
}

/** PPL-46: the split's rows and the page's one "Send for approval" (a new IBAN, the split, or both). */
function useSplitSend(live: LiveIntlBank, f: ReturnType<typeof useIntlBankForm>) {
  const sp = live.split;
  const [rows, setRows] = useState<PaySplit[]>(() => (sp ? splitRows(sp) : []));
  const accounts = (sp?.accounts ?? []).map((a) => ({ id: a.account, label: a.label }));
  const changed = sp ? JSON.stringify(rows.map((r) => [r.id, r.rule, r.rule === 'remainder' ? 0 : r.value])) !== JSON.stringify(splitRows(sp).map((r) => [r.id, r.rule, r.rule === 'remainder' ? 0 : r.value])) : false;
  const { say } = useSay();
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  // One "Send for approval" as designed: the new IBAN, the split, or both (the split first: the IBAN page goes back).
  const send = async () => {
    // No split on this page (no accounts to split): the IBAN form alone, as before.
    if (!sp?.onSend) return f.send();
    const ibanAsked = Boolean(f.iban.trim() || f.bic.trim());
    if (!ibanAsked && !changed) return say('Enter a new IBAN, or change the split, then send it.');
    if (changed) {
      if (sp!.waiting) return say('A split change is already waiting for approval. Wait for the decision first.');
      const check = splitNetPay(sp!.net ?? Number.MAX_SAFE_INTEGER, rows);
      if (!check.ok) return say(check.error!);
      setSending(true);
      setFailed(null);
      try {
        await sp!.onSend!(rows.map((r) => ({ account: r.id, rule: r.rule, value: r.rule === 'remainder' ? 0 : r.value })));
      } catch (e) {
        setFailed(errorText(e));
        setSending(false);
        return;
      }
      setSending(false);
    }
    if (ibanAsked) await f.send();
    else live.onCancel();
  };
  return { sp, rows, setRows, accounts, send, sending: sending || f.sending, failed: failed ?? f.failed };
}

function LiveInternationalBank({ persona, live, embedded = false, onChange }: { persona: Persona; live: LiveIntlBank; embedded?: boolean; onChange?: () => void }) {
  const f = useIntlBankForm(live, false);
  const { sp, rows, setRows, accounts, send, sending, failed } = useSplitSend(live, f);
  // PPL-46 OnPayTab: the Pay tab shows the accounts and the split, read only, with a way to change them.
  if (embedded)
    return (
      <Card title="Bank accounts (international)" actions={onChange ? <Button size="sm" onClick={onChange}>Change</Button> : undefined}>
        <div className="yx-ppl__stack">
          {live.current ? <IntlBankOnFile current={live.current} /> : <Text as="p" tone="secondary">No account abroad on file yet.</Text>}
          {sp && rows.length > 0 && <SplitPayCard rows={rows} net={sp.net} accounts={accounts} readOnly />}
          {sp?.current && sp.current.usableFrom > new Date() && <Text size="sm" tone="secondary" as="p">This split is used for pay from {formatDate(sp.current.usableFrom)} (cooling period).</Text>}
        </div>
      </Card>
    );
  return (
    <PeopleFrame active="Directory" persona={persona}>
      <ObjectHeader name={live.name} person secondary="Pay › Bank details" />
      <div className="yx-ppl__stack">
        {live.waiting && <InlineAlert tone="warning" title="A change is already waiting for approval">Wait for the decision, or withdraw it on the person's record first.</InlineAlert>}
        {live.current && (
          <Card title="Salary account abroad">
            <IntlBankOnFile current={live.current} />
          </Card>
        )}
        <div className="yx-ppl__form">
          <FormField id="ib-country" label="Country of account" required error={f.errorOf('ib-country')}>
            <Select aria-label="Country of account" options={COUNTRY_OPTIONS} value={f.country} onChange={f.setCountry} searchable />
          </FormField>
          <FormField id="ib-iban" label="IBAN" required error={f.errorOf('ib-iban') ?? f.ibanError} helper={f.iban.trim() && !f.ibanError ? 'IBAN check passed (country length and check digits).' : undefined}>
            <TextField value={f.iban} onChange={f.setIban} className="yx-mono" maxLength={42} />
          </FormField>
          <FormField id="ib-bic" label="BIC / SWIFT" required error={f.errorOf('ib-bic') ?? f.bicError}>
            <TextField value={f.bic} onChange={f.setBic} maxLength={11} />
          </FormField>
          <FormField id="ib-cur" label="Payout currency" required error={f.errorOf('ib-cur')}>
            <Select aria-label="Payout currency" options={CURRENCY_OPTIONS} value={f.currency} onChange={f.setCurrency} searchable />
          </FormField>
        </div>
        {sp && sp.onSend && rows.length > 0 && <SplitPayCard rows={rows} setRows={setRows} net={sp.net} accounts={accounts} />}
        {sp?.waiting && <InlineAlert tone="warning" title="A split change is already waiting for approval">Wait for the decision, or withdraw it on the person's record first.</InlineAlert>}
        <InlineAlert tone="info">Changes need approval and a cooling period before the first payout. The employee and the old contact are notified.</InlineAlert>
        {failed && <InlineAlert tone="danger" title="Not sent">{failed}</InlineAlert>}
        <div className="yx-ppl__row">
          <Button onClick={live.onCancel}>Cancel</Button>
          <Button variant="primary" loading={sending} onClick={() => void send()}>
            Send for approval
          </Button>
        </div>
      </div>
    </PeopleFrame>
  );
}

function LiveInternationalBankPhone({ live }: { live: LiveIntlBank }) {
  const f = useIntlBankForm(live, true);
  const { sp, rows, setRows, accounts, send, sending, failed } = useSplitSend(live, f);
  return (
    <MeFrame active="Change requests">
      <PageHeader title="Bank details" />
      <div className="yx-ppl__stack">
        <Card title="Salary account abroad">{live.current ? <IntlBankOnFile current={live.current} /> : <Text as="p" tone="secondary">No account abroad on file yet.</Text>}</Card>
        {live.waiting && <InlineAlert tone="warning" title="A change is already waiting for approval">You can withdraw it in Change requests.</InlineAlert>}
        <FormField id="ib-iban" label="New IBAN" required error={f.errorOf('ib-iban') ?? f.ibanError} helper={f.iban.trim() && !f.ibanError ? 'IBAN check passed.' : undefined}>
          <TextField value={f.iban} onChange={f.setIban} className="yx-mono" maxLength={42} />
        </FormField>
        <FormField id="ib-bic" label="BIC / SWIFT" required error={f.errorOf('ib-bic') ?? f.bicError}>
          <TextField value={f.bic} onChange={f.setBic} maxLength={11} />
        </FormField>
        <FormField id="ib-cur" label="Payout currency" required error={f.errorOf('ib-cur')}>
          <Select aria-label="Payout currency" options={CURRENCY_OPTIONS} value={f.currency} onChange={f.setCurrency} searchable />
        </FormField>
        {sp && sp.onSend && rows.length > 0 && <SplitPayCard rows={rows} setRows={setRows} net={sp.net} accounts={accounts} />}
        <InlineAlert tone="info">HR approves bank changes. Your first salary to a new account waits for the cooling period.</InlineAlert>
        {failed && <InlineAlert tone="danger" title="Not sent">{failed}</InlineAlert>}
        <div className="yx-ppl__row">
          <Button onClick={live.onCancel}>Cancel</Button>
          <Button variant="primary" loading={sending} onClick={() => void send()}>
            Send for approval
          </Button>
        </div>
        {f.ibanError && (
          <Text size="sm" tone="danger" as="p">
            <Icon icon={AlertTriangle} size="sm" /> Fix the IBAN to continue.
          </Text>
        )}
      </div>
    </MeFrame>
  );
}

// PPL-46
export function InternationalBankTab(props: { persona: Persona; splits: PaySplit[]; net: number; embedded?: boolean; defaultIban?: string; defaultBic?: string; live?: LiveIntlBank; onChange?: () => void }) {
  return props.live ? <LiveInternationalBank persona={props.persona} live={props.live} embedded={props.embedded} onChange={props.onChange} /> : <SampleInternationalBank {...props} />;
}

function SampleInternationalBank({ persona, splits: initial, net, embedded, defaultIban = 'AE07 0331 2345 6789 0123 456', defaultBic = 'ECBKAEAD' }: { persona: Persona; splits: PaySplit[]; net: number; embedded?: boolean; defaultIban?: string; defaultBic?: string }) {
  const [splits, setSplits] = useState(initial);
  const [iban, setIban] = useState(defaultIban);
  const [bic, setBic] = useState(defaultBic);
  const result = splits.length ? splitNetPay(net, splits) : null;
  const sampleAccounts = [...initial.map((s) => ({ id: s.id, label: s.label }))];
  const ibanOk = isIban(iban);
  const bicOk = isBic(bic);
  const { say } = useSay();
  const body = (
    <div className="yx-ppl__stack">
      <div className="yx-ppl__form">
        <FormField label="Country of account" required>
          <Select options={[{ value: 'AE', label: 'United Arab Emirates' }, { value: 'IN', label: 'India' }, { value: 'GB', label: 'United Kingdom' }]} value="AE" onChange={() => {}} />
        </FormField>
        <FormField label="IBAN" required error={ibanOk ? null : 'Enter a 23-character UAE IBAN starting with AE, like AE07 0331 2345 6789 0123 456.'} helper={ibanOk ? 'IBAN check passed (country length and check digits).' : undefined}>
          <TextField value={iban} onChange={setIban} className="yx-mono" />
        </FormField>
        <FormField label="BIC / SWIFT" required error={bicOk ? null : 'Enter an 8 or 11 character BIC, like ECBKAEAD.'}>
          <TextField value={bic} onChange={setBic} />
        </FormField>
        <FormField label="Payout currency">
          <Select options={[{ value: 'AED', label: 'AED · UAE dirham' }, { value: 'INR', label: 'INR · Indian rupee' }]} value="AED" onChange={() => {}} />
        </FormField>
      </div>
      {splits.length > 0 && <SplitPayCard rows={splits} setRows={setSplits} net={net} accounts={sampleAccounts} />}
      <InlineAlert tone="info">
        Changes need approval and a cooling period before the first payout. {persona === 'emp' ? 'We tell your old contact when your account changes.' : 'The employee and the old contact are notified.'}
      </InlineAlert>
      {!embedded && (
        <div className="yx-ppl__row">
          <Button>Cancel</Button>
          <Button variant="primary" onClick={() => say((!ibanOk && 'Fix the IBAN first.') || (!bicOk && 'Fix the BIC first.') || (result != null && !result.ok && 'Fix the account split first.'))}>
            Send for approval
          </Button>
        </div>
      )}
    </div>
  );
  if (embedded) return <Card title="Bank accounts (international)">{body}</Card>;
  return (
    <PeopleFrame active="Directory" persona={persona}>
      <ObjectHeader name="Arjun Kulkarni" person secondary="Pay › Bank details · deputation to Dubai" status={<Badge tone="warning">Deputation</Badge>} />
      {body}
    </PeopleFrame>
  );
}

// PPL-46 · phone (live: the person's own page)
export function InternationalBankPhone({ defaultIban, live }: { defaultIban?: string; live?: LiveIntlBank }) {
  return live ? <LiveInternationalBankPhone live={live} /> : <SampleInternationalBankPhone defaultIban={defaultIban} />;
}

function SampleInternationalBankPhone({ defaultIban }: { defaultIban?: string }) {
  const [iban, setIban] = useState(defaultIban ?? 'AE07 0331 2345 6789 0123 456');
  const ok = isIban(iban);
  const { say } = useSay();
  return (
    <PhoneFrame tab="pay" title="Bank details">
      <Card title="Salary account">
        <Text as="p" className="yx-mono">Emirates Crescent Bank · AE07 •••• 3456</Text>
        <Badge tone="success">Verified</Badge>
      </Card>
      <FormField label="New IBAN" required error={ok ? null : 'Enter a 23-character UAE IBAN starting with AE.'} helper={ok ? 'IBAN check passed.' : undefined}>
        <TextField value={iban} onChange={setIban} />
      </FormField>
      <InlineAlert tone="info">HR approves bank changes. Your first salary to a new account waits for the cooling period.</InlineAlert>
      <Button variant="primary" fullWidth onClick={() => say(!ok && 'Fix the IBAN first.')}>
        Send for approval
      </Button>
      {!ok && (
        <Text size="sm" tone="danger" as="p">
          <Icon icon={AlertTriangle} size="sm" /> Fix the IBAN to continue.
        </Text>
      )}
    </PhoneFrame>
  );
}
