// PPL-32 Profile change request · PPL-33 My data + Who accessed my data · PPL-38 Disability declaration
// PPL-43 BFSI declarations · PPL-44 Personal-trading pre-clearance (M01 §3.1, §3.11; P02 §4.5, §6, §7; P08 Q6).
import { useState, type ReactNode } from 'react';
import { Download, FileText, Plus, ShieldCheck } from 'lucide-react';
import { PhoneFrame } from '../_kit/frames';
import { Button } from '../../components/button';
import { Card, PageHeader, Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/shell';
import { DataTable, type TableColumn } from '../../components/table';
import { PlainTable } from '../../components/plain-table';
import { Badge } from '../../components/display';
import { EmptyState, ErrorState, InlineAlert } from '../../components/feedback';
import { ErrorSummary, FormField, useSaveErrors, useTooEarly, type FormErrorItem } from '../../components/field';
import { ConfirmDialog, Dialog } from '../../components/overlay';
import { Drawer } from '../../components/drawer';
import { MenuItem } from '../../components/menu';
import { Select } from '../../components/select';
import { DatePicker } from '../../components/date';
import { CurrencyField, NumberField, TextArea, TextField } from '../../components/inputs';
import { RichTextEditor } from '../../components/editor';
import { Checkbox, RadioGroup } from '../../components/choice';
import { FileUpload } from '../../components/upload';
import { ApprovalTimeline } from '../../components/timeline';
import { Text } from '../../components/foundations';
import { formatDate, formatINR } from '../../lib/format';
import { dayKey } from '../../lib/dates';
import { addDays, daysBetween, ifscBank, isIfsc, isPan, preclearanceState } from './people-logic';
import { ACCESS_LOG } from './people-data';
import { ClassBadge, ListSkeleton, MeFrame, MePageFrame, PeopleFrame, Segment, StatusBadge, useSay } from './people-kit';
import { useRun } from '../org/org-kit';
import { KIND_FIELDS } from '../access/profile';
import type { AccessLog, ChangeForm, ProfileRequest, ProfileRequestInput, RequestKind } from '../access/types';

/* ================================================================== PPL-32 profile change request */

export type ProfileChangeKind = 'bank' | 'legal-name' | 'pan';

function ChangeFields({ kind, value, setValue, ifsc, setIfsc }: { kind: ProfileChangeKind; value: string; setValue: (v: string) => void; ifsc: string; setIfsc: (v: string) => void }) {
  const panErr = kind === 'pan' && value && !isPan(value) ? 'Enter a 10-character PAN like ABCDE1234F.' : null;
  const ifscErr = kind === 'bank' && ifsc && !isIfsc(ifsc) ? 'Enter an 11-character IFSC like CNRB0001234. The fifth character is zero.' : null;
  const old = kind === 'bank' ? 'Canara Bank · XXXX XXXX 6789 · CNRB0001234' : kind === 'pan' ? 'XXXXXX821M' : 'Divya Raghunathan';
  return (
    <div className="yx-ppl__form">
      <PlainTable
        label="The change"
        columns={[
          { key: 'f', header: 'Field', rowHeader: true, cell: () => (kind === 'bank' ? 'Salary account' : kind === 'pan' ? 'PAN' : 'Legal name') },
          { key: 'now', header: 'Now', cell: () => <span className="yx-mono">{old}</span> },
          { key: 'to', header: 'Change to', changed: () => true, cell: () => <span className="yx-mono">{kind === 'bank' ? `${value} · ${ifsc}` : value}</span> },
        ]}
        rows={[kind]}
        getRowId={(k) => k}
      />
      {kind === 'bank' && (
        <>
          <FormField label="Account number" required>
            <TextField value={value} onChange={setValue} inputMode="numeric" />
          </FormField>
          <FormField label="IFSC" required error={ifscErr} helper={(!ifscErr && ifscBank(ifsc)) || undefined}>
            <TextField value={ifsc} onChange={setIfsc} />
          </FormField>
        </>
      )}
      {kind === 'pan' && (
        <FormField label="New PAN" required error={panErr}>
          <TextField value={value} onChange={setValue} />
        </FormField>
      )}
      {kind === 'legal-name' && (
        <>
          <FormField label="New legal name" required helper="Used on letters, payslips and statutory filings from the effective date.">
            <TextField value={value} onChange={setValue} />
          </FormField>
          <FormField label="Effective from" required>
            <DatePicker value={new Date(2026, 9, 1)} onChange={() => {}} />
          </FormField>
        </>
      )}
      <FormField label={kind === 'bank' ? 'Cancelled cheque or passbook page' : kind === 'pan' ? 'PAN card' : 'Gazette notification or marriage certificate'} required>
        <FileUpload upload={async () => {}} accept={['.pdf', '.jpg', '.png']} maxSize={5 * 1024 * 1024} />
      </FormField>
      <InlineAlert tone="info">
        {kind === 'bank'
          ? 'HR approves the change and we run a penny drop. Salary goes to the new account after a 3-day cooling period, and we tell your old contact.'
          : 'HR approves this change. We tell your old contact when it is done.'}
      </InlineAlert>
    </div>
  );
}

/** The live page (PPL-32): my own identity, bank and legal-name changes with proof, and where each one stands. */
export interface LiveProfileChange {
  state: 'ready' | 'loading' | 'error';
  onRetry: () => void;
  form: ChangeForm | null;
  /** Requests about me. */
  requests: ProfileRequest[];
  /** Uploads the proof to my documents; resolves to the document id. */
  onProof: (kind: RequestKind, file: File) => Promise<string>;
  onSend: (input: ProfileRequestInput) => Promise<unknown>;
  onCancel: () => void;
}

// The designed three first; the other kinds the API takes follow.
const LIVE_KINDS: { value: RequestKind; label: string }[] = [
  { value: 'bank_salary', label: 'Bank account' },
  { value: 'pan', label: 'PAN' },
  { value: 'legal_name', label: 'Legal name' },
  { value: 'aadhaar', label: 'Aadhaar' },
  { value: 'uan', label: 'UAN' },
  { value: 'esic', label: 'ESIC IP number' },
  { value: 'passport', label: 'Passport' },
  { value: 'bank_reimbursement', label: 'Reimbursement bank account' },
];
const PROOF_LABEL: Partial<Record<RequestKind, string>> = { bank_salary: 'Cancelled cheque or passbook page', bank_reimbursement: 'Cancelled cheque or passbook page', pan: 'PAN card', legal_name: 'Gazette notification or marriage certificate', aadhaar: 'Aadhaar (masked copy)', passport: 'Passport' };
const ROW_LABEL: Record<RequestKind, string> = { bank_salary: 'Salary account', bank_reimbursement: 'Reimbursement account', pan: 'PAN', aadhaar: 'Aadhaar', uan: 'UAN', esic: 'ESIC IP number', legal_name: 'Legal name', passport: 'Passport', bank_international: 'Salary account abroad' };
// The design's labels and messages where it has them; KIND_FIELDS (the record's dialog) for the rest.
const FIELD_LABEL: Record<string, string> = { legalName: 'New legal name' };
const FIELD_CHECK: Record<string, (v: string) => string | null> = {
  pan: (v) => (isPan(v) ? null : 'Enter a 10-character PAN like ABCDE1234F.'),
  ifsc: (v) => (isIfsc(v) ? null : 'Enter an 11-character IFSC like CNRB0001234. The fifth character is zero.'),
};
const shownValue = (kind: RequestKind, v: Record<string, string | null> | null) => {
  if (!v) return 'Not on file';
  if (kind === 'bank_salary' || kind === 'bank_reimbursement') return [v.account, v.ifsc].filter(Boolean).join(' · ');
  if (kind === 'legal_name') return v.legalName ?? '—';
  return [v.value, v.expiresOn ? `expires ${formatDate(new Date(`${v.expiresOn}T00:00:00`))}` : null].filter(Boolean).join(' · ');
};

function RequestCard({ r, now }: { r: ProfileRequest; now: Date }) {
  const at = (iso: string | null) => (iso ? new Date(iso) : undefined);
  const cooling = r.usableFrom && new Date(r.usableFrom) > now;
  return (
    <Card title={`${r.label} change`}>
      <ApprovalTimeline
        now={now}
        steps={[
          { id: 'asked', label: 'Requested', status: 'done', approver: r.mine ? 'You' : (r.requestedBy ?? undefined), at: at(r.requestedAt) },
          { id: 'hr', label: 'HR approval', status: r.status === 'approved' ? 'done' : 'current', approver: r.decidedBy ?? 'HR', at: at(r.decidedAt) },
          ...(r.usableFrom ? [{ id: 'cooling', label: 'Cooling period ends', status: cooling ? ('current' as const) : ('done' as const), approver: formatDate(new Date(r.usableFrom)) }] : []),
        ]}
      />
      {r.status === 'approved' && r.decidedAt && <Text size="sm" tone="secondary" as="p">{`We emailed your old contact on ${formatDate(new Date(r.decidedAt))}. If you didn't ask for this, tell HR now.`}</Text>}
    </Card>
  );
}

function LiveProfileChangeRequest({ today, live, phone }: { today: Date; live: LiveProfileChange; phone?: boolean }) {
  const [kind, setKind] = useState<RequestKind>('bank_salary');
  const [value, setValue] = useState<Record<string, string>>({});
  const [proof, setProof] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [round, setRound] = useState(0);
  const { busy, error, run } = useRun();
  // T2-H: the phone layout (PPL-32 phone): the same form in the phone frame, one full-width Send.
  const frame = (body: ReactNode) => phone ? (
    <PhoneFrame tab="me" title={kind === 'pan' ? 'Change PAN' : kind === 'bank_salary' ? 'Change bank account' : 'Change your details'}>
      {body}
    </PhoneFrame>
  ) : (
    <MeFrame active="Change requests">
      <PageHeader title="Change identity or bank details" description="PAN, bank account and legal name need HR approval with proof. Personal details like address and phone you edit directly on your profile." />
      {body}
    </MeFrame>
  );
  if (live.state === 'error') return frame(<ErrorState title="We couldn't load your details" description="Check your connection and try again." onRetry={live.onRetry} />);
  if (live.state === 'loading' || !live.form) return frame(<ListSkeleton label="Loading your details" />);
  const form = live.form;
  const now = new Date();
  const waiting = live.requests.filter((r) => r.status === 'pending').map((r) => r.kind);
  const open = live.requests.filter((r) => r.status === 'pending' || (r.status === 'approved' && r.usableFrom && new Date(r.usableFrom) > now));
  const fields = KIND_FIELDS[kind];
  const bank = kind === 'bank_salary' || kind === 'bank_reimbursement';
  const proofLabel = form.proofTypes[kind] && PROOF_LABEL[kind];
  const problem = (key: string, v: string) => (FIELD_CHECK[key] ?? fields.find((f) => f.key === key)!.check)(v);
  const errorOf = (key: string) => {
    const v = (value[key] ?? '').trim();
    return v ? problem(key, v) : tried ? 'Fill this in.' : null;
  };
  const proofMissing = Boolean(proofLabel) && form.proofRequired && !proof;
  const ready = fields.every((f) => (value[f.key] ?? '').trim() && !problem(f.key, (value[f.key] ?? '').trim())) && (kind !== 'legal_name' || Boolean(value.effectiveOn)) && !proofMissing;
  const pick = (k: RequestKind) => {
    setKind(k);
    setValue({});
    setProof(null);
    setTried(false);
    setRound((n) => n + 1);
  };
  const send = async () => {
    setTried(true);
    if (!ready) return;
    const ok = await run('send', () => live.onSend({ kind, value: Object.fromEntries(fields.map((f) => [f.key, (value[f.key] ?? '').trim()])), ...(proof ? { proofDocumentId: proof } : {}), ...(kind === 'legal_name' ? { effectiveOn: value.effectiveOn } : {}) }));
    if (ok) pick(kind);
  };
  const days = form.coolingHours / 24;
  const changeTo = (bank ? [value.accountNumber, value.ifsc] : fields.map((f) => value[f.key])).filter(Boolean).join(' · ');
  return frame(
    <div className="yx-ppl__stack">
      {open.map((r) => <RequestCard key={r.id} r={r} now={now} />)}
      {error && (
        <InlineAlert tone="danger" title="That didn't work">
          {error}
        </InlineAlert>
      )}
      <FormField label="What do you want to change?" required>
        <RadioGroup value={kind} onChange={(v) => pick(v as RequestKind)} orientation={phone ? 'vertical' : 'horizontal'} options={LIVE_KINDS.map((k) => ({ ...k, disabled: waiting.includes(k.value), description: waiting.includes(k.value) ? 'A change is already waiting' : undefined }))} />
      </FormField>
      <div className="yx-ppl__form">
        <PlainTable
          label="The change"
          columns={[
            { key: 'f', header: 'Field', rowHeader: true, cell: () => ROW_LABEL[kind] },
            { key: 'now', header: 'Now', cell: () => <span className="yx-mono">{shownValue(kind, form.current[kind])}</span> },
            { key: 'to', header: 'Change to', changed: () => true, cell: () => <span className="yx-mono">{changeTo}</span> },
          ]}
          rows={[kind]}
          getRowId={(k) => k}
        />
        {fields.map((f) =>
          f.date ? (
            <FormField key={f.key} label={f.label} required error={tried && !value[f.key] ? 'Choose the date.' : null}>
              <DatePicker value={value[f.key] ? new Date(`${value[f.key]}T00:00:00`) : null} onChange={(d) => setValue((x) => ({ ...x, [f.key]: d ? dayKey(d) : '' }))} min={today} />
            </FormField>
          ) : (
            <FormField key={f.key} label={FIELD_LABEL[f.key] ?? f.label} required error={errorOf(f.key)} helper={f.key === 'legalName' ? 'Used on letters, payslips and statutory filings from the effective date.' : f.key === 'ifsc' ? (ifscBank(value.ifsc ?? '') ?? undefined) : undefined}>
              <TextField value={value[f.key] ?? ''} onChange={(v) => setValue((x) => ({ ...x, [f.key]: ['pan', 'ifsc', 'passport'].includes(f.key) ? v.toUpperCase() : v }))} inputMode={f.key === 'accountNumber' ? 'numeric' : undefined} autoComplete="off" />
            </FormField>
          ),
        )}
        {kind === 'legal_name' && (
          <FormField label="Effective from" required error={tried && !value.effectiveOn ? 'Choose the date the name changed.' : null}>
            <DatePicker value={value.effectiveOn ? new Date(`${value.effectiveOn}T00:00:00`) : null} onChange={(d) => setValue((x) => ({ ...x, effectiveOn: d ? dayKey(d) : '' }))} max={today} />
          </FormField>
        )}
        {proofLabel && (
          <FormField label={proofLabel} required={form.proofRequired} optional={!form.proofRequired} error={tried && proofMissing ? 'Add the proof.' : null}>
            <FileUpload key={`${kind}-${round}`} upload={async (file) => setProof(await live.onProof(kind, file))} accept={['.pdf', '.jpg', '.png']} maxSize={5 * 1024 * 1024} multiple={false} />
          </FormField>
        )}
        <InlineAlert tone="info">
          {bank
            ? `HR approves the change. ${kind === 'bank_salary' ? 'Salary goes' : 'Reimbursements go'} to the new account ${days > 0 ? `after a ${days}-day cooling period` : 'once it is approved'}, and we tell your old contact.`
            : 'HR approves this change. We tell your old contact when it is done.'}
        </InlineAlert>
      </div>
      {phone ? (
        <Button variant="primary" fullWidth loading={busy === 'send'} onClick={() => void send()}>
          Send for approval
        </Button>
      ) : (
        <div className="yx-ppl__row">
          <Button onClick={live.onCancel}>Cancel</Button>
          <Button variant="primary" loading={busy === 'send'} onClick={() => void send()}>
            Send for approval
          </Button>
        </div>
      )}
    </div>,
  );
}

// PPL-32
export function ProfileChangeRequest(props: { kind?: ProfileChangeKind; submitted?: boolean; today: Date; defaultValue?: string; live?: LiveProfileChange; /** T2-H: the phone layout (ProfileChangePhone). */ phone?: boolean }) {
  return props.live ? <LiveProfileChangeRequest today={props.today} live={props.live} phone={props.phone} /> : <SampleProfileChangeRequest {...props} />;
}

function SampleProfileChangeRequest({ kind: initial = 'bank', submitted = false, today, defaultValue }: { kind?: ProfileChangeKind; submitted?: boolean; today: Date; defaultValue?: string }) {
  const [kind, setKind] = useState<ProfileChangeKind>(initial);
  const [value, setValue] = useState(defaultValue ?? (initial === 'bank' ? '3890 1122 4410' : initial === 'pan' ? 'BRGPR7712K' : 'Divya Raghunathan Iyer'));
  const [ifsc, setIfsc] = useState('SBIN0012765');
  return (
    <MeFrame active="Change requests">
      <PageHeader title="Change identity or bank details" description="PAN, bank account and legal name need HR approval with proof. Personal details like address and phone you edit directly on your profile." />
      {submitted ? (
        <Card title="Bank account change · PCR-2026-0081">
          <ApprovalTimeline
            now={today}
            steps={[
              { id: '1', label: 'Requested', status: 'done', approver: 'You', at: new Date(2026, 8, 28, 15, 10) },
              { id: '2', label: 'HR approval', status: 'done', approver: 'Lakshmi Venkatesan', at: new Date(2026, 8, 28, 16, 12) },
              { id: '3', label: 'Penny drop', status: 'done', approver: 'Account holder: DIVYA RAGHUNATHAN', at: new Date(2026, 8, 28, 16, 13) },
              { id: '4', label: 'Cooling period ends', status: 'current', approver: formatDate(addDays(new Date(2026, 8, 28), 3)) },
            ]}
          />
          <Text size="sm" tone="secondary" as="p">We emailed your old contact on 28 Sep. If you didn't ask for this, tell HR now.</Text>
        </Card>
      ) : (
        <>
          <FormField label="What do you want to change?" required>
            <RadioGroup value={kind} onChange={(v) => setKind(v as ProfileChangeKind)} orientation="horizontal" options={[{ value: 'bank', label: 'Bank account' }, { value: 'pan', label: 'PAN' }, { value: 'legal-name', label: 'Legal name' }]} />
          </FormField>
          <ChangeFields kind={kind} value={value} setValue={setValue} ifsc={ifsc} setIfsc={setIfsc} />
          <div className="yx-ppl__row">
            <Button>Cancel</Button>
            <Button variant="primary">Send for approval</Button>
          </div>
        </>
      )}
    </MeFrame>
  );
}

// PPL-32 · phone
export function ProfileChangePhone({ kind = 'bank', live, today }: { kind?: ProfileChangeKind; /** T2-H: Me › Change requests on a phone, the same form and calls. */ live?: LiveProfileChange; today?: Date }) {
  if (live) return <ProfileChangeRequest today={today ?? new Date()} live={live} phone />;
  return <SampleProfileChangePhone kind={kind} />;
}

function SampleProfileChangePhone({ kind }: { kind: ProfileChangeKind }) {
  const [value, setValue] = useState(kind === 'pan' ? 'BRGPR7712' : '3890 1122 4410');
  const [ifsc, setIfsc] = useState('SBIN0012765');
  return (
    <PhoneFrame tab="me" title={kind === 'bank' ? 'Change bank account' : 'Change PAN'}>
      <ChangeFields kind={kind} value={value} setValue={setValue} ifsc={ifsc} setIfsc={setIfsc} />
      <Button variant="primary" fullWidth>
        Send for approval
      </Button>
    </PhoneFrame>
  );
}

/* ================================================================== PPL-33 my data + who accessed */

const HELD = [
  { what: 'Name, photo, designation, work contact', cls: 'Public' as const, why: 'Directory and collaboration', keep: 'While employed + alumni card' },
  { what: 'Joining date, grade, birthday (day and month)', cls: 'Internal' as const, why: 'Employment records', keep: 'Exit + 8 years' },
  { what: 'Address, personal phone, family, emergency contacts', cls: 'Personal' as const, why: 'Contact, nominations, benefits', keep: 'Exit + 3 years' },
  { what: 'Salary, bank account, PAN, UAN, payslips', cls: 'Confidential' as const, why: 'Payroll and statutory filings', keep: 'Legal minimum (8 years)' },
  { what: 'Aadhaar (masked), health check-up outcome', cls: 'Special' as const, why: 'Identity check, legal health check-up', keep: 'Exit + 1 year' },
];
type Access = (typeof ACCESS_LOG)[number];

/** The live Privacy page (PPL-33): what the company holds about me, my data as a file, who viewed my sensitive data. */
export interface LiveMyData {
  /** 'no-record': the sign-in has no employee record (an admin-only account), so there is no personal data to show. */
  state: 'ready' | 'loading' | 'error' | 'no-record';
  onRetry: () => void;
  log: AccessLog | null;
  onDownload: (format: 'pdf' | 'json') => Promise<unknown>;
  /** PPL-33: ask HR to correct what is wrong (a profile request); the page shows the toast. */
  onCorrect?: (input: CorrectionInput) => Promise<void>;
  /** PPL-33: my nominee for my data rights, and naming or removing them (the page shows the toasts). */
  nominee?: PrivacyNominee | null;
  onNominate?: (input: NomineeInput) => Promise<void>;
  onRemoveNominee?: () => Promise<void>;
  /** DSAR part 1 (answers 3164-3167): my data requests, when the company takes them. */
  requests?: LiveMyDataRequests;
}

/** DSAR part 1: the person's own data requests; the page shows the toasts. */
export interface LiveMyDataRequests {
  enabled: boolean;
  officerContact: string | null;
  /** Part 4: a grievance's answer, with the line naming the Data Protection Board of India. */
  requests: { id: string; ref: string; kind: string; status: string; outcome: string | null; receivedAt: string; dueOn: string | null; canConfirm: boolean; canDownload: boolean; reply?: GrievanceReply | null }[];
  onAsk: (input: { kind: string; note?: string }) => Promise<void>;
  onConfirm: (id: string) => Promise<void>;
  onAnswer: (id: string, format: 'pdf' | 'json') => Promise<unknown>;
}
const ASK_KINDS = [
  { value: 'access', label: 'A copy of my data' },
  { value: 'correction', label: 'Correct or complete my data' },
  { value: 'erasure', label: 'Erase my data' },
  { value: 'consent_withdrawal', label: 'Withdraw a consent' },
  { value: 'grievance', label: 'A complaint about how my data was handled' },
];
/** DSAR part 4: the answer to a complaint, and where else the person may complain. */
export interface GrievanceReply {
  text: string;
  board: string;
}

/** DSAR part 4: reads a grievance's answer (Me › Privacy and the candidate portal). */
export function GrievanceReplyDialog({ refNo, reply, onOpenChange }: { refNo: string; reply: GrievanceReply; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open onOpenChange={onOpenChange} title={`Answer to ${refNo}`} size="md" footer={<Button variant="primary" onClick={() => onOpenChange(false)}>Close</Button>}>
      <div className="yx-ppl__stack">
        <RichTextEditor readOnly value={reply.text} aria-label="The answer" />
        <InlineAlert tone="info" title="Not satisfied?">
          {reply.board}
        </InlineAlert>
      </div>
    </Dialog>
  );
}
const REQ_STATUS: Record<string, string> = { verifying_identity: 'Confirm it is yours', collecting: 'Being collected', response_ready: 'Answer ready', closed: 'Closed' };

function AskDialog({ onOpenChange, onAsk }: { onOpenChange: (o: boolean) => void; onAsk: LiveMyDataRequests['onAsk'] }) {
  const [kind, setKind] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const { run, busy, error } = useRun();
  const early = useTooEarly(!kind ? [{ fieldId: 'dr-kind', message: 'Choose what you are asking for.' }] : []);
  const send = () => !early.stop() && void run('ask', async () => (await onAsk({ kind: kind!, ...(note.trim() ? { note: note.trim() } : {}) }), onOpenChange(false)));
  return (
    <Dialog
      open
      onOpenChange={onOpenChange}
      title="Make a data request"
      size="md"
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" loading={busy === 'ask'} onClick={send}>
            Send request
          </Button>
        </>
      }
    >
      <div className="yx-ppl__stack">
        <Text as="p">The privacy officer answers within the time your company sets. You are signed in, so the clock starts now.</Text>
        <FormField id="dr-kind" label="I am asking for" required error={early.errorOf('dr-kind')}>
          <Select aria-label="I am asking for" options={ASK_KINDS} value={kind} onChange={setKind} />
        </FormField>
        <FormField id="dr-note" label="Details" helper="Optional. Only the people who handle data requests read it.">
          <TextArea rows={3} value={note} onChange={setNote} maxLength={2000} />
        </FormField>
        {error && <InlineAlert tone="danger" title="Not sent">{error}</InlineAlert>}
      </div>
    </Dialog>
  );
}

function MyRequests({ live }: { live: LiveMyDataRequests }) {
  const [asking, setAsking] = useState(false);
  const [reading, setReading] = useState<LiveMyDataRequests['requests'][number] | null>(null);
  const { run, busy, error } = useRun();
  const cols: TableColumn<LiveMyDataRequests['requests'][number]>[] = [
    { key: 'ref', header: 'Reference', type: 'id', value: (r) => r.ref },
    { key: 'kind', header: 'Request', value: (r) => ASK_KINDS.find((k) => k.value === r.kind)?.label ?? r.kind },
    { key: 'received', header: 'Asked on', type: 'date', value: (r) => new Date(r.receivedAt) },
    { key: 'due', header: 'Answer due', value: (r) => (r.dueOn ? formatDate(new Date(`${r.dueOn}T00:00:00`)) : '—') },
    { key: 'status', header: 'Status', type: 'status', value: (r) => (r.outcome === 'refused' ? 'Refused' : (REQ_STATUS[r.status] ?? r.status)), statusTone: (v) => (v === 'Answer ready' ? 'success' : v === 'Refused' ? 'neutral' : v === 'Closed' ? 'success' : 'warning') },
    {
      key: 'act',
      header: 'Action',
      value: () => '',
      width: 200,
      render: (r) =>
        r.canConfirm ? (
          <Button size="sm" loading={busy === r.id} onClick={() => void run(r.id, () => live.onConfirm(r.id))}>
            It is mine, start it
          </Button>
        ) : r.canDownload ? (
          <Button size="sm" icon={Download} loading={busy === r.id} onClick={() => void run(r.id, () => live.onAnswer(r.id, 'pdf'))}>
            Download answer
          </Button>
        ) : r.reply ? (
          <Button size="sm" onClick={() => setReading(r)}>
            Read answer
          </Button>
        ) : null,
    },
  ];
  return (
    <div className="yx-ppl__stack">
      {live.enabled ? (
        <div className="yx-ppl__row">
          <Text as="p">Ask for a copy of your data, a correction, erasure, to withdraw a consent, or complain about how it was handled. Answers are downloaded here, signed in.</Text>
          <Button variant="primary" onClick={() => setAsking(true)}>
            Make a data request
          </Button>
        </div>
      ) : (
        <InlineAlert tone="info" title="Your company does not take data requests here yet">
          {live.officerContact ? `Write to the privacy officer: ${live.officerContact}.` : 'Ask HR for the privacy officer.'} You can still download your data on My data.
        </InlineAlert>
      )}
      {error && <InlineAlert tone="danger" title="That didn't work">{error}</InlineAlert>}
      <DataTable label="My data requests" columns={cols} rows={live.requests} getRowId={(r) => r.id} cardSummary empty={<EmptyState title="No data requests" description="Requests you make, or that the privacy officer logs for you, appear here." />} />
      {asking && <AskDialog onOpenChange={setAsking} onAsk={live.onAsk} />}
      {reading?.reply && <GrievanceReplyDialog refNo={reading.ref} reply={reading.reply} onOpenChange={(o) => !o && setReading(null)} />}
    </div>
  );
}

/* PPL-33 · Request a correction and Nominate someone (the design's two buttons under "What we hold"). */
export type CorrectionField = 'public' | 'internal' | 'personal' | 'confidential' | 'special';
export interface CorrectionInput {
  correctionField: CorrectionField;
  correctionText: string;
}
export interface PrivacyNominee {
  name: string;
  relation: string;
  email: string | null;
  phone: string | null;
  since: string;
}
export interface NomineeInput {
  name: string;
  relation: string;
  email?: string;
  phone?: string;
}
const CORRECTION_OPTIONS: { value: CorrectionField; label: string }[] = [
  { value: 'public', label: 'Name, photo, designation, work contact' },
  { value: 'internal', label: 'Joining date, grade, birthday' },
  { value: 'personal', label: 'Address, personal phone, family, emergency contacts' },
  { value: 'confidential', label: 'Salary, bank account, PAN, UAN, payslips' },
  { value: 'special', label: 'Aadhaar, background check reports' },
];

function CorrectionDialog({ open, onOpenChange, onCorrect }: { open: boolean; onOpenChange: (o: boolean) => void; onCorrect?: (input: CorrectionInput) => Promise<void> }) {
  const [field, setField] = useState<CorrectionField | null>(null);
  const [text, setText] = useState('');
  const { run, busy, error } = useRun();
  const early = useTooEarly([...(!field ? [{ fieldId: 'pc-field', message: 'Choose what is wrong.' }] : []), ...(text.trim().length < 3 ? [{ fieldId: 'pc-text', message: 'Say what is wrong and what it should be.' }] : [])]);
  const send = () => !early.stop() && void run('correct', async () => (await onCorrect?.({ correctionField: field!, correctionText: text.trim() }), onOpenChange(false)));
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Request a correction"
      size="md"
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" loading={busy === 'correct'} onClick={send}>
            Send to HR
          </Button>
        </>
      }
    >
      <div className="yx-ppl__stack">
        <Text as="p">HR checks it and fixes it where it is kept. You see the answer in Change requests.</Text>
        <FormField id="pc-field" label="What is wrong" required error={early.errorOf('pc-field')}>
          <Select aria-label="What is wrong" options={CORRECTION_OPTIONS} value={field} onChange={(v) => setField(v as CorrectionField)} />
        </FormField>
        <FormField id="pc-text" label="What it should be" required helper="For example: my joining date is 6 Jan 2020, not 7 Jan." error={early.errorOf('pc-text')}>
          <TextArea rows={3} value={text} onChange={setText} maxLength={500} />
        </FormField>
        {error && <InlineAlert tone="danger" title="Not sent">{error}</InlineAlert>}
      </div>
    </Dialog>
  );
}

function NomineeDialog({ open, onOpenChange, current, onNominate }: { open: boolean; onOpenChange: (o: boolean) => void; current?: PrivacyNominee | null; onNominate?: (input: NomineeInput) => Promise<void> }) {
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const { run, busy, error } = useRun();
  const badEmail = email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const badPhone = phone.trim() && !/^\+?[0-9]{8,15}$/.test(phone.replace(/[\s-]/g, ''));
  const early = useTooEarly([
    ...(name.trim().length < 2 ? [{ fieldId: 'pn-name', message: 'Give their full name.' }] : []),
    ...(relation.trim().length < 2 ? [{ fieldId: 'pn-rel', message: 'Say who they are to you.' }] : []),
    ...(!email.trim() && !phone.trim() ? [{ fieldId: 'pn-email', message: 'Give an email or a phone number to reach them.' }] : []),
    ...(badEmail ? [{ fieldId: 'pn-email', message: 'Enter an email like name@example.com.' }] : []),
    ...(badPhone ? [{ fieldId: 'pn-phone', message: 'Enter 8 to 15 digits, with + and the country code if abroad.' }] : []),
  ]);
  const send = () =>
    !early.stop() &&
    void run('nominate', async () => (await onNominate?.({ name: name.trim(), relation: relation.trim(), ...(email.trim() ? { email: email.trim() } : {}), ...(phone.trim() ? { phone: phone.replace(/[\s-]/g, '') } : {}) }), onOpenChange(false)));
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Nominate someone"
      size="md"
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" loading={busy === 'nominate'} onClick={send}>
            {current ? 'Replace nominee' : 'Save nominee'}
          </Button>
        </>
      }
    >
      <div className="yx-ppl__stack">
        <Text as="p">The person who can use your rights over your data if you die or cannot act yourself (DPDP Act 2023). {current ? `This replaces ${current.name}.` : ''}</Text>
        <FormField id="pn-name" label="Full name" required error={early.errorOf('pn-name')}>
          <TextField value={name} onChange={setName} maxLength={100} />
        </FormField>
        <FormField id="pn-rel" label="Relation to you" required helper="For example: sister, spouse, friend." error={early.errorOf('pn-rel')}>
          <TextField value={relation} onChange={setRelation} maxLength={40} />
        </FormField>
        <FormField id="pn-email" label="Email" error={early.errorOf('pn-email')}>
          <TextField value={email} onChange={setEmail} maxLength={254} />
        </FormField>
        <FormField id="pn-phone" label="Phone" helper="An email or a phone is needed." error={early.errorOf('pn-phone')}>
          <TextField value={phone} onChange={setPhone} maxLength={20} />
        </FormField>
        {error && <InlineAlert tone="danger" title="Not saved">{error}</InlineAlert>}
      </div>
    </Dialog>
  );
}

/** The current nominee, under the buttons; Remove asks first. */
function NomineeNote({ nominee, onRemove }: { nominee: PrivacyNominee; onRemove?: () => Promise<void> }) {
  return (
    <InlineAlert tone="info" title={`Your nominee: ${nominee.name} (${nominee.relation})`}>
      {[nominee.email, nominee.phone].filter(Boolean).join(' · ')} · since {formatDate(new Date(nominee.since))}
      {onRemove && (
        <ConfirmDialog trigger={<Button size="sm">Remove nominee</Button>} title="Remove your nominee?" consequence={`${nominee.name} can no longer act for you on your data.`} confirmLabel="Remove nominee" destructive onConfirm={onRemove} />
      )}
    </InlineAlert>
  );
}
type LiveAccess = AccessLog['entries'][number];

// What the record holds (P02 classes). The design's Special row named a health check-up, which YukthiX does not hold.
const LIVE_HELD = HELD.map((h) => (h.cls === 'Special' ? { ...h, what: 'Aadhaar (masked), background check reports', why: 'Identity check, background check' } : h));

/** PPL-33: how long a class is kept, from the company's retention settings ("Exit + 3 years"). */
function keepText(cls: (typeof HELD)[number]['cls'], r: NonNullable<AccessLog['retention']>) {
  const after = (n: number) => (n === 0 ? 'Deleted when you leave' : `Exit + ${n} ${n === 1 ? 'year' : 'years'}`);
  if (cls === 'Public') return 'While you work here';
  if (cls === 'Confidential') return `${r.confidential} years (pay and tax records)`;
  return after(cls === 'Internal' ? r.internal : cls === 'Personal' ? r.personal : r.special);
}

function LiveMyDataScreen({ live, tab }: { live: LiveMyData; tab: 'data' | 'requests' | 'access' }) {
  const [t, setT] = useState<'data' | 'requests' | 'access'>(tab);
  const { busy, error, run } = useRun();
  const [asking, setAsking] = useState<'correct' | 'nominate' | null>(null);
  const log = live.log;
  const cols: TableColumn<LiveAccess>[] = [
    { key: 'who', header: 'Who', type: 'person', value: (r) => r.who, person: (r) => ({ name: r.who, secondary: r.role ?? undefined }), width: 240 },
    { key: 'what', header: 'What they viewed', value: (r) => r.what, width: 200 },
    { key: 'why', header: 'Context', value: (r) => r.context, width: 280 },
    { key: 'at', header: 'When', value: (r) => r.at, render: (r) => `${formatDate(new Date(r.at))}, ${new Date(r.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })}`, width: 200 },
  ];
  return (
    <MeFrame active="Privacy">
      <PageHeader title="Privacy" description={`What ${log?.company ?? 'your company'} holds about you, and who viewed your Confidential or Special data.`} />
      {live.state === 'no-record' ? (
        <EmptyState title="You have no employee record here" description="Your sign-in is not linked to an employee, so the company holds no personal data about you to show. Ask HR to link your sign-in if this is wrong." />
      ) : live.state === 'error' ? (
        <ErrorState title="We couldn't load your privacy page" description="Check your connection and try again." onRetry={live.onRetry} />
      ) : live.state === 'loading' || !log ? (
        <ListSkeleton label="Loading your privacy page" />
      ) : (
        <Tabs value={t} onValueChange={(v) => setT(v as 'data' | 'requests' | 'access')}>
          <TabsList aria-label="Privacy">
            <TabsTrigger value="data">My data</TabsTrigger>
            {live.requests && (
              <TabsTrigger value="requests" count={live.requests.requests.filter((r) => r.status !== 'closed').length || undefined}>
                My requests
              </TabsTrigger>
            )}
            <TabsTrigger value="access" count={log.enabled ? log.entries.length : undefined}>
              Who accessed my data
            </TabsTrigger>
          </TabsList>
          <TabsContent value="data">
            <div className="yx-ppl__stack">
              <PlainTable
                label="What we hold"
                columns={[
                  { key: 'what', header: 'What we hold', cell: (h: (typeof LIVE_HELD)[number]) => h.what },
                  { key: 'cls', header: 'Class', cell: (h: (typeof LIVE_HELD)[number]) => <ClassBadge cls={h.cls} /> },
                  { key: 'why', header: 'Why', cell: (h: (typeof LIVE_HELD)[number]) => h.why },
                  ...(log.retention ? [{ key: 'keep', header: 'How long', cell: (h: (typeof LIVE_HELD)[number]) => keepText(h.cls, log.retention!) }] : []),
                ]}
                rows={LIVE_HELD}
                getRowId={(h) => h.what}
              />
              {error && (
                <InlineAlert tone="danger" title="That didn't work">
                  {error}
                </InlineAlert>
              )}
              <div className="yx-ppl__row">
                <Button icon={Download} loading={busy === 'pdf'} onClick={() => void run('pdf', () => live.onDownload('pdf'))}>
                  Download my data (PDF)
                </Button>
                <Button icon={Download} loading={busy === 'json'} onClick={() => void run('json', () => live.onDownload('json'))}>
                  Download my data (JSON)
                </Button>
                {live.onNominate && <Button onClick={() => setAsking('nominate')}>Nominate someone</Button>}
                {live.onCorrect && (
                  <Button variant="primary" onClick={() => setAsking('correct')}>
                    Request a correction
                  </Button>
                )}
              </div>
              {live.nominee && <NomineeNote nominee={live.nominee} onRemove={live.onRemoveNominee} />}
              <Text size="sm" tone="secondary" as="p">Requests are answered within the legal time limit. Data we must keep by law (payroll, tax) stays even if you ask for erasure; we tell you what and why.</Text>
            </div>
            {asking === 'correct' && <CorrectionDialog open onOpenChange={(o) => !o && setAsking(null)} onCorrect={live.onCorrect} />}
            {asking === 'nominate' && <NomineeDialog open onOpenChange={(o) => !o && setAsking(null)} current={live.nominee} onNominate={live.onNominate} />}
          </TabsContent>
          {live.requests && (
            <TabsContent value="requests">
              <MyRequests live={live.requests} />
            </TabsContent>
          )}
          <TabsContent value="access">
            {!log.enabled ? (
              <InlineAlert tone="info" title="Your company has turned this view off">Every view of your Confidential and Special data is still recorded. If the view is turned back on, you'll see the full history.</InlineAlert>
            ) : (
              <div className="yx-ppl__stack">
                <Text as="p">People who viewed your Confidential or Special data. Automatic payroll processing isn't listed.</Text>
                <DataTable label="Who accessed my data" columns={cols} rows={log.entries} getRowId={(r) => r.id} cardSummary empty={<EmptyState title="No one has viewed your sensitive data" description="Views by HR, payroll or your manager appear here." />} />
              </div>
            )}
          </TabsContent>
        </Tabs>
      )}
    </MeFrame>
  );
}

// PPL-33
export function MyDataScreen(props: { tab?: 'data' | 'requests' | 'access'; viewOff?: boolean; live?: LiveMyData; dialog?: 'correct' | 'nominate' }) {
  return props.live ? <LiveMyDataScreen live={props.live} tab={props.tab ?? 'data'} /> : <SampleMyDataScreen {...props} tab={props.tab === 'requests' ? 'data' : props.tab} />;
}

function SampleMyDataScreen({ tab = 'data', viewOff = false, dialog }: { tab?: 'data' | 'access'; viewOff?: boolean; dialog?: 'correct' | 'nominate' }) {
  const [t, setT] = useState(tab);
  const [asking, setAsking] = useState<'correct' | 'nominate' | null>(dialog ?? null);
  const cols: TableColumn<Access>[] = [
    { key: 'who', header: 'Who', type: 'person', value: (r) => r.who, person: (r) => ({ name: r.who, secondary: r.role }), width: 240 },
    { key: 'what', header: 'What they viewed', value: (r) => r.what, width: 200 },
    { key: 'why', header: 'Context', value: (r) => r.why, width: 280 },
    { key: 'at', header: 'When', value: (r) => r.at, render: (r) => `${formatDate(r.at)}, ${r.at.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })}`, width: 200 },
  ];
  return (
    <MeFrame active="Privacy">
      <PageHeader title="Privacy" description="What Kaveri Foods holds about you, and who viewed your Confidential or Special data." />
      <Tabs value={t} onValueChange={(v) => setT(v as 'data' | 'access')}>
        <TabsList aria-label="Privacy">
          <TabsTrigger value="data">My data</TabsTrigger>
          <TabsTrigger value="access" count={viewOff ? undefined : ACCESS_LOG.length}>
            Who accessed my data
          </TabsTrigger>
        </TabsList>
        <TabsContent value="data">
          <div className="yx-ppl__stack">
            <PlainTable
              label="What we hold"
              columns={[
                { key: 'what', header: 'What we hold', cell: (h: (typeof HELD)[number]) => h.what },
                { key: 'cls', header: 'Class', cell: (h: (typeof HELD)[number]) => <ClassBadge cls={h.cls} /> },
                { key: 'why', header: 'Why', cell: (h: (typeof HELD)[number]) => h.why },
                { key: 'keep', header: 'How long', cell: (h: (typeof HELD)[number]) => h.keep },
              ]}
              rows={HELD}
              getRowId={(h) => h.what}
            />
            <div className="yx-ppl__row">
              <Button icon={Download}>Download my data (PDF)</Button>
              <Button icon={Download}>Download my data (JSON)</Button>
              <Button onClick={() => setAsking('nominate')}>Nominate someone</Button>
              <Button variant="primary" onClick={() => setAsking('correct')}>
                Request a correction
              </Button>
            </div>
            {asking === 'correct' && <CorrectionDialog open onOpenChange={(o) => !o && setAsking(null)} onCorrect={async () => {}} />}
            {asking === 'nominate' && <NomineeDialog open onOpenChange={(o) => !o && setAsking(null)} onNominate={async () => {}} />}
            <Text size="sm" tone="secondary" as="p">Requests are answered within the legal time limit. Data we must keep by law (payroll, tax) stays even if you ask for erasure; we tell you what and why.</Text>
          </div>
        </TabsContent>
        <TabsContent value="access">
          {viewOff ? (
            <InlineAlert tone="info" title="Your company has turned this view off">Every view of your Confidential and Special data is still recorded. If the view is turned back on, you'll see the full history.</InlineAlert>
          ) : (
            <div className="yx-ppl__stack">
              <Text as="p">People who viewed your Confidential or Special data. Automatic payroll processing isn't listed.</Text>
              <DataTable label="Who accessed my data" columns={cols} rows={ACCESS_LOG} getRowId={(r) => r.id} empty={<EmptyState title="No one has viewed your sensitive data" description="Views by HR, payroll or your manager appear here." />} />
              <div>
                <Button>Report a concern</Button>
              </div>
            </div>
          )}
        </TabsContent>
      </Tabs>
    </MeFrame>
  );
}

// PPL-33 · phone
/** T2-H: the live access log (Me › Privacy's own call) and Download my data. */
export interface LiveWhoAccessed {
  state: LiveMyData['state'];
  onRetry: () => void;
  log: AccessLog | null;
  onDownload: (format: 'pdf' | 'json') => Promise<unknown>;
}

/** DSAR part 4: my data requests on a phone (Me › Privacy › "Correct or erase" row of the MOB Privacy design): ask,
 * confirm it is mine, download or read the answer. The table shows as cards at phone width. */
export function MyDataRequestsPhone({ live }: { live?: LiveMyDataRequests }) {
  return (
    <PhoneFrame tab="me" title="My data requests">
      {live ? <MyRequests live={live} /> : <ListSkeleton label="Loading your data requests" />}
    </PhoneFrame>
  );
}

export function WhoAccessedPhone({ live }: { live?: LiveWhoAccessed } = {}) {
  const run = useRun();
  if (live)
    return (
      <PhoneFrame tab="me" title="Who accessed my data">
        {live.state === 'loading' ? (
          <ListSkeleton label="Loading the access log" />
        ) : live.state === 'error' ? (
          <ErrorState title="We couldn't load who accessed your data." description="Try again in a moment." onRetry={live.onRetry} />
        ) : live.state === 'no-record' ? (
          <EmptyState compact title="You have no employee record here." />
        ) : live.log && live.log.entries.length ? (
          <ul className="yx-ppl__phone-list" aria-label="Access log">
            {live.log.entries.map((a) => (
              <li key={a.id} className="yx-ppl__phone-row">
                <div className="yx-ppl__phone-btn">
                  <span>
                    <strong>{a.who}</strong> viewed {a.what.toLowerCase()}
                    <Text size="sm" tone="secondary" as="div">{[a.role, a.context, formatDate(new Date(a.at))].filter(Boolean).join(' · ')}</Text>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState compact title="No one has viewed your sensitive data." description="Views of your pay, identity, bank details and Confidential documents show here." />
        )}
        {run.error && <InlineAlert tone="danger" title="Not downloaded">{run.error}</InlineAlert>}
        <Button fullWidth icon={Download} loading={run.busy === 'pdf'} onClick={() => void run.run('pdf', () => live.onDownload('pdf'))}>
          Download my data
        </Button>
      </PhoneFrame>
    );
  return (
    <PhoneFrame tab="me" title="Who accessed my data">
      <ul className="yx-ppl__phone-list" aria-label="Access log">
        {ACCESS_LOG.map((a) => (
          <li key={a.id} className="yx-ppl__phone-row">
            <div className="yx-ppl__phone-btn">
              <span>
                <strong>{a.who}</strong> viewed {a.what.toLowerCase()}
                <Text size="sm" tone="secondary" as="div">{a.role} · {formatDate(a.at)}</Text>
              </span>
            </div>
          </li>
        ))}
      </ul>
      <Button fullWidth icon={Download}>
        Download my data
      </Button>
    </PhoneFrame>
  );
}

/* ================================================================== PPL-38 disability declaration */

const RPWD = ['Locomotor disability', 'Low vision', 'Blindness', 'Hard of hearing', 'Deaf', 'Specific learning disability', 'Autism spectrum disorder', 'Intellectual disability', 'Mental illness', 'Multiple disabilities', 'Other benchmark disability'];

export type DisabilityAnswer = 'yes' | 'no' | 'skip';
export interface DisabilityInput {
  consent: true;
  answer: DisabilityAnswer;
  category?: string;
  percent?: number;
  certificateDocumentId?: string;
  adjustments?: string;
}
/** PPL-38 live, the person's own declaration. */
export interface LiveDisability {
  state: 'loading' | 'error' | 'ready';
  onRetry: () => void;
  company: string;
  declaration: { answer: DisabilityAnswer; category?: string; percent?: number; adjustments?: string | null; consentAt: Date; certificate: { status: string; validUntil: Date | null; rejectReason?: string | null } | null } | null;
  /** Stores the certificate in my documents; resolves to its id. */
  onUpload: (file: File, validUntil: string | null) => Promise<string>;
  /** A rejected certificate uploaded again (it goes back to HR); the page shows the toast. */
  onUploadAgain?: (file: File) => Promise<void>;
  /** The page shows the success toast. */
  onSave: (input: DisabilityInput) => Promise<void>;
  onWithdraw: () => Promise<void>;
  onSkip: () => void;
}
/** PPL-38 live, the HR diversity role's list. */
export interface LiveDisabilityList {
  state: 'loading' | 'error' | 'ready';
  onRetry: () => void;
  rows: { employeeId: string; name: string; category: string; percent: number; validUntil: Date | null; verified: boolean; expiringSoon: boolean; certificate: { status: string } | null }[];
  /** Opens the certificate (each look is recorded). */
  onOpen: (employeeId: string) => void;
  /** The page shows the toasts. */
  onVerify: (employeeId: string) => Promise<void>;
  onReject: (employeeId: string, reason: string) => Promise<void>;
}

/** What the HR list says about a certificate. */
const certStatus = (status: string | undefined, expiringSoon: boolean) => (status === 'verified' ? (expiringSoon ? 'Expiring' : 'Verified') : status === 'rejected' ? 'Rejected' : 'To verify');

const ANSWER_LABEL: Record<DisabilityAnswer, string> = { yes: 'Yes', no: 'No', skip: 'Prefer not to say' };

/** A designated person's declarations pages, all under Me › Declarations (founder 28 Oct 2026). */
export type DeclarationsPage = 'disability' | 'annual' | 'preclearance';
export function DeclarationsSwitch({ value, onChange, due }: { value: DeclarationsPage; onChange: (p: DeclarationsPage) => void; due?: number }) {
  return (
    <Segment
      label="Declarations"
      value={value}
      onChange={onChange}
      options={[
        { value: 'disability', label: 'Disability' },
        { value: 'annual', label: due ? `Annual declarations (${due} due)` : 'Annual declarations' },
        { value: 'preclearance', label: 'Trading pre-clearance' },
      ]}
    />
  );
}

function DisabilityFields({ consent, setConsent, company = 'Kaveri Foods', live }: { consent: boolean; setConsent: (b: boolean) => void; company?: string; live?: { form: DisabilityForm; set: (f: Partial<DisabilityForm>) => void; errorOf: (id: string) => string | undefined; onUpload: LiveDisability['onUpload'] } }) {
  const f = live?.form;
  return (
    <div className="yx-ppl__form">
      <InlineAlert tone="info" title="This is voluntary">
        You can skip it or withdraw it at any time. It is Special data: you, the HR diversity role and payroll (only the ESI flag it needs) can see it. Your manager never does. Reports show only totals.
      </InlineAlert>
      <Checkbox id="ds-consent" checked={consent} onChange={setConsent} label={`I agree ${company} may record this to provide reasonable adjustments and apply the correct ESI ceiling`} description="Read the notice: how we use disability data" />
      <FormField id="ds-answer" label="Do you have a disability you want to declare?" required>
        <RadioGroup value={f ? f.answer : 'yes'} onChange={(v) => live?.set({ answer: v as DisabilityAnswer })} disabled={!consent} orientation="horizontal" options={(['yes', 'no', 'skip'] as const).map((value) => ({ value, label: ANSWER_LABEL[value] }))} />
      </FormField>
      {(!f || f.answer === 'yes') && (
        <>
          <FormField id="ds-category" label="Category (RPwD Act 2016)" required error={live?.errorOf('ds-category')}>
            <Select aria-label="Category (RPwD Act 2016)" options={RPWD.map((x) => ({ value: x, label: x }))} value={f ? f.category : 'Locomotor disability'} onChange={(v) => live?.set({ category: v })} disabled={!consent} />
          </FormField>
          <FormField id="ds-percent" label="Percentage on the certificate" required error={live?.errorOf('ds-percent')}>
            <NumberField value={f ? f.percent : 45} onChange={(v) => live?.set({ percent: v })} disabled={!consent} suffix="%" />
          </FormField>
          {live && (
            <FormField id="ds-valid" label="Certificate valid until" optional helper="Leave it empty if the certificate has no end date. Choose it before you upload.">
              <DatePicker value={f!.validUntil} onChange={(v) => live.set({ validUntil: v })} disabled={!consent} aria-label="Certificate valid until" />
            </FormField>
          )}
          <FormField id="ds-cert" label="Disability certificate (UDID or medical board)" required helper={live ? undefined : 'Valid until'} error={live?.errorOf('ds-cert')}>
            <FileUpload
              multiple={false}
              upload={async (file) => {
                if (live) live.set({ certificateId: await live.onUpload(file, f!.validUntil ? dayKey(f!.validUntil) : null) });
              }}
              accept={['.pdf', '.jpg', '.png']}
              maxSize={5 * 1024 * 1024}
              disabled={!consent}
            />
          </FormField>
          <FormField id="ds-adjust" label="Reasonable adjustments you need" optional>
            {f ? <TextArea rows={2} value={f.adjustments} onChange={(v) => live!.set({ adjustments: v })} maxLength={500} disabled={!consent} /> : <TextArea rows={2} defaultValue="Ground-floor workstation near the lift; flexible start on physiotherapy days." disabled={!consent} />}
          </FormField>
        </>
      )}
      {!live && <a href="#eop">Equal opportunity policy</a>}
    </div>
  );
}

interface DisabilityForm {
  answer: DisabilityAnswer;
  category: string | null;
  percent: number | null;
  validUntil: Date | null;
  certificateId: string | null;
  adjustments: string;
}

/** Pressed before the consent box is ticked: say so and take the person to it. */
const noConsent = (say: (why: string) => void) => {
  say('Tick the consent box first. Nothing is recorded without it.');
  document.getElementById('ds-consent')?.focus();
};

// PPL-38
export function DisabilityDeclaration({ declared = false, persona = 'emp', live, liveList, switcher, phone }: { declared?: boolean; persona?: 'emp' | 'hr'; live?: LiveDisability; liveList?: LiveDisabilityList; switcher?: ReactNode; /** T2-H: the person's own form in the phone layout (DisabilityPhone). */ phone?: boolean }) {
  const [consent, setConsent] = useState(declared);
  const [form, setForm] = useState<DisabilityForm>({ answer: 'yes', category: null, percent: null, validUntil: null, certificateId: null, adjustments: '' });
  const [withdrawing, setWithdrawing] = useState(false);
  const errors: FormErrorItem[] =
    form.answer === 'yes'
      ? [
          ...(!form.category ? [{ fieldId: 'ds-category', message: 'Choose the category.' }] : []),
          ...(!form.percent || form.percent < 1 || form.percent > 100 ? [{ fieldId: 'ds-percent', message: 'Enter the percentage, from 1 to 100.' }] : []),
          ...(!form.certificateId ? [{ fieldId: 'ds-cert', message: 'Upload the certificate.' }] : []),
        ]
      : [];
  const sv = useSaveErrors(errors);
  const { run, busy, error } = useRun();
  const { say, toast } = useSay();
  // PPL-38 HR: the certificate being rejected, and why (the person sees the reason).
  const [rejecting, setRejecting] = useState<{ id: string; n: string } | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectTried, setRejectTried] = useState(false);
  if (persona === 'hr') {
    const rows = liveList
      ? liveList.rows.map((r) => ({ id: r.employeeId, n: r.name, c: `${r.category} · ${r.percent}%`, v: r.validUntil ? formatDate(r.validUntil) : 'No end date', s: certStatus(r.certificate?.status, r.expiringSoon), cert: Boolean(r.certificate) }))
      : [
          { id: '1', n: 'Divya Raghunathan', c: 'Locomotor disability · 45%', v: '14 Mar 2031', s: 'Verified', cert: true },
          { id: '2', n: 'Joseph Mathew', c: 'Hard of hearing · 50%', v: '2 Nov 2026', s: 'Expiring', cert: true },
          { id: '3', n: 'Meena Iyer', c: 'Low vision · 40%', v: 'No end date', s: 'To verify', cert: true },
        ];
    const reasonError = rejectTried && !rejectReason.trim() ? 'Say why, so the person can upload the right certificate.' : undefined;
    const reject = () => {
      setRejectTried(true);
      if (!rejectReason.trim() || !rejecting) return;
      if (!liveList) return setRejecting(null);
      void run('reject', () => liveList.onReject(rejecting.id, rejectReason.trim())).then((ok) => ok && setRejecting(null));
    };
    return (
      <PeopleFrame active="Declarations">
        <PageHeader title="Disability declarations" description="Special class. Visible to the HR diversity role; payroll sees only the ESI flag. Managers never see this." status={<Badge tone="danger">Special</Badge>} />
        <InlineAlert tone="info">Totals in reports are hidden for groups under 5 people.</InlineAlert>
        {liveList?.state === 'error' ? (
          <ErrorState title="We couldn't load the declarations" description="Check your connection and try again." onRetry={liveList.onRetry} />
        ) : liveList?.state === 'loading' ? (
          <ListSkeleton label="Loading the declarations" />
        ) : (
          <DataTable
            label="Declarations"
            columns={[
              { key: 'n', header: 'Employee', type: 'person', value: (r: { n: string }) => r.n, person: (r: { n: string }) => ({ name: r.n }), width: 220 },
              { key: 'c', header: 'Category', value: (r: { c: string }) => r.c, width: 220 },
              { key: 'v', header: 'Certificate valid to', value: (r: { v: string }) => r.v, width: 180 },
              { key: 's', header: 'Status', type: 'status', value: (r: { s: string }) => r.s, statusTone: (v) => (v === 'Verified' ? 'success' : v === 'Rejected' ? 'danger' : 'warning'), width: 140 },
            ]}
            rows={rows}
            getRowId={(r) => r.id}
            rowActions={(r) =>
              r.cert ? (
                <>
                  <MenuItem icon={FileText} onSelect={() => liveList?.onOpen(r.id)}>
                    Open certificate
                  </MenuItem>
                  {r.s === 'To verify' && (
                    <MenuItem icon={ShieldCheck} onSelect={() => liveList && void run('verify', () => liveList.onVerify(r.id))}>
                      Verify
                    </MenuItem>
                  )}
                  {r.s === 'To verify' && (
                    <MenuItem destructive onSelect={() => (setRejecting(r), setRejectReason(''), setRejectTried(false))}>
                      Reject
                    </MenuItem>
                  )}
                </>
              ) : null
            }
            empty={<EmptyState title="No declarations" description="People declare a disability themselves, in Me › Declarations. It is voluntary." />}
          />
        )}
        <Dialog
          open={rejecting !== null}
          onOpenChange={(o) => !o && setRejecting(null)}
          title={`Reject ${rejecting?.n ?? ''}'s certificate?`}
          size="md"
          footer={
            <>
              <Button onClick={() => setRejecting(null)}>Cancel</Button>
              <Button variant="danger" loading={busy === 'reject'} onClick={reject}>
                Reject certificate
              </Button>
            </>
          }
        >
          <div className="yx-ppl__stack">
            <Text as="p">They are told to upload it again, with your reason. It shows on their declaration.</Text>
            <FormField id="ds-reject" label="Reason" required error={reasonError}>
              <TextArea rows={3} value={rejectReason} onChange={setRejectReason} maxLength={500} />
            </FormField>
            {error && busy === null && rejecting && (
              <InlineAlert tone="danger" title="Not rejected">
                {error}
              </InlineAlert>
            )}
          </div>
        </Dialog>
      </PeopleFrame>
    );
  }
  if (live && live.state !== 'ready')
    return <MePageFrame phone={phone} active="Declarations" title="Disability declaration">{live.state === 'error' ? <ErrorState title="We couldn't load your declaration" description="Check your connection and try again." onRetry={live.onRetry} /> : <ListSkeleton label="Loading your declaration" />}</MePageFrame>;
  const d = live?.declaration;
  const isDeclared = live ? Boolean(d) : declared;
  const verified = live ? d?.certificate?.status === 'verified' : true;
  const rejected = live ? d?.certificate?.status === 'rejected' : false;
  const save = () => {
    if (!consent) return noConsent(say);
    if (errors.length) return sv.reveal();
    void run('save', async () => (await live!.onSave({ consent: true, answer: form.answer, ...(form.answer === 'yes' ? { category: form.category!, percent: form.percent!, certificateDocumentId: form.certificateId!, ...(form.adjustments.trim() ? { adjustments: form.adjustments.trim() } : {}) } : {}) }), toast({ tone: 'success', title: 'Declaration saved' })));
  };
  return (
    <MePageFrame phone={phone} active="Declarations" title="Disability declaration" status={isDeclared && (!d || d.answer === 'yes') ? <StatusBadge status={verified ? 'Verified' : rejected ? 'Rejected' : 'Waiting'} /> : undefined}>
      {switcher}
      {isDeclared ? (
        <Card title="Your declaration" actions={<Button variant="danger" onClick={live ? () => setWithdrawing(true) : undefined}>Withdraw consent</Button>}>
          <div className="yx-ppl__stack">
          <dl className="yx-ppl__rail-facts">
            {d && d.answer !== 'yes' ? (
              <div><dt>Answer</dt><dd>{ANSWER_LABEL[d.answer]}</dd></div>
            ) : (
              <>
                <div><dt>Category</dt><dd>{d ? `${d.category} · ${d.percent}%` : 'Locomotor disability · 45%'}</dd></div>
                <div><dt>Certificate</dt><dd>{d ? [d.certificate?.validUntil ? `Valid until ${formatDate(d.certificate.validUntil)}` : 'No end date', verified ? 'verified by HR' : rejected ? 'rejected by HR' : 'waiting for HR to verify'].join(' · ') : 'UDID · valid until 14 Mar 2031 · verified by HR'}</dd></div>
                <div><dt>Adjustments</dt><dd>{d ? d.adjustments || 'None asked for' : 'Ground-floor workstation (done) · flexible start (approved)'}</dd></div>
              </>
            )}
            <div><dt>Consent</dt><dd>Given on {d ? formatDate(d.consentAt) : '3 Feb 2026'}</dd></div>
          </dl>
          {rejected && (
            <div className="yx-ppl__stack">
              <InlineAlert tone="danger" title="HR could not accept your certificate">
                {d?.certificate?.rejectReason ?? 'Upload it again.'}
              </InlineAlert>
              <FormField id="ds-again" label="Upload the certificate again" required>
                <FileUpload multiple={false} upload={async (file) => live?.onUploadAgain?.(file)} accept={['.pdf', '.jpg', '.png']} maxSize={5 * 1024 * 1024} />
              </FormField>
            </div>
          )}
          <Text size="sm" tone="secondary" as="p">Withdrawing hides this from everyone except the audit trail.</Text>
          </div>
        </Card>
      ) : (
        <>
          {sv.showErrors && <ErrorSummary errors={sv.shownErrors} />}
          <DisabilityFields consent={consent} setConsent={setConsent} company={live?.company} live={live ? { form, set: (x) => setForm((o) => ({ ...o, ...x })), errorOf: sv.errorOf, onUpload: live.onUpload } : undefined} />
          {error && <InlineAlert tone="danger" title="Not saved">{error}</InlineAlert>}
          <div className={phone ? 'yx-ppl__stack' : 'yx-ppl__row'}>
            {!phone && <Button onClick={live?.onSkip}>Skip</Button>}
            <Button variant="primary" fullWidth={phone} loading={busy === 'save'} onClick={live ? save : () => !consent && noConsent(say)}>
              Save declaration
            </Button>
          </div>
        </>
      )}
      {live && (
        <ConfirmDialog open={withdrawing} onOpenChange={setWithdrawing} title="Withdraw your consent?" consequence="What you declared is cleared and nobody sees it any more. The audit trail keeps only that you withdrew." confirmLabel="Withdraw consent" destructive onConfirm={() => live.onWithdraw()} />
      )}
    </MePageFrame>
  );
}

// PPL-38 · phone
export function DisabilityPhone({ live }: { /** T2-H: my declaration on a phone, the same form and calls. */ live?: LiveDisability } = {}) {
  if (live) return <DisabilityDeclaration live={live} phone />;
  return <SampleDisabilityPhone />;
}

function SampleDisabilityPhone() {
  const [consent, setConsent] = useState(false);
  const { say } = useSay();
  return (
    <PhoneFrame tab="me" title="Disability declaration">
      <DisabilityFields consent={consent} setConsent={setConsent} />
      <Button variant="primary" fullWidth onClick={() => !consent && noConsent(say)}>
        Save declaration
      </Button>
    </PhoneFrame>
  );
}

/* ================================================================== PPL-43 BFSI declarations */

const HOLDINGS = [
  { id: 'h1', security: 'Kaveri Foods Pvt Ltd (unlisted ESOP)', qty: 1200, how: 'ESOP grant 2024' },
  { id: 'h2', security: 'Deccan Agro Industries Ltd', qty: 350, how: 'Demat · NSDL' },
];
const RELATED = [
  { id: 'r1', name: 'Shalini Kulkarni', relation: 'Spouse', pan: 'XXXXXX4411', holdings: 'None' },
  { id: 'r2', name: 'Suman Kulkarni', relation: 'Mother', pan: 'XXXXXX9082', holdings: 'Deccan Agro Industries Ltd · 80' },
];

export const RELATIONS = ['Spouse', 'Father', 'Mother', 'Son', 'Daughter', 'Brother', 'Sister', 'Dependant', 'Other'] as const;
export interface BfsiHolding { id: string; security: string; quantity: number; how: string | null }
export interface BfsiRelated { id: string; name: string; relation: string; pan: string | null; holdings: string | null }
/** PPL-43 live: my annual declaration as a designated person (the page shows the toasts). */
export interface LiveBfsi {
  /** not-designated: the compliance officer has not named this person (PPL-43 empty). */
  state: 'loading' | 'error' | 'ready' | 'not-designated';
  onRetry: () => void;
  cycle: string;
  due: Date;
  submittedAt: Date | null;
  holdings: BfsiHolding[];
  related: BfsiRelated[];
  coi: { answer: 'yes' | 'no'; details: string | null } | null;
  onAddHolding: (h: { security: string; quantity: number; how?: string }) => Promise<void>;
  onRemoveHolding: (id: string) => Promise<void>;
  onAddRelated: (r: { name: string; relation: string; pan?: string; holdings?: string }) => Promise<void>;
  onRemoveRelated: (id: string) => Promise<void>;
  onSaveCoi: (c: { answer: 'yes' | 'no'; details?: string }) => Promise<void>;
  /** Attests and submits; the app asks for the one-time code first. */
  onSubmit: () => Promise<void>;
  /** 2990: the company's code of conduct (a Policies policy), signed off once a version with a one-time code. */
  conduct?: LiveConduct;
}

const fy = (cycle: string) => cycle.replace('-', '–');

function HoldingDialog({ onAdd, onClose }: { onAdd: LiveBfsi['onAddHolding']; onClose: () => void }) {
  const [security, setSecurity] = useState('');
  const [quantity, setQuantity] = useState<number | null>(null);
  const [how, setHow] = useState('');
  const [tried, setTried] = useState(false);
  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Add holding"
      confirmLabel="Add holding"
      onConfirm={async () => {
        setTried(true);
        if (!security.trim() || !quantity || quantity < 1) return false;
        await onAdd({ security: security.trim(), quantity, ...(how.trim() ? { how: how.trim() } : {}) });
      }}
    >
      <FormField label="Security" required error={tried && !security.trim() ? 'Enter the security.' : null}>
        <TextField value={security} onChange={setSecurity} maxLength={200} />
      </FormField>
      <FormField label="Quantity" required error={tried && (!quantity || quantity < 1) ? 'Enter a quantity of 1 or more.' : null}>
        <NumberField value={quantity} onChange={setQuantity} />
      </FormField>
      <FormField label="How held" optional helper="For example Demat · NSDL, or an ESOP grant.">
        <TextField value={how} onChange={setHow} maxLength={120} />
      </FormField>
    </ConfirmDialog>
  );
}

function RelatedDialog({ onAdd, onClose }: { onAdd: LiveBfsi['onAddRelated']; onClose: () => void }) {
  const [name, setName] = useState('');
  const [relation, setRelation] = useState<string | null>(null);
  const [pan, setPan] = useState('');
  const [holdings, setHoldings] = useState('');
  const panBad = pan.trim() !== '' && !isPan(pan.trim().toUpperCase());
  const [tried, setTried] = useState(false);
  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Add related person"
      confirmLabel="Add related person"
      onConfirm={async () => {
        setTried(true);
        if (!name.trim() || !relation || panBad) return false;
        await onAdd({ name: name.trim(), relation, ...(pan.trim() ? { pan: pan.trim().toUpperCase() } : {}), ...(holdings.trim() ? { holdings: holdings.trim() } : {}) });
      }}
    >
      <FormField label="Name" required error={tried && !name.trim() ? 'Enter the name.' : null}>
        <TextField value={name} onChange={setName} maxLength={200} />
      </FormField>
      <FormField label="Relation" required error={tried && !relation ? 'Choose the relation.' : null}>
        <Select aria-label="Relation" value={relation} onChange={setRelation} options={RELATIONS.map((r) => ({ value: r, label: r }))} />
      </FormField>
      <FormField label="PAN" optional error={panBad ? 'Enter a 10-character PAN like ABCDE1234F.' : null} helper="Only the last four are shown again.">
        <TextField value={pan} onChange={setPan} maxLength={10} className="yx-mono" />
      </FormField>
      <FormField label="Holdings" optional helper="Securities and quantities, or None.">
        <TextField value={holdings} onChange={setHoldings} maxLength={200} />
      </FormField>
    </ConfirmDialog>
  );
}

/** PPL-43 / PPL-44 empty: someone the compliance officer has not named a designated person. */
function NotDesignated({ what }: { what: 'annual' | 'preclearance' }) {
  return (
    <MeFrame active="Declarations">
      <PageHeader title={what === 'annual' ? 'Annual declarations' : 'Trading pre-clearance'} />
      {what === 'annual' ? (
        <EmptyState title="No declarations for you" description="Only designated persons make these declarations. The compliance officer names them; ask them if you think you should." />
      ) : (
        <EmptyState title="No pre-clearance for you" description="Only designated persons ask for pre-clearance before they trade. The compliance officer names them; ask them if you think you should." />
      )}
    </MeFrame>
  );
}

// PPL-43
/** 2990: the company's code of conduct as the person sees it on Policies (the current version and my sign-off). */
export interface ConductPolicy {
  id: string;
  title: string;
  version: string;
  versionId: string;
  changeSummary: string | null;
  method: 'otp' | 'click';
  /** The company asks for the typed name too (policy setting). */
  typedName: boolean;
  myName: string;
  /** My last sign-off; current when `status` is acknowledged. */
  acknowledged: { version: string; at: string } | null;
  status: string;
}
/** 2990: Policies' own calls (one-time code by email, then the acknowledgement: once a version, audited). */
export interface LiveConduct {
  state: 'ready' | 'loading' | 'error' | 'none';
  onRetry?: () => void;
  policy: ConductPolicy | null;
  onSendCode: () => Promise<{ to: string; minutes: number }>;
  onSignOff: (input: { code?: string; typedName?: string }) => Promise<void>;
}

/** 2990: sign off the code of conduct, once a version, with a one-time code (BFSI page and BfsiPhone). */
export function CodeOfConductSignOff({ live, phone }: { live: LiveConduct; phone?: boolean }) {
  const [read, setRead] = useState(false);
  const [typed, setTyped] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState<{ to: string; minutes: number } | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState<'code' | 'sign' | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const { toast } = useSay();
  const p = live.policy;
  if (live.state === 'loading') return <ListSkeleton rows={2} label="Loading the code of conduct" />;
  if (live.state === 'error') return <ErrorState title="We couldn't load the code of conduct." description="Try again in a moment." onRetry={live.onRetry} />;
  if (live.state === 'none' || !p) return <InlineAlert tone="info" title="No code of conduct to sign yet">Your company has not published a code of conduct for you. The compliance officer or HR publishes it on Policies.</InlineAlert>;
  if (p.acknowledged && p.status === 'acknowledged')
    return (
      <InlineAlert tone="info" title={`Signed off: ${p.title} ${p.acknowledged.version}`}>
        {`You signed it off on ${formatDate(new Date(p.acknowledged.at))}. A new version asks you again.`}
      </InlineAlert>
    );
  const problems = [!read && 'Tick that you have read and will follow the code of conduct.', p.typedName && !typed.trim() && `Type your name as on your record: ${p.myName}.`].filter(Boolean) as string[];
  const work = async (what: 'code' | 'sign', fn: () => Promise<void>) => {
    setTried(true);
    if (problems.length || (what === 'sign' && p.method === 'otp' && !/^\d{6}$/.test(code))) return;
    setBusy(what);
    setFailed(null);
    try {
      await fn();
    } catch (e) {
      setFailed(e instanceof Error && e.message ? e.message : 'That did not work. Try again.');
    } finally {
      setBusy(null);
    }
  };
  const sendCode = () => work('code', async () => setSent(await live.onSendCode()));
  const signOff = () =>
    work('sign', async () => {
      await live.onSignOff({ ...(p.method === 'otp' ? { code } : {}), ...(p.typedName ? { typedName: typed.trim() } : {}) });
      toast({ tone: 'success', title: `${p.title} ${p.version} signed off`, description: 'It is on your record with the version and time.' });
    });
  return (
    <Card title={`${p.title} · ${p.version}`}>
      <div className="yx-ppl__stack">
        <Text as="p">{p.changeSummary ?? 'Read the code on Policies before you sign it off.'}</Text>
        {failed && <InlineAlert tone="danger" title={failed} />}
        <FormField id="coc-read" label="Read and will follow" hideLabel error={tried && !read ? 'Tick that you have read and will follow the code of conduct.' : undefined}>
          <Checkbox id="coc-read-box" checked={read} onChange={setRead} label="I have read and will follow the code of conduct" />
        </FormField>
        {p.typedName && (
          <FormField id="coc-name" label="Type your full name" required helper={`As on your record: ${p.myName}`} error={tried && !typed.trim() ? `Type your name as on your record: ${p.myName}.` : undefined}>
            <TextField value={typed} onChange={setTyped} maxLength={200} />
          </FormField>
        )}
        {p.method === 'otp' && sent && (
          <FormField id="coc-code" label="One-time code" required helper={`Sent by email to ${sent.to}. It expires in ${sent.minutes} minutes.`} error={tried && !/^\d{6}$/.test(code) ? 'Enter the 6-digit code from the email.' : undefined}>
            <TextField inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={setCode} />
          </FormField>
        )}
        <div className="yx-ppl__row">
          {p.method === 'otp' && !sent ? (
            <Button variant="primary" icon={ShieldCheck} fullWidth={phone} loading={busy === 'code'} onClick={() => void sendCode()}>
              Send OTP to attest
            </Button>
          ) : (
            <>
              {p.method === 'otp' && (
                <Button fullWidth={phone} loading={busy === 'code'} onClick={() => void sendCode()}>
                  Send a new code
                </Button>
              )}
              <Button variant="primary" icon={ShieldCheck} fullWidth={phone} loading={busy === 'sign'} onClick={() => void signOff()}>
                Sign off
              </Button>
            </>
          )}
        </div>
      </div>
    </Card>
  );
}

export function BfsiDeclarations({ tab = 'holdings', otpSent = false, today, live, switcher, notDesignated = false }: { tab?: 'holdings' | 'related' | 'coi' | 'attest'; otpSent?: boolean; today?: Date; live?: LiveBfsi; switcher?: ReactNode; notDesignated?: boolean }) {
  const [t, setT] = useState(tab);
  const [adding, setAdding] = useState<'holding' | 'related' | null>(null);
  const [coi, setCoi] = useState<'yes' | 'no' | null>(live?.coi?.answer ?? null);
  const [details, setDetails] = useState(live?.coi?.details ?? '');
  const [agreed, setAgreed] = useState(false);
  const { run, busy, error } = useRun();
  if (notDesignated || live?.state === 'not-designated') return <NotDesignated what="annual" />;
  if (live && live.state !== 'ready')
    return <MeFrame active="Declarations">{live.state === 'error' ? <ErrorState title="We couldn't load your declarations" description="Check your connection and try again." onRetry={live.onRetry} /> : <ListSkeleton label="Loading your declarations" />}</MeFrame>;
  const done = Boolean(live?.submittedAt);
  const left = live && today ? daysBetween(today, live.due) : 16;
  const status = done ? <StatusBadge status="Submitted" /> : <Badge tone={left < 0 ? 'danger' : 'warning'}>{left < 0 ? `Overdue by ${-left} days` : `Due in ${left} days`}</Badge>;
  const holdings = live ? live.holdings : HOLDINGS.map((h) => ({ id: h.id, security: h.security, quantity: h.qty, how: h.how as string | null }));
  const related = live ? live.related : RELATED;
  const remove = (fn: (id: string) => Promise<void>, id: string, label: string) =>
    !live || done ? null : (
      <Button size="sm" onClick={() => void run(id, () => fn(id))} loading={busy === id} aria-label={`Remove ${label}`}>
        Remove
      </Button>
    );
  const coiReady = coi === 'no' || (coi === 'yes' && details.trim() !== '');
  const { say, toast } = useSay();
  return (
    <MeFrame active="Declarations">
      <PageHeader
        title={`Annual declarations ${live ? fy(live.cycle) : '2026–27'}`}
        description={`You are a designated person. Submit holdings, related persons and conflicts by ${live ? formatDate(live.due) : '15 Oct 2026'}, and attest the code of conduct.`}
        status={status}
      />
      {switcher}
      {done && <InlineAlert tone="info" title={`Submitted on ${formatDate(live!.submittedAt!)}`}>Ask the compliance officer if something has to change.</InlineAlert>}
      {error && <InlineAlert tone="danger" title="That didn't work">{error}</InlineAlert>}
      <Tabs value={t} onValueChange={(v) => setT(v as typeof t)}>
        <TabsList aria-label="Declarations">
          <TabsTrigger value="holdings">Holdings</TabsTrigger>
          <TabsTrigger value="related">Related persons</TabsTrigger>
          <TabsTrigger value="coi">Conflict of interest</TabsTrigger>
          <TabsTrigger value="attest">Code of conduct</TabsTrigger>
        </TabsList>
        <TabsContent value="holdings">
          <div className="yx-ppl__stack">
            <PlainTable
              label="Holdings"
              rows={holdings}
              getRowId={(h) => h.id}
              empty={live ? 'No holdings yet. Add each security you, or your dependants through you, hold.' : undefined}
              columns={[
                { key: 'security', header: 'Security', cell: (h) => h.security },
                { key: 'quantity', header: 'Quantity', num: true, cell: (h) => <span className="yx-ppl__num">{h.quantity}</span> },
                { key: 'how', header: 'How held', cell: (h) => h.how ?? '—' },
                ...(live && !done ? [{ key: 'remove', header: <span className="yx-visually-hidden">Remove</span>, cell: (h: (typeof holdings)[number]) => remove(live.onRemoveHolding, h.id, h.security) }] : []),
              ]}
            />
            {!done && <div><Button icon={Plus} onClick={live ? () => setAdding('holding') : undefined}>Add holding</Button></div>}
          </div>
        </TabsContent>
        <TabsContent value="related">
          <div className="yx-ppl__stack">
            <PlainTable
              label="Related persons"
              rows={related}
              getRowId={(r) => r.id}
              empty={live ? 'No related persons yet.' : undefined}
              columns={[
                { key: 'name', header: 'Name', cell: (r) => r.name },
                { key: 'relation', header: 'Relation', cell: (r) => r.relation },
                { key: 'pan', header: 'PAN', cell: (r) => <span className="yx-mono">{r.pan ?? '—'}</span> },
                { key: 'holdings', header: 'Holdings', cell: (r) => r.holdings ?? 'None' },
                ...(live && !done ? [{ key: 'remove', header: <span className="yx-visually-hidden">Remove</span>, cell: (r: (typeof related)[number]) => remove(live.onRemoveRelated, r.id, r.name) }] : []),
              ]}
            />
            {!done && <div><Button icon={Plus} onClick={live ? () => setAdding('related') : undefined}>Add related person</Button></div>}
          </div>
        </TabsContent>
        <TabsContent value="coi">
          <div className="yx-ppl__form">
            <FormField label="Do you or a related person have an interest in a supplier, customer or competitor?" required>
              <RadioGroup value={live ? coi ?? '' : 'yes'} onChange={(v) => setCoi(v as 'yes' | 'no')} disabled={done} orientation="horizontal" options={[{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }]} />
            </FormField>
            {(!live || coi === 'yes') && (
              <FormField label="Details" required>
                {live ? <TextArea rows={3} value={details} onChange={setDetails} maxLength={2000} disabled={done} /> : <TextArea rows={3} defaultValue="My brother Vinod is a partner in Hosur Pack Solutions, a packaging vendor to the Hosur plant. I am not involved in vendor selection." />}
              </FormField>
            )}
          </div>
        </TabsContent>
        <TabsContent value="attest">
          <div className="yx-ppl__form">
            {live?.conduct && <CodeOfConductSignOff live={live.conduct} />}
            <Card title={live ? `Code of conduct, ${fy(live.cycle)}` : 'Code of conduct, version 2026.1'}>
              {live ? <Text as="p">Read the code of conduct your company shared with you before you attest.</Text> : <Text as="p">Updated 1 Apr 2026: gifts limit ₹2,000, new trading-window rules. <a href="#coc">Read the code</a></Text>}
            </Card>
            {live ? (
              <Checkbox checked={done || agreed} onChange={setAgreed} disabled={done} label={`I have read and will follow the code of conduct, ${fy(live.cycle)}`} />
            ) : (
              <Checkbox defaultChecked label="I have read and will follow the code of conduct, version 2026.1" />
            )}
            {otpSent ? (
              <FormField label="OTP sent to +91 98450 •••71" required helper="Valid for 10 minutes.">
                <TextField inputMode="numeric" defaultValue="" />
              </FormField>
            ) : null}
            {!done && (
              <>
                {live && !coiReady && <Text size="sm" tone="secondary" as="p">Answer the conflict of interest question before you attest.</Text>}
                <div className="yx-ppl__row">
                  <Button onClick={live ? () => say(!coiReady && 'Answer the conflict of interest question first, on the Conflict of interest tab.', () => coi && void run('draft', async () => (await live.onSaveCoi({ answer: coi, ...(coi === 'yes' ? { details: details.trim() } : {}) }), toast({ tone: 'success', title: 'Draft saved' })))) : undefined} loading={busy === 'draft'}>
                    Save draft
                  </Button>
                  <Button
                    variant="primary"
                    icon={ShieldCheck}
                    loading={busy === 'submit'}
                    onClick={live ? () => say((!coiReady && 'Answer the conflict of interest question first, on the Conflict of interest tab.') || (!agreed && 'Tick that you have read and will follow the code of conduct.'), () => void run('submit', async () => (await live.onSaveCoi({ answer: coi!, ...(coi === 'yes' ? { details: details.trim() } : {}) }), await live.onSubmit(), toast({ tone: 'success', title: 'Declarations submitted' })))) : undefined}
                  >
                    {otpSent ? 'Verify and submit' : 'Send OTP to attest'}
                  </Button>
                </div>
              </>
            )}
          </div>
        </TabsContent>
      </Tabs>
      {adding === 'holding' && live && <HoldingDialog onAdd={live.onAddHolding} onClose={() => setAdding(null)} />}
      {adding === 'related' && live && <RelatedDialog onAdd={live.onAddRelated} onClose={() => setAdding(null)} />}
    </MeFrame>
  );
}

/** PPL-43 live: the compliance officer's register (statuses only; a review is a recorded look). */
export interface LiveBfsiRegister {
  state: 'loading' | 'error' | 'ready';
  onRetry: () => void;
  rows: { employeeId: string; name: string; due: Date; status: 'Pending' | 'Overdue' | 'Done' }[];
  onExport: () => void;
  onRemind: (employeeId: string) => Promise<void>;
  onReview: (employeeId: string) => Promise<{ submittedAt: Date; holdings: BfsiHolding[]; related: BfsiRelated[]; coi: { answer: 'yes' | 'no'; details: string | null } | null }>;
  /** Who may be designated (people the officer reaches). */
  people: { value: string; label: string }[];
  onDesignate: (employeeId: string) => Promise<void>;
  onUndesignate: (employeeId: string) => Promise<void>;
}

function BfsiReview({ name, data, onClose }: { name: string; data: Awaited<ReturnType<LiveBfsiRegister['onReview']>>; onClose: () => void }) {
  return (
    <Drawer open onOpenChange={(o) => !o && onClose()} title={`${name} · annual declaration`} subtitle={`Submitted on ${formatDate(data.submittedAt)}`} size="lg" footer={<Button onClick={onClose}>Close</Button>}>
      <div className="yx-ppl__stack">
        <Card title="Holdings">
          {data.holdings.length ? (
            <ul className="yx-ppl__successors">
              {data.holdings.map((h) => <li key={h.id}><span>{h.security}{h.how ? ` · ${h.how}` : ''}</span><span className="yx-ppl__num">{h.quantity}</span></li>)}
            </ul>
          ) : <Text as="p" tone="secondary">None declared.</Text>}
        </Card>
        <Card title="Related persons">
          {data.related.length ? (
            <ul className="yx-ppl__successors">
              {data.related.map((r) => <li key={r.id}><span>{r.name} · {r.relation}{r.pan ? ` · ${r.pan}` : ''}</span><span>{r.holdings ?? 'None'}</span></li>)}
            </ul>
          ) : <Text as="p" tone="secondary">None declared.</Text>}
        </Card>
        <Card title="Conflict of interest">
          <Text as="p">{data.coi?.answer === 'yes' ? data.coi.details : 'None declared.'}</Text>
        </Card>
      </div>
    </Drawer>
  );
}

// PPL-43 · compliance officer
export function BfsiComplianceList({ live }: { live?: LiveBfsiRegister }) {
  const [review, setReview] = useState<{ name: string; data: Awaited<ReturnType<LiveBfsiRegister['onReview']>> } | null>(null);
  const [designating, setDesignating] = useState(false);
  const [person, setPerson] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useRun();
  const rows = live
    ? live.rows.map((r) => ({ id: r.employeeId, name: r.name, type: 'Holdings and relatives (annual)', due: r.due, status: r.status as string }))
    : [
        { id: '1', name: 'Arjun Kulkarni', type: 'Holdings and relatives (annual)', due: new Date(2026, 9, 15), status: 'Pending' },
        { id: '2', name: 'Suresh Pillai', type: 'Fit and proper (KMP)', due: new Date(2026, 8, 30), status: 'Pending' },
        { id: '3', name: 'Sana Nizami', type: 'Holdings and relatives (annual)', due: new Date(2026, 8, 15), status: 'Overdue' },
        { id: '4', name: 'Priya Nair', type: 'Code of conduct attestation', due: new Date(2026, 9, 15), status: 'Done' },
      ];
  return (
    <PeopleFrame active="Declarations">
      <PageHeader
        title="Regulated declarations"
        description="Confidential to the compliance officer. Overdue items escalate to the head of compliance."
        status={<Badge tone="warning">Confidential</Badge>}
        actions={
          <>
            <Button icon={Plus} onClick={live ? () => (setPerson(null), setTried(false), setDesignating(true)) : undefined}>Add designated person</Button>
            <Button icon={FileText} onClick={live?.onExport}>Export register</Button>
          </>
        }
      />
      {error && <InlineAlert tone="danger" title="That didn't work">{error}</InlineAlert>}
      {live?.state === 'error' ? (
        <ErrorState title="We couldn't load the register" description="Check your connection and try again." onRetry={live.onRetry} />
      ) : live?.state === 'loading' ? (
        <ListSkeleton label="Loading the register" />
      ) : (
        <DataTable
          label="Declarations"
          columns={[
            { key: 'name', header: 'Person', type: 'person', value: (r) => r.name, person: (r) => ({ name: r.name }), width: 220 },
            { key: 'type', header: 'Declaration', value: (r) => r.type, groupable: true, width: 280 },
            { key: 'due', header: 'Due', type: 'date', value: (r) => r.due, width: 130 },
            { key: 'status', header: 'Status', type: 'status', value: (r) => r.status, statusTone: (v) => (v === 'Done' ? 'success' : v === 'Overdue' ? 'danger' : 'warning'), width: 130 },
          ]}
          rows={rows}
          getRowId={(r) => r.id}
          rowButtons={(r) =>
            r.status === 'Done' ? (
              <Button variant="review" size="sm" loading={busy === `review-${r.id}`} onClick={live ? () => void run(`review-${r.id}`, async () => setReview({ name: r.name, data: await live.onReview(r.id) })) : undefined}>Review</Button>
            ) : (
              <Button size="sm" loading={busy === `remind-${r.id}`} onClick={live ? () => void run(`remind-${r.id}`, () => live.onRemind(r.id)) : undefined}>Remind</Button>
            )
          }
          rowActions={(r) => (
            <MenuItem destructive onSelect={live ? () => void run(`undesignate-${r.id}`, () => live.onUndesignate(r.id)) : undefined}>
              Remove
            </MenuItem>
          )}
          empty={<EmptyState title="No designated persons" description="Add the people who must declare their holdings and ask before they trade." />}
        />
      )}
      {review && <BfsiReview name={review.name} data={review.data} onClose={() => setReview(null)} />}
      {live && (
        <ConfirmDialog open={designating} onOpenChange={setDesignating} title="Add a designated person" consequence="They are asked for this year's declarations and need pre-clearance before they trade." confirmLabel="Add designated person" onConfirm={async () => {
            setTried(true);
            if (!person) return false;
            await live.onDesignate(person);
          }}>
          <FormField label="Person" required error={tried && !person ? 'Choose the person.' : null}>
            <Select aria-label="Person" value={person} onChange={setPerson} options={live.people} searchable />
          </FormField>
        </ConfirmDialog>
      )}
    </PeopleFrame>
  );
}

// PPL-43 · phone
/** 2990: Me › Code of conduct on a phone: the sign-off, and the annual declaration it belongs to. */
export function BfsiPhone({ live }: { live?: { conduct: LiveConduct; onOpenDeclaration: () => void } } = {}) {
  if (live)
    return (
      <PhoneFrame tab="me" title="Code of conduct">
        <CodeOfConductSignOff live={live.conduct} phone />
        <Button fullWidth onClick={live.onOpenDeclaration}>
          Open the annual declaration
        </Button>
      </PhoneFrame>
    );
  return (
    <PhoneFrame tab="me" title="Code of conduct">
      <Card title="Version 2026.1">
        <Text as="p">Gifts limit ₹2,000; new trading-window rules.</Text>
      </Card>
      <Checkbox defaultChecked label="I have read and will follow the code of conduct" />
      <Button variant="primary" fullWidth icon={ShieldCheck}>
        Send OTP to attest
      </Button>
    </PhoneFrame>
  );
}

/* ================================================================== PPL-44 trading pre-clearance */

export type PreclearView = 'request' | 'approved' | 'blocked' | 'report' | 'expired';

/** One pre-clearance as the person and the officer see it (live). */
export interface PreclearanceItem {
  id: string;
  name?: string | null;
  referenceNo: string;
  security: string;
  side: 'buy' | 'sell';
  quantity: number;
  value: number;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Expired' | 'Done';
  requestedAt: Date;
  decidedBy: string | null;
  decidedAt: Date | null;
  decisionNote: string | null;
  validUntil: Date | null;
  tradedOn: Date | null;
}
export interface PreclearanceRules {
  threshold: number;
  validDays: number;
  decideDays: number;
}
export interface PreclearanceInput {
  security: string;
  side: 'buy' | 'sell';
  quantity: number;
  value: number;
  noUpsi: true;
}
/** PPL-44 live: my pre-clearances (the page shows the toasts). */
export interface LivePreclearance {
  /** not-designated: the API refuses (403) someone who is not a designated person (PPL-44 empty). */
  state: 'loading' | 'error' | 'ready' | 'not-designated';
  onRetry: () => void;
  rules: PreclearanceRules;
  requests: PreclearanceItem[];
  onRequest: (input: PreclearanceInput) => Promise<void>;
  /** Stores the contract note in my documents; resolves to its id. */
  onUploadNote: (file: File) => Promise<string>;
  onReport: (id: string, report: { tradedOn: string; quantity: number; contractNoteDocumentId: string }) => Promise<void>;
  /** PPL-44: the trading window is closed today (the company's calendar): until when, and why. */
  window?: { endsOn: Date; reopensOn: Date; reason: string } | null;
}

/** PPL-44: a closed period of the trading window (the compliance officer's calendar). */
export interface TradingWindow {
  id: string;
  startsOn: Date;
  endsOn: Date;
  reason: string;
}
export interface TradingWindowInput {
  startsOn: string;
  endsOn: string;
  reason: string;
}

const tradeTitle = (p: Pick<PreclearanceItem, 'side' | 'quantity' | 'security'>) => `${p.side === 'buy' ? 'Buy' : 'Sell'} ${p.quantity.toLocaleString('en-IN')} ${p.security}`;
// PPL-44: the rule text is whole again now that the trading window calendar is live.
const preclearDescription = (r: PreclearanceRules) => `Designated persons need pre-clearance for trades above ${formatINR(r.threshold)} in a quarter. Approval is valid for ${r.validDays} trading days and never during a closed trading window.`;
const closedText = (w: NonNullable<LivePreclearance['window']>) => `The trading window is closed. You can request again when it reopens on ${formatDate(w.reopensOn)}.`;

function PreclearanceForm({ disabled, onCancel, onRequest, closed }: { disabled?: boolean; onCancel?: () => void; onRequest?: LivePreclearance['onRequest']; closed?: string }) {
  const [security, setSecurity] = useState('');
  const [side, setSide] = useState<'buy' | 'sell' | null>(null);
  const [quantity, setQuantity] = useState<number | null>(null);
  const [value, setValue] = useState<number | null>(null);
  const [noUpsi, setNoUpsi] = useState(false);
  const { run, busy, error } = useRun();
  const { say, toast } = useSay();
  const early = useTooEarly([...(!security.trim() ? [{ fieldId: 'pc-sec', message: 'Give the company name.' }] : []), ...(!side ? [{ fieldId: 'pc-side', message: 'Choose buy or sell.' }] : []), ...(!quantity || quantity <= 0 ? [{ fieldId: 'pc-qty', message: 'Give the quantity.' }] : []), ...(!value || value <= 0 ? [{ fieldId: 'pc-value', message: 'Give the approximate value.' }] : []), ...(!noUpsi ? [{ fieldId: 'pc-upsi', message: 'Confirm you hold no price-sensitive information.' }] : [])]);
  if (!onRequest)
    return (
      <div className="yx-ppl__form">
        <FormField label="Security" required>
          <Select options={[{ value: 'dai', label: 'Deccan Agro Industries Ltd' }]} value="dai" onChange={() => {}} disabled={disabled} />
        </FormField>
        <FormField label="Buy or sell" required>
          <RadioGroup value="sell" onChange={() => {}} orientation="horizontal" disabled={disabled} options={[{ value: 'buy', label: 'Buy' }, { value: 'sell', label: 'Sell' }]} />
        </FormField>
        <FormField label="Quantity" required>
          <NumberField value={350} onChange={() => {}} disabled={disabled} />
        </FormField>
        <FormField label="Approximate value" required>
          <CurrencyField value={1225000} onChange={() => {}} disabled={disabled} />
        </FormField>
        <Checkbox label="I don't hold unpublished price-sensitive information about this company" defaultChecked disabled={disabled} />
        <div className="yx-ppl__row">
          <Button>Cancel</Button>
          <Button variant="primary" onClick={() => say(disabled && 'The trading window is closed. You can request again when it reopens.')}>
            Request pre-clearance
          </Button>
        </div>
      </div>
    );
  return (
    <div className="yx-ppl__form">
      <FormField id="pc-sec" label="Security" required helper="The company’s name as on the exchange." error={early.errorOf('pc-sec')}>
        <TextField value={security} onChange={setSecurity} maxLength={200} />
      </FormField>
      <FormField id="pc-side" label="Buy or sell" required error={early.errorOf('pc-side')}>
        <RadioGroup value={side ?? ''} onChange={(v) => setSide(v as 'buy' | 'sell')} orientation="horizontal" options={[{ value: 'buy', label: 'Buy' }, { value: 'sell', label: 'Sell' }]} />
      </FormField>
      <FormField id="pc-qty" label="Quantity" required error={early.errorOf('pc-qty')}>
        <NumberField value={quantity} onChange={setQuantity} />
      </FormField>
      <FormField id="pc-value" label="Approximate value" required error={early.errorOf('pc-value')}>
        <CurrencyField value={value} onChange={setValue} />
      </FormField>
      <Checkbox id="pc-upsi" checked={noUpsi} onChange={setNoUpsi} label="I don't hold unpublished price-sensitive information about this company" />
      {early.errorOf('pc-upsi') && <Text size="sm" tone="danger" as="p">{early.errorOf('pc-upsi')}</Text>}
      {error && <InlineAlert tone="danger" title="Not sent">{error}</InlineAlert>}
      <div className="yx-ppl__row">
        {onCancel && <Button onClick={onCancel}>Cancel</Button>}
        <Button variant="primary" loading={busy === 'request'} onClick={() => (closed ? say(closed) : !early.stop() && void run('request', async () => (await onRequest({ security: security.trim(), side: side!, quantity: quantity!, value: Math.round(value!), noUpsi: true }), toast({ tone: 'success', title: 'Pre-clearance requested' }))))}>
          Request pre-clearance
        </Button>
      </div>
    </div>
  );
}

function TradeReport({ item, today, live }: { item: PreclearanceItem; today: Date; live: LivePreclearance }) {
  const [on, setOn] = useState<Date | null>(null);
  const [quantity, setQuantity] = useState<number | null>(item.quantity);
  const [note, setNote] = useState<string | null>(null);
  const { run, busy, error } = useRun();
  const { toast } = useSay();
  const early = useTooEarly([...(!on ? [{ fieldId: 'tr-on', message: 'Give the date you traded.' }] : []), ...(!quantity || quantity <= 0 || quantity > item.quantity ? [{ fieldId: 'tr-qty', message: `Give the quantity traded, up to ${item.quantity}.` }] : []), ...(!note ? [{ fieldId: 'tr-note', message: 'Upload the contract note.' }] : [])]);
  return (
    <div className="yx-ppl__form">
      <h3 className="yx-ppl__section-title">Report the trade</h3>
      <FormField id="tr-on" label="Traded on" required error={early.errorOf('tr-on')}>
        <DatePicker value={on} onChange={setOn} min={item.decidedAt ?? undefined} max={item.validUntil && item.validUntil < today ? item.validUntil : today} aria-label="Traded on" />
      </FormField>
      <FormField id="tr-qty" label="Quantity traded" required error={quantity && quantity > item.quantity ? `You were cleared for ${item.quantity}.` : early.errorOf('tr-qty')}>
        <NumberField value={quantity} onChange={setQuantity} />
      </FormField>
      <FormField id="tr-note" label="Contract note" required error={early.errorOf('tr-note')}>
        <FileUpload multiple={false} upload={async (file) => setNote(await live.onUploadNote(file))} accept={['.pdf']} maxSize={5 * 1024 * 1024} />
      </FormField>
      {error && <InlineAlert tone="danger" title="Not reported">{error}</InlineAlert>}
      <div>
        <Button variant="primary" loading={busy === 'report'} onClick={() => !early.stop() && void run('report', async () => (await live.onReport(item.id, { tradedOn: dayKey(on!), quantity: quantity!, contractNoteDocumentId: note! }), toast({ tone: 'success', title: 'Trade reported' })))}>
          Report trade
        </Button>
      </div>
    </div>
  );
}

function LivePreclearancePage({ today, live, switcher, phone }: { today: Date; live: LivePreclearance; switcher?: ReactNode; phone?: boolean }) {
  const [asking, setAsking] = useState(false);
  const item = live.requests[0];
  const state = (i: PreclearanceItem) => (i.status === 'Done' ? 'trade reported' : i.status === 'Expired' ? 'expired: report or re-apply' : 'valid');
  return (
    <MePageFrame phone={phone} active="Declarations" title={phone ? 'Pre-clearance' : 'Trading pre-clearance'} description={preclearDescription(live.rules)} actions={item && !asking && item.status !== 'Pending' ? <Button fullWidth={phone} onClick={() => setAsking(true)}>New request</Button> : undefined}>
      {switcher}
      {live.window && (
        <InlineAlert tone="danger" title={`Trading window closed until ${formatDate(live.window.endsOn)}`}>
          {live.window.reason}. You can't request or use a pre-clearance until the window reopens on {formatDate(live.window.reopensOn)}.
        </InlineAlert>
      )}
      {live.state === 'error' ? (
        <ErrorState title="We couldn't load your pre-clearances" description="Check your connection and try again." onRetry={live.onRetry} />
      ) : live.state === 'loading' ? (
        <ListSkeleton label="Loading your pre-clearances" />
      ) : !item || asking ? (
        <PreclearanceForm onCancel={item ? () => setAsking(false) : undefined} onRequest={async (x) => (await live.onRequest(x), setAsking(false))} closed={live.window ? closedText(live.window) : undefined} />
      ) : (
        <Card title={`${tradeTitle(item)} · ${item.referenceNo}`} actions={<StatusBadge status={item.status} />}>
          <div className="yx-ppl__stack">
          <dl className="yx-ppl__rail-facts">
            <div><dt>Decision</dt><dd>{item.status === 'Pending' ? `Waiting for the compliance officer, who decides within ${live.rules.decideDays} working days` : `${item.status === 'Rejected' ? 'Rejected' : 'Approved'} by ${item.decidedBy ?? 'the compliance officer'} (compliance officer) on ${formatDate(item.decidedAt!)}`}</dd></div>
            {item.validUntil && <div><dt>Valid until</dt><dd>{formatDate(item.validUntil)} ({state(item)})</dd></div>}
            <div><dt>Value</dt><dd>{formatINR(item.value)}</dd></div>
            {item.decisionNote && <div><dt>Note</dt><dd>{item.decisionNote}</dd></div>}
          </dl>
          {(item.status === 'Approved' || item.status === 'Expired') && <TradeReport item={item} today={today} live={live} />}
          {item.status === 'Expired' && <InlineAlert tone="warning">The window ended without a trade report. Report the trade if you made it, or request again.</InlineAlert>}
          {item.status === 'Done' && <InlineAlert tone="info">Trade reported on {formatDate(item.tradedOn!)}. Late or missing reports alert the compliance officer.</InlineAlert>}
          </div>
        </Card>
      )}
    </MePageFrame>
  );
}

// PPL-44
export function TradingPreclearance({ view = 'request', today, live, switcher, notDesignated = false, phone }: { view?: PreclearView; today: Date; live?: LivePreclearance; switcher?: ReactNode; notDesignated?: boolean; /** T2-H: the phone layout (PreclearancePhone). */ phone?: boolean }) {
  if (notDesignated || live?.state === 'not-designated') return <NotDesignated what="preclearance" />;
  if (live) return <LivePreclearancePage today={today} live={live} switcher={switcher} phone={phone} />;
  const approvedOn = view === 'expired' ? new Date(2026, 8, 14) : new Date(2026, 8, 28);
  const state = preclearanceState(approvedOn, 7, today, view === 'report', view === 'blocked');
  const validUntil = addDays(approvedOn, 6);
  return (
    <MeFrame active="Declarations">
      <PageHeader title="Trading pre-clearance" description={preclearDescription({ threshold: 1000000, validDays: 7, decideDays: 2 })} actions={view === 'approved' || view === 'expired' || view === 'report' ? <Button>New request</Button> : undefined} />
      {switcher}
      {view === 'blocked' && <InlineAlert tone="danger" title="Trading window closed until 16 Oct 2026">Quarterly results are due. You can't request or use a pre-clearance until the window reopens.</InlineAlert>}
      {view === 'request' || view === 'blocked' ? (
        <PreclearanceForm disabled={view === 'blocked'} />
      ) : (
        <Card title="Sell 350 Deccan Agro Industries Ltd · PC-2026-0114" actions={<StatusBadge status={state === 'valid' ? 'Approved' : state === 'trade reported' ? 'Done' : 'Expired'} />}>
          <div className="yx-ppl__stack">
          <dl className="yx-ppl__rail-facts">
            <div><dt>Decision</dt><dd>Approved by Kavitha Menon (compliance officer) on {formatDate(approvedOn)}</dd></div>
            <div><dt>Valid until</dt><dd>{formatDate(validUntil)} ({state})</dd></div>
            <div><dt>Value</dt><dd>{formatINR(1225000)}</dd></div>
          </dl>
          {view === 'approved' && (
            <div className="yx-ppl__form">
              <h3 className="yx-ppl__section-title">Report the trade</h3>
              <FormField label="Traded on" required>
                <DatePicker value={today} onChange={() => {}} />
              </FormField>
              <FormField label="Quantity traded" required>
                <NumberField value={350} onChange={() => {}} />
              </FormField>
              <FormField label="Contract note" required>
                <FileUpload upload={async () => {}} accept={['.pdf']} maxSize={5 * 1024 * 1024} />
              </FormField>
              <div><Button variant="primary">Report trade</Button></div>
            </div>
          )}
          {view === 'expired' && <InlineAlert tone="warning">The window ended without a trade report. Report the trade if you made it, or request again.</InlineAlert>}
          {view === 'report' && <InlineAlert tone="info">Trade reported on {formatDate(today)}. Late or missing reports alert the compliance officer.</InlineAlert>}
          </div>
        </Card>
      )}
    </MeFrame>
  );
}

/** PPL-44 live: the compliance officer's decisions (the page shows the toasts). */
export interface LivePreclearanceQueue {
  state: 'loading' | 'error' | 'ready';
  onRetry: () => void;
  rules: PreclearanceRules;
  rows: PreclearanceItem[];
  onDecide: (id: string, approve: boolean, note?: string) => Promise<void>;
  /** PPL-44: the trading window calendar (closed periods; none by default). The page shows the toasts. */
  windows?: { rows: TradingWindow[]; onClose: (input: TradingWindowInput) => Promise<void>; onRemove: (id: string) => Promise<void> };
}

const SAMPLE_WINDOWS: TradingWindow[] = [{ id: 'w1', startsOn: new Date(2026, 9, 1), endsOn: new Date(2026, 9, 16), reason: 'Quarterly results due' }];

/** PPL-44: close the trading window for a period (dates inclusive). */
function CloseWindowDialog({ open, onOpenChange, onClose }: { open: boolean; onOpenChange: (o: boolean) => void; onClose: (input: TradingWindowInput) => Promise<void> }) {
  const [from, setFrom] = useState<Date | null>(null);
  const [to, setTo] = useState<Date | null>(null);
  const [reason, setReason] = useState('');
  const { run, busy, error } = useRun();
  const early = useTooEarly([
    ...(!from ? [{ fieldId: 'tw-from', message: 'Choose the first closed day.' }] : []),
    ...(!to ? [{ fieldId: 'tw-to', message: 'Choose the last closed day.' }] : from && to < from ? [{ fieldId: 'tw-to', message: 'The last closed day is on or after the first.' }] : []),
    ...(reason.trim().length < 3 ? [{ fieldId: 'tw-why', message: 'Say why the window is closed.' }] : []),
  ]);
  const save = () => !early.stop() && void run('close', async () => (await onClose({ startsOn: dayKey(from!), endsOn: dayKey(to!), reason: reason.trim() }), onOpenChange(false)));
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Close the trading window"
      size="md"
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" loading={busy === 'close'} onClick={save}>
            Close the window
          </Button>
        </>
      }
    >
      <div className="yx-ppl__stack">
        <Text as="p">Designated persons cannot ask for pre-clearance on these days, and none is approved.</Text>
        <FormField id="tw-from" label="First closed day" required error={early.errorOf('tw-from')}>
          <DatePicker value={from} onChange={setFrom} aria-label="First closed day" />
        </FormField>
        <FormField id="tw-to" label="Last closed day" required error={early.errorOf('tw-to')}>
          <DatePicker value={to} onChange={setTo} aria-label="Last closed day" />
        </FormField>
        <FormField id="tw-why" label="Why" required helper="For example: quarterly results due." error={early.errorOf('tw-why')}>
          <TextField value={reason} onChange={setReason} maxLength={200} />
        </FormField>
        {error && <InlineAlert tone="danger" title="Not saved">{error}</InlineAlert>}
      </div>
    </Dialog>
  );
}

/** PPL-44: the officer's calendar of closed periods, under the requests. */
function TradingWindowCard({ rows, onClose, onRemove, closingOpen = false }: { rows: TradingWindow[]; onClose: (input: TradingWindowInput) => Promise<void>; onRemove: (id: string) => Promise<void>; closingOpen?: boolean }) {
  const [closing, setClosing] = useState(closingOpen);
  return (
    <Card title="Trading window" actions={<Button size="sm" icon={Plus} onClick={() => setClosing(true)}>Close the window</Button>}>
      <PlainTable
        label="Closed periods"
        rows={rows}
        getRowId={(w) => w.id}
        columns={[
          { key: 'from', header: 'Closed from', cell: (w: TradingWindow) => formatDate(w.startsOn) },
          { key: 'to', header: 'Until', cell: (w: TradingWindow) => formatDate(w.endsOn) },
          { key: 'why', header: 'Why', cell: (w: TradingWindow) => w.reason },
          { key: 'act', header: '', cell: (w: TradingWindow) => <ConfirmDialog trigger={<Button size="sm">Remove</Button>} title="Remove this closed period?" consequence={`The window opens for ${formatDate(w.startsOn)} to ${formatDate(w.endsOn)}. The period stays in the audit.`} confirmLabel="Remove" destructive onConfirm={() => onRemove(w.id)} /> },
        ]}
        empty={<EmptyState title="The trading window is open" description="No closed periods. Close it before results or other price-sensitive news." />}
      />
      {closing && <CloseWindowDialog open onOpenChange={setClosing} onClose={onClose} />}
    </Card>
  );
}

// PPL-44 · compliance officer list
export function PreclearanceQueue({ live, closingOpen = false }: { live?: LivePreclearanceQueue; closingOpen?: boolean }) {
  const [rejecting, setRejecting] = useState<PreclearanceItem | null>(null);
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useRun();
  const rows = live
    ? live.rows.map((r) => ({ id: r.id, name: r.name ?? '', trade: tradeTitle(r), value: r.value, requested: r.requestedAt, status: r.status as string }))
    : [
        { id: '1', name: 'Arjun Kulkarni', trade: 'Sell 350 Deccan Agro Industries Ltd', value: 1225000, requested: new Date(2026, 8, 28), status: 'Pending' },
        { id: '2', name: 'Sana Nizami', trade: 'Buy 500 Coromandel Textiles Ltd', value: 1840000, requested: new Date(2026, 8, 26), status: 'Approved' },
        { id: '3', name: 'Suresh Pillai', trade: 'Sell 1,000 Nilgiri Logistics Ltd', value: 2100000, requested: new Date(2026, 8, 12), status: 'Expired' },
      ];
  const r = live?.rules ?? { decideDays: 2, validDays: 7 };
  return (
    <PeopleFrame active="Declarations">
      <PageHeader title="Pre-clearance requests" status={<Badge tone="warning">Confidential</Badge>} description={`Decide within ${r.decideDays} working days. Approvals are valid for ${r.validDays} trading days.`} />
      {error && <InlineAlert tone="danger" title="That didn't work">{error}</InlineAlert>}
      {live?.state === 'error' ? (
        <ErrorState title="We couldn't load the requests" description="Check your connection and try again." onRetry={live.onRetry} />
      ) : live?.state === 'loading' ? (
        <ListSkeleton label="Loading the requests" />
      ) : (
        <DataTable
          label="Pre-clearance requests"
          columns={[
            { key: 'name', header: 'Person', type: 'person', value: (x) => x.name, person: (x) => ({ name: x.name }), width: 200 },
            { key: 'trade', header: 'Trade', value: (x) => x.trade, width: 300 },
            { key: 'value', header: 'Value', type: 'money', value: (x) => x.value, width: 140 },
            { key: 'requested', header: 'Requested', type: 'date', value: (x) => x.requested, width: 130 },
            { key: 'status', header: 'Status', type: 'status', value: (x) => x.status, statusTone: (v) => (v === 'Approved' || v === 'Done' ? 'success' : v === 'Expired' ? 'neutral' : v === 'Rejected' ? 'danger' : 'warning'), width: 120 },
          ]}
          rows={rows}
          getRowId={(x) => x.id}
          rowButtons={(x) =>
            x.status === 'Pending' ? (
              <>
                <Button size="sm" onClick={live ? () => (setReason(''), setTried(false), setRejecting(live.rows.find((y) => y.id === x.id)!)) : undefined}>Reject</Button>
                <Button variant="approve" size="sm" loading={busy === x.id} onClick={live ? () => void run(x.id, () => live.onDecide(x.id, true)) : undefined}>Approve</Button>
              </>
            ) : null
          }
          empty={<EmptyState title="No requests" description="Designated persons' pre-clearance requests appear here." />}
        />
      )}
      {live ? live.windows && live.state === 'ready' && <TradingWindowCard rows={live.windows.rows} onClose={live.windows.onClose} onRemove={live.windows.onRemove} /> : <TradingWindowCard rows={SAMPLE_WINDOWS} onClose={async () => {}} onRemove={async () => {}} closingOpen={closingOpen} />}
      {live && rejecting && (
        <ConfirmDialog open onOpenChange={(o) => !o && setRejecting(null)} title={`Reject ${tradeTitle(rejecting)}?`} consequence={`${rejecting.name ?? 'The person'} sees your reason and may not trade on it.`} confirmLabel="Reject" destructive onConfirm={async () => {
          setTried(true);
          if (!reason.trim()) return false;
          await live.onDecide(rejecting.id, false, reason.trim());
        }}>
          <FormField label="Reason" required error={tried && !reason.trim() ? 'Enter a reason.' : null}>
            <TextArea rows={2} value={reason} onChange={setReason} maxLength={500} />
          </FormField>
        </ConfirmDialog>
      )}
    </PeopleFrame>
  );
}

// PPL-44 · phone
export function PreclearancePhone({ today, live }: { today: Date; /** T2-H: my pre-clearances on a phone, the same form and calls. */ live?: LivePreclearance }) {
  if (live) return <TradingPreclearance today={today} live={live} phone />;
  return <SamplePreclearancePhone today={today} />;
}

function SamplePreclearancePhone({ today }: { today: Date }) {
  const state = preclearanceState(new Date(2026, 8, 28), 7, today, false, false);
  return (
    <PhoneFrame tab="requests" title="Pre-clearance">
      <Card title="Sell 350 Deccan Agro">
        <Text as="p">Approved · valid until {formatDate(addDays(new Date(2026, 8, 28), 6))}</Text>
        <Badge tone={state === 'valid' ? 'success' : 'warning'}>{state}</Badge>
      </Card>
      <Button variant="primary" fullWidth>
        Report trade
      </Button>
      <Button fullWidth>New request</Button>
    </PhoneFrame>
  );
}
