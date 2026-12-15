// PPL-18 Resignation · PPL-19 Exit cases · PPL-20 Clearance · PPL-21 Exit interview · PPL-22 F&F calculator
// PPL-23 Death in service · PPL-24 Absconding timeline (M01 §3.7, §3.8; YX-LC-04…23).
import { useState, type ReactNode } from 'react';
import { Mail, MoreHorizontal, Pause, Play, RefreshCw, Upload } from 'lucide-react';
import { PhoneFrame } from '../_kit/frames';
import { PlainTable } from '../../components/plain-table';
import { Button, IconButton } from '../../components/button';
import { Card, FillBody, FillPage, ObjectHeader, PageHeader } from '../../components/shell';
import { DataTable, type TableColumn } from '../../components/table';
import { FilterBar, type FilterFieldDef } from '../../components/filters';
import { matchesFilter, type FilterValue } from '../../lib/table';
import { Badge, type BadgeTone } from '../../components/display';
import { EmptyState, ErrorState, NoAccessState, InlineAlert } from '../../components/feedback';
import { FieldRow, FormField, useTooEarly } from '../../components/field';
import { Select } from '../../components/select';
import { DatePicker } from '../../components/date';
import { TextArea, TextField } from '../../components/inputs';
import { RichTextEditor, richTextLength } from '../../components/editor';
import { ApprovalTimeline } from '../../components/timeline';
import { Stepper, useNarrow } from '../../components/stepper';
import { FileUpload } from '../../components/upload';
import { ConfirmDialog } from '../../components/overlay';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '../../components/menu';
import { Text } from '../../components/foundations';
import { formatDate, formatINR } from '../../lib/format';
import { abscondingState, addWorkingDays, daysBetween, fnfTotals, gratuity, splitByShares, type FnfLine, type Persona } from './people-logic';
import { CLEARANCE, DEATH_PAYEES, DEPROVISIONING, EXIT_CASES, HOLIDAYS, ME, MEERA, MEERA_FNF, TODAY } from './people-data';
import { DueCountdown, exportCsv, ExplainedLines, ListSkeleton, MeFrame, MePageFrame, PeopleFrame, StatusBadge, StatusChecklist, useSay, type ChecklistRow } from './people-kit';
import { HandoffCard, HrFactsDialog, NoticeDialog, SignOffDialog, WithdrawExitDialog, type ExitCaseScreenProps } from './live/exits';
import { PayeesDialog } from './live/special';
import { VrsApply } from './relations';
import { TaskForm } from './live/lifecycle';
import { dayKey } from '../../lib/dates';
import type { AbscondingRow, Choice, ClearanceItem, ExitStatus, ExitStep, ExitWorkspace, FormDef, InterviewAnswers, InterviewForm, LoadState, MyClearanceItem, MyResignation, MyVrsScheme, Payee, Payees } from './live/types';
import { Segment } from './people-kit';
import { useRun } from '../org/org-kit';
import type { FnfSettlementView, FnfSlipLine } from '../pay/live/types-5j';

/* ================================================================== PPL-18 resignation */

/** The API's resignation reasons in plain words. */
const REASONS: Record<string, string> = {
  better_opportunity: 'A better opportunity',
  higher_studies: 'Higher studies',
  relocation: 'Moving to another city',
  family: 'Family reasons',
  health: 'Health',
  career_change: 'A change of career',
  manager: 'My manager',
  work_environment: 'The work or the team',
  compensation: 'Pay and benefits',
  other: 'Something else',
};
const RESIGN_STATUS: Record<ExitStatus, { label: string; tone: BadgeTone }> = {
  submitted: { label: 'Waiting for acceptance', tone: 'warning' },
  accepted: { label: 'Serving notice', tone: 'info' },
  rejected: { label: 'Not accepted', tone: 'neutral' },
  withdrawn: { label: 'Withdrawn', tone: 'neutral' },
  cleared: { label: 'Cleared', tone: 'success' },
  exited: { label: 'Left', tone: 'neutral' },
  closed: { label: 'Closed', tone: 'neutral' },
};
const RESIGN_TEXT = 'Your notice comes from the company policy. Your manager, then HR, accept it in the app. You can withdraw it until it is accepted, and after that with approval.';

/** Me › Resign, live (PPL-18): my notice from the company policy, my resignation and its withdrawal. */
export interface LiveResignation {
  state: LoadState;
  onRetry: () => void;
  data: MyResignation | null;
  onResign: (input: { reasonCode: string; reasonText: string; requestedLwd: string | null }) => Promise<unknown>;
  onWithdraw: (reason: string) => Promise<unknown>;
  /** Answer 3308 (6): dispute a resignation HR recorded for me, before it is accepted. */
  onDispute?: (reason: string) => Promise<unknown>;
  interviewHref: string;
  /** Voluntary retirement schemes open to me (6e). */
  vrs?: { schemes: MyVrsScheme[]; onApply: (s: MyVrsScheme, input: { requestedLwd: string; reasonText: string | null }) => Promise<unknown> };
  /** 3015: my clearance and the assets to return (GET /lifecycle/me/exit), read only; absent until there is an exit. */
  exitSteps?: ExitSteps | null;
}

/** 3015: the leaver's clearance items and assets to return, as GET /lifecycle/me/exit sends them. */
export interface ExitSteps {
  clearance: { id: string; department: string; title: string; status: 'open' | 'cleared' | 'waived' | string; doneOn: string | null }[];
  assets: { id: string; name: string; tag: string | null; category: string }[];
}

const CLEARANCE_DEPT: Record<string, string> = { manager_handover: 'Handover to your manager', it: 'IT', admin: 'Admin', finance: 'Finance', hr: 'HR', asset: 'Asset return', custom: 'Other' };

/** 3015: read only: what is left before the last day (each team signs its own item off; nothing here can be changed). */
export function ExitStepsCard({ steps }: { steps: ExitSteps }) {
  const done = steps.clearance.filter((c) => c.status !== 'open').length;
  return (
    <Card title="Clearance and assets to return">
      <div className="yx-ppl__stack">
        <Text size="sm" tone="secondary">
          {steps.clearance.length ? `Exit clearance: ${done} of ${steps.clearance.length} done. Each team signs off its own step.` : 'HR adds the clearance steps once your resignation is accepted.'}
        </Text>
        {steps.clearance.length > 0 && (
          <PlainTable
            label="Exit clearance"
            columns={[
              { key: 'title', header: 'Step', cell: (c: ExitSteps['clearance'][number]) => c.title, rowHeader: true },
              { key: 'team', header: 'Team', cell: (c) => CLEARANCE_DEPT[c.department] ?? c.department },
              { key: 'status', header: 'Status', cell: (c) => <Badge tone={c.status === 'open' ? 'warning' : 'success'}>{c.status === 'open' ? 'Open' : c.status === 'waived' ? 'Not needed' : `Done${c.doneOn ? ` ${formatDate(isoDay(c.doneOn))}` : ''}`}</Badge> },
            ]}
            rows={steps.clearance}
            getRowId={(c) => c.id}
          />
        )}
        {steps.assets.length ? (
          <PlainTable
            label="Assets to return"
            columns={[
              { key: 'name', header: 'Asset to return', cell: (a: ExitSteps['assets'][number]) => a.name, rowHeader: true },
              { key: 'kind', header: 'Kind', cell: (a) => a.category },
              { key: 'tag', header: 'Tag', cell: (a) => a.tag ?? '' },
            ]}
            rows={steps.assets}
            getRowId={(a) => a.id}
          />
        ) : (
          <Text size="sm" tone="secondary">Nothing to return.</Text>
        )}
      </div>
    </Card>
  );
}
type MyExit = NonNullable<MyResignation['current']>;
type ResignDraft = { reason: string | null; text: string; lwd: Date | null };
const NO_DRAFT: ResignDraft = { reason: null, text: '', lwd: null };

function ResignationFields({ data, draft, setDraft, tried = false }: { data: MyResignation; draft: ResignDraft; setDraft: (d: ResignDraft) => void; tried?: boolean }) {
  const n = data.notice!;
  const standard = isoDay(n.standardLwd);
  const asked = draft.lwd ?? standard;
  const shortfall = Math.max(0, daysBetween(asked, standard));
  const set = (patch: Partial<ResignDraft>) => setDraft({ ...draft, ...patch });
  return (
    <div className="yx-ppl__stack">
      <div className="yx-ppl__form">
        <FormField label="Reason" required error={tried && !draft.reason ? 'Choose the main reason.' : null}>
          <Select aria-label="Reason" options={data.reasons.map((r) => ({ value: r, label: REASONS[r] ?? r }))} value={draft.reason} onChange={(reason) => set({ reason })} />
        </FormField>
        <FormField label="Proposed last working day" optional helper={`Your notice is ${n.label}${n.onProbation ? ' (during probation)' : ''}, counted from today. Leave it empty to go by the notice.`}>
          <DatePicker value={draft.lwd} onChange={(lwd) => set({ lwd })} min={isoDay(data.today)} aria-label="Proposed last working day" />
        </FormField>
        {/* Answer 3328: formatting only; a resignation is a personal record, so no @mention or pictures. */}
        <FormField label="Anything you want your manager and HR to know" required error={tried && richTextLength(draft.text) < 3 ? 'Enter at least 3 characters.' : richTextLength(draft.text) > 1000 ? `Keep it within 1,000 characters (now ${richTextLength(draft.text).toLocaleString('en-IN')}).` : null}>
          <RichTextEditor value={draft.text} onChange={(text) => set({ text })} mergeFields={[]} />
        </FormField>
      </div>
      <Card title="What this means">
        <dl className="yx-ppl__rail-facts">
          <div><dt>Standard last working day</dt><dd>{formatDate(standard)}</dd></div>
          <div><dt>You asked for</dt><dd>{formatDate(asked)}</dd></div>
          <div>
            <dt>Notice shortfall</dt>
            <dd>{shortfall ? `${plural(shortfall, 'day')} · recovered in your F&F unless your manager waives it or you adjust earned leave` : 'None'}</dd>
          </div>
        </dl>
        {shortfall > 0 && <InlineAlert tone="warning">An early release needs your manager's and HR's approval.</InlineAlert>}
        <Text size="sm" tone="secondary" as="p">
          Leave during notice follows each leave type's notice rule. Sick leave extends your last day; casual leave is allowed.
        </Text>
      </Card>
    </div>
  );
}

function ResignationForm({ data, live, initial, phone }: { data: MyResignation; live: LiveResignation; initial: ResignDraft; phone?: boolean }) {
  const [draft, setDraft] = useState(initial);
  const [tried, setTried] = useState(false);
  const [asking, setAsking] = useState(false);
  const n = data.notice;
  const wanted = draft.lwd ? dayKey(draft.lwd) : null;
  return (
    <MePageFrame phone={phone} active="My exit" title="Resign" description={RESIGN_TEXT}>
      {live.vrs && <VrsApply schemes={live.vrs.schemes} today={data.today} onApply={live.vrs.onApply} />}
      {n ? (
        <>
          <ResignationFields data={data} draft={draft} setDraft={setDraft} tried={tried} />
          <div className={phone ? 'yx-ppl__stack' : 'yx-ppl__row'}>
            <Button
              fullWidth={phone}
              onClick={() => {
                setDraft(NO_DRAFT);
                setTried(false);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              fullWidth={phone}
              onClick={() => {
                setTried(true);
                if (draft.reason && richTextLength(draft.text) >= 3 && richTextLength(draft.text) <= 1000) setAsking(true);
              }}
            >
              Send resignation
            </Button>
          </div>
        </>
      ) : (
        <EmptyState title="You have no open employment to resign from." />
      )}
      {asking && n && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setAsking(false)}
          title="Send your resignation?"
          consequence={`Your manager, then HR, are asked to accept it. Your last working day would be ${formatDate(isoDay(wanted && wanted > n.standardLwd ? wanted : n.standardLwd))}. You can withdraw it until it is accepted.`}
          confirmLabel="Send resignation"
          onConfirm={async () => {
            await live.onResign({ reasonCode: draft.reason!, reasonText: draft.text, requestedLwd: wanted });
            setAsking(false);
          }}
        />
      )}
    </MePageFrame>
  );
}

function WithdrawResignationDialog({ accepted, onClose, onWithdraw }: { accepted: boolean; onClose: () => void; onWithdraw: (reason: string) => Promise<unknown> }) {
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const short = reason.trim().length < 3;
  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Withdraw your resignation?"
      consequence={accepted ? 'It has been accepted, so your manager and HR must approve the withdrawal. You keep serving notice until they agree.' : 'It has not been accepted yet, so it is withdrawn now and your manager is told.'}
      confirmLabel={accepted ? 'Ask to withdraw' : 'Withdraw resignation'}
      cancelLabel="Keep resignation"
      onConfirm={async () => {
        setTried(true);
        if (short) return false;
        await onWithdraw(reason.trim());
        onClose();
      }}
    >
      <FormField label="Why" required error={tried && short ? 'Enter a reason of at least 3 characters.' : null}>
        <TextArea value={reason} onChange={setReason} rows={2} maxLength={500} />
      </FormField>
    </ConfirmDialog>
  );
}

/** Answer 3308 (6): the employee says they did not resign; the recorded resignation is withdrawn with the reason. */
export function DisputeResignationDialog({ via, onClose, onDispute }: { via: 'email' | 'paper'; onClose: () => void; onDispute: (reason: string) => Promise<unknown> }) {
  const [reason, setReason] = useState('');
  const early = useTooEarly(reason.trim().length < 3 ? [{ fieldId: 'rd-why', message: 'Say what is wrong, at least 3 characters.' }] : []);
  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Dispute this resignation?"
      consequence={`It is withdrawn now, and the HR person who recorded it from the ${via === 'email' ? 'email' : 'letter'} is told your reason.`}
      confirmLabel="Dispute resignation"
      cancelLabel="Keep it"
      onConfirm={async () => {
        if (early.stop()) return false;
        await onDispute(reason.trim());
        onClose();
      }}
    >
      <FormField id="rd-why" label="What is wrong" required error={early.errorOf('rd-why')}>
        <TextArea value={reason} onChange={setReason} rows={2} maxLength={500} />
      </FormField>
    </ConfirmDialog>
  );
}

function ResignationStatus({ k, today, live, phone }: { k: MyExit; today: string; live: LiveResignation; phone?: boolean }) {
  const [withdrawing, setWithdrawing] = useState(false);
  const [disputing, setDisputing] = useState(false);
  const s = RESIGN_STATUS[k.status];
  const canWithdraw = (k.status === 'submitted' || k.status === 'accepted') && !k.pendingChange && k.initiatedBy === 'employee';
  const day = (iso: string) => formatDate(isoDay(iso));
  const facts = [`Submitted ${day(k.submittedOn)}`, `notice ${k.noticeLabel}`, `last working day ${day(k.lastDay)}${k.status === 'submitted' ? ' (by notice)' : ''}`, ...(k.requestedLwd ? [`you asked to leave on ${day(k.requestedLwd)}`] : [])];
  return (
    <MePageFrame phone={phone} active="My exit" title="Your resignation" status={<Badge tone={s.tone}>{s.label}</Badge>} description={facts.join(' · ')} actions={canWithdraw ? <Button fullWidth={phone} onClick={() => setWithdrawing(true)}>Withdraw resignation</Button> : undefined}>
      {k.recorded && k.status === 'submitted' && (
        <InlineAlert
          tone="warning"
          title={`HR recorded this from your ${k.recorded.via === 'email' ? 'email' : 'letter'} of ${formatDate(isoDay(k.recorded.receivedOn))}`}
          actions={live.onDispute ? <Button size="sm" onClick={() => setDisputing(true)}>Dispute resignation</Button> : undefined}
        >
          If you did not resign, dispute it before it is accepted.
        </InlineAlert>
      )}
      {k.pendingChange?.kind === 'withdrawal' && (
        <InlineAlert tone="info" title="Withdrawal asked for">
          Your manager and HR decide on it.
        </InlineAlert>
      )}
      {k.lettersHeld && (
        <InlineAlert tone="warning" title="Your relieving letter is on hold">
          HR will contact you.
        </InlineAlert>
      )}
      {k.interview === 'sent' && (
        <InlineAlert
          tone="info"
          title="Your exit interview is ready"
          actions={
            <Button asChild size="sm" variant="primary">
              <a href={live.interviewHref}>Answer the exit interview</a>
            </Button>
          }
        >
          Answer it before your last day. Only HR reads your answers.
        </InlineAlert>
      )}
      <Card title="Approval">
        <ApprovalTimeline
          now={isoDay(today)}
          steps={[
            { id: 's', label: 'Submitted', status: 'done', approver: 'You', at: isoDay(k.submittedOn) },
            // The API gives the outcome, not each step: the manager and HR accept it as one route.
            { id: 'a', label: 'Your manager, then HR', status: k.status === 'submitted' ? 'current' : k.status === 'rejected' ? 'rejected' : k.status === 'withdrawn' ? 'skipped' : 'done' },
          ]}
        />
      </Card>
      {live.exitSteps && <ExitStepsCard steps={live.exitSteps} />}
      {withdrawing && <WithdrawResignationDialog accepted={k.status === 'accepted'} onClose={() => setWithdrawing(false)} onWithdraw={live.onWithdraw} />}
      {disputing && k.recorded && live.onDispute && <DisputeResignationDialog via={k.recorded.via} onClose={() => setDisputing(false)} onDispute={live.onDispute} />}
    </MePageFrame>
  );
}

function LiveResignationSheet({ live, initial, phone }: { live: LiveResignation; initial: ResignDraft; phone?: boolean }) {
  const d = live.data;
  if (live.state !== 'ready' || !d)
    return (
      <MePageFrame phone={phone} active="My exit" title="Resign" description={RESIGN_TEXT}>
        {live.state === 'error' ? (
          <ErrorState title="We couldn't load your resignation" description="Check your connection and try again." onRetry={live.onRetry} />
        ) : live.state === 'no-access' ? (
          <NoAccessState what="your resignation" grantedBy="HR" />
        ) : (
          <ListSkeleton label="Loading your resignation" />
        )}
      </MePageFrame>
    );
  return d.current ? <ResignationStatus k={d.current} today={d.today} live={live} phone={phone} /> : <ResignationForm data={d} live={live} initial={initial} phone={phone} />;
}

const plusDays = (date: Date, n: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);

/** The design's sample: 60 days' notice from today, with the API's shapes. */
function sampleResignation(today: Date, current: Partial<MyExit> | null, vrs: boolean): LiveResignation {
  const standardLwd = dayKey(plusDays(today, 60));
  const k: MyExit | null = current && {
    id: 'k1',
    employeeId: 'e1',
    exitType: 'resignation',
    typeLabel: 'Resignation',
    initiatedBy: 'employee',
    reasonCode: 'better_opportunity',
    reasonText: 'A lead role closer to home.',
    submittedOn: dayKey(today),
    requestedLwd: null,
    noticePeriod: '60d',
    noticeLabel: '60 days',
    standardLwd,
    approvedLwd: null,
    lastDay: standardLwd,
    noticeArrangement: null,
    status: 'submitted',
    pendingChange: null,
    lettersHeld: false,
    version: 1,
    interview: null,
    ...current,
  };
  const none = async () => {};
  return {
    state: 'ready',
    onRetry: () => {},
    data: { today: dayKey(today), notice: { period: '60d', label: '60 days', standardLwd, onProbation: false }, reasons: Object.keys(REASONS), current: k, last: null },
    onResign: none,
    onWithdraw: none,
    interviewHref: '#exit-interview',
    ...(vrs ? { vrs: { schemes: [{ id: 'v1', name: 'Voluntary retirement 2026', closesOn: dayKey(plusDays(today, 45)), minAge: 50, minServiceYears: 10, eligible: true, age: 57, serviceYears: 24, estimate: { benefit: '1296000', benefitBasis: '45 days × 24 years', gratuity: '1034000', leaveDays: '42', leaveEncashment: '84000' } }], onApply: none } } : {}),
  };
}

// PPL-18: the story shows the sample (`current`: the resignation as sent); the app passes `live`.
export function ResignationSheet({ today = TODAY, requested = null, current = null, vrs = false, live, phone }: { today?: Date; requested?: Date | null; current?: Partial<MyExit> | null; vrs?: boolean; live?: LiveResignation; /** T2-H: the phone layout (ResignationPhone). */ phone?: boolean }) {
  return <LiveResignationSheet live={live ?? sampleResignation(today, current, vrs)} initial={live ? NO_DRAFT : { reason: 'better_opportunity', text: '', lwd: requested }} phone={phone} />;
}

// PPL-18 · phone
export function ResignationPhone({ today, requested = null, live }: { today: Date; requested?: Date | null; /** T2-H: Me › Resign on a phone, the same form, status and calls. */ live?: LiveResignation }) {
  if (live) return <ResignationSheet live={live} phone />;
  return <SampleResignationPhone today={today} requested={requested} />;
}

function SampleResignationPhone({ today, requested }: { today: Date; requested: Date | null }) {
  const [draft, setDraft] = useState<ResignDraft>({ reason: 'better_opportunity', text: '', lwd: requested });
  return (
    <PhoneFrame tab="me" title="Resign">
      <ResignationFields data={sampleResignation(today, null, false).data!} draft={draft} setDraft={setDraft} />
      <Button variant="primary" fullWidth>
        Send resignation
      </Button>
    </PhoneFrame>
  );
}

/* ================================================================== PPL-19 exit cases */

export type ExitRow = (typeof EXIT_CASES)[number];
const EXIT_STAGES = ['Approval and notice', 'Clearance', 'Exit interview', 'F&F', 'Documents'];

/** F&F is due 2 working days after the last working day; once the case reaches Documents it is paid. */
function fnfState(r: ExitRow, today: Date, holidays: Date[] = HOLIDAYS): { text: string; late: boolean } | null {
  if (EXIT_STAGES.indexOf(r.stage) >= EXIT_STAGES.indexOf('Documents')) return null;
  const due = addWorkingDays(r.lwd, 2, holidays);
  const over = daysBetween(due, today);
  return over > 0 ? { text: `F&F overdue by ${over} ${over === 1 ? 'day' : 'days'}`, late: true } : { text: `F&F due ${formatDate(due)}`, late: false };
}

/** Last working day plus "in 18 days" / "15 days ago". */
function LwdCell({ date, today }: { date: Date; today: Date }) {
  const n = daysBetween(today, date);
  return (
    <span className="yx-ppl__row yx-ppl__row--tight">
      {formatDate(date)}
      <Badge tone="neutral">{n === 0 ? 'today' : n > 0 ? `in ${n} ${n === 1 ? 'day' : 'days'}` : `${-n} ${n === -1 ? 'day' : 'days'} ago`}</Badge>
    </span>
  );
}

function StageCell({ r, today, holidays }: { r: ExitRow; today: Date; holidays?: Date[] }) {
  const fnf = fnfState(r, today, holidays);
  return (
    <span className="yx-ppl__type">
      <Badge tone="info">{r.stage}</Badge>
      {fnf && <Text size="sm" tone={fnf.late ? 'danger' : 'secondary'}>{fnf.text}</Text>}
    </span>
  );
}

// PPL-19
/** The live app's exit cases (design audit step 3). */
export interface LiveExits {
  state: 'ready' | 'loading' | 'error' | 'no-access';
  onRetry: () => void;
  onOpen: (id: string) => void;
  onStart?: () => void;
  /** Answer 3308 (6): HR records a resignation received by email or on paper (when the company turned it on). */
  onRecord?: () => void;
  children?: ReactNode;
}

export function ExitCasesList({ rows, persona = 'hr', state: ownState = 'ready', today = TODAY, live }: { rows: ExitRow[]; persona?: Persona; state?: 'ready' | 'loading'; today?: Date; live?: LiveExits }) {
  const hr = persona === 'hr';
  // Answer 3308 (8): open cases by default; Left, Withdrawn and Not accepted on asking; by exit type and year of the last day.
  const [filters, setFilters] = useState<FilterValue[]>([{ key: 'status', type: 'multi', values: ['Open'] }]);
  const facts = (r: ExitRow): Record<string, string> => ({ status: r.status ?? 'Open', type: r.type, year: String(r.lwd.getFullYear()) });
  const of = (k: string) => [...new Set(rows.map((r) => facts(r)[k]!))].sort().map((v) => ({ value: v, label: v }));
  const fields: FilterFieldDef[] = [
    { key: 'status', label: 'Status', type: 'multi', options: ['Open', 'Left', 'Withdrawn', 'Not accepted'].map((v) => ({ value: v, label: v })) },
    { key: 'type', label: 'Exit type', type: 'multi', options: of('type') },
    { key: 'year', label: 'Year', type: 'multi', options: of('year').reverse() },
  ];
  // Live: the API already limits the list to the cases the viewer may see.
  const mine = hr || live ? rows : rows.filter((r) => r.manager === ME.name);
  const shown = mine.filter((r) => filters.every((f) => matchesFilter(facts(r)[f.key], f)));
  const state = live ? (live.state === 'error' ? 'ready' : live.state) : ownState;
  const narrow = useNarrow();
  const flag = (r: ExitRow) => (r.flags ? <Badge tone={r.flagTone ?? 'warning'}>{r.flags}</Badge> : null);
  const open = (r: ExitRow) => (
    <Button size="sm" onClick={() => live?.onOpen(r.id)} aria-label={`Open case for ${r.name}`}>
      Open case
    </Button>
  );
  const cols: TableColumn<ExitRow>[] = [
    { key: 'name', header: 'Leaver', type: 'person', value: (r) => r.name, person: (r) => ({ name: r.name, secondary: `${r.code} · ${r.type}` }), width: 210 },
    { key: 'lwd', header: 'Last working day', type: 'date', value: (r) => r.lwd, render: (r) => <LwdCell date={r.lwd} today={today} />, width: 160 },
    // shortcut: live F&F due counts working days without the company's holidays; pass them if a holiday falls in the 2 days.
    { key: 'stage', header: 'Stage', value: (r) => EXIT_STAGES.indexOf(r.stage), render: (r) => <StageCell r={r} today={today} holidays={live ? [] : undefined} />, width: 170 },
    ...(hr ? [{ key: 'manager', header: 'Manager', value: (r: ExitRow) => r.manager, width: 160, optional: true } as TableColumn<ExitRow>] : []),
    ...(hr ? [{ key: 'flags', header: 'Flags', value: (r: ExitRow) => r.flags, render: flag, width: 170 } as TableColumn<ExitRow>] : []),
  ];
  // Cases exist but the filters (even the default Open) hide them: say so, so withdrawn or rejected ones can be found.
  const filtered = mine.length > 0 || filters.some((f) => f.key !== 'status' || f.type !== 'multi' || f.values.join() !== 'Open');
  const empty = filtered ? <EmptyState title="No results for these filters" description="Try removing a filter, for example Status, to see withdrawn or not accepted exits." /> : <EmptyState title="No open exits" description="Resignations and other exits appear here once raised." />;
  const bar = <FilterBar fields={fields} value={filters} onChange={setFilters} />;
  return (
    <PeopleFrame active="Exit cases" persona={persona}>
      <PageHeader title="Exit cases" description="From approval and notice to clearance, exit interview, F&F and documents." actions={live ? (live.onStart || live.onRecord ? <>{live.onRecord && <Button onClick={live.onRecord}>Record resignation</Button>}{live.onStart && <Button variant="primary" onClick={live.onStart}>Start exit</Button>}</> : undefined) : hr ? <Button variant="primary">Start exit</Button> : undefined} />
      {live?.state === 'no-access' ? (
        <NoAccessState what="the exit cases" grantedBy="your HR admin" />
      ) : live?.state === 'error' ? (
        <ErrorState title="We couldn't load the exit cases" description="Check your connection and try again." onRetry={live.onRetry} />
      ) : narrow && state === 'ready' ? (
        <>
          {bar}
          {shown.length === 0 ? (
            empty
          ) : (
          <ul className="yx-ppl__cards" aria-label="Exit cases">
            {shown.map((r) => (
              <li key={r.id} className="yx-ppl__rcard">
                <span className="yx-ppl__rcard-name">{r.name}</span>
                <span className="yx-ppl__sub">
                  {r.type} · {r.code}
                </span>
                <LwdCell date={r.lwd} today={today} />
                <StageCell r={r} today={today} holidays={live ? [] : undefined} />
                {hr && flag(r)}
                {open(r)}
              </li>
            ))}
          </ul>
          )}
        </>
      ) : (
        <DataTable
          label="Exit cases"
          columns={cols}
          rows={shown}
          getRowId={(r) => r.id}
          state={state === 'loading' ? 'loading' : 'ready'}
          defaultSort={{ key: 'lwd', dir: 'asc' }}
          onRowClick={(r) => live?.onOpen(r.id)}
          rowButtons={open}
          // Live: F&F opens inside the case.
          rowActions={live ? undefined : () => <MenuItem>Open F&F</MenuItem>}
          {...(live && hr ? { onExport: exportCsv('exit-cases', shown, cols) } : {})}
          toolbar={bar}
          filtered={filtered}
          onClearFilters={() => setFilters([])}
          empty={empty}
          onExport={hr && !live ? () => {} : undefined}
        />
      )}
      {live?.children}
    </PeopleFrame>
  );
}

/** Facts per case; Neha's termination is not Meera's resignation (founder review 1 Oct 2026). */
const CASE_FACTS = {
  standard: {
    status: 'Serving notice',
    notice: '60 days, no shortfall',
    backfill: 'Requested · REQ-2026-0319',
    rehire: 'Yes',
    regretted: 'Yes (HR only)',
  },
  held: {
    status: 'Exited',
    notice: 'Paid in lieu (30 days)',
    backfill: 'Not requested',
    rehire: 'No',
    regretted: 'No (HR only)',
  },
};

/* ------------------------------------------------------------------ PPL-19 case workspace, live (design audit step 3) */

const LIVE_STATUS: Record<ExitWorkspace['status'], { label: string; tone: 'warning' | 'info' | 'success' | 'neutral' }> = {
  submitted: { label: 'Waiting for acceptance', tone: 'warning' },
  accepted: { label: 'Serving notice', tone: 'warning' },
  rejected: { label: 'Not accepted', tone: 'neutral' },
  withdrawn: { label: 'Withdrawn', tone: 'neutral' },
  cleared: { label: 'Cleared', tone: 'info' },
  exited: { label: 'Exited', tone: 'neutral' },
  closed: { label: 'Closed', tone: 'neutral' },
};
const LIVE_DEPT: Record<ClearanceItem['department'], string> = { manager_handover: 'Handover', it: 'IT', admin: 'Admin', finance: 'Finance', hr: 'HR', asset: 'Asset', custom: 'Other' };
const LIVE_STEP: Record<ExitStep['status'], string> = { pending: 'Pending', held: 'Held', done: 'Done', failed: 'Failed', manual: 'Done' };
const LIVE_WHEN: Record<ExitStep['timing'], string> = { at_lwd: 'On the last day', t0: 'After the last day', cleared: 'When cleared' };
const isoDay = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`);

function LiveExitCaseWorkspace({ live: p, persona }: { live: ExitCaseScreenProps; persona: Persona }) {
  const d = p.data;
  const [ask, setAsk] = useState<'notice' | 'hr' | 'withdraw' | null>(null);
  const [signing, setSigning] = useState<ClearanceItem | null>(null);
  const [reopening, setReopening] = useState<ClearanceItem | null>(null);
  const [manual, setManual] = useState<ExitStep | null>(null);
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const [retrying, setRetrying] = useState<string | null>(null);
  if (p.state !== 'ready' || !d)
    return (
      <PeopleFrame active="Exit cases" persona={persona}>
        {p.state === 'error' ? (
          <ErrorState title="We couldn't load this exit" description="Check your connection and try again." onRetry={p.onRetry} />
        ) : p.state === 'no-access' ? (
          <EmptyState title="Not found" description="This exit doesn't exist or you can't open it." action={<Button onClick={p.onBack}>All exit cases</Button>} />
        ) : (
          <ListSkeleton label="Loading the exit" />
        )}
      </PeopleFrame>
    );
  const today = isoDay(p.today);
  const first = d.name.split(' ')[0];
  const lwd = isoDay(d.lastDay);
  const steps = p.steps ?? [];
  const letters = steps.filter((s) => /letter/i.test(s.label));
  const deprov = steps.filter((s) => !/letter/i.test(s.label));
  const done = d.clearance.filter((c) => c.status !== 'open').length;
  const fnfDue = p.handoff?.current ? isoDay(p.handoff.current.wagesDueBy) : addWorkingDays(lwd, 2, []);
  const fnfLate = daysBetween(fnfDue, today) > 0 && !p.handoff?.settledOutside;
  const canSign = d.can.manage && ['accepted', 'cleared'].includes(d.status);
  // Answer 3308 (4): HR reopens a signed-off item (also after the last day, until the F&F is final; the API checks that).
  const canReopen = Boolean(p.onReopen) && d.can.manage && ['accepted', 'cleared', 'exited'].includes(d.status);
  // HR undoes an exit HR started, up to and on the last working day like an employee's resignation (the server also refuses once the F&F is finalised).
  const canWithdraw = Boolean(p.onWithdraw) && d.can.manage && d.initiatedBy === 'company' && ['submitted', 'accepted', 'cleared'].includes(d.status) && lwd >= today;
  // A withdrawn exit: the steps after approval did not finish and never will.
  const stopped = d.status === 'withdrawn' ? { status: 'stopped' as const, statusNote: 'exit withdrawn' } : {};
  const current = d.status === 'submitted' || d.status === 'withdrawn' ? 'approval' : d.status === 'accepted' && d.clearance.some((c) => c.status === 'open') ? 'clearance' : d.status === 'accepted' && d.interview === 'sent' ? 'interview' : d.status === 'exited' || d.status === 'closed' ? 'documents' : 'fnf';
  const stepRow = (s: ExitStep): ChecklistRow => ({
    id: s.handler,
    title: s.label,
    owner: LIVE_WHEN[s.timing],
    status: LIVE_STEP[s.status],
    note: s.status === 'manual' ? 'Done by hand' : (s.lastError ?? undefined),
    action:
      (s.status === 'failed' || s.status === 'pending') && (p.onRetryStep || p.onStepDone) ? (
        <>
          {p.onRetryStep && (
            <Button
              size="sm"
              icon={RefreshCw}
              loading={retrying === s.handler}
              onClick={async () => {
                setRetrying(s.handler);
                try {
                  await p.onRetryStep!(s);
                } finally {
                  setRetrying(null);
                }
              }}
            >
              Retry
            </Button>
          )}
          {p.onStepDone && (
            <Button
              size="sm"
              onClick={() => {
                setNote('');
                setTried(false);
                setManual(s);
              }}
            >
              Done by hand
            </Button>
          )}
        </>
      ) : undefined,
  });
  const flags = d.hr ? Object.entries(d.hr.openCaseFlags) : [];
  return (
    <PeopleFrame active="Exit cases" persona={persona}>
      <ObjectHeader
        name={`${d.name} · ${d.typeLabel.toLowerCase()}`}
        avatarName={d.name}
        person
        secondary={`${d.employeeCode ? `${d.employeeCode} · ` : ''}submitted ${formatDate(isoDay(d.submittedOn))} · last working day ${formatDate(lwd)}`}
        status={<Badge tone={LIVE_STATUS[d.status].tone}>{LIVE_STATUS[d.status].label}</Badge>}
        facts={[
          ...(d.initiatedBy === 'employee' ? [{ label: 'Notice', value: d.noticeLabel }] : []),
          ...(d.hr ? [{ label: 'Backfill', value: d.hr.backfillRequested ? 'Asked for' : 'Not asked for' }, { label: 'Rehire eligible', value: d.hr.rehireEligible === null ? 'Not decided' : d.hr.rehireEligible ? 'Yes' : 'No' }, { label: 'Regretted exit', value: d.hr.regretted === null ? 'Not decided' : d.hr.regretted ? 'Yes (HR only)' : 'No (HR only)' }] : []),
        ]}
        // Message: no messaging in the live app yet (left out).
        actions={
          <>
            {d.journeyId && (
              <Button asChild>
                <a href={p.checklistHref(d.journeyId)}>Offboarding checklist</a>
              </Button>
            )}
            {d.can.manage && d.status === 'accepted' && !d.pendingChange && <Button onClick={() => setAsk('notice')}>Change last day</Button>}
            {canWithdraw && <Button onClick={() => setAsk('withdraw')}>Withdraw exit</Button>}
          </>
        }
      />
      {d.lettersHeld && d.hr && (
        <InlineAlert tone="warning" title="Relieving and experience letters are held">
          {d.hr.holdReason ?? 'HR holds the letters.'} F&F wage lines still go out within 2 working days.
        </InlineAlert>
      )}
      {d.status === 'withdrawn' && (
        <InlineAlert tone="info" title="This exit was withdrawn">
          {d.withdrawalReason ?? `${first} stays with the company.`}
        </InlineAlert>
      )}
      {d.pendingChange && (
        <InlineAlert tone="info" title={d.pendingChange.kind === 'withdrawal' ? 'Withdrawal waiting for a decision' : 'A new last day is waiting for approval'}>
          {d.pendingChange.lwd ? `Asked for ${formatDate(isoDay(d.pendingChange.lwd))}.` : 'The manager and HR decide.'}
        </InlineAlert>
      )}
      <Stepper
        title="Exit case"
        defaultCurrent={current}
        finishLabel="Close exit case"
        finishBlocked="Payroll closes the case once the F&F is settled."
        anyOrder
        steps={[
          {
            id: 'approval',
            title: 'Approval and notice',
            ...(d.status !== 'submitted' ? { status: 'done' as const } : {}),
            summary: d.status === 'submitted' ? 'Waiting for the manager and HR' : `Accepted · last working day ${formatDate(lwd)}`,
            content: (
              <div className="yx-ppl__stack">
                <dl className="yx-ppl__dl">
                  <div className="yx-ppl__dl-row"><dt>Started</dt><dd>{formatDate(isoDay(d.submittedOn))}</dd></div>
                  {d.initiatedBy === 'employee' && <div className="yx-ppl__dl-row"><dt>Notice</dt><dd>{d.noticeLabel}</dd></div>}
                  <div className="yx-ppl__dl-row"><dt>Last working day</dt><dd>{formatDate(lwd)}</dd></div>
                  {d.reasonText && <div className="yx-ppl__dl-row"><dt>Reason</dt><dd><RichTextEditor readOnly value={d.reasonText} aria-label="Reason given" /></dd></div>}
                </dl>
                {d.noticeArrangement?.map((a, i) => (
                  <Text key={i} tone="secondary" size="sm" as="p">
                    {`${a.kind === 'early_release' ? 'Early release' : a.kind === 'buyout' ? `Buy-out (${a.buyoutDays} days, paid by the ${a.buyoutBy})` : 'New last day'}: ${formatDate(isoDay(a.from))} → ${formatDate(isoDay(a.to))}. ${a.reason}`}
                  </Text>
                ))}
              </div>
            ),
          },
          {
            id: 'clearance',
            title: 'Clearance',
            // Items still open: the step stays "Open · 4 of 6 signed off", never "Done" because it was visited.
            ...(d.clearance.length && done < d.clearance.length ? { status: 'open' as const, statusNote: `${done} of ${d.clearance.length} signed off` } : d.clearance.length ? { status: 'done' as const } : {}),
            ...stopped,
            summary: d.clearance.length ? `${done} of ${d.clearance.length} signed off` : 'Starts when the exit is accepted',
            content: d.clearance.length ? (
              <StatusChecklist
                label="Clearance"
                rows={d.clearance.map(
                  (c): ChecklistRow => ({
                    id: c.id,
                    title: `${LIVE_DEPT[c.department]}: ${c.title}`,
                    owner: c.owner,
                    status: c.status === 'cleared' ? 'Done' : c.status === 'waived' ? 'Skipped' : 'Pending',
                    note: c.recoveryAmount ? `Recovery ${formatINR(Number(c.recoveryAmount))} to F&F${c.recoveryReason ? ` · ${c.recoveryReason}` : ''}` : ([clearanceDue(c, d.lastDay, today)?.text, c.status === 'open' && c.reopenReason ? `Reopened: ${c.reopenReason}` : c.note].filter(Boolean).join(' · ') || undefined),
                    action: canSign && c.status === 'open' ? <Button size="sm" onClick={() => setSigning(c)}>Sign off</Button> : canReopen && c.status !== 'open' ? <Button size="sm" onClick={() => setReopening(c)}>Reopen</Button> : undefined,
                  }),
                )}
              />
            ) : (
              <Text as="p">Clearance starts when the exit is accepted.</Text>
            ),
          },
          {
            id: 'interview',
            title: 'Exit interview',
            // The interview runs beside clearance: answered is Done even while clearance is still open.
            ...(d.interview === 'submitted' ? { status: 'done' as const } : d.interview === 'sent' ? { status: 'open' as const, statusNote: 'not answered yet' } : {}),
            ...stopped,
            summary: d.interview === 'submitted' ? 'Done' : d.interview === 'sent' ? `Sent to ${first}, not done yet` : d.interview === 'skipped' ? 'Skipped' : 'Not sent',
            content: (
              <div className="yx-ppl__stack">
                <Text as="p">{d.interview === 'submitted' ? `${first} answered the exit interview.` : d.interview === 'sent' ? `${first} has the exit interview and has not answered yet.` : d.interview === 'skipped' ? 'The exit interview was skipped.' : `No exit interview for this ${d.typeLabel.toLowerCase()}.`}</Text>
                {d.can.interview && d.interview === 'submitted' && (
                  <div>
                    <Button asChild>
                      <a href={p.interviewHref}>Open interview</a>
                    </Button>
                  </div>
                )}
              </div>
            ),
          },
          {
            id: 'fnf',
            title: 'F&F',
            ...stopped,
            summary: d.status === 'withdrawn' ? 'No F&F' : p.handoff?.settledOutside ? `Settled outside on ${formatDate(isoDay(p.handoff.settledOutside.on))}` : `Due ${formatDate(fnfDue)}`,
            content: d.status === 'withdrawn' ? (
              <Text as="p">No F&amp;F: the exit was withdrawn, so {first} stays and is paid in the regular payroll.</Text>
            ) : (
              <div className="yx-ppl__stack">
                {p.handoff?.settledOutside ? null : fnfLate ? (
                  <InlineAlert tone="danger" title={`F&F was due ${formatDate(fnfDue)}`}>
                    Pay it now; the law allows 2 working days after the last working day.
                  </InlineAlert>
                ) : (
                  <Text as="p">Due {formatDate(fnfDue)}, 2 working days after the last working day.</Text>
                )}
                {p.handoff && <HandoffCard h={p.handoff} today={p.today} onSettled={p.onSettledOutside} />}
              </div>
            ),
          },
          {
            id: 'documents',
            title: 'Documents',
            summary: d.lettersHeld ? 'Letters held' : 'Relieving and experience letters',
            status: d.lettersHeld ? 'locked' : undefined,
            statusNote: d.lettersHeld ? 'Held by HR' : undefined,
            ...stopped,
            content: letters.length ? (
              <StatusChecklist label="Exit documents" rows={letters.map(stepRow)} />
            ) : (
              <Text as="p">{d.lettersHeld ? 'The relieving and experience letters are held by HR.' : 'The relieving and experience letters are made after the last working day.'}</Text>
            ),
          },
        ]}
      />
      <div className="yx-ppl__grid2">
        <Card title="Deprovisioning">
          {deprov.length ? <StatusChecklist label="Deprovisioning" rows={deprov.map(stepRow)} /> : <Text as="p" className="yx-ppl__muted">{p.steps ? 'The steps run on and after the last working day.' : 'HR sees the deprovisioning steps.'}</Text>}
        </Card>
        <Card title="Open cases and holds" actions={d.can.confidential && d.hr ? <Button size="sm" onClick={() => setAsk('hr')}>Edit</Button> : undefined}>
          {d.hr ? (
            flags.length || d.lettersHeld ? (
              <ul className="yx-ppl__successors">
                {flags.map(([k, v]) => (
                  <li key={k}>
                    <span>{k.toUpperCase() === 'POSH' ? 'POSH case' : `${k[0].toUpperCase()}${k.slice(1)}`}</span>
                    <Badge tone="warning">{v.replace(/_/g, ' ')}</Badge>
                  </li>
                ))}
                <li>
                  <span>Letters</span>
                  <Badge tone={d.lettersHeld ? 'warning' : 'success'}>{d.lettersHeld ? 'Held' : 'Not held'}</Badge>
                </li>
              </ul>
            ) : (
              <Text as="p">No open cases or plans. Nothing is held.</Text>
            )
          ) : (
            <Text as="p" className="yx-ppl__muted">HR handles case checks for exits.</Text>
          )}
        </Card>
      </div>
      {ask === 'notice' && <NoticeDialog d={d} today={p.today} onClose={() => setAsk(null)} onNotice={p.onNotice} />}
      {ask === 'withdraw' && p.onWithdraw && (
        <WithdrawExitDialog
          name={d.name}
          approvalPending={d.status === 'submitted'}
          onClose={() => setAsk(null)}
          onWithdraw={p.onWithdraw}
        />
      )}
      {ask === 'hr' && d.hr && <HrFactsDialog d={d} onClose={() => setAsk(null)} onSave={p.onHrFacts} />}
      {signing && <SignOffDialog item={signing} onClose={() => setSigning(null)} onSignOff={p.onSignOff} />}
      {reopening && p.onReopen && <ReopenItemDialog item={reopening} onClose={() => setReopening(null)} onReopen={(reason) => p.onReopen!(reopening, reason)} />}
      {manual && p.onStepDone && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setManual(null)}
          title={`${manual.label}: done by hand?`}
          consequence="Say what you did. It is kept on the record."
          confirmLabel="Mark done"
          onConfirm={async () => {
            setTried(true);
            if (note.trim().length < 3) return false;
            await p.onStepDone!(manual, note.trim());
            setManual(null);
          }}
        >
          <FormField id="xs-note" label="What you did" required error={tried && note.trim().length < 3 ? 'Enter what you did, at least 3 characters.' : null}>
            <TextArea value={note} onChange={setNote} rows={2} maxLength={500} />
          </FormField>
        </ConfirmDialog>
      )}
    </PeopleFrame>
  );
}

// PPL-19 · case workspace
export function ExitCaseWorkspace({ persona = 'hr', current = 'clearance', variant = 'standard', today, live }: { persona?: Persona; current?: string; variant?: 'standard' | 'held'; today: Date; live?: ExitCaseScreenProps }) {
  if (live) return <LiveExitCaseWorkspace live={live} persona={persona} />;
  const hr = persona === 'hr';
  const held = variant === 'held';
  const name = held ? 'Neha Ghosh' : MEERA.name;
  const first = name.split(' ')[0];
  const facts = CASE_FACTS[variant];
  const lwd = held ? new Date(2026, 8, 22) : MEERA.lwd;
  const fnfDue = addWorkingDays(lwd, 2, HOLIDAYS);
  const fnfLate = daysBetween(fnfDue, today) > 0;
  const depRows: ChecklistRow[] = DEPROVISIONING.filter((d) => !(held && d.module === 'Headcount plan')).map((d, i) => ({
    id: String(i),
    title: `${d.module}: ${d.action}`,
    owner: d.timing,
    status: d.status,
    note: d.note,
    action: d.status === 'Failed' ? <Button size="sm" icon={RefreshCw}>Retry</Button> : undefined,
  }));
  const clearanceRows: ChecklistRow[] = CLEARANCE.map((c) => ({ id: c.id, title: `${c.dept}: ${c.item}`, owner: c.owner, status: c.status, note: c.recovery ? `Recovery ${formatINR(c.recovery)} to F&F` : undefined }));
  const letters: ChecklistRow[] = [
    { id: 'l1', title: 'Relieving letter', status: held ? 'Held' : 'Pending', note: held ? 'Held until the open case closes' : 'Issued after F&F approval' },
    { id: 'l2', title: 'Experience letter', status: held ? 'Held' : 'Pending', note: held ? 'Held until the open case closes' : 'Issued after F&F approval' },
    { id: 'l3', title: 'Form 16 (part year)', status: 'Pending', note: 'Issued by 15 Jun 2027' },
  ];
  const blocked = held ? 'Letters are held for an open case' : 'Clearance and F&F are still open';
  return (
    <PeopleFrame active="Exit cases" persona={persona}>
      <ObjectHeader
        name={`${name} · ${held ? 'termination' : 'resignation'}`}
        avatarName={name}
        person
        secondary={held ? `Sales Associate · last working day ${formatDate(lwd)}` : `${MEERA.role} · submitted ${formatDate(MEERA.submitted)} · last working day ${formatDate(MEERA.lwd)}`}
        status={<Badge tone={held ? 'neutral' : 'warning'}>{facts.status}</Badge>}
        facts={[
          { label: 'Notice', value: facts.notice },
          { label: 'Backfill', value: facts.backfill },
          ...(hr ? [{ label: 'Rehire eligible', value: facts.rehire }, { label: 'Regretted exit', value: facts.regretted }] : []),
        ]}
        actions={hr ? <Button icon={Mail}>Message {first}</Button> : <Button>Sign off handover</Button>}
      />
      {held && hr && (
        <InlineAlert tone="warning" title="Open case: relieving and experience letters are held">
          Neha is the respondent in an open case. Company policy holds letters until it closes; F&F wage lines still go out within 2 working days. The case continues after exit.
        </InlineAlert>
      )}
      <Stepper
        title="Exit case"
        defaultCurrent={current}
        finishLabel="Close exit case"
        finishBlocked={blocked}
        anyOrder
        steps={[
          {
            id: 'approval',
            title: 'Approval and notice',
            status: 'done',
            summary: 'Accepted by Divya Raghunathan and HR on 22 Aug 2026',
            content: <ApprovalTimeline now={today} steps={[{ id: 'a', label: 'Manager', status: 'done', approver: 'Divya Raghunathan', at: new Date(2026, 7, 21) }, { id: 'b', label: 'HR', status: 'done', approver: 'Lakshmi Venkatesan', at: new Date(2026, 7, 22) }]} />,
          },
          { id: 'clearance', title: 'Clearance', status: 'open', statusNote: '1 of 6 signed off', summary: '1 of 6 signed off', content: <StatusChecklist label="Clearance" rows={clearanceRows} /> },
          {
            id: 'interview',
            title: 'Exit interview',
            summary: held ? 'Not held for a termination' : 'Scheduled 15 Oct 2026',
            content: held ? (
              <Text as="p">No exit interview for a termination.</Text>
            ) : (
              <div className="yx-ppl__stack">
                <Text as="p">Survey sent to Meera on 25 Sep 2026. Interview with Lakshmi Venkatesan on 15 Oct, 3:00 pm.</Text>
                <div>
                  <Button>Open interview</Button>
                </div>
              </div>
            ),
          },
          {
            id: 'fnf',
            title: 'F&F',
            summary: `Due ${formatDate(fnfDue)}`,
            content: (
              <div className="yx-ppl__stack">
                {fnfLate ? (
                  <InlineAlert tone="danger" title={`F&F was due ${formatDate(fnfDue)}`}>Pay it now; the law allows 2 working days after the last working day.</InlineAlert>
                ) : (
                  <Text as="p">Due {formatDate(fnfDue)}, 2 working days after the last working day.</Text>
                )}
                <div>
                  <Button>Open F&F</Button>
                </div>
              </div>
            ),
          },
          {
            id: 'documents',
            title: 'Documents',
            summary: held ? 'Letters held for open case' : 'Relieving and experience letters',
            status: held ? 'locked' : undefined,
            statusNote: held ? 'Held for open case' : undefined,
            content: <StatusChecklist label="Exit documents" rows={letters} />,
          },
        ]}
      />
      <div className="yx-ppl__grid2">
        <Card title="Deprovisioning">
          <StatusChecklist label="Deprovisioning" rows={depRows} />
        </Card>
        <Card title="Open cases and holds">
          {hr ? (
            held ? (
              <ul className="yx-ppl__successors">
                <li><span>Case as respondent (restricted)</span><Badge tone="warning">Open</Badge></li>
                <li><span>Performance improvement plan</span><Badge tone="neutral">None</Badge></li>
                <li><span>Letters</span><Badge tone="warning">Held</Badge></li>
                <li><span>F&F</span><Badge tone="success">Not held</Badge></li>
              </ul>
            ) : (
              <Text as="p">No open cases or plans. Nothing is held.</Text>
            )
          ) : (
            <Text as="p" className="yx-ppl__muted">HR handles case checks for exits.</Text>
          )}
        </Card>
      </div>
    </PeopleFrame>
  );
}

/* ================================================================== PPL-20 clearance */

type Clear = (typeof CLEARANCE)[number];

/** The live app's clearance (design audit step 3): sign-offs for leavers that I or my team own; HR (lifecycle.exit.manage)
 * also sees every department leaver by leaver (`hrRows`). */
export interface LiveClearance {
  state: 'ready' | 'loading' | 'error' | 'no-access';
  onRetry: () => void;
  rows: MyClearanceItem[];
  /** PPL-20 HR view: every department's items of the leavers in HR's scope; absent for owners. */
  hrRows?: MyClearanceItem[];
  onSignOff: ExitCaseScreenProps['onSignOff'];
  onOpenExit?: (exitCaseId: string) => void;
  /** PPL-20: mark an open item blocked with the reason (owner or HR). */
  onBlock?: (item: MyClearanceItem, reason: string) => Promise<void>;
  /** Answer 3308 (4): today, for the due and overdue days. */
  today?: string;
}

/** Answer 3308 (4): an open item's due day (the last working day plus its days) and whether it is past. */
export function clearanceDue(item: { status: string; dueDays?: number | null }, lastDay: string, today: Date): { text: string; late: boolean } | null {
  if (item.status !== 'open' || item.dueDays == null) return null;
  const due = new Date(isoDay(lastDay).getTime() + item.dueDays * 86_400_000);
  return due < today ? { text: `Overdue since ${formatDate(due)}`, late: true } : { text: `Due ${formatDate(due)}`, late: false };
}
const CLEAR_STATUS = (r: MyClearanceItem, today: Date) => (r.status === 'cleared' ? 'Done' : r.status === 'waived' ? 'Waived' : r.blockedReason ? 'Blocked' : clearanceDue(r, r.lastDay, today)?.late ? 'Overdue' : 'Pending');

/** Answer 3308 (4): HR reopens a signed-off item; the reason is kept and audited, and the sign-off and its recovery go. */
export function ReopenItemDialog({ item, onReopen, onClose }: { item: { title: string; recoveryAmount?: string | null }; onReopen: (reason: string) => Promise<unknown>; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const early = useTooEarly(reason.trim().length < 3 ? [{ fieldId: 'cl-reopen', message: 'Say why it is reopened, at least 3 characters.' }] : []);
  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Reopen ${item.title.toLowerCase()}?`}
      consequence={`The sign-off${item.recoveryAmount ? ` and its recovery of ${formatINR(Number(item.recoveryAmount))}` : ''} go, and the item holds the F&F again until it is signed off. The reason is kept in the audit log.`}
      confirmLabel="Reopen item"
      onConfirm={async () => {
        if (early.stop()) return false;
        await onReopen(reason.trim());
      }}
    >
      <FormField id="cl-reopen" label="Why it is reopened" required error={early.errorOf('cl-reopen')}>
        <TextArea value={reason} onChange={setReason} rows={2} maxLength={300} />
      </FormField>
    </ConfirmDialog>
  );
}

/** PPL-20: the owner says why an item can't be signed off yet; it stays open and holds F&F. */
export function BlockItemDialog({ item, onBlock, onClose }: { item: { title: string; person?: string }; onBlock: (reason: string) => Promise<void>; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const early = useTooEarly(reason.trim().length < 3 ? [{ fieldId: 'cl-block', message: 'Say what is blocking it, at least 3 characters.' }] : []);
  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Mark ${item.title.toLowerCase()} blocked?`}
      consequence={`It stays open${item.person ? ` for ${item.person}` : ''} and holds the F&F. HR sees the reason. Sign it off when it is settled.`}
      confirmLabel="Mark blocked"
      onConfirm={async () => {
        if (early.stop()) return false;
        await onBlock(reason.trim());
      }}
    >
      <FormField id="cl-block" label="What is blocking it" required error={early.errorOf('cl-block')}>
        <TextArea value={reason} onChange={setReason} rows={2} maxLength={300} />
      </FormField>
    </ConfirmDialog>
  );
}

// PPL-20
export function ClearanceSignoffs({ owner, live }: { owner?: string; live?: LiveClearance }) {
  const [signing, setSigning] = useState<MyClearanceItem | null>(null);
  const [blocking, setBlocking] = useState<MyClearanceItem | null>(null);
  const [all, setAll] = useState(false);
  const [view, setView] = useState<'leaver' | 'mine'>(live?.hrRows ? 'leaver' : 'mine');
  const [leaverPick, setLeaverPick] = useState<string | null>(null);
  type Row = Clear & { person?: string; lastDay?: Date };
  const hrView = Boolean(live?.hrRows) && view === 'leaver';
  // HR: one leaver at a time (the one picked, else the first with open items).
  const leavers = [...new Map((live?.hrRows ?? []).map((r) => [r.exitCaseId, r])).values()];
  const leaver = leavers.find((r) => r.exitCaseId === leaverPick) ?? leavers[0] ?? null;
  const hrItems = (live?.hrRows ?? []).filter((r) => r.exitCaseId === leaver?.exitCaseId);
  const source = hrView ? hrItems : (live?.rows ?? []).filter((r) => all || r.status === 'open');
  const now = live?.today ? isoDay(live.today) : TODAY;
  const liveRows: Row[] = source.map((r) => ({ id: r.id, dept: LIVE_DEPT[r.department], owner: r.owner, item: [r.title, r.blockedReason ? `blocked: ${r.blockedReason}` : clearanceDue(r, r.lastDay, now)?.text, r.status === 'open' && r.reopenReason ? `reopened: ${r.reopenReason}` : null].filter(Boolean).join(' · '), status: CLEAR_STATUS(r, now), recovery: r.recoveryAmount ? Number(r.recoveryAmount) : 0, person: r.person, lastDay: isoDay(r.lastDay) }));
  const rows: Row[] = live ? liveRows : owner ? CLEARANCE.filter((c) => c.owner === owner) : CLEARANCE;
  // The design's HR table (department, items, owner) for the sample and the live HR view; owners see the leaver column.
  const leaverCol = live && !hrView;
  const cols: TableColumn<Row>[] = [
    ...(leaverCol ? [{ key: 'person', header: 'Leaver', type: 'person', value: (r: Row) => r.person ?? '', person: (r: Row) => ({ name: r.person ?? '', secondary: r.lastDay ? `Last day ${formatDate(r.lastDay)}` : undefined }), width: 210 } as TableColumn<Row>] : []),
    { key: 'dept', header: 'Department', value: (r) => r.dept, width: leaverCol ? 130 : 190 },
    { key: 'item', header: 'Items', value: (r) => r.item, ...(leaverCol ? { render: (r: Row) => <span className="yx-ppl__type"><span>{r.item}</span><span className="yx-ppl__sub">{r.owner}</span></span> } : {}), width: 320 },
    // Owners: the owner is you or your team, shown under the item instead of its own column.
    ...(leaverCol ? [] : [{ key: 'owner', header: 'Owner', type: 'person', value: (r: Row) => r.owner, person: (r: Row) => ({ name: r.owner }), width: 200 } as TableColumn<Row>]),
    { key: 'recovery', header: 'Recovery', type: 'money', value: (r) => r.recovery, total: 'sum', width: 130 },
    { key: 'status', header: 'Status', type: 'status', value: (r) => r.status, statusTone: (v) => (v === 'Done' ? 'success' : v === 'Blocked' || v === 'Overdue' ? 'danger' : v === 'Waived' ? 'neutral' : 'warning'), width: 120 },
  ];
  const open = CLEARANCE.filter((c) => c.status !== 'Done').length;
  const liveOpen = (live?.rows ?? []).filter((r) => r.status === 'open').length;
  const hrOpen = hrItems.filter((r) => r.status === 'open').length;
  const hrBlocked = hrItems.filter((r) => r.status === 'open' && r.blockedReason);
  const pool = hrView ? hrItems : (live?.rows ?? []);
  return (
    <PeopleFrame active="Clearance" persona={owner || (live && !live.hrRows) ? 'mgr' : 'hr'}>
      {/* Fits 1278 x 635 (no page scroll): the header, filters and notice stay put; the sign-offs scroll inside. */}
      <FillPage>
      <PageHeader
        title={hrView ? (leaver ? `Clearance · ${leaver.person}` : 'Clearance') : live ? 'Clearance: your sign-offs' : owner ? 'Clearance: your sign-offs' : 'Clearance · Meera Iyer'}
        description={
          hrView
            ? leaver
              ? `Last working day ${formatDate(isoDay(leaver.lastDay))}. Open items block F&F finalisation, not the exit itself.`
              : 'Every department signs off before F&F. Leavers with open sign-offs show up here.'
            : live
              ? `${liveOpen} ${liveOpen === 1 ? 'sign-off is' : 'sign-offs are'} open for people leaving that you or your team look after. Open items block F&F finalisation, not the exit itself.`
              : `Last working day ${formatDate(MEERA.lwd)}. Open items block F&F finalisation, not the exit itself.`
        }
        actions={hrView && leaver && live?.onOpenExit ? <Button onClick={() => live.onOpenExit!(leaver.exitCaseId)}>Open exit case</Button> : undefined}
      />
      {!owner && !live && <InlineAlert tone="warning">{open} of {CLEARANCE.length} sign-offs open. Finance is blocked on an unclaimed advance of {formatINR(5000)}.</InlineAlert>}
      {live && (
        <div className="yx-ppl__filterbar">
          {live.hrRows && <Segment label="View" value={view} onChange={setView} options={[{ value: 'leaver', label: `By leaver (${leavers.length})` }, { value: 'mine', label: 'Your sign-offs' }]} />}
          {hrView && leavers.length > 1 && (
            <span className="yx-ppl__head-select">
              <Select aria-label="Leaver" size="sm" value={leaver?.exitCaseId ?? null} onChange={setLeaverPick} options={leavers.map((r) => ({ value: r.exitCaseId, label: `${r.person} · last day ${formatDate(isoDay(r.lastDay))}` }))} />
            </span>
          )}
          {!hrView && <Segment label="Show" value={all ? 'all' : 'open'} onChange={(v) => setAll(v === 'all')} options={[{ value: 'open', label: 'To do' }, { value: 'all', label: 'All' }]} />}
        </div>
      )}
      {hrView && leaver && hrOpen > 0 && <InlineAlert tone="warning">{`${hrOpen} of ${hrItems.length} sign-offs open.${hrBlocked.map((r) => ` ${LIVE_DEPT[r.department]} is blocked: ${r.blockedReason}`).join('')}`}</InlineAlert>}
      <FillBody label="Sign-offs">
      {live?.state === 'error' ? (
        <ErrorState title="We couldn't load the sign-offs" description="Check your connection and try again." onRetry={live.onRetry} />
      ) : (
        <DataTable
          label="Clearance sign-offs"
          columns={cols}
          rows={rows}
          getRowId={(r) => r.id}
          state={live?.state === 'loading' ? 'loading' : 'ready'}
          rowButtons={(r) => (r.status !== 'Pending' && r.status !== 'Blocked' && r.status !== 'Overdue' ? null : <Button size="sm" onClick={live ? () => setSigning(pool.find((x) => x.id === r.id) ?? null) : undefined}>Sign off</Button>)}
          // Live: a recovery and a note are part of the sign-off.
          rowActions={
            live
              ? live.onBlock
                ? (r) => {
                    const x = pool.find((y) => y.id === r.id);
                    return x && x.status === 'open' ? <MenuItem onSelect={() => setBlocking(x)}>{x.blockedReason ? 'Change why it is blocked' : 'Mark blocked'}</MenuItem> : null;
                  }
                : undefined
              : () => (
                  <>
                    <MenuItem>Add recovery</MenuItem>
                    <MenuItem>Add note</MenuItem>
                  </>
                )
          }
          empty={hrView ? <EmptyState title="No open clearance" description="Leavers in your scope with sign-offs still open show up here." /> : <EmptyState title="Nothing to sign off" description="Clearance items for leavers you own show up here." />}
        />
      )}
      </FillBody>
      </FillPage>
      {live && signing && <SignOffDialog item={signing} onClose={() => setSigning(null)} onSignOff={live.onSignOff} />}
      {live?.onBlock && blocking && <BlockItemDialog item={blocking} onBlock={(reason) => live.onBlock!(blocking, reason)} onClose={() => setBlocking(null)} />}
    </PeopleFrame>
  );
}

// PPL-20 · phone
/** T2-H: my open sign-offs on a phone (the Clearance page's own call), each signed off in the same dialog. */
function LiveClearancePhone({ live }: { live: LiveClearance }) {
  const [signing, setSigning] = useState<MyClearanceItem | null>(null);
  const open = live.rows.filter((r) => r.status === 'open');
  return (
    <PhoneFrame tab="requests" title="Clearance">
      {live.state === 'loading' ? (
        <ListSkeleton label="Loading your sign-offs" />
      ) : live.state === 'error' ? (
        <ErrorState title="We couldn't load your sign-offs." description="Try again in a moment." onRetry={live.onRetry} />
      ) : live.state === 'no-access' ? (
        <NoAccessState what="clearance sign-offs" grantedBy="HR" />
      ) : open.length ? (
        <ul className="yx-ppl__checklist" aria-label="Your sign-offs">
          {open.map((c) => (
            <li key={c.id} className="yx-ppl__check-row">
              <div className="yx-ppl__check-main">
                <span className="yx-ppl__check-title">{`${c.person} · ${LIVE_DEPT[c.department]}`}</span>
                <Text size="sm" tone="secondary">{`${c.blockedReason ? `${c.title} · blocked: ${c.blockedReason}` : c.title} · leaves ${formatDate(isoDay(c.lastDay))}`}</Text>
              </div>
              <div className="yx-ppl__check-action">
                <Button size="sm" fullWidth onClick={() => setSigning(c)}>
                  Sign off
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState compact title="No sign-offs waiting for you." description="Items for people leaving that you or your team look after show here." />
      )}
      {signing && <SignOffDialog item={signing} onClose={() => setSigning(null)} onSignOff={live.onSignOff} />}
    </PhoneFrame>
  );
}

export function ClearancePhone({ live }: { live?: LiveClearance } = {}) {
  if (live) return <LiveClearancePhone live={live} />;
  return (
    <PhoneFrame tab="requests" title="Clearance">
      <Text as="p">Meera Iyer · leaves {formatDate(MEERA.lwd)}</Text>
      <ul className="yx-ppl__checklist" aria-label="Your sign-offs">
        {CLEARANCE.filter((c) => c.owner === 'Rohit Bhat' || c.owner === 'Fatima Shaikh').map((c) => (
          <li key={c.id} className="yx-ppl__check-row">
            <div className="yx-ppl__check-main">
              <span className="yx-ppl__check-title">{c.dept}</span>
              <Text size="sm" tone="secondary">{c.item}</Text>
            </div>
            <div className="yx-ppl__check-action">
              <Button size="sm" fullWidth>
                Sign off
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </PhoneFrame>
  );
}

/* ================================================================== PPL-21 exit interview */

/** The leaver answers their interview (Me), or HR reads one leaver's answers and keeps notes (People › Exit cases). */
export type LiveExitInterview =
  | { kind: 'mine'; state: LoadState; onRetry: () => void; data: InterviewForm | null; onSubmit: (answers: Record<string, unknown>) => Promise<unknown> }
  | { kind: 'hr'; state: LoadState; onRetry: () => void; name: string; data: InterviewAnswers | null; onNotes: (notes: string) => Promise<unknown>; onBack: () => void };

/** The API's starter form (setting exit.interview.form), as the design's sample. */
const INTERVIEW_FORM: FormDef = {
  sections: [
    {
      id: 'why',
      fields: [
        { key: 'main_reason', type: 'choice', label: 'The main reason you are leaving', required: true, options: [{ value: 'better_opportunity', label: 'A better opportunity' }, { value: 'compensation', label: 'Pay and benefits' }, { value: 'manager', label: 'My manager' }, { value: 'work_environment', label: 'The work or the team' }, { value: 'growth', label: 'Growth and learning' }, { value: 'personal', label: 'Personal or family reasons' }, { value: 'other', label: 'Something else' }] },
        { key: 'would_return', type: 'choice', label: 'Would you work here again?', required: true, options: [{ value: 'yes', label: 'Yes' }, { value: 'maybe', label: 'Maybe' }, { value: 'no', label: 'No' }] },
        { key: 'rating', type: 'number', label: 'How was working here, from 1 (poor) to 5 (great)?', required: true, min: 1, max: 5 },
        { key: 'keep', type: 'textarea', label: 'What should we keep doing?', max: 2000 },
        { key: 'change', type: 'textarea', label: 'What should we change?', max: 2000 },
      ],
    },
  ],
  rules: [],
};
const MEERA_ANSWERS = { main_reason: 'growth', would_return: 'yes', rating: 4, keep: 'The lab team and the day-30 check-ins.', change: "I wanted a lead role and it wasn't open this year." };
const blank = (v: unknown) => v === undefined || v === null || v === '';

function MyExitInterview({ live, initial, phone }: { live: Extract<LiveExitInterview, { kind: 'mine' }>; initial: Record<string, unknown>; phone?: boolean }) {
  const [answers, setAnswers] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const d = live.data;
  const send = async () => {
    const missing = d!.form.sections.flatMap((s) => s.fields).filter((f) => f.required && blank(answers[f.key]));
    setErrors(Object.fromEntries(missing.map((f) => [f.key, 'Answer this question.'])));
    if (missing.length) return;
    setBusy(true);
    setFailed(null);
    try {
      await live.onSubmit(answers);
    } catch (e) {
      const x = e as { message?: string; body?: { fieldErrors?: Record<string, string> } };
      setErrors(x.body?.fieldErrors ?? {});
      setFailed(x.message ?? 'Try again in a moment.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <MePageFrame phone={phone} active="My exit" title="Exit interview" description={d?.intro || 'About 5 minutes. Only HR reads your answers; your manager only learns that you answered.'}>
      {live.state !== 'ready' || !d ? (
        live.state === 'error' ? (
          <ErrorState title="We couldn't load your exit interview" description="Check your connection and try again." onRetry={live.onRetry} />
        ) : live.state === 'no-access' ? (
          <NoAccessState what="your exit interview" grantedBy="HR" />
        ) : (
          <ListSkeleton label="Loading your exit interview" />
        )
      ) : d.status !== 'sent' ? (
        <EmptyState title={d.status === 'submitted' ? d.thanks || 'Your answers are in. Thank you.' : 'You have no exit interview to answer.'} />
      ) : (
        <>
          {failed && (
            <InlineAlert tone="danger" title="Not sent">
              {failed}
            </InlineAlert>
          )}
          <TaskForm form={d.form} answers={answers} onChange={setAnswers} errors={errors} />
          <div className="yx-ppl__row">
            <Button variant="primary" fullWidth={phone} loading={busy} onClick={() => void send()}>
              Send answers
            </Button>
          </div>
        </>
      )}
    </MePageFrame>
  );
}

function ExitInterviewAnswers({ live }: { live: Extract<LiveExitInterview, { kind: 'hr' }> }) {
  const d = live.data;
  const [notes, setNotes] = useState(d?.hrNotes ?? '');
  const [busy, setBusy] = useState(false);
  const fields = d?.form.sections.flatMap((s) => s.fields) ?? [];
  const shown = (key: string, v: unknown) => fields.find((f) => f.key === key)?.options?.find((o) => o.value === v)?.label ?? (blank(v) ? '' : String(v));
  return (
    <PeopleFrame active="Exit cases">
      <ObjectHeader
        name={`Exit interview · ${live.name}`}
        avatarName={live.name}
        person
        secondary={d?.submittedAt ? `Answered ${formatDate(new Date(d.submittedAt))} · confidential` : 'Confidential'}
        status={<Badge tone="warning">Confidential: HR only</Badge>}
        actions={<Button onClick={live.onBack}>Back to the exit</Button>}
      />
      {live.state !== 'ready' || !d ? (
        live.state === 'error' ? (
          <ErrorState title="We couldn't load the exit interview" description="Check your connection and try again." onRetry={live.onRetry} />
        ) : live.state === 'no-access' ? (
          <NoAccessState what="exit interview answers" grantedBy="your HR admin" note="Only people with the confidential exit key read them." />
        ) : (
          <ListSkeleton label="Loading the exit interview" />
        )
      ) : (
        <div className="yx-ppl__grid2">
          <Card title="Answers">
            {d.answers ? (
              <dl className="yx-ppl__rail-facts">
                {fields.map((f) => (
                  <div key={f.key}>
                    <dt>{f.label}</dt>
                    <dd>{shown(f.key, d.answers![f.key]) || 'Not answered'}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <Text as="p">{`${live.name.split(' ')[0]} has not answered yet.`}</Text>
            )}
          </Card>
          <Card title="Interviewer notes">
            <FormField label="Notes" helper="Visible to HR roles only. Feeds attrition analytics as aggregates.">
              <RichTextEditor value={notes} onChange={setNotes} mergeFields={[]} />
            </FormField>
            <div>
              <Button
                variant="primary"
                loading={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await live.onNotes(notes);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Save notes
              </Button>
            </div>
          </Card>
        </div>
      )}
    </PeopleFrame>
  );
}

// PPL-21: the story shows the sample (the API's starter form, Meera's answers); the app passes `live`.
export function ExitInterview({ persona = 'emp', live, phone }: { persona?: Persona; live?: LiveExitInterview; /** T2-H: the leaver's form in the phone layout (ExitInterviewPhone). */ phone?: boolean }) {
  const none = async () => {};
  const shown: LiveExitInterview =
    live ??
    (persona === 'hr'
      ? { kind: 'hr', state: 'ready', onRetry: () => {}, name: MEERA.name, data: { form: INTERVIEW_FORM, status: 'submitted', submittedAt: '2026-09-26T10:00:00Z', answers: MEERA_ANSWERS, hrNotes: 'Wants a lead role; open to returning in 2027 if the Chennai quality manager role is approved. Rehire eligible.' }, onNotes: none, onBack: () => {} }
      : { kind: 'mine', state: 'ready', onRetry: () => {}, data: { form: INTERVIEW_FORM, status: 'sent', lastDay: '2026-10-19' }, onSubmit: none });
  return shown.kind === 'hr' ? <ExitInterviewAnswers key={shown.data ? 'loaded' : 'loading'} live={shown} /> : <MyExitInterview live={shown} initial={live ? {} : MEERA_ANSWERS} phone={phone} />;
}

// PPL-21 · phone
export function ExitInterviewPhone({ live }: { /** T2-H: the leaver's own interview on a phone, the same form and call. */ live?: LiveExitInterview } = {}) {
  if (live) return <ExitInterview live={live} phone />;
  return <SampleExitInterviewPhone />;
}

function SampleExitInterviewPhone() {
  const [answers, setAnswers] = useState<Record<string, unknown>>(MEERA_ANSWERS);
  return (
    <PhoneFrame tab="me" title="Exit interview" hideTabs>
      <TaskForm form={INTERVIEW_FORM} answers={answers} onChange={setAnswers} errors={{}} />
      <Button variant="primary" fullWidth>
        Send answers
      </Button>
    </PhoneFrame>
  );
}

/* ================================================================== PPL-22 F&F */

export type FnfVariant = 'standard' | 'overdue' | 'absconding' | 'held';

export function fnfLinesFor(variant: FnfVariant): FnfLine[] {
  // Part held for an open case: gratuity and reimbursements wait; wage lines never do.
  if (variant === 'held') return MEERA_FNF.map((l) => (l.id === 'f4' || l.id === 'f5' ? { ...l, held: true } : l));
  if (variant !== 'absconding') return MEERA_FNF;
  return [
    { id: 'a1', kind: 'earning', label: 'Salary for 1–19 Sep 2026 (to last day present)', amount: 16467, how: 'Monthly gross ₹26,000 × 19 of 30 days.', wage: true },
    { id: 'a2', kind: 'earning', label: 'Leave encashment: 3 days earned leave', amount: 1800, how: 'Basic ₹18,000 ÷ 30 × 3 days.', wage: true },
    { id: 'a3', kind: 'recovery', label: 'Notice shortfall (60 days)', amount: 36000, how: 'Basic ₹18,000 ÷ 30 × 60 days: no notice given (company policy).' },
    { id: 'a4', kind: 'recovery', label: 'Unreturned safety kit KF-PPE-1422', amount: 2400, how: 'Asset cost less depreciation, from clearance.', auto: true },
  ];
}

const EXIT: Record<string, string> = { resignation: 'Resignation', termination: 'Termination', retrenchment: 'Retrenchment', death: 'Death in service', retirement: 'Retirement', end_of_contract: 'End of contract', absconding: 'Absconding', probation_termination: 'Probation not confirmed', vrs: 'Voluntary retirement' };
const RUN_STATUS: Record<string, string> = { draft: 'Draft', reopened: 'Draft', calculating: 'Calculating', calculated: 'Calculated', submitted: 'Pending approval', in_review: 'Pending approval', approved: 'Approved', paid: 'Paid', void: 'Void' };
// Lines payroll can add on a settlement (FNF_COMPONENTS in the API); the company's other components are added in Pay inputs.
const ADDABLE = [
  { value: 'fnf_recovery', label: 'Settlement recovery' },
  { value: 'notice_pay', label: 'Notice pay' },
  { value: 'leave_encashment', label: 'Leave encashment' },
  { value: 'gratuity', label: 'Gratuity' },
  { value: 'deduction_refund', label: 'Refund of over-deducted contributions' },
];
const MONEY = /^\d{1,10}(\.\d{1,2})?$/;
const amountOf = (s: string | null) => (s === null ? 0 : Number(s));
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** The live app's F&F settlements (PPL-22): the designed calculator, one settlement at a time, with its real actions. */
export interface LiveFnf {
  state: 'ready' | 'loading' | 'error' | 'no-access';
  onRetry: () => void;
  settlements: FnfSettlementView[];
  nameOf: (employeeId: string) => string;
  /** payroll.fnf.manage edits lines; payroll.notice.waive waives a notice (5j-D2); payroll.run.prepare calculates and submits the run. */
  can: { manage: boolean; waiveNotice: boolean; prepare: boolean };
  onOpenRun: (runId: string) => void;
  onRecalculate: (s: FnfSettlementView) => Promise<unknown>;
  onSubmit: (s: FnfSettlementView) => Promise<unknown>;
  onHold: (s: FnfSettlementView, itemId: string, holdReason: string | null, reason: string) => Promise<unknown>;
  onAdd: (s: FnfSettlementView, line: { componentCode: string; amount: string; label: string }, reason: string) => Promise<unknown>;
  onWaiveNotice: (s: FnfSettlementView, reason: string) => Promise<unknown>;
  onSecondRun: (s: FnfSettlementView) => Promise<{ runId: string }>;
}

/** Settlement lines and the run's payslip lines as the designed explained lines. */
function liveLines(s: FnfSettlementView, lwd: Date) {
  const items = s.items.map((i): FnfLine & { group: string } => ({
    id: i.id,
    group: i.kind === 'deduction' ? 'recovery' : i.kind,
    kind: i.kind === 'deduction' ? 'recovery' : 'earning',
    label: i.title,
    amount: amountOf(i.amount),
    how: i.how,
    auto: i.auto || undefined,
    wage: i.wage || undefined,
    held: !!i.held || undefined,
    heldTag: i.held ? (i.heldTag ? `Held: ${i.heldTag}` : 'Held') : undefined,
    heldReason: i.held ?? undefined,
    byPayroll: i.byPayroll || undefined,
  }));
  const slip = s.salary ?? [];
  const pay = slip.filter((l) => l.group === 'earning');
  // Salary to the last day is one line, explained component by component; until the run is calculated it has no amount.
  const salary: FnfLine = {
    id: 'salary',
    kind: 'earning',
    label: `Salary to the last working day (${formatDate(lwd)})`,
    amount: pay.reduce((t, l) => t + amountOf(l.amount), 0),
    how: s.salary ? pay.map((l) => `${l.name} ${formatINR(amountOf(l.amount))}: ${l.how}`).join(' ') : 'Worked out from attendance to the last day when the F&F run is calculated.',
    wage: true,
  };
  const slipLine = (k: FnfSlipLine['group'], kind: FnfLine['kind']) => slip.filter((l) => l.group === k).map((l, n): FnfLine => ({ id: `${k}-${n}`, kind, label: l.name, amount: amountOf(l.amount), how: l.how }));
  // As the design: only TDS is under Tax; PF, ESI, PT and LWF are statutory deductions of their own.
  const tax: FnfLine[] = s.salary ? slipLine('tds', 'tax') : [{ id: 'tds', kind: 'tax', label: 'TDS on final income', amount: 0, how: 'Worked out on the final income for the year when the F&F run is calculated.' }];
  return {
    earnings: [salary, ...items.filter((l) => l.group === 'earning')],
    recoveries: [...items.filter((l) => l.group === 'recovery'), ...slipLine('recovery', 'recovery')],
    tax,
    statutory: slipLine('statutory', 'tax'),
    employer: items.filter((l) => l.group === 'employer'),
  };
}

function LiveFnfCalculator({ today, live }: { today: Date; live: LiveFnf }) {
  const [pick, setPick] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ kind: 'hold'; itemId: string } | { kind: 'waive' } | { kind: 'add' } | null>(null);
  const [why, setWhy] = useState('');
  const [tried, setTried] = useState(false);
  const [line, setLine] = useState<{ componentCode: string | null; amount: string; label: string }>({ componentCode: null, amount: '', label: '' });
  const { busy, error, run } = useRun();
  const { say } = useSay();
  const s = live.settlements.find((x) => x.id === pick) ?? live.settlements[0];
  const frame = (body: ReactNode) => <PeopleFrame active="F&F">{body}</PeopleFrame>;
  if (live.state === 'no-access') return frame(<NoAccessState what="the full and final settlements" grantedBy="your payroll admin" />);
  if (live.state === 'error') return frame(<ErrorState title="We couldn't load the settlements" description="Check your connection and try again." onRetry={live.onRetry} />);
  if (live.state === 'loading') return frame(<ListSkeleton label="Loading settlements" />);
  if (!s)
    return frame(
      <>
        <PageHeader title="Full and final settlements" description="A settlement is made when an exit is accepted, with the deadline of two working days after the last day." />
        <EmptyState title="No settlements" description="A settlement appears here when an exit is accepted." />
      </>,
    );
  const who = live.nameOf(s.employeeId);
  const first = who.split(' ')[0];
  const lwd = isoDay(s.lwd);
  const t = s.totals;
  const lines = liveLines(s, lwd);
  const editable = s.status === 'open' && live.can.manage;
  // As the API: lines change while the run is not submitted for approval; the run is calculated from draft or calculated.
  const runOpen = !s.runStatus || ['draft', 'calculated', 'in_review', 'reopened'].includes(s.runStatus);
  const canCalc = ['draft', 'calculated', 'reopened'].includes(s.runStatus ?? '');
  const runText = (RUN_STATUS[s.runStatus ?? 'draft'] ?? 'Draft').toLowerCase();
  const notReady = s.runStatus === 'calculated' ? !s.salary && 'The lines changed since the last calculation. Recalculate, then send it for approval.' : ['draft', 'reopened', 'calculating'].includes(s.runStatus ?? 'draft') ? 'Calculate the settlement first, then send it for approval.' : `The run is ${runText}, so it can't be sent again.`;
  const firstDone = s.runStatus === 'approved' || s.runStatus === 'paid';
  const held = amountOf(t.held);
  const net = t.net === null ? null : amountOf(t.net);
  const netLabel = net !== null && net < 0 ? 'Net recoverable' : 'Net payable';
  const pending = 'Worked out when the run is calculated';
  const g = s.gratuity;
  const item = (id: string) => s.items.find((i) => i.id === id);
  const lineAction = (l: FnfLine) => {
    const i = item(l.id);
    if (!i || i.claim || !editable) return null;
    if (i.held)
      return (
        <Button size="sm" loading={busy === `release-${i.id}`} onClick={() => void run(`release-${i.id}`, () => live.onHold(s, i.id, null, 'Released for payment'))}>
          Release
        </Button>
      );
    // Only a non-wage payment may wait (gratuity, reimbursements): wage lines are due in 2 working days, and a recovery is not paid.
    if (firstDone || !runOpen || i.kind !== 'earning' || i.wage) return null;
    return (
      <Button
        size="sm"
        onClick={() => {
          setWhy('');
          setTried(false);
          setDialog({ kind: 'hold', itemId: i.id });
        }}
      >
        Hold
      </Button>
    );
  };
  const more = [
    s.runId && live.can.manage && <MenuItem key="run" onSelect={() => live.onOpenRun(s.runId!)}>Open F&F run</MenuItem>,
    s.secondRunId && <MenuItem key="second" onSelect={() => live.onOpenRun(s.secondRunId!)}>Open second run</MenuItem>,
    editable && firstDone && !s.secondRunId && (
      <MenuItem key="make" onSelect={() => void run('second', async () => live.onOpenRun((await live.onSecondRun(s)).runId))}>
        Make second run
      </MenuItem>
    ),
    editable && (runOpen || firstDone) && (
      <MenuItem
        key="add"
        onSelect={() => {
          setWhy('');
          setTried(false);
          setLine({ componentCode: null, amount: '', label: '' });
          setDialog({ kind: 'add' });
        }}
      >
        Add a line
      </MenuItem>
    ),
    s.status === 'open' && live.can.waiveNotice && s.exitType === 'resignation' && !s.noticeWaived && !firstDone && (
      <MenuItem
        key="waive"
        onSelect={() => {
          setWhy('');
          setTried(false);
          setDialog({ kind: 'waive' });
        }}
      >
        Waive notice recovery
      </MenuItem>
    ),
  ].filter(Boolean);
  const lineOk = !!line.componentCode && MONEY.test(line.amount) && Number(line.amount) > 0 && line.label.trim().length >= 3 && why.trim().length >= 5;
  return frame(
    <>
      {live.settlements.length > 1 && (
        <div className="yx-ppl__row">
          <span className="yx-ppl__head-select">
            <Select aria-label="Settlement for" size="sm" value={s.id} onChange={(v) => setPick(v)} options={live.settlements.map((x) => ({ value: x.id, label: `${live.nameOf(x.employeeId)} · ${EXIT[x.exitType] ?? x.exitType}` }))} />
          </span>
        </div>
      )}
      <ObjectHeader
        name={`F&F · ${who}`}
        avatarName={who}
        person
        secondary={`${s.heldForClaim ? 'Absconding · recovery-only F&F' : (EXIT[s.exitType] ?? s.exitType)} · last working day ${formatDate(lwd)}${s.runReference ? ` · off-cycle run ${s.runReference}` : ''}`}
        // A calculated run whose lines changed since has no current payslip: it needs recalculating before approval.
        status={<StatusBadge status={s.status === 'settled' ? 'Settled' : s.overdue ? 'Overdue' : s.runStatus === 'calculated' && !s.salary ? 'Needs recalculating' : (RUN_STATUS[s.runStatus ?? 'draft'] ?? 'Draft')} />}
        actions={
          <>
            {live.can.prepare && s.runId && (
              <Button icon={RefreshCw} loading={busy === 'calc'} onClick={() => say(!canCalc && `The run is ${runText}, so it can't be recalculated now.`, () => void run('calc', () => live.onRecalculate(s)))}>
                Recalculate
              </Button>
            )}
            {live.can.prepare && s.runId && (
              <Button variant="primary" loading={busy === 'submit'} onClick={() => say(notReady, () => void run('submit', () => live.onSubmit(s)))}>
                Send for approval
              </Button>
            )}
            {more.length > 0 && (
              <Menu>
                <MenuTrigger asChild>
                  <IconButton icon={MoreHorizontal} label="More settlement actions" />
                </MenuTrigger>
                <MenuContent align="end">{more}</MenuContent>
              </Menu>
            )}
          </>
        }
      />
      {error && <InlineAlert tone="danger" title="This didn't go through">{error}</InlineAlert>}
      <div className="yx-ppl__row">
        {s.heldForClaim ? (
          <span className="yx-ppl__countdown">
            <Badge tone="neutral">Held until {first} claims it</Badge>
            <Text size="sm" tone="secondary">No payment deadline runs while wages are held for a claim.</Text>
          </span>
        ) : (
          s.status === 'open' && !firstDone && <DueCountdown due={isoDay(s.deadline)} today={today} left={s.workingDaysLeft} label="Wages due on exit by" />
        )}
        {g && (
          <Text size="sm" tone="secondary">
            {s.exitType === 'death'
              ? `Gratuity: due on death in service whatever the length of service. Due within 30 days, by ${formatDate(isoDay(g.dueBy))}.`
              : g.eligible
                ? `Gratuity: ${plural(g.years, 'year')} ${plural(g.months, 'month')} counts as ${plural(g.counted, 'year')}${g.counted > g.years ? ' (6 months or more rounds up)' : ''}. Due within 30 days, by ${formatDate(isoDay(g.dueBy))}.`
                : `Gratuity: not due. ${plural(g.years, 'year')} ${plural(g.months, 'month')} of service; gratuity needs ${plural(g.minYears, 'year')}.`}
          </Text>
        )}
      </div>
      {s.overdue && (
        <InlineAlert tone="danger" title="Wages on exit are overdue" actions={s.runId && live.can.manage ? <Button size="sm" variant="primary" onClick={() => live.onOpenRun(s.runId!)}>Pay wage lines now ({formatINR(amountOf(t.wageLines))})</Button> : undefined}>
          The Code on Wages needs them paid within 2 working days of the last working day. Open clearance items don't move the date. Pay the wage lines now in the F&F run and hold the rest for a second run.
        </InlineAlert>
      )}
      {held > 0 && (
        <InlineAlert tone="warning" title="Part of this F&F is held">
          Wage lines can't be held beyond the legal deadline. Pay them now; the held lines wait until they are released and are paid in a second run.
        </InlineAlert>
      )}
      {s.heldForClaim && (
        <InlineAlert tone="info" title="Recovery-only F&F">
          {`Any net payable is held until ${first} claims it; it is never forfeited. Rehire eligibility is set to no (HR can clear it).`}
        </InlineAlert>
      )}
      {s.noticeWaived && <InlineAlert tone="info" title="Notice recovery waived">{s.noticeWaived.reason}</InlineAlert>}
      <div className="yx-ppl__split yx-ppl__split--aside-first">
        <div className="yx-ppl__stack">
          {held > 0 ? (
            <div className="yx-ppl__stack">
              <div className="yx-ppl__total">
                <span>Pay now</span>
                <strong>{net === null ? '—' : formatINR(net)}</strong>
              </div>
              <div className="yx-ppl__total">
                <span>Held back</span>
                <strong>{formatINR(held)}</strong>
              </div>
            </div>
          ) : (
            <div className="yx-ppl__total">
              <span>{netLabel}</span>
              <strong>{net === null ? '—' : formatINR(Math.abs(net))}</strong>
            </div>
          )}
          {net === null && <Text size="sm" tone="secondary" as="p">{`${pending}: salary to the last day, TDS and the net.`}</Text>}
          <Card title="Totals">
            <dl className="yx-ppl__sum-rows">
              <div><dt>Earnings</dt><dd>{formatINR(amountOf(t.earnings))}</dd></div>
              <div data-sub><dt>of which wage lines</dt><dd>{formatINR(amountOf(t.wageLines))}</dd></div>
              <div><dt>Recoveries</dt><dd>{formatINR(amountOf(t.recoveries))}</dd></div>
              <div><dt>TDS</dt><dd>{t.tds === null ? '—' : formatINR(amountOf(t.tds))}</dd></div>
              {amountOf(t.statutory) !== 0 && <div><dt>Statutory deductions</dt><dd>{formatINR(amountOf(t.statutory))}</dd></div>}
              {amountOf(t.rounding) !== 0 && <div><dt>Rounding</dt><dd>{formatINR(amountOf(t.rounding))}</dd></div>}
              <div><dt>{netLabel}</dt><dd><strong>{net === null ? '—' : formatINR(Math.abs(net))}</strong></dd></div>
            </dl>
          </Card>
          {s.payees.length > 0 && (
            <Card title="Paid to">
              <ul className="yx-ppl__stack">
                {s.payees.map((x) => (
                  <li key={`${x.name}-${x.relation}`}>
                    {x.name} ({x.relation}) · {x.sharePercent}%{x.accountLast4 ? ` · account ending ${x.accountLast4}` : ' · no bank account yet'}
                    {x.amount ? ` · ${formatINR(amountOf(x.amount))}` : ''}
                  </li>
                ))}
              </ul>
              {s.taxNote && <Text size="sm" tone="secondary" as="p">{s.taxNote}</Text>}
            </Card>
          )}
          <Card title="After approval">
            <Text as="p">Payment goes in the bank file; the F&F statement letter goes to {first}'s documents. Changes after payment follow corrections.</Text>
          </Card>
        </div>
        <div className="yx-ppl__main">
          <Text size="sm" tone="secondary" as="p">Open a line to see how it's worked out.</Text>
          <ExplainedLines title="Earnings" lines={lines.earnings} action={lineAction} />
          <ExplainedLines title="Recoveries" lines={lines.recoveries} action={lineAction} />
          <ExplainedLines title="Statutory deductions" lines={lines.statutory} />
          <ExplainedLines title="Tax" lines={lines.tax} />
          <ExplainedLines title="Paid by the company" lines={lines.employer} action={lineAction} />
        </div>
      </div>
      {dialog?.kind === 'hold' && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setDialog(null)}
          title={`Hold "${item(dialog.itemId)?.title ?? 'this line'}"?`}
          consequence="It is left out of the F&F run and paid in a second run once released."
          confirmLabel="Hold"
          onConfirm={async () => {
            setTried(true);
            if (why.trim().length < 5) return false;
            await live.onHold(s, dialog.itemId, why.trim(), why.trim());
          }}
        >
          <FormField id="fnf-why" label="Why" required error={tried && why.trim().length < 5 ? 'Enter a reason of at least 5 characters.' : null}>
            <TextArea value={why} onChange={setWhy} rows={2} maxLength={300} />
          </FormField>
        </ConfirmDialog>
      )}
      {dialog?.kind === 'waive' && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setDialog(null)}
          title={`Waive the notice recovery for ${who}?`}
          consequence="The notice recovery line goes and is not recovered in this settlement."
          confirmLabel="Waive"
          onConfirm={async () => {
            setTried(true);
            if (why.trim().length < 5) return false;
            await live.onWaiveNotice(s, why.trim());
          }}
        >
          <FormField id="fnf-waive" label="Why" required error={tried && why.trim().length < 5 ? 'Enter a reason of at least 5 characters.' : null}>
            <TextArea value={why} onChange={setWhy} rows={2} maxLength={300} />
          </FormField>
        </ConfirmDialog>
      )}
      {dialog?.kind === 'add' && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setDialog(null)}
          size="md"
          title={`Add a line to ${first}'s settlement`}
          consequence={firstDone ? 'The F&F run is approved: the line is paid in a second run.' : 'The line goes in the F&F run. Recalculate the run to update the totals.'}
          confirmLabel="Add line"
          onConfirm={async () => {
            setTried(true);
            if (!lineOk) return false;
            await live.onAdd(s, { componentCode: line.componentCode!, amount: line.amount, label: line.label.trim() }, why.trim());
          }}
        >
          <FieldRow>
            <FormField id="fnf-code" label="Line" required error={tried && !line.componentCode ? 'Choose the line.' : null}>
              <Select aria-label="Line" value={line.componentCode} onChange={(v) => setLine({ ...line, componentCode: v })} options={ADDABLE} />
            </FormField>
            <FormField id="fnf-amount" label="Amount" required rule="Rupees, up to 2 decimals." error={tried && !(MONEY.test(line.amount) && Number(line.amount) > 0) ? 'Enter an amount above 0, up to 2 decimals.' : null}>
              <TextField value={line.amount} onChange={(v) => setLine({ ...line, amount: v.trim() })} prefix="₹" inputMode="decimal" maxLength={13} />
            </FormField>
          </FieldRow>
          <FormField id="fnf-label" label="What it is" required error={tried && line.label.trim().length < 3 ? 'Enter what it is, at least 3 characters.' : null}>
            <TextField value={line.label} onChange={(v) => setLine({ ...line, label: v })} maxLength={200} />
          </FormField>
          <FormField id="fnf-reason" label="Why" required error={tried && why.trim().length < 5 ? 'Enter a reason of at least 5 characters.' : null}>
            <TextArea value={why} onChange={setWhy} rows={2} maxLength={300} />
          </FormField>
        </ConfirmDialog>
      )}
    </>,
  );
}

// PPL-22
export function FnfCalculator(props: { variant?: FnfVariant; today: Date; live?: LiveFnf }) {
  return props.live ? <LiveFnfCalculator today={props.today} live={props.live} /> : <SampleFnfCalculator today={props.today} variant={props.variant} />;
}

function SampleFnfCalculator({ variant = 'standard', today }: { variant?: FnfVariant; today: Date }) {
  const lines = fnfLinesFor(variant);
  const t = fnfTotals(lines);
  const absconding = variant === 'absconding';
  const lwd = absconding ? new Date(2026, 8, 19) : MEERA.lwd;
  const due = addWorkingDays(lwd, 2, HOLIDAYS);
  const who = absconding ? 'Rohit Das' : MEERA.name;
  const first = who.split(' ')[0];
  const run = absconding ? 'FNF-2026-0038' : 'FNF-2026-0041';
  const wageTotal = lines.filter((l) => l.wage).reduce((s, l) => s + l.amount, 0);
  const heldTotal = lines.filter((l) => l.held).reduce((s, l) => s + l.amount, 0);
  const years = Math.floor(MEERA.serviceMonths / 12);
  const months = MEERA.serviceMonths % 12;
  return (
    <PeopleFrame active="F&F">
      <ObjectHeader
        name={`F&F · ${who}`}
        avatarName={who}
        person
        secondary={`${absconding ? 'Absconding · recovery-only F&F' : 'Resignation'} · last working day ${formatDate(lwd)} · off-cycle run ${run}`}
        status={<StatusBadge status={variant === 'overdue' ? 'Overdue' : 'Draft'} />}
        actions={
          <>
            <Button icon={RefreshCw}>Recalculate</Button>
            <Button variant="primary">Send for approval</Button>
          </>
        }
      />
      <div className="yx-ppl__row">
        {absconding ? (
          <span className="yx-ppl__countdown">
            <Badge tone="neutral">Held until {first} claims it</Badge>
            <Text size="sm" tone="secondary">No payment deadline runs while wages are held for a claim.</Text>
          </span>
        ) : (
          <DueCountdown due={due} today={today} holidays={HOLIDAYS} label="Wages due on exit by" />
        )}
        {variant === 'standard' && (
          <Text size="sm" tone="secondary">
            Gratuity: {years} years {months} months counts as {years + (months >= 6 ? 1 : 0)} years (6 months or more rounds up). Due within 30 days.
          </Text>
        )}
      </div>
      {variant === 'overdue' && (
        <InlineAlert tone="danger" title="Wages on exit are overdue" actions={<Button size="sm" variant="primary">Pay wage lines now ({formatINR(wageTotal)})</Button>}>
          The Code on Wages needs them paid within 2 working days of the last working day. Open clearance items don't move the date. Pay the wage lines now in a first F&F run and settle the rest later.
        </InlineAlert>
      )}
      {variant === 'held' && (
        <InlineAlert tone="warning" title="Company policy holds part of this F&F for an open case">
          Wage lines can't be held beyond the legal deadline. Pay them now; gratuity and the reimbursement wait for the case outcome.
        </InlineAlert>
      )}
      {absconding && (
        <InlineAlert tone="info" title="Recovery-only F&F">
          Any net payable is held until Rohit claims it; it is never forfeited. Rehire eligibility is set to no (HR can clear it).
        </InlineAlert>
      )}
      <div className="yx-ppl__split yx-ppl__split--aside-first">
        <div className="yx-ppl__stack">
          {variant === 'held' ? (
            <div className="yx-ppl__stack">
              <div className="yx-ppl__total">
                <span>Pay now</span>
                <strong>{formatINR(t.net - heldTotal)}</strong>
              </div>
              <div className="yx-ppl__total">
                <span>Held for the case</span>
                <strong>{formatINR(heldTotal)}</strong>
              </div>
            </div>
          ) : (
            <div className="yx-ppl__total">
              <span>{t.net >= 0 ? 'Net payable' : 'Net recoverable'}</span>
              <strong>{formatINR(Math.abs(t.net))}</strong>
            </div>
          )}
          <Card title="Totals">
            <dl className="yx-ppl__sum-rows">
              <div><dt>Earnings</dt><dd>{formatINR(t.earnings)}</dd></div>
              <div data-sub><dt>of which wage lines</dt><dd>{formatINR(wageTotal)}</dd></div>
              <div><dt>Recoveries</dt><dd>{formatINR(t.recoveries)}</dd></div>
              <div><dt>TDS</dt><dd>{formatINR(t.tax)}</dd></div>
              <div><dt>{t.net >= 0 ? 'Net payable' : 'Net recoverable'}</dt><dd><strong>{formatINR(Math.abs(t.net))}</strong></dd></div>
            </dl>
          </Card>
          <Card title="After approval">
            <Text as="p">Payment goes in the bank file; the F&F statement letter goes to {first}'s documents. Changes after payment follow corrections.</Text>
          </Card>
        </div>
        <div className="yx-ppl__main">
          <Text size="sm" tone="secondary" as="p">Open a line to see how it's worked out.</Text>
          <ExplainedLines title="Earnings" lines={lines.filter((l) => l.kind === 'earning')} />
          <ExplainedLines title="Recoveries" lines={lines.filter((l) => l.kind === 'recovery')} />
          <ExplainedLines title="Tax" lines={lines.filter((l) => l.kind === 'tax')} />
        </div>
      </div>
    </PeopleFrame>
  );
}

/* ================================================================== PPL-23 death in service */

/** The live death in service (PPL-23): the designed five steps with the case, its payees, the F&F and the letters. */
export interface LiveDeath {
  state: 'ready' | 'loading' | 'error' | 'not-found';
  onRetry: () => void;
  name: string;
  /** "Maintenance Supervisor, Hosur plant". */
  about: string | null;
  diedOn: Date;
  contact: string | null;
  contacts: Choice[];
  onContact: (userId: string) => Promise<unknown>;
  certificate: { status: string } | null;
  onCertificate: (file: File) => Promise<unknown>;
  payees: Payees | null;
  successionDocuments: Choice[];
  onSuccession: (file: File) => Promise<unknown>;
  onPayees: (payees: Payee[]) => Promise<unknown>;
  /** The F&F settlement; undefined when the viewer may not see pay, null when there is none yet. */
  settlement?: FnfSettlementView | null;
  claims: ClearanceItem[];
  letters: ExitStep[];
  onAccess: () => Promise<unknown>;
  onBack: () => void;
  onFinish?: () => Promise<unknown>;
  /** Why Send F&F for approval cannot run yet. */
  finishBlocked?: string;
}

const CERT: Record<string, string> = { uploaded: 'waiting for verification', verified: 'certificate verified', rejected: 'certificate rejected' };
const CLAIM: Record<ClearanceItem['status'], string> = { open: 'Pending', cleared: 'Done', waived: 'Skipped' };

function LiveDeathInService({ live }: { live: LiveDeath }) {
  const [editing, setEditing] = useState(false);
  const { busy, error, run } = useRun();
  if (live.state !== 'ready')
    return (
      <PeopleFrame active="Exit cases">
        {live.state === 'error' ? <ErrorState title="We couldn't load this case" description="Check your connection and try again." onRetry={live.onRetry} /> : live.state === 'not-found' ? <EmptyState title="Not found" description="This case doesn't exist or you can't open it." /> : <ListSkeleton label="Loading the case" />}
      </PeopleFrame>
    );
  const payees = live.payees?.payees ?? [];
  const heirs = !payees.some((p) => p.kind === 'nominee');
  const s = live.settlement;
  const bank = (name: string) => {
    const b = s?.payees.find((x) => x.name === name);
    return b?.accountLast4 ? `XXXX ${b.accountLast4}` : null;
  };
  const shares = payees.map((p) => Number(p.sharePercent));
  const dues = s ? liveLines(s, live.diedOn).earnings.filter((l) => l.amount > 0) : [];
  const paidTo = (amount: number) => {
    if (!live.payees?.complete) return 'When the payees make 100 %';
    if (payees.length === 1) return payees[0].name;
    const parts = splitByShares(amount, shares);
    return payees.map((p, i) => `${p.name.split(' ')[0]} ${formatINR(parts[i])}`).join(' · ');
  };
  const contactName = live.contacts.find((c) => c.value === live.contact)?.label.split(',')[0];
  const certText = live.certificate ? (CERT[live.certificate.status] ?? 'certificate on file') : 'certificate not uploaded';
  const claimsDone = live.claims.filter((c) => c.status !== 'open').length;
  const issued = live.letters.filter((l) => l.status === 'done' || l.status === 'manual').length;
  return (
    <PeopleFrame active="Exit cases">
      <PageHeader title={`Death in service · Late ${live.name}`} description={`${live.about ? `${live.about}. ` : ''}Access was revoked at once. No exit interview and no employee sign-offs.${contactName ? ` Compassionate contact: ${contactName}.` : ''}`} />
      {error && (
        <InlineAlert tone="danger" title="That didn't work">
          {error}
        </InlineAlert>
      )}
      <Stepper
        title="Death in service"
        defaultCurrent="payees"
        finishLabel="Send F&F for approval"
        onFinish={live.onFinish ? () => void run('finish', live.onFinish!) : undefined}
        finishing={busy === 'finish'}
        finishBlocked={live.finishBlocked}
        onSaveAndExit={live.onBack}
        steps={[
          {
            id: 'details',
            title: 'Details and certificate',
            summary: `Date of death ${formatDate(live.diedOn)} · ${certText}`,
            content: (
              <div className="yx-ppl__form">
                <FormField label="Date of death" required helper="As recorded when the case was opened.">
                  <DatePicker value={live.diedOn} onChange={() => {}} disabled />
                </FormField>
                <FormField label="Death certificate" required helper={live.certificate ? `On file: ${certText}.` : undefined}>
                  <FileUpload upload={(file) => live.onCertificate(file).then(() => undefined)} accept={['.pdf', '.jpg', '.png']} maxSize={10 * 1024 * 1024} multiple={false} />
                </FormField>
                <FormField label="Compassionate contact for the family" required>
                  <Select options={live.contacts} value={live.contact} onChange={(v) => v && void run('contact', () => live.onContact(v))} disabled={busy === 'contact'} />
                </FormField>
              </div>
            ),
          },
          {
            id: 'payees',
            title: 'Payees',
            status: live.payees?.complete ? undefined : 'error',
            statusNote: live.payees?.complete ? undefined : 'The shares do not make 100 % yet',
            summary: heirs ? `${plural(payees.length, 'legal heir')} · succession certificate needed` : `${plural(payees.length, 'nominee')} per nominations`,
            content: (
              <div className="yx-ppl__stack">
                {heirs && (
                  <InlineAlert tone="warning" title="No valid nomination on file">
                    Pay legal heirs once HR verifies a succession or legal-heir certificate. The deadline doesn't move; the case records why payment is pending.
                  </InlineAlert>
                )}
                {payees.length > 0 && (
                  <PlainTable
                    label="Payees"
                    rows={payees}
                    getRowId={(p) => p.id ?? p.name}
                    columns={[
                      {
                        key: 'payee',
                        header: 'Payee',
                        cell: (p) => (
                          <>
                            {p.name}
                            <Text size="sm" tone="secondary" as="div">{`${p.relation}${p.kind === 'legal_heir' ? ' (legal heir)' : ''}`}</Text>
                          </>
                        ),
                      },
                      { key: 'scheme', header: 'Scheme', cell: () => 'All dues' },
                      { key: 'share', header: 'Share', num: true, cell: (p) => <span className="yx-ppl__num">{Number(p.sharePercent)}%</span> },
                      ...(s !== undefined
                        ? [{ key: 'bank', header: 'Bank account', cell: (p: (typeof payees)[number]) => (bank(p.name) ? <><span className="yx-mono">{bank(p.name)}</span> <StatusBadge status="Pending verification" /></> : <span className="yx-mono">Not given yet</span>) }]
                        : []),
                    ]}
                  />
                )}
                {heirs && (
                  <FormField label="Succession or legal-heir certificate" required>
                    <FileUpload upload={(file) => live.onSuccession(file).then(() => undefined)} accept={['.pdf']} maxSize={10 * 1024 * 1024} multiple={false} />
                  </FormField>
                )}
                <div>
                  <Button onClick={() => setEditing(true)}>Change payees</Button>
                </div>
                {editing && <PayeesDialog current={payees} documents={live.successionDocuments} onClose={() => setEditing(false)} onSave={live.onPayees} />}
              </div>
            ),
          },
          {
            id: 'dues',
            title: 'Dues and split',
            summary: s ? `${plural(dues.length, 'line')} split ${shares.join(' / ')}` : 'Worked out by payroll',
            content: (
              <div className="yx-ppl__stack">
                {s ? (
                  <PlainTable
                    label="Dues and split"
                    rows={dues}
                    getRowId={(l) => l.id}
                    columns={[
                      { key: 'line', header: 'Line', cell: (l) => l.label },
                      { key: 'amount', header: 'Amount', num: true, cell: (l) => <span className="yx-ppl__num">{formatINR(l.amount)}</span> },
                      { key: 'to', header: 'Paid to', cell: (l) => paidTo(l.amount) },
                    ]}
                  />
                ) : (
                  <Text as="p">{s === null ? 'The F&F settlement is not made yet. It starts once the case is accepted.' : 'Payroll works out the dues and splits them by these shares.'}</Text>
                )}
                <Text size="sm" tone="secondary" as="p">Recoveries only as HR confirms. Form 16 goes to the legal heir.</Text>
              </div>
            ),
          },
          { id: 'forms', title: 'Claim forms', summary: `${claimsDone} of ${live.claims.length} done`, content: <StatusChecklist label="Claim forms" rows={live.claims.map((c) => ({ id: c.id, title: c.title, owner: c.owner, status: CLAIM[c.status], note: c.note ?? undefined }))} /> },
          {
            id: 'letters',
            title: 'Letters and access',
            summary: `${issued} of ${plural(live.letters.length, 'letter')} issued · nominee logins`,
            content: (
              <div className="yx-ppl__stack">
                <StatusChecklist label="Letters to next of kin" rows={live.letters.map((l) => ({ id: l.handler, title: l.label, status: l.status === 'done' || l.status === 'manual' ? 'Issued' : LIVE_STEP[l.status], note: l.lastError ?? undefined }))} />
                <InlineAlert tone="info">Each nominee gets an OTP login to view and download only the F&F statement, Form 16 and claim documents HR releases.</InlineAlert>
                <div>
                  <Button icon={Mail} loading={busy === 'access'} onClick={() => void run('access', live.onAccess)}>
                    Send nominee access
                  </Button>
                </div>
              </div>
            ),
          },
        ]}
      />
    </PeopleFrame>
  );
}

// PPL-23
export function DeathInServiceFlow(props: { current?: string; noNomination?: boolean; live?: LiveDeath }) {
  return props.live ? <LiveDeathInService live={props.live} /> : <SampleDeathInService {...props} />;
}

function SampleDeathInService({ current = 'payees', noNomination = false }: { current?: string; noNomination?: boolean }) {
  const g = gratuity(28000, 50, { death: true });
  const gratuityParts = splitByShares(g.amount, [70, 30]);
  const payees = noNomination
    ? [
        { name: 'Kamala Shankar', relation: 'Wife (legal heir)', scheme: 'All dues', share: 50, bank: 'Indian Bank · XXXX 3321', verified: true },
        { name: 'Divakar Shankar', relation: 'Son (legal heir)', scheme: 'All dues', share: 50, bank: 'Not given yet', verified: false },
      ]
    : DEATH_PAYEES;
  const forms: ChecklistRow[] = [
    { id: 'f1', title: 'EDLI claim (Form 5 IF): company attestation', owner: 'Payroll · Suresh Pillai', due: new Date(2026, 9, 5), status: 'Pending' },
    { id: 'f2', title: 'EPS widow and children pension (Form 10D)', owner: 'Family, with Payroll', due: new Date(2026, 9, 12), status: 'Pending' },
    { id: 'f3', title: 'PF final settlement (Form 20)', owner: 'Family, with Payroll', due: new Date(2026, 9, 12), status: 'Pending' },
    { id: 'f4', title: 'Gratuity: nominee claim (Form J) and company response (Form L)', owner: 'Payroll', due: new Date(2026, 9, 14), status: 'Done' },
    { id: 'f5', title: 'ESI dependant benefit', owner: '—', status: 'Draft', note: 'Not covered: wage above the ESI ceiling' },
    { id: 'f6', title: 'Group term insurance claim hand-off', owner: 'HR · Lakshmi Venkatesan', due: new Date(2026, 9, 7), status: 'In progress' },
  ];
  return (
    <PeopleFrame active="Exit cases">
      <PageHeader title="Death in service · Late Ravi Shankar" description="Maintenance Supervisor, Hosur plant. Access was revoked at once. No exit interview and no employee sign-offs. Compassionate contact: Lakshmi Venkatesan." />
      <Stepper
        title="Death in service"
        defaultCurrent={current}
        finishLabel="Send F&F for approval"
        onSaveAndExit={() => {}}
        steps={[
          {
            id: 'details',
            title: 'Details and certificate',
            summary: 'Date of death 14 Sep 2026 · certificate verified',
            content: (
              <div className="yx-ppl__form">
                <FormField label="Date of death" required>
                  <DatePicker value={new Date(2026, 8, 14)} onChange={() => {}} />
                </FormField>
                <FormField label="Death certificate" required>
                  <FileUpload upload={async () => {}} accept={['.pdf', '.jpg', '.png']} maxSize={10 * 1024 * 1024} />
                </FormField>
                <FormField label="Compassionate contact for the family" required>
                  <Select options={[{ value: 'lv', label: 'Lakshmi Venkatesan, Head of People' }]} value="lv" onChange={() => {}} />
                </FormField>
              </div>
            ),
          },
          {
            id: 'payees',
            title: 'Payees',
            status: payees.some((p) => !p.verified) ? 'error' : undefined,
            statusNote: payees.some((p) => !p.verified) ? 'A bank account is not verified' : undefined,
            summary: noNomination ? '2 legal heirs · succession certificate needed' : '2 nominees per nominations',
            content: (
              <div className="yx-ppl__stack">
                {noNomination && (
                  <InlineAlert tone="warning" title="No valid nomination on file">
                    Pay legal heirs once HR verifies a succession or legal-heir certificate. The deadline doesn't move; the case records why payment is pending.
                  </InlineAlert>
                )}
                <PlainTable
                  label="Payees"
                  rows={payees}
                  getRowId={(p) => p.name + p.scheme}
                  columns={[
                    {
                      key: 'payee',
                      header: 'Payee',
                      cell: (p) => (
                        <>
                          {p.name}
                          <Text size="sm" tone="secondary" as="div">{p.relation}</Text>
                        </>
                      ),
                    },
                    { key: 'scheme', header: 'Scheme', cell: (p) => p.scheme },
                    { key: 'share', header: 'Share', num: true, cell: (p) => <span className="yx-ppl__num">{p.share}%</span> },
                    {
                      key: 'bank',
                      header: 'Bank account',
                      cell: (p) => (
                        <>
                          <span className="yx-mono">{p.bank}</span> <StatusBadge status={p.verified ? 'Verified' : 'Pending verification'} />
                        </>
                      ),
                    },
                  ]}
                />
                {noNomination && (
                  <FormField label="Succession or legal-heir certificate" required>
                    <FileUpload upload={async () => {}} accept={['.pdf']} maxSize={10 * 1024 * 1024} />
                  </FormField>
                )}
                <div>
                  <Button>Run penny drop</Button>
                </div>
              </div>
            ),
          },
          {
            id: 'dues',
            title: 'Dues and split',
            summary: `Gratuity ${formatINR(g.amount)} (5-year condition waived) split 70 / 30`,
            content: (
              <div className="yx-ppl__stack">
                <PlainTable
                  label="Dues and split"
                  rows={[
                    { line: 'Salary 1–14 Sep 2026', amount: 19600, to: 'Kamala Shankar (not salary TDS after date of death)' },
                    { line: 'Leave encashment to nominee (14 days)', amount: 13067, to: 'Kamala Shankar' },
                    { line: `Gratuity · ${g.basis}`, amount: g.amount, to: `Kamala ${formatINR(gratuityParts[0])} · Divakar ${formatINR(gratuityParts[1])}` },
                    { line: 'Ex-gratia (company support policy)', amount: 84000, to: 'Kamala Shankar' },
                  ]}
                  getRowId={(r) => r.line}
                  columns={[
                    { key: 'line', header: 'Line', cell: (r) => r.line },
                    { key: 'amount', header: 'Amount', num: true, cell: (r) => <span className="yx-ppl__num">{formatINR(r.amount)}</span> },
                    { key: 'to', header: 'Paid to', cell: (r) => r.to },
                  ]}
                />
                <Text size="sm" tone="secondary" as="p">Recoveries only as HR confirms. Form 16 goes to the legal heir.</Text>
              </div>
            ),
          },
          { id: 'forms', title: 'Claim forms', summary: '1 of 6 done', content: <StatusChecklist label="Claim forms" rows={forms} /> },
          {
            id: 'letters',
            title: 'Letters and access',
            summary: 'Condolence, dues statement, claim guidance · nominee logins',
            content: (
              <div className="yx-ppl__stack">
                <StatusChecklist
                  label="Letters to next of kin"
                  rows={[
                    { id: 'l1', title: 'Condolence letter to Kamala Shankar', status: 'Issued' },
                    { id: 'l2', title: 'Dues statement', status: 'Draft' },
                    { id: 'l3', title: 'Claim guidance with cover letters (PF, EDLI, gratuity, insurance)', status: 'Draft' },
                  ]}
                />
                <InlineAlert tone="info">Each nominee gets an OTP login to view and download only the F&F statement, Form 16 and claim documents HR releases.</InlineAlert>
                <div>
                  <Button icon={Mail}>Send nominee access</Button>
                </div>
              </div>
            ),
          },
        ]}
      />
    </PeopleFrame>
  );
}

/* ================================================================== PPL-24 absconding */

/** The live app's absconding timelines (design audit step 3): the designed timeline, one person at a time. */
export interface LiveAbsconding {
  state: 'ready' | 'loading' | 'error' | 'no-access';
  onRetry: () => void;
  rows: AbscondingRow[];
  onStart: () => void;
  onStop: (r: AbscondingRow) => void;
  onResume: (r: AbscondingRow) => void;
  onDispatch: (r: AbscondingRow, key: string) => void;
  onOpenExit: (exitCaseId: string) => void;
  /** Dialogs the page opens. */
  children?: ReactNode;
}

function LiveAbscondingTimeline({ today, live }: { today: Date; live: LiveAbsconding }) {
  const [pick, setPick] = useState<string | null>(null);
  const r = live.rows.find((x) => x.id === pick) ?? live.rows.find((x) => x.status === 'running') ?? live.rows[0];
  const lastPresent = r ? isoDay(r.lastPresentOn) : null;
  const absentDays = lastPresent ? Math.max(0, daysBetween(lastPresent, today)) : 0;
  const steps = r?.steps ?? [];
  const rows: ChecklistRow[] = steps.map((s) => ({
    id: s.key,
    title: `Day ${s.day}: ${s.label}`,
    due: isoDay(s.dueOn),
    status: s.doneAt ? 'Done' : r!.status === 'stopped' ? 'Not needed' : 'Scheduled',
    note: (s.dispatchRef ? `Sent by registered post ${s.dispatchRef}` : s.note) ?? undefined,
    action:
      s.doneAt && (s.key === 'notice_1' || s.key === 'notice_2') && !s.dispatchRef ? (
        <Button size="sm" icon={Upload} onClick={() => live.onDispatch(r!, s.key)}>
          Add dispatch proof
        </Button>
      ) : undefined,
  }));
  return (
    <PeopleFrame active="Exit cases">
      {live.state === 'no-access' ? (
        <NoAccessState what="the absconding timelines" grantedBy="your HR admin" />
      ) : live.state === 'error' ? (
        <ErrorState title="We couldn't load the absconding timelines" description="Check your connection and try again." onRetry={live.onRetry} />
      ) : live.state === 'loading' ? (
        <ListSkeleton label="Loading absconding timelines" />
      ) : !r ? (
        <>
          <PageHeader title="Absconding" description="Unauthorised absence follows the company's timeline: a salary hold and alert, two notices, then deemed abandonment. Stop it at any step if they come back." />
          <EmptyState title="No absconding timelines" description="Start one when someone stops coming to work without telling anyone." action={<Button variant="primary" onClick={live.onStart}>Start a timeline</Button>} />
        </>
      ) : (
        // Rule 1278 x 635: the person's header stays put; the steps scroll inside the page.
        <FillPage>
          {live.rows.length > 1 && (
            <div className="yx-ppl__row">
              <span className="yx-ppl__head-select">
                <Select aria-label="Timeline for" size="sm" value={r.id} onChange={(v) => setPick(v)} options={live.rows.map((x) => ({ value: x.id, label: `${x.name} · ${ABSC[x.status].label.toLowerCase()}` }))} />
              </span>
            </div>
          )}
          <ObjectHeader
            name={`Absconding · ${r.name}`}
            avatarName={r.name}
            person
            secondary={[r.designation, r.location, `first absent ${formatDate(isoDay(r.firstAbsentOn))}`, `last present ${formatDate(lastPresent!)}`].filter(Boolean).join(' · ')}
            status={<Badge tone={ABSC[r.status].tone}>{ABSC[r.status].label}</Badge>}
            facts={[
              { label: 'Day of unauthorised absence', value: r.status === 'stopped' ? 'Stopped' : String(absentDays) },
              { label: 'Policy', value: r.policy },
              // No salary fact before the day-3 hold: nothing has happened to the pay yet.
              ...(r.salaryHeldSince ? [{ label: 'Salary', value: `On hold since ${formatDate(isoDay(r.salaryHeldSince)).replace(/ \d{4}$/, '')}` }] : r.salaryReleased ? [{ label: 'Salary', value: 'Released' }] : []),
            ]}
            actions={
              <>
                <Button onClick={live.onStart}>Start a timeline</Button>
                {r.status === 'stopped' ? (
                  <Button icon={Play} variant="primary" onClick={() => live.onResume(r)}>
                    Resume timeline
                  </Button>
                ) : r.status === 'running' ? (
                  <Button icon={Pause} onClick={() => live.onStop(r)}>
                    Stop timeline
                  </Button>
                ) : null}
              </>
            }
          />
          <FillBody label="Absconding steps">
          {r.status === 'abandoned' && (
            <InlineAlert tone="warning" title="Deemed abandonment" actions={r.exitCaseId ? <Button size="sm" onClick={() => live.onOpenExit(r.exitCaseId!)}>Open exit case</Button> : undefined}>
              An exit case of type absconding opened with the last day present as the last working day.
            </InlineAlert>
          )}
          {r.status === 'stopped' && r.stoppedReason && <InlineAlert tone="info" title="Stopped">{r.stoppedReason}</InlineAlert>}
          <StatusChecklist label="Absconding steps" rows={rows} today={today} />
          </FillBody>
        </FillPage>
      )}
      {live.children}
    </PeopleFrame>
  );
}

const ABSC: Record<AbscondingRow['status'], { label: string; tone: 'info' | 'neutral' | 'danger' }> = { running: { label: 'In progress', tone: 'info' }, stopped: { label: 'Stopped', tone: 'neutral' }, abandoned: { label: 'Deemed abandoned', tone: 'danger' } };

// PPL-24
export function AbscondingTimeline(props: { today: Date; stopped?: boolean; stopOpen?: boolean; live?: LiveAbsconding }) {
  return props.live ? <LiveAbscondingTimeline today={props.today} live={props.live} /> : <SampleAbscondingTimeline {...props} />;
}

function SampleAbscondingTimeline({ today, stopped = false, stopOpen = false }: { today: Date; stopped?: boolean; stopOpen?: boolean }) {
  const first = new Date(2026, 8, 21);
  const s = abscondingState(first, today, undefined, stopped);
  const [open, setOpen] = useState(stopOpen);
  const dispatch: Record<number, string> = { 7: 'Email sent 27 Sep · registered post RK 4471 2291 IN, AD awaited', 14: 'Email sent 4 Oct · registered post RK 4471 2355 IN, AD returned 9 Oct' };
  const rows: ChecklistRow[] = s.rows.map((r) => ({
    id: String(r.day),
    title: `Day ${r.day}: ${r.label}`,
    due: r.on,
    status: r.status === 'done' ? 'Done' : r.status === 'stopped' ? 'Draft' : 'Scheduled',
    note: r.status === 'done' ? dispatch[r.day] : undefined,
  }));
  return (
    <PeopleFrame active="Exit cases">
      <ObjectHeader
        name="Absconding · Rohit Das"
        person
        secondary={`Warehouse Associate · Hosur plant · first absent ${formatDate(first)} · last present 19 Sep 2026`}
        status={<StatusBadge status={s.status === 'running' ? 'In progress' : s.status === 'stopped' ? 'Draft' : 'Escalated'} />}
        facts={[
          { label: 'Day of unauthorised absence', value: stopped ? 'Stopped' : String(s.dayOfAbsence) },
          { label: 'Policy', value: 'Starter template v1 (company-edited)' },
          { label: 'Salary', value: s.dayOfAbsence >= 3 && !stopped ? 'On hold since 23 Sep' : 'Released' },
        ]}
        actions={
          stopped ? (
            <Button icon={Play} variant="primary">
              Resume timeline
            </Button>
          ) : s.status === 'running' ? (
            <Button icon={Pause} onClick={() => setOpen(true)}>
              Stop timeline
            </Button>
          ) : undefined
        }
      />
      {s.status === 'deemed abandoned' && (
        <InlineAlert tone="warning" title="Deemed abandonment on 11 Oct 2026">
          An exit case of type absconding opened with last working day 19 Sep 2026. F&F is recovery-only; any net payable is held, never forfeited. Rehire eligibility is set to no.
        </InlineAlert>
      )}
      {stopped && <InlineAlert tone="info" title="Stopped on 1 Oct 2026 by Lakshmi Venkatesan">Rohit returned with a medical reason. The absence is regularised in Time and his salary is released.</InlineAlert>}
      <StatusChecklist label="Absconding steps" rows={rows} today={today} />
      {open && <StopAbscondingDialog name="Rohit Das" initial="Returned on 1 Oct with a hospital discharge summary." onStop={async () => undefined} onClose={() => setOpen(false)} />}
    </PeopleFrame>
  );
}

/* ---- PPL-24 dialogs: start a timeline, stop it, record the dispatch proof of a notice (the live dialogs) ---- */

/** HR starts a timeline: the person and the last day they were present (before today). */
export function StartAbscondingDialog({ people, today, onStart, onClose, initial }: { people: { value: string; label: string }[]; today: Date; onStart: (employeeId: string, lastPresentOn: string) => Promise<void>; onClose: () => void; /** Answer 3311 (1): opened from the absent-days alert, with the person and their last day present filled in. */ initial?: { employeeId: string; lastPresentOn: Date } }) {
  const [who, setWho] = useState<string | null>(initial?.employeeId ?? null);
  const [last, setLast] = useState<Date | null>(initial?.lastPresentOn ?? null);
  const early = useTooEarly([
    ...(who ? [] : [{ fieldId: 'ab-who', message: 'Choose the person.' }]),
    ...(!last ? [{ fieldId: 'ab-last', message: 'Choose the last day present.' }] : dayKey(last) >= dayKey(today) ? [{ fieldId: 'ab-last', message: 'The last day present must be before today.' }] : []),
  ]);
  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      size="md"
      title="Start an absconding timeline"
      consequence="The steps run on their days: the salary hold, two notices, then deemed abandonment. Every step is recorded; you can stop it at any time."
      confirmLabel="Start timeline"
      onConfirm={async () => {
        if (early.stop()) return false;
        await onStart(who!, dayKey(last!));
      }}
    >
      <FormField id="ab-who" label="Person" required error={early.errorOf('ab-who')}>
        <Select aria-label="Person" value={who} onChange={setWho} options={people} searchable />
      </FormField>
      <FormField id="ab-last" label="Last day present" required helper="The last day they came to work. The timeline counts from the day after." error={early.errorOf('ab-last')}>
        <DatePicker value={last} onChange={setLast} max={new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)} aria-label="Last day present" />
      </FormField>
    </ConfirmDialog>
  );
}

/** HR stops a running timeline (they came back); the reason is kept and the salary hold is released. */
export function StopAbscondingDialog({ name, initial = '', onStop, onClose }: { name: string; initial?: string; onStop: (reason: string) => Promise<void>; onClose: () => void }) {
  const [text, setText] = useState(initial);
  const early = useTooEarly(text.trim().length < 3 ? [{ fieldId: 'ab-why', message: 'Enter a reason of at least 3 characters.' }] : []);
  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Stop the absconding timeline for ${name}?`}
      consequence="No further notices go out, and the salary hold is released (the held pay goes in the next payment). Regularise the absent days in Time."
      confirmLabel="Stop timeline"
      onConfirm={async () => {
        if (early.stop()) return false;
        await onStop(text.trim());
      }}
    >
      <FormField id="ab-why" label="Reason" required error={early.errorOf('ab-why')}>
        <TextArea value={text} onChange={setText} rows={2} maxLength={500} />
      </FormField>
    </ConfirmDialog>
  );
}

/** HR records the registered post's article number for a notice that went out. */
export function DispatchProofDialog({ name, notice, onSave, onClose }: { name: string; notice: string; onSave: (ref: string) => Promise<void>; onClose: () => void }) {
  const [text, setText] = useState('');
  const early = useTooEarly(text.trim().length < 3 ? [{ fieldId: 'ab-ref', message: 'Enter the article number, e.g. RK 4471 2291 IN.' }] : []);
  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Dispatch proof for ${name}`}
      consequence={`The registered post's article number is kept with ${notice.toLowerCase()} as proof it was sent.`}
      confirmLabel="Save"
      onConfirm={async () => {
        if (early.stop()) return false;
        await onSave(text.trim());
      }}
    >
      <FormField id="ab-ref" label="Article number" required helper="Printed on the registered post receipt." error={early.errorOf('ab-ref')}>
        <TextField value={text} onChange={setText} maxLength={60} />
      </FormField>
    </ConfirmDialog>
  );
}
