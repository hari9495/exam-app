import { useState } from 'react';
import { Button } from '../../../components/button';
import { Checkbox } from '../../../components/choice';
import { DatePicker } from '../../../components/date';
import { Badge } from '../../../components/display';
import { Drawer } from '../../../components/drawer';
import { EmptyState, InlineAlert } from '../../../components/feedback';
import { FormField } from '../../../components/field';
import { Text } from '../../../components/foundations';
import { TextArea, TextField } from '../../../components/inputs';
import { ConfirmDialog } from '../../../components/overlay';
import { Segment } from '../../../components/segment';
import { Select } from '../../../components/select';
import { Card } from '../../../components/shell';
import { DataTable, type TableColumn } from '../../../components/table';
import { FileUpload } from '../../../components/upload';
import { RichTextEditor, richTextLength } from '../../../components/editor';
import { dayKey } from '../../../lib/dates';
import { LivePage, dateText } from '../../time/live/kit';
import type { ExitStep, Handoff } from './types';
import type { AssetRow, Choice, ClearanceItem, ExitRow, ExitType, ExitWorkspace, LoadState, MyAsset, MySeat } from './types';

// Lifecycle batch 6c, wired (design §10, §14): Me › Resign (PPL-18), the exit interview (PPL-21), my assets (PPL-25
// acknowledge), HR's exit cases and the exit workspace (PPL-19, with "Start exit"), clearance sign-offs (PPL-20) and the
// asset list (PPL-25). Plain words; single choices are Segments; a dialog's button explains what is missing when
// pressed, and no error shows while typing; the server's answer shows after the action.

const fromKey = (iso: string) => new Date(`${iso}T00:00:00`);
const MONEY = /^\d{1,12}(\.\d{1,2})?$/;
const COMPANY_TYPES: { value: Exclude<ExitType, 'resignation' | 'vrs'>; label: string }[] = [
  { value: 'retrenchment', label: 'Retrenchment' },
  { value: 'termination', label: 'Termination' },
  { value: 'probation_termination', label: 'Probation not confirmed' },
  { value: 'end_of_contract', label: 'End of contract' },
  { value: 'retirement', label: 'Retirement' },
  { value: 'death', label: 'Death in service' },
  { value: 'absconding', label: 'Absconding' },
];
const rupees = (s: string) => `₹${Number(s).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

function Facts({ rows }: { rows: [string, string | null | undefined][] }) {
  return (
    <dl className="yx-lif-facts">
      {rows
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <div key={k}>
            <dt>
              <Text tone="secondary" size="sm">
                {k}
              </Text>
            </dt>
            <dd>
              <Text>{v}</Text>
            </dd>
          </div>
        ))}
    </dl>
  );
}

// ------------------------------------------------------------------------------------------ my assets (PPL-25 acknowledge)

export interface MyAssetsScreenProps {
  state: LoadState;
  onRetry?: () => void;
  rows: MyAsset[] | null;
  onAcknowledge: (a: MyAsset) => Promise<unknown>;
  /** IT assets answer 2718: the software licence seats given to me (shown when there are any). */
  seats?: MySeat[] | null;
}

export function MyAssetsScreen(p: MyAssetsScreenProps) {
  const [busy, setBusy] = useState<string | null>(null);
  const columns: TableColumn<MyAsset>[] = [
    { key: 'name', header: 'Asset', value: (r) => r.name, render: (r) => <span className="yx-auth__item-main"><Text>{r.name}</Text><Text tone="secondary" size="sm">{`${r.category} · ${r.tag}`}</Text></span>, width: 240, hideable: false },
    { key: 'issued', header: 'Issued on', value: (r) => r.issuedOn, render: (r) => dateText(r.issuedOn), width: 130 },
    { key: 'condition', header: 'Condition when issued', value: (r) => r.condition, width: 220, optional: true },
    { key: 'ack', header: 'Received', value: (r) => r.acknowledgedAt ?? '', render: (r) => (r.ackNone ? <Badge tone="neutral">Not asked</Badge> : r.acknowledgedAt ? <Badge tone="success">Confirmed</Badge> : <Badge tone="warning">Waiting for confirmation</Badge>), width: 140 },
  ];
  const seatColumns: TableColumn<MySeat>[] = [
    { key: 'software', header: 'Software', value: (r) => [r.software, r.softwareVersion].filter(Boolean).join(' '), width: 240, hideable: false },
    { key: 'given', header: 'Given on', value: (r) => r.givenOn, render: (r) => dateText(r.givenOn), width: 130 },
    { key: 'expires', header: 'Licence expires', value: (r) => r.expiresOn ?? '', render: (r) => (r.expiresOn ? dateText(r.expiresOn) : 'Does not expire'), width: 150 },
  ];
  return (
    <LivePage title="My assets" description="Company things you hold. Confirm what you received; hand them back when you leave." state={p.state} onRetry={p.onRetry} what="your assets">
      {p.rows && (
        <div className="yx-set-stack">
        <DataTable
          label="My assets"
          columns={columns}
          rows={p.rows}
          getRowId={(r) => r.assignmentId}
          rowNoun={['asset', 'assets']}
          cardSummary
          empty={<EmptyState compact title="You hold no company assets." />}
          rowButtons={(r) =>
            r.acknowledgedAt ? null : (
              <Button
                size="sm"
                variant="primary"
                loading={busy === r.assignmentId}
                onClick={async () => {
                  setBusy(r.assignmentId);
                  try {
                    await p.onAcknowledge(r);
                  } finally {
                    setBusy(null);
                  }
                }}
              >
                I have it
              </Button>
            )
          }
        />
        {p.seats && p.seats.length > 0 && <DataTable label="My software licences" columns={seatColumns} rows={p.seats} getRowId={(r) => r.seatId} rowNoun={['licence', 'licences']} cardSummary />}
        </div>
      )}
    </LivePage>
  );
}

// ------------------------------------------------------------------------------------------ HR: exit cases (PPL-19)

export interface ExitCasesScreenProps {
  state: LoadState;
  onRetry?: () => void;
  rows: ExitRow[] | null;
  canStart: boolean;
  people: Choice[];
  today: string;
  onStart: (input: { employeeId: string; exitType: Exclude<ExitType, 'resignation' | 'vrs'>; lwd: string; reasonText: string; selectionBasis?: string; noticeMode?: 'notice' | 'pay_in_lieu'; irPermissionId?: string }) => Promise<{ id: string }>;
  /** 6e: government permission requests a retrenchment can name. */
  permissions?: Choice[];
  onOpen: (id: string) => void;
}

export function StartExitDialog({ people, permissions, today, onClose, onStart, deathConfirm }: { people: Choice[]; permissions: Choice[]; today: string; onClose: () => void; onStart: ExitCasesScreenProps['onStart']; /** Answer 3308 (1): another HR person confirms a death. */ deathConfirm?: boolean }) {
  const [who, setWho] = useState<string | null>(null);
  const [type, setType] = useState<Exclude<ExitType, 'resignation' | 'vrs'> | null>(null);
  const [basis, setBasis] = useState('');
  const [mode, setMode] = useState<'notice' | 'pay_in_lieu'>('notice');
  const [permission, setPermission] = useState<string | null>(null);
  const [lwd, setLwd] = useState<Date | null>(null);
  const [reason, setReason] = useState('');
  const past = type === 'death' || type === 'absconding';
  const ready = Boolean(who && type && lwd) && reason.trim().length >= 3 && (type !== 'retrenchment' || basis.trim().length >= 3);
  const [tried, setTried] = useState(false);
  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      size="md"
      title="Start an exit"
      consequence={type === 'termination' || type === 'probation_termination' ? 'Another HR person approves this before it starts. It is refused while the person is on maternity leave.' : type === 'death' && deathConfirm ? 'Another HR person confirms the death before the login closes and the nominees become payees.' : 'The exit starts at once: the offboarding checklist and clearance open.'}
      confirmLabel="Start exit"
      onConfirm={async () => {
        setTried(true);
        if (!ready) return false;
        await onStart({ employeeId: who!, exitType: type!, lwd: dayKey(lwd!), reasonText: reason.trim(), ...(type === 'retrenchment' ? { selectionBasis: basis.trim(), noticeMode: mode, ...(permission ? { irPermissionId: permission } : {}) } : {}) });
        onClose();
      }}
    >
      <FormField id="se-who" label="Person" required error={tried && !who ? 'Choose the person.' : null}>
        <Select aria-label="Person" value={who} onChange={setWho} options={people} searchable />
      </FormField>
      <FormField id="se-type" label="Kind of exit" required error={tried && !type ? 'Choose the kind of exit.' : null}>
        <Select aria-label="Kind of exit" value={type} onChange={(x) => { setType(x as Exclude<ExitType, 'resignation' | 'vrs'>); setLwd(null); }} options={COMPANY_TYPES} />
      </FormField>
      {type === 'retrenchment' && (
        <>
          <FormField id="se-basis" label="How the worker was chosen" required helper="For example: last come, first go in the operator category." error={tried && basis.trim().length < 3 ? 'Enter how the worker was chosen, at least 3 characters.' : null}>
            <TextField value={basis} onChange={setBasis} maxLength={500} />
          </FormField>
          <FormField id="se-mode" label="Notice">
            <Segment label="Notice" value={mode} onChange={setMode} options={[{ value: 'notice', label: 'Written notice' }, { value: 'pay_in_lieu', label: 'Wages in lieu' }]} />
          </FormField>
          <FormField id="se-perm" label="Government permission" optional helper="Needed at 300 or more workers; the exit cannot be approved without it.">
            <Select aria-label="Government permission" value={permission} onChange={setPermission} options={permissions} clearable />
          </FormField>
        </>
      )}
      <FormField id="se-lwd" label={type === 'death' ? 'Date of death' : type === 'absconding' ? 'Last day present' : 'Last working day'} required error={tried && !lwd ? 'Choose the day.' : null}>
        <DatePicker value={lwd} onChange={setLwd} {...(past ? { max: fromKey(today) } : { min: fromKey(today) })} aria-label="Last working day" />
      </FormField>
      <FormField id="se-reason" label="Reason" required helper="Kept on the record. The person does not see it here." error={tried && reason.trim().length < 3 ? 'Enter a reason of at least 3 characters.' : null}>
        <TextArea value={reason} onChange={setReason} rows={2} maxLength={1000} />
      </FormField>
    </ConfirmDialog>
  );
}

/** Answer 3308 (6): what HR records for a resignation received by email or on paper; the letter goes with it. */
export type RecordResignationInput = { employeeId: string; receivedVia: 'email' | 'paper'; receivedOn: string; reasonCode: string; reasonText: string };

/** Answer 3308 (6): HR records a resignation that came by email or on paper, with the letter; the employee can dispute it. */
export function RecordResignationDialog({ people, reasons, today, onClose, onRecord }: { people: Choice[]; reasons: string[]; today: string; onClose: () => void; onRecord: (input: RecordResignationInput, letter: File) => Promise<unknown> }) {
  const [who, setWho] = useState<string | null>(null);
  const [via, setVia] = useState<'email' | 'paper'>('email');
  const [on, setOn] = useState<Date | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [letter, setLetter] = useState<File | null>(null);
  const [tried, setTried] = useState(false);
  const problems = {
    who: who ? null : 'Choose the person.',
    on: on ? null : 'Choose the day it was received.',
    reason: reason ? null : 'Choose the reason they gave.',
    text: richTextLength(text) < 3 ? 'Write what they said, at least 3 characters.' : richTextLength(text) > 1000 ? 'Keep it within 1,000 characters.' : null,
    letter: letter ? null : 'Attach the email or letter.',
  };
  const shown = (k: keyof typeof problems) => (tried ? problems[k] : null);
  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      size="md"
      title="Record a resignation"
      consequence="It goes to the manager and then another HR person, as if the employee had resigned here. The employee is told and can dispute it before it is accepted."
      confirmLabel="Record resignation"
      onConfirm={async () => {
        setTried(true);
        if (Object.values(problems).some(Boolean)) return false;
        await onRecord({ employeeId: who!, receivedVia: via, receivedOn: dayKey(on!), reasonCode: reason!, reasonText: text }, letter!);
        onClose();
      }}
    >
      <FormField id="rr-who" label="Person" required error={shown('who')}>
        <Select aria-label="Person" value={who} onChange={setWho} options={people} searchable />
      </FormField>
      <FormField id="rr-via" label="Received by">
        <Segment label="Received by" value={via} onChange={(v) => setVia(v as 'email' | 'paper')} options={[{ value: 'email', label: 'Email' }, { value: 'paper', label: 'Letter on paper' }]} />
      </FormField>
      <FormField id="rr-on" label="Received on" required helper="The notice period runs from this day. Up to 60 days back." error={shown('on')}>
        <DatePicker value={on} onChange={setOn} max={fromKey(today)} aria-label="Received on" />
      </FormField>
      <FormField id="rr-reason" label="Reason" required error={shown('reason')}>
        <Select aria-label="Reason" value={reason} onChange={setReason} options={reasons.map((r) => ({ value: r, label: r }))} />
      </FormField>
      {/* Answer 3328: the same formatting-only note as the employee's own resignation; no @mention or pictures. */}
      <FormField id="rr-text" label="What they said" required error={shown('text')}>
        <RichTextEditor value={text} onChange={setText} mergeFields={[]} />
      </FormField>
      <FormField id="rr-letter" label="The email or letter" required helper="Kept as the person's confidential document." error={shown('letter')}>
        <FileUpload id="rr-letter" multiple={false} accept={['.pdf', '.jpg', '.png']} upload={async (f) => setLetter(f)} onItemsChange={(items) => setLetter(items.find((i) => i.status === 'done')?.file ?? null)} />
      </FormField>
    </ConfirmDialog>
  );
}

// ------------------------------------------------------------------------------------------ HR: one exit (PPL-19 workspace)

export interface ExitCaseScreenProps {
  state: LoadState;
  onRetry?: () => void;
  data: ExitWorkspace | null;
  today: string;
  onBack: () => void;
  onNotice: (input: { kind: 'early_release' | 'buyout' | 'lwd_change'; lwd: string; buyoutBy: 'employee' | 'company' | null; buyoutDays: number | null; reason: string; version: number }) => Promise<unknown>;
  onHrFacts: (input: { rehireEligible: boolean | null; rehireReason: string | null; regretted: boolean | null; backfillRequested: boolean; hold: boolean; holdReason: string | null; holdReviewOn: string | null; version: number }) => Promise<unknown>;
  onSignOff: SignOffHandler;
  /** HR with the confidential exit key: the leaver's answered exit interview (PPL-21). */
  interviewHref: string;
  checklistHref: (journeyId: string) => string;
  /** 6d: the steps after the last day (HR) and the payroll hand-off (HR or payroll). */
  steps?: ExitStep[] | null;
  onRetryStep?: (s: ExitStep) => Promise<unknown>;
  onStepDone?: (s: ExitStep, note: string) => Promise<unknown>;
  handoff?: Handoff | null;
  onSettledOutside?: (input: { settledOn: string; reason: string }) => Promise<unknown>;
  /** HR undoes an exit HR started, before the last working day (founder 28 Oct 2026). */
  onWithdraw?: (reason: string) => Promise<unknown>;
  /** Answer 3308 (4): HR reopens a signed-off clearance item, with the reason. */
  onReopen?: (item: ClearanceItem, reason: string) => Promise<unknown>;
}
export type SignOffHandler = (item: ClearanceItem, input: { action: 'clear' | 'waive'; note: string | null; recoveryAmount: string | null; recoveryReason: string | null }) => Promise<unknown>;

/** HR withdraws an exit HR started: a reason is required (shown on click, never a disabled confirm). */
export function WithdrawExitDialog({ name, approvalPending, onClose, onWithdraw }: { name: string; approvalPending: boolean; onClose: () => void; onWithdraw: (reason: string) => Promise<unknown> }) {
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const short = reason.trim().length < 3;
  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Withdraw the exit of ${name}?`}
      consequence={`${approvalPending ? 'The approval request ends. ' : ''}The offboarding checklist and clearance stop, and ${name.split(' ')[0]} stays with the company. Any assets stay with them. Their manager is told.`}
      confirmLabel="Withdraw exit"
      destructive
      onConfirm={async () => {
        setTried(true);
        if (short) return false;
        await onWithdraw(reason.trim());
        onClose();
      }}
    >
      <FormField id="wd-exit-reason" label="Why" required error={tried && short ? 'Enter a reason of at least 3 characters.' : null}>
        <TextArea value={reason} onChange={setReason} rows={2} maxLength={500} />
      </FormField>
    </ConfirmDialog>
  );
}

export function NoticeDialog({ d, today, onClose, onNotice }: { d: ExitWorkspace; today: string; onClose: () => void; onNotice: ExitCaseScreenProps['onNotice'] }) {
  const [kind, setKind] = useState<'early_release' | 'buyout' | 'lwd_change'>('early_release');
  const [lwd, setLwd] = useState<Date | null>(null);
  const [by, setBy] = useState<'employee' | 'company'>('employee');
  const [days, setDays] = useState('');
  const [reason, setReason] = useState('');
  const day = lwd ? dayKey(lwd) : null;
  const dayError = !day ? 'Choose the new last working day.' : day === d.lastDay ? 'Choose a day other than the current last working day.' : kind === 'early_release' && day >= d.lastDay ? 'Choose a day before the current last working day.' : null;
  const ready = !dayError && (kind !== 'buyout' || /^\d{1,3}$/.test(days)) && reason.trim().length >= 3;
  const [tried, setTried] = useState(false);
  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      size="md"
      title="Change the last working day?"
      consequence="Another HR person approves it. The offboarding checklist then moves with the new day."
      confirmLabel="Send for approval"
      onConfirm={async () => {
        setTried(true);
        if (!ready) return false;
        await onNotice({ kind, lwd: day!, buyoutBy: kind === 'buyout' ? by : null, buyoutDays: kind === 'buyout' ? Number(days) : null, reason: reason.trim(), version: d.version });
        onClose();
      }}
    >
      <Segment label="Kind of change" value={kind} onChange={setKind} options={[{ value: 'early_release', label: 'Early release' }, { value: 'buyout', label: 'Notice buy-out' }, { value: 'lwd_change', label: 'Another day' }]} />
      <FormField id="nc-lwd" label="New last working day" required helper={`Now ${dateText(d.lastDay)}.`} error={tried ? dayError : null}>
        <DatePicker value={lwd} onChange={setLwd} min={fromKey(today)} aria-label="New last working day" />
      </FormField>
      {kind === 'buyout' && (
        <div className="yx-lif-grid">
          <FormField id="nc-by" label="Paid by" required>
            <Segment label="Paid by" value={by} onChange={setBy} options={[{ value: 'employee', label: 'The employee' }, { value: 'company', label: 'The company' }]} />
          </FormField>
          <FormField id="nc-days" label="Notice days bought out" required error={tried && !/^\d{1,3}$/.test(days) ? 'Enter the number of days, up to 3 digits.' : null}>
            <TextField value={days} onChange={setDays} inputMode="numeric" maxLength={3} />
          </FormField>
        </div>
      )}
      <FormField id="nc-reason" label="Reason" required error={tried && reason.trim().length < 3 ? 'Enter a reason of at least 3 characters.' : null}>
        <TextArea value={reason} onChange={setReason} rows={2} maxLength={500} />
      </FormField>
    </ConfirmDialog>
  );
}

export function HrFactsDialog({ d, onClose, onSave }: { d: ExitWorkspace; onClose: () => void; onSave: ExitCaseScreenProps['onHrFacts'] }) {
  const h = d.hr!;
  const tri = (b: boolean | null) => (b === null ? 'open' : b ? 'yes' : 'no');
  const fromTri = (s: string) => (s === 'open' ? null : s === 'yes');
  const [rehire, setRehire] = useState(tri(h.rehireEligible));
  const [rehireReason, setRehireReason] = useState(h.rehireReason ?? '');
  const [regretted, setRegretted] = useState(tri(h.regretted));
  const [backfill, setBackfill] = useState(h.backfillRequested);
  const [hold, setHold] = useState(Boolean(h.holdReason));
  const [holdReason, setHoldReason] = useState(h.holdReason ?? '');
  const [review, setReview] = useState<Date | null>(h.holdReviewOn ? fromKey(h.holdReviewOn) : null);
  const ready = !hold || holdReason.trim().length >= 3;
  const [tried, setTried] = useState(false);
  const choices = [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }, { value: 'open', label: 'Not decided' }];
  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      size="md"
      title="HR-only facts"
      consequence="Only people with the confidential exit key see these. The leaver sees only that their letters are on hold."
      confirmLabel="Save"
      onConfirm={async () => {
        setTried(true);
        if (!ready) return false;
        await onSave({ rehireEligible: fromTri(rehire), rehireReason: rehireReason.trim() || null, regretted: fromTri(regretted), backfillRequested: backfill, hold, holdReason: hold ? holdReason.trim() : null, holdReviewOn: hold && review ? dayKey(review) : null, version: d.version });
        onClose();
      }}
    >
      <FormField id="hr-rehire" label="Eligible for rehire">
        <Segment label="Eligible for rehire" value={rehire} onChange={setRehire} options={choices} />
      </FormField>
      {rehire === 'no' && (
        <FormField id="hr-rehire-why" label="Why not" optional>
          <TextField value={rehireReason} onChange={setRehireReason} maxLength={500} />
        </FormField>
      )}
      <FormField id="hr-regret" label="Regretted loss">
        <Segment label="Regretted loss" value={regretted} onChange={setRegretted} options={choices} />
      </FormField>
      <Checkbox checked={backfill} onChange={setBackfill} label="Ask for a backfill" />
      <Checkbox checked={hold} onChange={setHold} label="Hold the relieving and experience letters" />
      {hold && (
        <div className="yx-lif-grid">
          <FormField id="hr-hold" label="Why (HR only)" required error={tried && holdReason.trim().length < 3 ? 'Enter a reason of at least 3 characters.' : null}>
            <TextField value={holdReason} onChange={setHoldReason} maxLength={500} />
          </FormField>
          <FormField id="hr-review" label="Review on" optional>
            <DatePicker value={review} onChange={setReview} aria-label="Review on" />
          </FormField>
        </div>
      )}
    </ConfirmDialog>
  );
}

// ------------------------------------------------------------------------------------------ clearance (PPL-20)

export function SignOffDialog({ item, onClose, onSignOff }: { item: ClearanceItem; onClose: () => void; onSignOff: SignOffHandler }) {
  const [action, setAction] = useState<'clear' | 'waive'>('clear');
  const [note, setNote] = useState('');
  const [recovery, setRecovery] = useState(false);
  const [amount, setAmount] = useState('');
  const [why, setWhy] = useState('');
  const amountOk = MONEY.test(amount) && Number(amount) > 0;
  const ready = (action === 'clear' ? !recovery || (amountOk && why.trim().length >= 3) : note.trim().length >= 3);
  const [tried, setTried] = useState(false);
  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      size="md"
      title={item.title}
      consequence="A recovery goes to payroll for the final settlement. Open items never stop the exit."
      confirmLabel={action === 'clear' ? 'Sign off' : 'Waive'}
      onConfirm={async () => {
        setTried(true);
        if (!ready) return false;
        await onSignOff(item, { action, note: note.trim() || null, recoveryAmount: action === 'clear' && recovery ? amount : null, recoveryReason: action === 'clear' && recovery ? why.trim() : null });
        onClose();
      }}
    >
      <Segment label="Outcome" value={action} onChange={setAction} options={[{ value: 'clear', label: 'Cleared' }, { value: 'waive', label: 'Waive' }]} />
      {action === 'clear' && <Checkbox checked={recovery} onChange={setRecovery} label="Something is owed (a recovery)" />}
      {action === 'clear' && recovery && (
        <div className="yx-lif-grid">
          <FormField id="so-amount" label="Amount (₹)" required error={tried && !amountOk ? 'Enter an amount above 0.' : null}>
            <TextField value={amount} onChange={setAmount} inputMode="decimal" maxLength={15} />
          </FormField>
          <FormField id="so-why" label="For" required error={tried && why.trim().length < 3 ? 'Enter what it is for, at least 3 characters.' : null}>
            <TextField value={why} onChange={setWhy} maxLength={300} />
          </FormField>
        </div>
      )}
      <FormField id="so-note" label="Note" required={action === 'waive'} optional={action === 'clear'} error={tried && action === 'waive' && note.trim().length < 3 ? 'Enter a note of at least 3 characters.' : null}>
        <TextArea value={note} onChange={setNote} rows={2} maxLength={1000} />
      </FormField>
    </ConfirmDialog>
  );
}

// ------------------------------------------------------------------------------------------ assets (PPL-25)

export interface AssetsScreenProps {
  state: LoadState;
  onRetry?: () => void;
  rows: AssetRow[] | null;
  canAdd: boolean;
  today: string;
  entities: Choice[];
  locations: (Choice & { entityId: string })[];
  people: Choice[];
  onAdd: (input: { categoryId: string; name: string; tag: string; serial: string | null; legalEntityId: string | null; locationId: string | null; cost: string | null; supplierId?: string }) => Promise<unknown>;
  onIssue: (a: AssetRow, input: { employeeId: string; issuedOn: string; condition: string }) => Promise<unknown>;
  onReturn: (a: AssetRow, input: { returnedOn: string; condition: string; status: 'in_stock' | 'in_repair' | 'lost' }) => Promise<unknown>;
}


/** IT assets part 1 (answer 2712): a category from the company list (Settings 2.8), with its next tag (2720). */
export type AssetCategoryChoice = Choice & { nextTag?: string | null };

export function AddAssetDrawer({ categories, entities, locations, suppliers, onClose, onAdd }: { categories: AssetCategoryChoice[]; entities: Choice[]; locations: (Choice & { entityId: string })[]; /** Answer 2716: the active IT and Admin suppliers. */ suppliers?: Choice[]; onClose: () => void; onAdd: AssetsScreenProps['onAdd'] }) {
  const [category, setCategory] = useState<string | null>(null);
  const [supplier, setSupplier] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  // Answer 2720: the category's next tag fills the tag while it is empty or still the last suggestion.
  const [suggested, setSuggested] = useState<string | null>(null);
  const pickCategory = (x: string | null) => {
    setCategory(x);
    const next = categories.find((c) => c.value === x)?.nextTag ?? null;
    if (!tag || tag === suggested) setTag(next ?? '');
    setSuggested(next);
  };
  const [serial, setSerial] = useState('');
  const [entity, setEntity] = useState<string | null>(entities.length === 1 ? entities[0].value : null);
  const [location, setLocation] = useState<string | null>(null);
  const [cost, setCost] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const problems = {
    category: category ? null : 'Choose the category.',
    name: name.trim() ? null : 'Enter the name.',
    tag: !tag.trim() ? 'Enter the asset tag.' : /^[A-Za-z0-9][A-Za-z0-9._/-]{0,59}$/.test(tag.trim()) ? null : 'Use letters, digits, dot, dash or slash, starting with a letter or digit.',
    cost: !cost || MONEY.test(cost) ? null : 'Enter an amount like 54000 or 54000.50.',
  };
  const shown = (k: keyof typeof problems) => (tried ? problems[k] : null);
  return (
    <Drawer
      open
      onOpenChange={(o) => !o && onClose()}
      title="Add asset"
      dirty={Boolean(name || tag)}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            loading={busy}
            onClick={async () => {
              setTried(true);
              if (Object.values(problems).some(Boolean)) return;
              setBusy(true);
              setError(null);
              try {
                await onAdd({ categoryId: category!, name: name.trim(), tag: tag.trim(), serial: serial.trim() || null, legalEntityId: entity, locationId: location, cost: cost || null, ...(supplier ? { supplierId: supplier } : {}) });
                onClose();
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            Add asset
          </Button>
        </>
      }
    >
      {error && (
        <InlineAlert tone="danger" title="Not added">
          {error}
        </InlineAlert>
      )}
      <div className="yx-lif-grid">
        <FormField id="as-cat" label="Category" required helper="The list is in Settings › Assets." error={shown('category')}>
          <Select aria-label="Category" value={category} onChange={pickCategory} options={categories} />
        </FormField>
        <FormField id="as-name" label="Name" required error={shown('name')}>
          <TextField value={name} onChange={setName} maxLength={150} />
        </FormField>
        <FormField id="as-tag" label="Asset tag" required helper={suggested && tag === suggested ? 'The next tag of this category. You can type your own.' : 'Unique in the company: letters, digits, dot, dash, slash.'} error={shown('tag')}>
          <TextField value={tag} onChange={setTag} maxLength={60} />
        </FormField>
        <FormField id="as-serial" label="Serial number" optional>
          <TextField value={serial} onChange={setSerial} maxLength={100} />
        </FormField>
        <FormField id="as-entity" label="Legal entity" optional>
          <Select aria-label="Legal entity" value={entity} onChange={(x) => { setEntity(x); setLocation(null); }} options={entities} clearable />
        </FormField>
        <FormField id="as-location" label="Location" optional>
          <Select aria-label="Location" value={location} onChange={setLocation} options={locations.filter((l) => l.entityId === entity)} disabled={!entity} clearable />
        </FormField>
        <FormField id="as-cost" label="Cost (₹)" optional helper="Used as the recovery when it is not returned." error={shown('cost')}>
          <TextField value={cost} onChange={setCost} inputMode="decimal" maxLength={15} />
        </FormField>
        {suppliers && (
          <FormField id="as-supplier" label="Supplier" optional helper="The list is in People › Asset suppliers.">
            <Select aria-label="Supplier" value={supplier} onChange={setSupplier} options={suppliers} clearable />
          </FormField>
        )}
      </div>
    </Drawer>
  );
}

// ------------------------------------------------------------------------------------------ 6d: after the last day

export function HandoffCard({ h, today, onSettled }: { h: Handoff; today: string; onSettled?: (input: { settledOn: string; reason: string }) => Promise<unknown> }) {
  const [settling, setSettling] = useState(false);
  const [on, setOn] = useState<Date | null>(fromKey(today));
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const c = h.current;
  return (
    <Card
      title="Payroll hand-off"
      actions={
        h.canSettle && !h.settledOutside && onSettled ? (
          <Button size="sm" onClick={() => { setTried(false); setSettling(true); }}>
            Settled outside YukthiX
          </Button>
        ) : undefined
      }
    >
      <Text as="p" tone="secondary" size="sm">
        Payroll calculates the final settlement from this record. Nothing here is an amount to pay.
      </Text>
      {c && (
        <Facts
          rows={[
            ['Final dues by', dateText(c.wagesDueBy)],
            ['Last working day', dateText(c.lwd)],
            ['Notice served', c.noticeServedDays === null ? null : `${c.noticeServedDays} days`],
            ['Letters on hold', c.holds.letters ? 'Yes' : 'No'],
            ['Revision', `${c.revision} (${c.cause.replace(/_/g, ' ')})`],
          ]}
        />
      )}
      {c && c.recoveries.length > 0 ? (
        <ul className="yx-lif-list">
          {c.recoveries.map((x, i) => (
            <li key={i}>
              <Badge tone={x.status === 'open' ? 'warning' : 'neutral'}>{x.status === 'open' ? 'Possible recovery' : 'Recovery'}</Badge> <Text>{`${x.title}${x.amount ? `: ${rupees(x.amount)}` : ''}${x.reason ? ` (${x.reason})` : ''}`}</Text>
            </li>
          ))}
        </ul>
      ) : (
        <Text as="p">No recoveries.</Text>
      )}
      {h.settledOutside && <InlineAlert tone="info" title="Settled outside YukthiX">{`On ${dateText(h.settledOutside.on)}. ${h.settledOutside.reason}`}</InlineAlert>}
      {settling && onSettled && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setSettling(false)}
          title="Settled outside YukthiX?"
          consequence="The exit closes. Use this until payroll's final settlement is in YukthiX."
          confirmLabel="Close the exit"
          onConfirm={async () => {
            setTried(true);
            if (!on || reason.trim().length < 3) return false;
            await onSettled({ settledOn: dayKey(on!), reason: reason.trim() });
            setSettling(false);
          }}
        >
          <FormField id="so-on" label="Settled on" required error={tried && !on ? 'Choose the day it was settled.' : null}>
            <DatePicker value={on} onChange={setOn} max={fromKey(today)} aria-label="Settled on" />
          </FormField>
          <FormField id="so-reason" label="How" required helper="For example: paid by bank transfer." error={tried && reason.trim().length < 3 ? 'Enter how it was settled, at least 3 characters.' : null}>
            <TextArea value={reason} onChange={setReason} rows={2} maxLength={500} />
          </FormField>
        </ConfirmDialog>
      )}
    </Card>
  );
}
