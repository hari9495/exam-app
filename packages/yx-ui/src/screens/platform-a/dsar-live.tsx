// PLT-27 Data requests, live (DSAR parts 1-3; dsar-design.md, answers 3164-3173, 3208): the drawn list and record with the
// company's requests. Part 2: a row per module holding the person's data, requests about former employees, pre-boarding
// hires and candidates, and what was corrected per module. The handler logs a request for someone in scope, records identity, works the checklist, extends
// once, marks the answer ready and closes; a second person with the approve key refuses. The page shows the toasts.
// Part 3: the drawn "Run erasure" (type the reference to confirm) for the second person, never the handler; a legal hold
// on the person says so instead; the erasure log reads what was erased and what is kept, why and until when. Someone
// with no sign-in confirms with a one-time code to the contact on record (answer 3208).
import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { ObjectHeader, Card, FillBody, FillPage } from '../../components/shell';
import { Button } from '../../components/button';
import { Badge } from '../../components/display';
import { EmptyState, ErrorState, InlineAlert, NoAccessState } from '../../components/feedback';
import { Dialog, TypeToConfirmDialog } from '../../components/overlay';
import { FormField } from '../../components/field';
import { useTooEarly } from '../../components/field';
import { CodeField, TextArea, TextField } from '../../components/inputs';
import { PersonPicker, Select } from '../../components/select';
import { Segment } from '../../components/segment';
import { DataTable, type TableColumn } from '../../components/table';
import { Timeline } from '../../components/timeline';
import { SetupChecklist } from '../../components/stepper';
import { formatDate } from '../../lib/format';
import { useRun } from '../org/org-kit';
import { ListPage, Workspace, slaText } from './platform-kit';

export interface LiveDsarRow {
  id: string;
  ref: string;
  kind: string;
  principal: string;
  channel: string;
  receivedAt: string;
  /** None until identity is verified (the clock starts then). */
  dueOn: string | null;
  status: string;
  outcome: string | null;
  assignee: string | null;
  /** employee, former_employee, offer (a pre-boarding hire) or candidate. */
  principalKind: string;
}
export interface LiveDsarRecord extends LiveDsarRow {
  version: number;
  note: string | null;
  identity: { method: string; by: string | null; at: string } | null;
  extendedTo: string | null;
  refusalReason: string | null;
  canRefuse: boolean;
  /** False for the second person who only decides (approve key without the handle key): no handler steps. */
  canWork?: boolean;
  /** records: how many were found when logged (null: collected by hand); corrected: what was corrected (correction). */
  /** Part 3 (erasure): step is what Run erasure does with the row; plan says what it would erase or why it is kept; erased says what it did. */
  items: { id: string; module: string; action: string; state: string; keptReason: string | null; records: number | null; corrected: string | null; erased?: string | null; step?: 'erase' | 'keep' | 'by_hand'; plan?: string | null }[];
  /** Part 3: a legal hold on the person (case reference), and whether this viewer is the second person who runs it. */
  erasure?: { hold: string | null; canRun: boolean } | null;
  /** Answer 3208: where a one-time code can go (masked), for someone with no sign-in still to verify. */
  identityCode?: { email: string | null; phone: string | null } | null;
  /** A former employee or pre-boarding hire has no sign-in: the officer downloads the answer to hand it over. */
  canDownloadAnswer: boolean;
  activity: { id: string; action: string; actor: string; at: string }[];
}
export interface LiveDsarInput {
  /** Exactly one: an employee or former employee, a pre-boarding hire, a candidate. */
  employeeId?: string;
  preboardingId?: string;
  candidateId?: string;
  kind: string;
  note?: string;
}
export interface LiveDsar {
  state: 'ready' | 'loading' | 'error' | 'no-access';
  onRetry: () => void;
  /** Answer 3164: off until the System Admin switches it on (Settings › Directory & privacy). */
  enabled: boolean;
  today: string;
  rows: LiveDsarRow[];
  onOpen: (id: string) => void;
  /** Answer 3166: log a letter, email or call for someone in scope; the people found by name. */
  onLog?: (input: LiveDsarInput) => Promise<void>;
  people?: { id: string; name: string; kind: string }[];
  onSearchPeople?: (q: string) => void;
  /** The record (view 'record'). */
  record?: LiveDsarRecord | null;
  onBack?: () => void;
  onTake?: () => Promise<void>;
  onIdentity?: () => Promise<void>;
  onItem?: (itemId: string, state: 'done' | 'blocked', keptReason?: string, corrected?: string) => Promise<void>;
  /** The officer's download of the answer (a former employee's or pre-boarding hire's). */
  onDownloadAnswer?: (format: 'pdf' | 'json') => Promise<void>;
  onExtend?: (reason: string) => Promise<void>;
  onReady?: () => Promise<void>;
  onClose?: () => Promise<void>;
  onRefuse?: (reason: string) => Promise<void>;
  /** Part 3: the second person runs the erasure. */
  onErase?: () => Promise<void>;
  /** Answer 3208: send a code to the contact on record (returns where it went, masked), then check the code read back. */
  onSendCode?: (to: 'email' | 'phone') => Promise<string>;
  onCheckCode?: (code: string) => Promise<void>;
  onSettings?: () => void;
}

export const DSAR_KIND: Record<string, string> = { access: 'Access', correction: 'Correction', erasure: 'Erasure', consent_withdrawal: 'Consent withdrawal', nomination: 'Nomination', grievance: 'Grievance' };
const CHANNEL: Record<string, string> = { me_privacy: 'Me › My data', logged_by_officer: 'Logged by the officer', alumni: 'Alumni sign-in', preboarding: 'Pre-boarding portal', candidate_portal: 'Candidate privacy centre' };
const STATUS: Record<string, string> = { verifying_identity: 'Verifying identity', collecting: 'Collecting data', response_ready: 'Response ready', closed: 'Closed' };
const OUTCOME: Record<string, string> = { done: 'Done', partly_done: 'Partly done', refused: 'Refused' };
export const DSAR_MODULE: Record<string, string> = {
  people: 'People: profile, jobs, documents and letters',
  preboarding: 'Pre-boarding: joining tasks and status',
  hiring: 'Hire: applications, interviews and offers',
  leave: 'Leave requests',
  attendance: 'Attendance',
  timesheets: 'Timesheets',
  payroll: 'Payroll: published payslips',
  expenses: 'Expense claims',
  performance: 'Performance: released reviews',
  learning: 'Learning: courses and completions',
  assets: 'Assets issued',
  helpdesk: 'Help desk tickets',
  assistant: 'Ask YukthiX history',
};
const MODULE = DSAR_MODULE;
/** Data principal kinds (the person the request is about). */
export const PRINCIPAL: Record<string, string> = { employee: 'Employee', former_employee: 'Former employee', offer: 'Pre-boarding hire', candidate: 'Candidate' };
const found = (i: { records: number | null }) => (i.records === null ? 'Collected by hand' : `${i.records} ${i.records === 1 ? 'record' : 'records'} found`);
const IDENTITY: Record<string, string> = { signed_in: 'Confirmed by the person, signed in', code_to_registered_contact: 'Code to the contact on record', documents_checked: 'Documents checked by the officer' };
export const EXTENSION_OPTIONS = [
  { value: 'large_volume', label: 'A large volume of records' },
  { value: 'records_abroad', label: 'Records stored abroad' },
  { value: 'legal_hold_decision', label: 'Waiting for a legal hold decision' },
];
export const REFUSAL_OPTIONS = [
  { value: 'identity_not_verified', label: 'Identity not verified' },
  { value: 'legal_hold', label: 'Under a legal hold' },
  { value: 'kept_by_law', label: 'Kept by law' },
  { value: 'someone_elses_data', label: "The data is someone else's" },
  { value: 'repeat_request', label: 'The same request answered in the last 30 days' },
  { value: 'not_a_principal', label: 'Not a person whose data this company holds' },
];
const ACTIVITY: Record<string, string> = {
  'privacy.request.logged': 'logged the request',
  'privacy.request.identity_verified': 'verified identity',
  'privacy.request.assigned': 'assigned the request',
  'privacy.request.item_done': 'finished a module',
  'privacy.request.extended': 'extended the due date',
  'privacy.request.response_ready': 'marked the answer ready',
  'privacy.request.downloaded': 'downloaded the answer',
  'privacy.request.refused': 'refused the request',
  'privacy.request.closed': 'closed the request',
  'privacy.request.erased': 'ran the erasure',
  'privacy.request.identity_code_sent': 'sent a one-time code',
};

const date = (s: string) => new Date(`${s.slice(0, 10)}T00:00:00`);
function Sla({ r, today }: { r: LiveDsarRow; today: string }) {
  if (r.status === 'closed') return <Badge tone={r.outcome === 'refused' ? 'neutral' : 'success'}>{OUTCOME[r.outcome ?? ''] ?? 'Closed'}</Badge>;
  if (!r.dueOn) return <Badge tone="neutral">Starts at identity</Badge>;
  const s = slaText(date(r.dueOn), date(today));
  return <Badge tone={s.tone}>{s.text}</Badge>;
}

function LogDialog({ live, onOpenChange }: { live: LiveDsar; onOpenChange: (o: boolean) => void }) {
  const [person, setPerson] = useState<string | null>(null);
  const [kind, setKind] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const { run, busy, error } = useRun();
  const early = useTooEarly([...(!person ? [{ fieldId: 'dl-person', message: 'Choose whose request it is.' }] : []), ...(!kind ? [{ fieldId: 'dl-kind', message: 'Choose what they ask for.' }] : [])]);
  const who = live.people?.find((p) => p.id === person);
  const key = who?.kind === 'offer' ? 'preboardingId' : who?.kind === 'candidate' ? 'candidateId' : 'employeeId';
  const send = () => !early.stop() && void run('log', async () => (await live.onLog?.({ [key]: person!, kind: kind!, ...(note.trim() ? { note: note.trim() } : {}) }), onOpenChange(false)));
  return (
    <Dialog
      open
      onOpenChange={onOpenChange}
      title="Log a request"
      size="md"
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" loading={busy === 'log'} onClick={send}>
            Log request
          </Button>
        </>
      }
    >
      <div className="yx-plt-stack">
        <p>For a letter, an email to you or a call. An employee confirms it is theirs, signed in; for anyone else you check their documents. The clock starts then.</p>
        <FormField id="dl-person" label="Whose data" required error={early.errorOf('dl-person')}>
          <PersonPicker aria-label="Whose data" people={(live.people ?? []).map((p) => ({ id: p.id, name: p.name, role: PRINCIPAL[p.kind] ?? p.kind }))} value={person} onChange={setPerson} onSearchChange={live.onSearchPeople} />
        </FormField>
        <FormField id="dl-kind" label="They ask for" required error={early.errorOf('dl-kind')}>
          <Select aria-label="They ask for" options={['access', 'correction', 'erasure', 'consent_withdrawal', 'grievance'].map((k) => ({ value: k, label: DSAR_KIND[k]! }))} value={kind} onChange={setKind} />
        </FormField>
        <FormField id="dl-note" label="What they wrote" helper="Kept sealed; only people who handle requests read it.">
          <TextArea rows={3} value={note} onChange={setNote} maxLength={2000} />
        </FormField>
        {error && <InlineAlert tone="danger" title="Not logged">{error}</InlineAlert>}
      </div>
    </Dialog>
  );
}

function ItemDialog({ title, correct, onSave, onOpenChange }: { title: string; correct: boolean; onSave: (state: 'done' | 'blocked', reason?: string, corrected?: string) => Promise<void>; onOpenChange: (o: boolean) => void }) {
  const [state, setState] = useState<'done' | 'blocked'>('done');
  const [reason, setReason] = useState('');
  const [corrected, setCorrected] = useState('');
  const { run, busy, error } = useRun();
  const early = useTooEarly([
    ...(state === 'blocked' && reason.trim().length < 3 ? [{ fieldId: 'di-reason', message: 'Say why it is kept or cannot be done.' }] : []),
    ...(correct && state === 'done' && corrected.trim().length < 3 ? [{ fieldId: 'di-corrected', message: 'Say what was corrected.' }] : []),
  ]);
  const save = () => !early.stop() && void run('item', async () => (await onSave(state, state === 'blocked' ? reason.trim() : undefined, correct && state === 'done' ? corrected.trim() : undefined), onOpenChange(false)));
  return (
    <Dialog
      open
      onOpenChange={onOpenChange}
      title={title}
      size="md"
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" loading={busy === 'item'} onClick={save}>
            Save
          </Button>
        </>
      }
    >
      <div className="yx-plt-stack">
        <Segment label="Result" options={[{ value: 'done', label: correct ? 'Corrected' : 'Done' }, { value: 'blocked', label: correct ? 'Not corrected' : 'Kept or blocked' }]} value={state} onChange={setState} />
        {correct && state === 'done' && (
          <FormField id="di-corrected" label="What was corrected" required helper="The person reads this in their answer. For example: date of birth changed from 3 Nov 1990 to 3 Nov 1991." error={early.errorOf('di-corrected')}>
            <TextArea rows={3} value={corrected} onChange={setCorrected} maxLength={1000} />
          </FormField>
        )}
        {state === 'blocked' && (
          <FormField id="di-reason" label="Why" required helper={correct ? 'For example: the record is correct as it stands.' : 'For example: kept by law, payroll and tax records for 8 years.'} error={early.errorOf('di-reason')}>
            <TextField value={reason} onChange={setReason} maxLength={200} />
          </FormField>
        )}
        {error && <InlineAlert tone="danger" title="Not saved">{error}</InlineAlert>}
      </div>
    </Dialog>
  );
}

function ChoiceDialog({ title, intro, label, options, confirm, onSave, onOpenChange, destructive }: { title: string; intro: string; label: string; options: { value: string; label: string }[]; confirm: string; onSave: (v: string) => Promise<void>; onOpenChange: (o: boolean) => void; destructive?: boolean }) {
  const [value, setValue] = useState<string | null>(null);
  const { run, busy, error } = useRun();
  const early = useTooEarly(!value ? [{ fieldId: 'dc-choice', message: 'Choose the reason.' }] : []);
  const save = () => !early.stop() && void run('choice', async () => (await onSave(value!), onOpenChange(false)));
  return (
    <Dialog
      open
      onOpenChange={onOpenChange}
      title={title}
      size="md"
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant={destructive ? 'danger' : 'primary'} loading={busy === 'choice'} onClick={save}>
            {confirm}
          </Button>
        </>
      }
    >
      <div className="yx-plt-stack">
        <p>{intro}</p>
        <FormField id="dc-choice" label={label} required error={early.errorOf('dc-choice')}>
          <Select aria-label={label} options={options} value={value} onChange={setValue} />
        </FormField>
        {error && <InlineAlert tone="danger" title="Not saved">{error}</InlineAlert>}
      </div>
    </Dialog>
  );
}

function CodeDialog({ to, onSend, onCheck, onOpenChange }: { to: { email: string | null; phone: string | null }; onSend: (c: 'email' | 'phone') => Promise<string>; onCheck: (code: string) => Promise<void>; onOpenChange: (o: boolean) => void }) {
  const choices = [...(to.email ? [{ value: 'email' as const, label: `Email ${to.email}` }] : []), ...(to.phone ? [{ value: 'phone' as const, label: `Text ${to.phone}` }] : [])];
  const [channel, setChannel] = useState<'email' | 'phone'>(choices[0]?.value ?? 'email');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const { run, busy, error } = useRun();
  const early = useTooEarly(!/^\d{6}$/.test(code) ? [{ fieldId: 'dk-code', message: 'Enter the 6-digit code they read to you.' }] : []);
  const send = () => void run('send', async () => (setSentTo(await onSend(channel)), setCode('')));
  const check = () => !early.stop() && void run('check', async () => (await onCheck(code), onOpenChange(false)));
  return (
    <Dialog
      open
      onOpenChange={onOpenChange}
      title="Confirm with a one-time code"
      size="md"
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          {sentTo && (
            <Button loading={busy === 'send'} onClick={send}>
              Send a new code
            </Button>
          )}
          <Button variant="primary" loading={busy === (sentTo ? 'check' : 'send')} onClick={sentTo ? check : send}>
            {sentTo ? 'Confirm identity' : 'Send code'}
          </Button>
        </>
      }
    >
      <div className="yx-plt-stack">
        <p>The code goes only to the contact already on their record, never to one given in the request. They read it back to you. It works once, for 5 minutes.</p>
        {choices.length > 1 ? <Segment label="Send to" options={choices} value={channel} onChange={setChannel} /> : <p>Send to: {choices[0]?.label}</p>}
        {sentTo && (
          <FormField id="dk-code" label="Code they read to you" required helper={`Sent to ${sentTo}. If it does not arrive, send a new one after a minute.`} error={early.errorOf('dk-code')}>
            <CodeField value={code} onChange={setCode} />
          </FormField>
        )}
        {error && <InlineAlert tone="danger" title={sentTo ? 'Not confirmed' : 'Not sent'}>{error}</InlineAlert>}
      </div>
    </Dialog>
  );
}

function LiveList({ live }: { live: LiveDsar }) {
  const [logging, setLogging] = useState(false);
  const cols: TableColumn<LiveDsarRow>[] = [
    { key: 'ref', header: 'Reference', type: 'id', value: (r) => r.ref },
    { key: 'type', header: 'Request', value: (r) => DSAR_KIND[r.kind] ?? r.kind },
    { key: 'principal', header: 'Data principal', type: 'person', value: (r) => r.principal, person: (r) => ({ name: r.principal, secondary: PRINCIPAL[r.principalKind] ?? 'Employee' }) },
    { key: 'channel', header: 'Channel', value: (r) => CHANNEL[r.channel] ?? r.channel },
    { key: 'received', header: 'Received', type: 'date', value: (r) => new Date(r.receivedAt) },
    { key: 'due', header: 'SLA', value: (r) => r.dueOn ?? '', render: (r) => <Sla r={r} today={live.today} /> },
    { key: 'assignee', header: 'Assigned to', value: (r) => r.assignee ?? 'Not assigned' },
    { key: 'status', header: 'Status', type: 'status', value: (r) => STATUS[r.status] ?? r.status, statusTone: (v) => (v === 'Closed' ? 'success' : v === 'Response ready' ? 'info' : 'warning') },
  ];
  const open = live.rows.filter((r) => r.status !== 'closed');
  const overdue = open.filter((r) => r.dueOn && r.dueOn < live.today);
  return (
    <>
      <ListPage
        title="Data requests"
        description="Requests from people about their own personal data. The clock starts when identity is verified; the days come from your company settings."
        facts={`${open.length} open · ${overdue.length} overdue`}
        actions={live.onLog && live.enabled ? <Button variant="primary" onClick={() => setLogging(true)}>Log a request</Button> : undefined}
        above={
          !live.enabled ? (
            <InlineAlert tone="info" title="Data requests are switched off" actions={live.onSettings && <Button size="sm" onClick={live.onSettings}>Open settings</Button>}>
              The System Admin switches them on in Settings › Directory & privacy. "Download my data" in Me › Privacy works either way.
            </InlineAlert>
          ) : undefined
        }
        label="Data requests"
        columns={cols}
        rows={live.rows}
        getRowId={(x) => x.id}
        onRowClick={(r) => live.onOpen(r.id)}
        filters={[
          { key: 'type', label: 'Request', type: 'multi', options: Object.values(DSAR_KIND).map((v) => ({ value: v, label: v })) },
          { key: 'status', label: 'Status', type: 'multi', options: Object.values(STATUS).map((v) => ({ value: v, label: v })) },
          { key: 'received', label: 'Received', type: 'date' },
        ]}
        searchPlaceholder="Search reference or name"
        state={live.state === 'no-access' ? 'ready' : live.state}
        empty={<EmptyState title="No data requests yet." description="Requests from Me › Privacy and the ones you log arrive here." />}
      />
      {logging && <LogDialog live={live} onOpenChange={setLogging} />}
    </>
  );
}

function LiveRecord({ live, r }: { live: LiveDsar; r: LiveDsarRecord }) {
  const [open, setOpen] = useState<null | { item: string } | 'extend' | 'refuse' | 'erase' | 'code'>(null);
  const [runNote, setRunNote] = useState(false);
  const { run, busy, error } = useRun();
  const act = (key: string, fn?: () => Promise<void>) => fn && <Button key={key} loading={busy === key} onClick={() => void run(key, fn)}>{LABEL[key]}</Button>;
  const working = r.status === 'collecting';
  const item = open && typeof open === 'object' ? r.items.find((i) => i.id === open.item) : null;
  const canCode = Boolean(r.identityCode && (r.identityCode.email || r.identityCode.phone) && live.onSendCode && live.onCheckCode);
  // A Run erasure row is not marked by hand: Start opens Run erasure for the second person, else says who runs it.
  const start = (id: string) => (r.items.find((i) => i.id === id)?.step ?? 'by_hand') === 'by_hand' ? setOpen({ item: id }) : r.erasure?.canRun && live.onErase ? setOpen('erase') : setRunNote(true);
  const erasing = r.items.filter((i) => i.state === 'todo' && i.step === 'erase').length;
  return (
    <>
      {/* Rule 1278 x 635: the header and its actions stay put; the modules, the erasure log and the activity scroll inside. */}
      <FillPage>
      <ObjectHeader
        name={`${r.ref} · ${DSAR_KIND[r.kind] ?? r.kind} request`}
        icon={ShieldCheck}
        secondary={`${r.principal} · ${PRINCIPAL[r.principalKind] ?? 'Employee'} · via ${CHANNEL[r.channel] ?? r.channel}`}
        status={<Sla r={r} today={live.today} />}
        facts={[
          { label: 'Received', value: formatDate(new Date(r.receivedAt)) },
          { label: 'Due', value: r.dueOn ? `${formatDate(date(r.dueOn))}${r.extendedTo ? ' (extended once)' : ''}` : 'When identity is verified' },
          { label: 'Identity', value: r.identity ? `${IDENTITY[r.identity.method] ?? r.identity.method}${r.identity.by ? ` · ${r.identity.by}` : ''}` : r.principalKind === 'employee' ? 'Waiting for the person to confirm' : canCode ? 'Send a code to their contact, or check documents' : 'Check their documents' },
          { label: 'Assigned to', value: r.assignee ?? 'Not assigned' },
        ]}
        actions={
          <>
            {live.onBack && <Button onClick={live.onBack}>All requests</Button>}
            {r.status !== 'closed' && !r.assignee && act('take', live.onTake)}
            {canCode && <Button onClick={() => setOpen('code')}>Send a code</Button>}
            {r.status === 'verifying_identity' && act('identity', live.onIdentity)}
            {working && !r.extendedTo && live.onExtend && <Button onClick={() => setOpen('extend')}>Extend once</Button>}
            {r.canRefuse && live.onRefuse && <Button variant="danger" onClick={() => setOpen('refuse')}>Refuse</Button>}
            {r.erasure?.canRun && live.onErase && <Button variant="primary" onClick={() => setOpen('erase')}>Run erasure</Button>}
            {working && live.onReady && <Button variant={r.erasure?.canRun ? 'secondary' : 'primary'} loading={busy === 'ready'} onClick={() => void run('ready', live.onReady!)}>Mark answer ready</Button>}
            {r.canDownloadAnswer && live.onDownloadAnswer && <Button loading={busy === 'download'} onClick={() => void run('download', () => live.onDownloadAnswer!('pdf'))}>Download answer</Button>}
            {r.status === 'response_ready' && live.onClose && <Button variant="primary" loading={busy === 'close'} onClick={() => void run('close', live.onClose!)}>Close request</Button>}
          </>
        }
      />
      {error && <InlineAlert tone="danger" title="That didn't work">{error}</InlineAlert>}
      <FillBody label="Request details">
      <Workspace
        aside={
          <>
            <h2 className="yx-plt-h">Activity</h2>
            <Timeline today={date(live.today)} items={r.activity.map((a) => ({ id: a.id, actor: { name: a.actor }, action: ACTIVITY[a.action] ?? a.action, at: new Date(a.at) }))} />
          </>
        }
      >
        {r.note && (
          <Card title="What they asked">
            <p>{r.note}</p>
          </Card>
        )}
        {r.status === 'closed' && r.outcome === 'refused' && <InlineAlert tone="warning" title="Refused">{REFUSAL_OPTIONS.find((o) => o.value === r.refusalReason)?.label ?? r.refusalReason}</InlineAlert>}
        {r.erasure?.hold && (
          <InlineAlert tone="warning" title="A legal hold is on">
            {`Case ${r.erasure.hold}: nothing can be erased. Refuse with the reason "Under a legal hold", or wait until the hold is released.`}
          </InlineAlert>
        )}
        {runNote && (
          <InlineAlert tone="info" title="Run erasure does this one" actions={<Button size="sm" onClick={() => setRunNote(false)}>Hide</Button>}>
            A second person with the approve key runs the erasure; it never is the person who handles the request.
          </InlineAlert>
        )}
        <SetupChecklist
          title="Data pull by module"
          defaultShowDone
          onStart={working && live.onItem ? start : undefined}
          sections={[{ id: 'pull', title: 'Modules', tasks: r.items.map((i) => ({ id: i.id, title: MODULE[i.module] ?? i.module, description: i.corrected ? `Corrected: ${i.corrected}` : (i.erased ?? (i.state === 'todo' && i.step === 'erase' ? `Run erasure: ${i.plan}` : found(i))), status: i.state === 'done' ? 'done' : i.state === 'blocked' ? 'blocked' : 'todo', ...(i.keptReason ? { blockedReason: i.keptReason } : {}) })) }]}
        />
        {r.items.some((i) => i.action === 'erase') && (
          <Card title="Erasure log">
            <DataTable
              label="Erasure log"
              columns={[
                { key: 'data', header: 'Data', value: (x: LiveDsarRecord['items'][number]) => MODULE[x.module] ?? x.module },
                { key: 'action', header: 'Action', type: 'status', value: (x) => (x.state === 'blocked' ? 'Kept' : x.state === 'done' ? 'Deleted' : x.step === 'keep' ? 'To keep' : 'To do'), statusTone: (v) => (v === 'Kept' || v === 'To keep' ? 'warning' : v === 'Deleted' ? 'success' : 'neutral') },
                { key: 'why', header: 'Why', value: (x) => x.keptReason ?? x.erased ?? x.plan ?? '—', width: 360 },
              ]}
              rows={r.items}
              getRowId={(x) => x.id}
            />
          </Card>
        )}
      </Workspace>
      </FillBody>
      </FillPage>
      {item && live.onItem && <ItemDialog title={MODULE[item.module] ?? item.module} correct={item.action === 'correct'} onSave={(s, why, fixed) => live.onItem!(item.id, s, why, fixed)} onOpenChange={(o) => !o && setOpen(null)} />}
      {open === 'extend' && live.onExtend && <ChoiceDialog title="Extend the due date once" intro="Once only, by the same number of days and never past the legal limit. The person is told the new date." label="Reason" options={EXTENSION_OPTIONS} confirm="Extend" onSave={live.onExtend} onOpenChange={(o) => !o && setOpen(null)} />}
      {open === 'code' && canCode && <CodeDialog to={r.identityCode!} onSend={live.onSendCode!} onCheck={live.onCheckCode!} onOpenChange={(o) => !o && setOpen(null)} />}
      {open === 'erase' && live.onErase && (
        <TypeToConfirmDialog
          open
          onOpenChange={(o) => !o && setOpen(null)}
          objectName={r.ref}
          title={`Erase data for ${r.principal}?`}
          consequence={`Erases ${erasing} data ${erasing === 1 ? 'group' : 'groups'}. Records kept by law stay and are listed in the answer. You can't undo this.`}
          confirmLabel="Erase data"
          onConfirm={async () => (await live.onErase!(), setOpen(null))}
        />
      )}
      {open === 'refuse' && live.onRefuse && <ChoiceDialog title={`Refuse ${r.ref}?`} intro="The request closes and the person is told the reason. You can't undo this." label="Reason" options={REFUSAL_OPTIONS.filter((o) => o.value !== 'identity_not_verified' || r.status === 'verifying_identity')} confirm="Refuse request" destructive onSave={live.onRefuse} onOpenChange={(o) => !o && setOpen(null)} />}
    </>
  );
}
const LABEL: Record<string, string> = { take: 'Assign to me', identity: 'Documents checked' };

export function LiveDsarScreen({ view, live }: { view: 'list' | 'record'; live: LiveDsar }) {
  if (live.state === 'no-access') return <NoAccessState grantedBy="the System Admin (Privacy Officer template)" what="data requests" />;
  if (view === 'list') return <LiveList live={live} />;
  if (live.state === 'error') return <ErrorState title="We couldn't load this request" description="Check your connection and try again." onRetry={live.onRetry} />;
  if (live.state === 'loading' || !live.record) return <EmptyState title="Loading the request" />;
  return <LiveRecord live={live} r={live.record} />;
}
