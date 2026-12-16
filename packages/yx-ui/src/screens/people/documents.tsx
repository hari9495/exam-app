// PPL-27 Document verification queue · PPL-28 Issue letter + bulk issue + issued letters register · PPL-29 Letter templates
// PPL-30 My documents & letters · PPL-31 Self-service certificate request (P05 §4.2–4.6, §7, Q7, Q8).
import { useEffect, useState, type ReactNode } from 'react';
import { useViewInUrl } from '../../lib/view-in-url';
import { Camera, Copy, Download, FileUp, Link2, Mail, Plus, Share2, Upload } from 'lucide-react';
import { PhoneFrame } from '../_kit/frames';
import { Button, IconButton } from '../../components/button';
import { Breadcrumbs, Card, ObjectHeader, PageHeader, Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/shell';
import { DataTable, type TableColumn } from '../../components/table';
import { Drawer } from '../../components/drawer';
import { BottomSheet, ConfirmDialog, Dialog, TypeToConfirmDialog } from '../../components/overlay';
import { Badge } from '../../components/display';
import { EmptyState, ErrorState, NoAccessState, InlineAlert, Skeleton } from '../../components/feedback';
import { FormField, useTooEarly } from '../../components/field';
import { MultiSelect, Select } from '../../components/select';
import { TextArea, TextField } from '../../components/inputs';
import { RadioGroup } from '../../components/choice';
import { Segment } from '../../components/segment';
import { DocumentViewer, PdfPages } from '../../components/document';
import { FONT_SIZES, HIGHLIGHT_COLOURS, RICH_TOOLS, RichTextEditor, TEXT_COLOURS } from '../../components/editor';
import { LetterDocument, type LetterData } from '../../components/print';
import { Stepper } from '../../components/stepper';
import { DatePicker } from '../../components/date';
import { dayKey } from '../../lib/dates';
import { FileUpload } from '../../components/upload';
import { ApprovalTimeline } from '../../components/timeline';
import { MenuItem } from '../../components/menu';
import { Icon, Text } from '../../components/foundations';
import { formatBytes, formatDate } from '../../lib/format';
import type { FieldClass,  } from './people-logic';
import type { BulkLetterCheck, BulkLetterQuery, CosignerInput, EditorParagraph, EditorRun, Letter as LiveLetter, LetterTemplate, LetterTemplates, QueueDocument } from './live/types';
import { useToast } from '../../components/notify';
import { ISSUED_LETTERS, MY_DOCS, TEMPLATES, VERIFY_QUEUE } from './people-data';
import { ClassBadge, exportCsv, ListSkeleton, MeFrame, MePageFrame, PeopleFrame, useSay } from './people-kit';
import { MList, MRow } from '../settings/mobile-kit';
import { AcceptDialog } from './live/joining';

const SCAN = (title: string) =>
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='600' height='380' viewBox='0 0 600 380'><rect x='10' y='10' width='580' height='360' fill='none' stroke='black' stroke-width='2'/><text x='40' y='70' font-family='sans-serif' font-size='28'>${title}</text><text x='40' y='120' font-family='sans-serif' font-size='18'>Sample scan for review</text><rect x='40' y='160' width='140' height='170' fill='none' stroke='black'/><text x='220' y='200' font-family='sans-serif' font-size='18'>Name: K Reddy</text><text x='220' y='240' font-family='sans-serif' font-size='18'>Account: XXXX XXXX 4410</text></svg>`,
  );

const KAVERI = { name: 'Kaveri Foods Pvt Ltd', address: ['4th Floor, Prestige Meridian, MG Road', 'Bengaluru 560001, Karnataka'], registration: 'CIN U15400KA2011PTC058812' };

/* ================================================================== PPL-27 verification queue */

type Verify = (typeof VERIFY_QUEUE)[number];

/** The live app's verification queue (design audit step 3). */
export interface LiveDocQueue {
  state: 'ready' | 'loading' | 'error' | 'no-access';
  onRetry: () => void;
  rows: QueueDocument[];
  /** The file as a local URL for the viewer (the API checks access; it opens only after the virus check). */
  loadFile: (d: QueueDocument) => Promise<{ url: string; name: string; type: string }>;
  onDownload: (d: QueueDocument) => void;
  onDecide: (d: QueueDocument, decision: 'verify' | 'reject', reason?: string) => Promise<void>;
}

const REJECT_REASONS = ['Name does not match the record', 'Image is unclear', 'Wrong document type', 'Expired document'];
const CLS: Record<string, FieldClass> = { public: 'Public', internal: 'Internal', personal: 'Personal', confidential: 'Confidential', special: 'Special' };

function LiveDocumentQueue({ live }: { live: LiveDocQueue }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [mode, setMode] = useState<'view' | 'reject'>('view');
  const [file, setFile] = useState<{ url: string; name: string; type: string } | 'loading' | 'error' | null>(null);
  const [reason, setReason] = useState<string | null>(REJECT_REASONS[0]);
  const [message, setMessage] = useState('');
  const rejectEarly = useTooEarly(!reason ? [{ fieldId: 'dq-reason', message: 'Choose the reason.' }] : []);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const open = live.rows.find((r) => r.id === openId) ?? null;
  const first = open?.person?.split(' ')[0] ?? 'the person';
  const status = (r: QueueDocument) => (r.file?.scanStatus === 'clean' ? 'Needs review' : r.file?.scanStatus === 'infected' ? 'Blocked: virus found' : 'Scanning');
  const show = async (r: QueueDocument) => {
    setOpenId(r.id);
    setMode('view');
    setFailed(null);
    setReason(REJECT_REASONS[0]);
    setMessage('');
    if (r.file?.scanStatus !== 'clean') return setFile(null);
    setFile('loading');
    try {
      setFile(await live.loadFile(r));
    } catch {
      setFile('error');
    }
  };
  const close = () => {
    if (file && typeof file === 'object') URL.revokeObjectURL(file.url);
    setFile(null);
    setOpenId(null);
  };
  const decide = async (decision: 'verify' | 'reject') => {
    if (!open) return;
    setBusy(true);
    setFailed(null);
    try {
      await live.onDecide(open, decision, decision === 'reject' ? [reason, message.trim()].filter(Boolean).join('. ') : undefined);
      close();
    } catch (e) {
      setFailed(e instanceof Error ? e.message : 'That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const cols: TableColumn<QueueDocument>[] = [
    { key: 'name', header: 'Employee', type: 'person', value: (r) => r.person ?? '', person: (r) => ({ name: r.person ?? '' }), width: 200 },
    { key: 'type', header: 'Document', value: (r) => r.typeName, render: (r) => <span className="yx-ppl__row">{r.typeName} <ClassBadge cls={CLS[r.sensitivity] ?? 'Internal'} /></span>, groupable: true, width: 260 },
    { key: 'uploaded', header: 'Uploaded', type: 'date', value: (r) => (r.uploadedAt ? new Date(r.uploadedAt) : null), width: 130 },
    { key: 'status', header: 'Status', type: 'status', value: status, statusTone: (v) => (v === 'Scanning' ? 'info' : String(v).startsWith('Blocked') ? 'danger' : 'warning'), width: 170 },
  ];
  return (
    <PeopleFrame active="Documents & letters">
      <PageHeader title="Document verification" description="PAN, Aadhaar, bank proof, education and experience proofs must be verified before payroll, payouts or filings use them. Open each one, then verify it or send it back with the reason." />
      {live.state === 'no-access' ? (
        <NoAccessState what="the documents to verify" grantedBy="your HR admin" />
      ) : live.state === 'error' ? (
        <ErrorState title="We couldn't load the documents to verify" description="Check your connection and try again." onRetry={live.onRetry} />
      ) : (
        <DataTable
          label="Documents to verify"
          columns={cols}
          rows={live.rows}
          getRowId={(r) => r.id}
          state={live.state === 'loading' ? 'loading' : 'ready'}
          onRowClick={(r) => void show(r)}
          activeRowId={openId}
          rowButtons={(r) => (r.file?.scanStatus === 'clean' ? <Button variant="review" size="sm" onClick={() => void show(r)}>Review</Button> : null)}
          // Ask several people to re-upload at once: not in the live app yet (left out); Reject asks one person.
          empty={<EmptyState title="Nothing to verify" description="New uploads that need a check appear here. Payroll pre-flight lists anyone still unverified." />}
        />
      )}
      <Drawer
        open={!!open}
        onOpenChange={(o) => !o && close()}
        size="lg"
        title={`${open?.typeName ?? ''} · ${open?.person ?? ''}`}
        subtitle={open ? `${open.uploadedAt ? `Uploaded ${formatDate(new Date(open.uploadedAt))} · ` : ''}${open.file?.scanStatus === 'clean' ? 'virus scan passed' : open.file?.scanStatus === 'infected' ? 'a virus was found: the file is blocked' : 'virus scan running'}` : undefined}
        meta={open && <ClassBadge cls={CLS[open.sensitivity] ?? 'Internal'} />}
        footer={
          open?.file?.scanStatus !== 'clean' ? (
            <Button onClick={close}>Close</Button>
          ) : mode === 'reject' ? (
            <>
              <Button onClick={() => setMode('view')}>Back</Button>
              <Button variant="danger" loading={busy} onClick={() => !rejectEarly.stop() && void decide('reject')}>
                Reject and ask to re-upload
              </Button>
            </>
          ) : (
            <>
              <Button onClick={() => setMode('reject')}>Reject</Button>
              <Button variant="primary" loading={busy} onClick={() => void decide('verify')}>
                Mark verified
              </Button>
            </>
          )
        }
      >
        {open && (
          <div className="yx-ppl__stack">
            {failed && <InlineAlert tone="danger" title={failed} />}
            {open.sensitivity === 'special' && <Text size="sm" tone="secondary" as="p">Special class: this view is recorded.</Text>}
            {mode === 'reject' ? (
              <div className="yx-ppl__form">
                <FormField id="dq-reason" label="Reason" required error={rejectEarly.errorOf('dq-reason')}>
                  <Select options={REJECT_REASONS.map((x) => ({ value: x, label: x }))} value={reason} onChange={setReason} />
                </FormField>
                <FormField label={`Message to ${first}`} optional helper="Say what to upload instead.">
                  <TextArea rows={3} value={message} onChange={setMessage} maxLength={400} />
                </FormField>
              </div>
            ) : open.file?.scanStatus !== 'clean' ? (
              <InlineAlert tone={open.file?.scanStatus === 'infected' ? 'danger' : 'info'}>{open.file?.scanStatus === 'infected' ? `Ask ${first} to upload a clean copy.` : 'The file opens once the virus scan finishes.'}</InlineAlert>
            ) : (
              <DocumentViewer
                fileName={file && typeof file === 'object' ? file.name : (open.file?.name ?? open.typeName)}
                {...(file && typeof file === 'object' ? { mimeType: file.type } : {})}
                state={file === 'error' ? 'error' : file === 'loading' || !file ? 'loading' : 'ready'}
                onDownload={() => live.onDownload(open)}
                versions={[{ id: 'current', label: `Version ${open.versions ?? 1}`, url: file && typeof file === 'object' ? file.url : '', uploadedBy: open.uploadedBy ?? open.person ?? '', uploadedAt: open.uploadedAt ? new Date(open.uploadedAt) : new Date(), size: open.file?.size ?? 0 }]}
              />
            )}
          </div>
        )}
      </Drawer>
    </PeopleFrame>
  );
}

// PPL-27
export function DocumentVerificationQueue(props: { rows: Verify[]; defaultOpenId?: string; rejecting?: boolean; live?: LiveDocQueue }) {
  return props.live ? <LiveDocumentQueue live={props.live} /> : <SampleDocumentQueue {...props} />;
}

function SampleDocumentQueue({ rows, defaultOpenId, rejecting = false }: { rows: Verify[]; defaultOpenId?: string; rejecting?: boolean }) {
  const [openId, setOpenId] = useState<string | null>(defaultOpenId ?? null);
  const [mode, setMode] = useState<'view' | 'reject'>(rejecting ? 'reject' : 'view');
  const open = rows.find((r) => r.id === openId);
  const cols: TableColumn<Verify>[] = [
    { key: 'name', header: 'Employee', type: 'person', value: (r) => r.name, person: (r) => ({ name: r.name }), width: 200 },
    { key: 'type', header: 'Document', value: (r) => r.type, render: (r) => <span className="yx-ppl__row">{r.type} <ClassBadge cls={r.cls} /></span>, groupable: true, width: 230 },
    { key: 'uploaded', header: 'Uploaded', type: 'date', value: (r) => r.uploaded, width: 130 },
    { key: 'auto', header: 'Automated check', value: (r) => r.auto, width: 320 },
    { key: 'status', header: 'Status', type: 'status', value: (r) => r.status, statusTone: (v) => (v === 'Auto-verified' ? 'success' : v === 'Scanning' ? 'info' : 'warning'), width: 140 },
  ];
  return (
    <PeopleFrame active="Documents & letters">
      <PageHeader title="Document verification" description="PAN, Aadhaar, bank proof, education and experience proofs must be verified before payroll, payouts or filings use them. Automated checks verify on success; you review the rest." />
      <DataTable
        label="Documents to verify"
        columns={cols}
        rows={rows}
        getRowId={(r) => r.id}
        onRowClick={(r) => {
          setOpenId(r.id);
          setMode('view');
        }}
        activeRowId={openId}
        rowButtons={(r) => (r.status === 'Needs review' ? <Button variant="review" size="sm" onClick={() => setOpenId(r.id)}>Review</Button> : null)}
        selectable
        bulkActions={() => (
          <Button size="sm" icon={Mail}>
            Ask to re-upload
          </Button>
        )}
        empty={<EmptyState title="Nothing to verify" description="New uploads that need a check appear here. Payroll pre-flight lists anyone still unverified." />}
      />
      <Drawer
        open={!!open}
        onOpenChange={(o) => !o && setOpenId(null)}
        size="lg"
        title={`${open?.type ?? ''} · ${open?.name ?? ''}`}
        subtitle={open ? `Uploaded ${formatDate(open.uploaded)} · virus scan passed` : undefined}
        meta={open && <ClassBadge cls={open.cls} />}
        footer={
          mode === 'reject' ? (
            <>
              <Button onClick={() => setMode('view')}>Back</Button>
              <Button variant="danger">Reject and ask to re-upload</Button>
            </>
          ) : (
            <>
              <Button onClick={() => setMode('reject')}>Reject</Button>
              <Button variant="primary">Mark verified</Button>
            </>
          )
        }
      >
        {open && (
          <div className="yx-ppl__stack">
            <InlineAlert tone={open.auto.startsWith('Penny drop failed') ? 'warning' : 'info'} title="Automated check">
              {open.auto}
            </InlineAlert>
            {open.cls === 'Special' && <Text size="sm" tone="secondary" as="p">Special class: this view is recorded. Aadhaar shows only the last 4 digits outside this review.</Text>}
            {mode === 'reject' ? (
              <div className="yx-ppl__form">
                <FormField label="Reason" required>
                  <Select options={['Name does not match the record', 'Image is unclear', 'Wrong document type', 'Expired document'].map((x) => ({ value: x, label: x }))} value="Name does not match the record" onChange={() => {}} />
                </FormField>
                <FormField label="Message to the employee" required helper="Say what to upload instead.">
                  <TextArea rows={3} defaultValue="The bank shows the account holder as K Reddy. Upload a cancelled cheque or passbook page with your full name, Kavya Reddy." />
                </FormField>
              </div>
            ) : (
              <DocumentViewer fileName={`${open.type}.svg`} mimeType="image/svg+xml" versions={[{ id: 'v1', label: 'Version 1', url: SCAN(open.type), uploadedBy: open.name, uploadedAt: open.uploaded, size: 214000 }]} />
            )}
          </div>
        )}
      </Drawer>
    </PeopleFrame>
  );
}

/* ================================================================== PPL-28 letters */

export const PROMOTION_LETTER: LetterData = {
  company: KAVERI,
  date: new Date(2026, 8, 24),
  reference: 'KF/HR/2026/0418',
  recipient: { name: 'Arjun Kulkarni', lines: ['Senior Quality Inspector, Quality', 'Hosur plant'] },
  subject: 'Promotion to Quality Lead',
  body: <><p>Dear Arjun,</p><p>We are pleased to promote you to <strong>Quality Lead</strong> in grade G6 with effect from 1 October 2026. Your annual CTC will be ₹7,80,000 as set out in the annexure.</p><p>Your notice period becomes 90 days. All other terms of your appointment stay the same.</p><p>Congratulations, and thank you for leading the tablet inspection roll-out.</p></>,
  signatory: { name: 'Lakshmi Venkatesan', designation: 'Head of People' },
};

type Letter = (typeof ISSUED_LETTERS)[number];

function IssuedLettersBody({ rows }: { rows: Letter[] }) {
  const cols: TableColumn<Letter>[] = [
    { key: 'ref', header: 'Reference', type: 'id', value: (r) => r.ref, width: 170 },
    { key: 'type', header: 'Letter', value: (r) => r.type, groupable: true, width: 170 },
    { key: 'to', header: 'To', type: 'person', value: (r) => r.to, person: (r) => ({ name: r.to }), width: 200 },
    { key: 'issued', header: 'Issued', type: 'date', value: (r) => r.issued, width: 130 },
    { key: 'esign', header: 'Signature', value: (r) => r.esign, width: 200 },
    { key: 'status', header: 'Status', type: 'status', value: (r) => r.status, statusTone: (v) => (v === 'Issued' ? 'success' : v === 'Superseded' ? 'neutral' : 'warning'), width: 150 },
  ];
  return (
    <>
      <PageHeader
        title="Letters"
        description="Issued letters with reference numbers. Numbers are gap-free per entity and letter type."
        actions={
          <>
            {/* Founder 26 Oct 2026: HR goes from the letters to the templates (shown to template managers only). */}
            <Button>Letter templates</Button>
            <Button icon={FileUp}>Bulk issue</Button>
            <Button variant="primary" icon={Plus}>
              Issue letter
            </Button>
          </>
        }
      />
      <DataTable
        label="Issued letters"
        columns={cols}
        rows={rows}
        getRowId={(r) => r.id}
        rowActions={(r) => (
          <>
            <MenuItem icon={Download}>Download PDF</MenuItem>
            <MenuItem>Copy verification link</MenuItem>
            {r.status === 'Issued' && <MenuItem>Issue a correction</MenuItem>}
          </>
        )}
        defaultSort={{ key: 'ref', dir: 'desc' }}
        empty={<EmptyState title="No letters issued yet" description="Issue a letter from a template, or in bulk after a change." action={<Button variant="primary">Issue letter</Button>} />}
        onExport={() => {}}
      />
    </>
  );
}

/** The live app's letters register (design audit step 3). */
export interface LiveLetters {
  state: 'ready' | 'loading' | 'error' | 'no-access';
  onRetry: () => void;
  rows: LiveLetter[];
  verifyUrl: (code: string) => string;
  onDownload: (l: LiveLetter) => void;
  /** letter.issue with active templates: issue one letter, or many. */
  issue?: {
    /** The active templates: the sheet offers their letter types, then the chosen type's versions for the person's legal entity. */
    templates: LetterTemplate[];
    people: { value: string; label: string; legalEntityId: string | null }[];
    /** Who approves a letter that needs approval: the legal entity's signatory, when one is named. */
    approverFor: (legalEntityId: string | null) => string | null;
    /** The letter filled with the person's real data, as a preview PDF (an object URL). Refused while a field is blank. */
    onPreview: (personId: string, t: LetterTemplate) => Promise<string>;
    /** `supersedes`: the issued letter this one corrects (it then shows as superseded). */
    onIssue: (personId: string, t: LetterTemplate, supersedes?: LiveLetter, cosigners?: CosignerInput[]) => Promise<void>;
    onBulk: () => void;
    /** Opened from one person's record or the directory: the sheet starts with them chosen. */
    person?: string;
  };
  /** letter.template.manage: Settings › Letter templates, from the page header. */
  templatesHref?: string;
  /** PPL-15: a letter an event drafted (an offer withdrawn): reviewed in the issue preview, then issued or discarded. The page shows the toasts. */
  draft?: {
    /** The draft as it would be issued, with its own words (the withdrawal reason), as a preview PDF (an object URL). */
    onPreview: (l: LiveLetter) => Promise<string>;
    onIssue: (l: LiveLetter) => Promise<void>;
    /** Kept for the audit with the reason, never deleted. */
    onDiscard: (l: LiveLetter, reason: string) => Promise<void>;
  };
  /** A letter that could not be made, made again (same reference); the page shows the toast. */
  onRetryRender?: (l: LiveLetter) => Promise<void>;
  /** PPL-28: a held letter released: made and issued (or sent for approval); the page shows the toast. */
  onRelease?: (l: LiveLetter) => Promise<void>;
  /** Stories: the release confirmation opens on this letter. */
  releaseOpen?: string;
  /** Answer 3325 (1): recall an issued letter nobody has accepted yet, with the reason (the company switched it on). */
  onRecall?: (l: LiveLetter, reason: string) => Promise<void>;
  /** Answer 3325 (2): a later accept-by date (YYYY-MM-DD) for a letter still waiting for acceptance. */
  onExtend?: (l: LiveLetter, acceptBy: string) => Promise<void>;
  /** Stories and tests: today, for the earliest date offered. */
  today?: Date;
  /** Answer 3325 (3): keep a scanned paper-signed copy (PDF, JPG or PNG); resolves once stored. */
  onPaperCopy?: (l: LiveLetter, file: File) => Promise<void>;
  /** Answer 3325 (3): open the paper-signed copy (refused while its virus check runs). */
  onDownloadPaper?: (l: LiveLetter) => Promise<void>;
}

const LETTER_STATE: Record<LiveLetter['status'], string> = { draft: 'Draft', discarded: 'Discarded', pending_approval: 'Pending approval', rejected: 'Not approved', held: 'Held', rendering: 'Being made', awaiting_signature: 'Waiting for signature', issued: 'Issued', superseded: 'Superseded', withdrawn: 'Withdrawn', recalled: 'Recalled' };
/** Answer 3327: where the extra signers stand once the person accepted (null: the letter has none). */
const cosignText = (r: LiveLetter) => {
  const s = r.cosigners;
  if (!s?.length) return null;
  const declined = s.find((x) => x.status === 'declined');
  if (declined) return `Declined by the ${declined.role}${declined.declineReason ? `: ${declined.declineReason}` : ''}`;
  if (r.completedAt) return `Signed by everyone ${formatDate(new Date(r.completedAt))}`;
  const open = s.find((x) => x.status === 'open');
  return open ? `Accepted; waiting for the ${open.role} (${open.step} of ${s.length})` : null;
};
/** Answer 3325: a letter still waiting for the person's acceptance (recall and extend apply only to these). */
const waitingForAcceptance = (r: LiveLetter) => r.status === 'issued' && r.personSigns && !r.acceptedAt && r.signature?.status === 'open';
/** Answer 3327: an extra signer's link is out (extend applies to their step too). */
const waitingForCosigner = (r: LiveLetter) => r.status === 'issued' && Boolean(r.acceptedAt) && !r.completedAt && Boolean(r.cosigners?.some((x) => x.status === 'open'));

/** Answer 3325 (1): why a letter is recalled; the person then sees it as recalled and can no longer accept it. */
function RecallDialog({ letter, onRecall, onClose }: { letter: LiveLetter; onRecall: (l: LiveLetter, reason: string) => Promise<void>; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const { busy, error, run } = useRunOnce();
  const short = reason.trim().length < 3;
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Recall ${letter.referenceNo ?? 'this letter'}?`}
      size="md"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="danger" loading={busy} onClick={() => (setTried(true), short ? undefined : void run(async () => (await onRecall(letter, reason.trim()), onClose())))}>
            Recall letter
          </Button>
        </>
      }
    >
      <div className="yx-ppl__stack">
        <Text as="p">
          {letter.acceptedAt
            ? `${letter.person ?? 'The person'} and any extra signer who signed are told it is recalled, and the waiting signer's link stops working. It stays in the register with your reason, for the audit. To send a changed letter, issue a new one.`
            : `${letter.person ?? 'The person'} is told it is recalled and can no longer accept it. It stays in the register with your reason, for the audit. To send a changed letter, issue a new one.`}
        </Text>
        <FormField id="letter-recall" label="Reason" required error={tried && short ? 'Say why it is recalled (3 characters or more).' : undefined}>
          <TextArea rows={3} value={reason} onChange={setReason} maxLength={500} />
        </FormField>
        {error && <InlineAlert tone="danger" title="Not recalled">{error}</InlineAlert>}
      </div>
    </Dialog>
  );
}

/** Answer 3325 (2): a later accept-by date; reminders go on to it, and HR is told again if it passes. */
function ExtendDialog({ letter, today, onExtend, onClose }: { letter: LiveLetter; today: Date; onExtend: (l: LiveLetter, acceptBy: string) => Promise<void>; onClose: () => void }) {
  const was = letter.acceptBy ? new Date(`${letter.acceptBy}T00:00:00`) : null;
  const from = was && was > today ? was : today;
  const earliest = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 1);
  const [on, setOn] = useState<Date | null>(null);
  const [tried, setTried] = useState(false);
  const { busy, error, run } = useRunOnce();
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`New accept-by date for ${letter.referenceNo ?? 'this letter'}`}
      size="md"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} onClick={() => (setTried(true), on ? void run(async () => (await onExtend(letter, dayKey(on)), onClose())) : undefined)}>
            Save date
          </Button>
        </>
      }
    >
      <div className="yx-ppl__stack">
        <Text as="p">{`${letter.person ?? 'The person'} is reminded until the new date. If it passes, you are told again.${was ? ` Now: ${formatDate(was)}.` : ''}`}</Text>
        <FormField id="letter-extend" label="Accept by" required error={tried && !on ? `Choose a day from ${formatDate(earliest)}.` : undefined}>
          <DatePicker value={on} onChange={setOn} min={earliest} aria-label="Accept by" />
        </FormField>
        {error && <InlineAlert tone="danger" title="Date not changed">{error}</InlineAlert>}
      </div>
    </Dialog>
  );
}

/** Answer 3325 (3): a scanned paper-signed copy, kept once; a waiting acceptance closes as signed on paper. */
function PaperCopyDialog({ letter, onPaperCopy, onClose }: { letter: LiveLetter; onPaperCopy: (l: LiveLetter, file: File) => Promise<void>; onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [tried, setTried] = useState(false);
  const { busy, error, run } = useRunOnce();
  const waiting = waitingForAcceptance(letter);
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Paper-signed copy of ${letter.referenceNo ?? 'this letter'}`}
      size="md"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} onClick={() => (setTried(true), file ? void run(async () => (await onPaperCopy(letter, file), onClose())) : undefined)}>
            Keep copy
          </Button>
        </>
      }
    >
      <div className="yx-ppl__stack">
        <Text as="p">{waiting ? `${letter.person ?? 'The person'} signed it on paper: the letter shows as signed on paper, and the request to accept it in YukthiX closes. A copy is kept once and cannot be replaced.` : 'The scan is kept with the letter, once. It is checked for viruses before anyone opens it.'}</Text>
        <FormField id="letter-paper" label="Scanned copy" required error={tried && !file ? 'Add the scanned copy.' : undefined}>
          <FileUpload id="letter-paper" upload={async (f) => setFile(f)} accept={['.pdf', '.jpg', '.jpeg', '.png']} maxSize={20 * 1024 * 1024} multiple={false} onItemsChange={(items) => items.length === 0 && setFile(null)} />
        </FormField>
        {error && <InlineAlert tone="danger" title="Copy not kept">{error}</InlineAlert>}
      </div>
    </Dialog>
  );
}

/** One call at a time, with its error in plain words. */
function useRunOnce() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}
const LANGUAGE = new Intl.DisplayNames(['en'], { type: 'language' });

type LetterPreview = { url: string } | { missing: Record<string, string> } | { failed: string } | null;

/** The API's LETTER_FIELDS_MISSING refusal in the design's words: "Fill these on Arjun's record first: …". */
function missingText(first: string, missing: Record<string, string>) {
  const keys = Object.keys(missing);
  const onRecord = keys.filter((k) => !k.startsWith('signatory_')).map((k) => missing[k][0].toLowerCase() + missing[k].slice(1));
  return [onRecord.length ? `Fill these on ${first}'s record first: ${onRecord.join(', ')}.` : '', keys.length > onRecord.length ? 'Name who signs for their legal entity in Settings › Letter templates.' : '', 'Letters never go out with blanks.'].filter(Boolean).join(' ');
}

// PPL-28 · issue sheet: the API's templates, preview and approval rule (the stories give it sample data).
// `reviewing` (PPL-15): a drafted letter, the person, type and wording fixed, reviewed in the same preview, then issued.
function IssueLetterSheet({ issue, open, onOpenChange, correcting, reviewing }: { issue?: LiveLetters['issue']; open: boolean; onOpenChange: (open: boolean) => void; correcting?: LiveLetter | null; reviewing?: { letter: LiveLetter; onPreview: (l: LiveLetter) => Promise<string>; onIssue: (l: LiveLetter) => Promise<void> } }) {
  const draft = reviewing?.letter;
  // A correction keeps the person and the letter type of the letter it replaces; a draft keeps all of it.
  const [who, setWho] = useState<string | null>(draft?.personId ?? correcting?.personId ?? issue?.person ?? null);
  const [type, setType] = useState<string | null>(draft?.letterType ?? correcting?.letterType ?? null);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [preview, setPreview] = useState<LetterPreview>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const people = draft ? [{ value: draft.personId, label: draft.person ?? 'The person', legalEntityId: null }] : (issue?.people ?? []);
  const templates = issue && !draft ? issue.templates : [];
  const person = people.find((p) => p.value === who);
  const types = draft
    ? [{ value: draft.letterType, label: draft.title.split(': ')[0] }]
    : [...new Set(templates.map((t) => t.letterType))].map((value) => {
        const of = templates.filter((t) => t.letterType === value);
        return { value, label: of.some((t) => t.requiresApproval) ? `${of[0].name} (approval required)` : of[0].name };
      });
  // The person's own legal entity first, then company-wide: the template the API would pick by itself.
  const versions = templates.filter((t) => t.letterType === type && (!t.legalEntityId || t.legalEntityId === person?.legalEntityId)).sort((a, b) => Number(!a.legalEntityId) - Number(!b.legalEntityId));
  const chosen = versions.find((t) => t.id === templateId) ?? versions[0] ?? null;
  useEffect(() => {
    setPreview(null);
    if (!who || (!chosen && !draft)) return;
    let gone = false;
    (draft ? reviewing!.onPreview(draft) : issue!.onPreview(who, chosen!)).then(
      // A preview that came back after a newer one was asked for is let go at once, never shown.
      (url) => (gone ? URL.revokeObjectURL(url) : setPreview({ url })),
      (e: { code?: string; body?: { errors?: Record<string, string> } }) => {
        if (gone) return;
        const missing = e?.code === 'LETTER_FIELDS_MISSING' ? e.body?.errors : undefined;
        setPreview(missing ? { missing } : { failed: e instanceof Error ? e.message : 'The preview could not be made. Try again.' });
      },
    );
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new preview only when the person or the template changes
  }, [who, chosen?.id]);
  // The sheet owns the preview's object URL: let go when another replaces it or the sheet closes.
  const shownUrl = preview && 'url' in preview ? preview.url : null;
  useEffect(() => () => void (shownUrl && URL.revokeObjectURL(shownUrl)), [shownUrl]);
  // Answer 3327: the template's extra signers, named here (name, email, mobile), in its order.
  const roles = draft ? [] : (chosen?.cosignerRoles ?? []);
  const [cosigners, setCosigners] = useState<CosignerInput[]>([]);
  const signerAt = (i: number) => cosigners[i] ?? { name: '', email: '', mobile: '' };
  const setSigner = (i: number, x: Partial<CosignerInput>) => setCosigners((all) => roles.map((_, j) => (j === i ? { ...signerAt(j), ...x } : signerAt(j))));
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const signerErrors = roles.flatMap((role, i) => [
    ...(signerAt(i).name.trim().length < 2 ? [{ fieldId: `dl-cs-${i}-name`, message: `Enter the ${role}'s name.` }] : []),
    ...(!EMAIL.test(signerAt(i).email.trim()) ? [{ fieldId: `dl-cs-${i}-email`, message: `Enter the ${role}'s email.` }] : []),
    ...(signerAt(i).mobile?.trim() && !/^\+?[0-9 ]{8,16}$/.test(signerAt(i).mobile!.trim()) ? [{ fieldId: `dl-cs-${i}-mobile`, message: 'Enter the mobile number with its country code, digits only.' }] : []),
  ]);
  const issueEarly = useTooEarly([...(!who ? [{ fieldId: 'dl-who', message: 'Choose the employee.' }] : []), ...(!chosen && !draft ? [{ fieldId: 'dl-tpl', message: 'Choose the template.' }] : []), ...signerErrors]);
  const { say } = useSay();
  const issueIt = async () => {
    if (issueEarly.stop() || !who || (!chosen && !draft)) return;
    if (!preview || 'missing' in preview) return say(!preview ? 'Wait for the preview to load, then issue it.' : 'Fix what the message above says first, then issue it.');
    setBusy(true);
    setFailed(null);
    try {
      await (draft ? reviewing!.onIssue(draft) : (roles.length
        ? issue!.onIssue(who, chosen!, correcting ?? undefined, roles.map((_, i) => ({ name: signerAt(i).name.trim(), email: signerAt(i).email.trim(), mobile: signerAt(i).mobile?.trim() || null })))
        : issue!.onIssue(who, chosen!, correcting ?? undefined)));
      onOpenChange(false);
    } catch (e) {
      setFailed(e instanceof Error ? e.message : 'That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={draft ? 'Review and issue' : correcting ? 'Issue a correction' : 'Issue a letter'}
      subtitle={draft ? 'Drafted for your review when the offer was withdrawn, with the reason given. Check it, then issue it.' : correcting ? `Replaces ${correcting.referenceNo}. The old letter then shows as superseded.` : 'Type, template, preview with real data, approval, issue'}
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" loading={busy} onClick={() => void issueIt()}>
            {chosen?.requiresApproval ? 'Send for approval' : 'Issue letter'}
          </Button>
        </>
      }
    >
      <div className="yx-ppl__stack">
        {failed && <InlineAlert tone="danger" title={failed} />}
        <div className="yx-ppl__form">
          <FormField id="dl-who" label="Employee" required error={issueEarly.errorOf('dl-who')}>
            <Select aria-label="Employee" options={people} value={who} onChange={setWho} searchable disabled={Boolean(correcting || draft)} />
          </FormField>
          <FormField label="Letter type" required>
            <Select
              aria-label="Letter type"
              options={types}
              value={type}
              disabled={Boolean(correcting || draft)}
              onChange={(v) => {
                setType(v);
                setTemplateId(null);
              }}
            />
          </FormField>
          <FormField id="dl-tpl" label="Template" required error={issueEarly.errorOf('dl-tpl')}>
            {draft ? (
              <Select aria-label="Template" options={[{ value: 'drafted', label: 'As drafted' }]} value="drafted" onChange={() => undefined} disabled />
            ) : (
              <Select aria-label="Template" options={versions.map((t) => ({ value: t.id, label: `${t.name} · v${t.version} · ${LANGUAGE.of(t.language) ?? t.language}` }))} value={chosen?.id ?? null} onChange={setTemplateId} disabled={!versions.length} />
            )}
          </FormField>
        </div>
        {preview && 'missing' in preview ? (
          <InlineAlert tone="danger" title="We can't generate this letter yet">
            {missingText(person?.label.split(' ')[0] ?? 'the person', preview.missing)}
          </InlineAlert>
        ) : preview && 'failed' in preview ? (
          <InlineAlert tone="danger" title="We couldn't make the preview">
            {preview.failed}
          </InlineAlert>
        ) : (
          who &&
          (chosen || draft) && (
            <div className="yx-ppl__letter" tabIndex={0} role="region" aria-label="Letter preview">
              {preview ? <PdfPages url={preview.url} label={`${chosen?.name ?? types[0]?.label ?? 'Letter'} for ${person?.label ?? 'the person'}, preview`} /> : <Skeleton height="var(--yx-space-16)" />}
            </div>
          )
        )}
        {roles.length > 0 && (
          <Card title="Extra signers">
            <div className="yx-ppl__stack">
              <Text size="sm" tone="secondary" as="p">{`After ${person?.label.split(' ')[0] ?? 'the person'} accepts, each signs in this order with a link and a code sent to their email. They see only this letter.`}</Text>
              {roles.map((role, i) => (
                <div key={role} className="yx-ppl__form">
                  <FormField id={`dl-cs-${i}-name`} label={`${role}: name`} required error={issueEarly.errorOf(`dl-cs-${i}-name`)}>
                    <TextField value={signerAt(i).name} onChange={(v) => setSigner(i, { name: v })} maxLength={150} />
                  </FormField>
                  <FormField id={`dl-cs-${i}-email`} label={`${role}: email`} required error={issueEarly.errorOf(`dl-cs-${i}-email`)}>
                    <TextField type="email" value={signerAt(i).email} onChange={(v) => setSigner(i, { email: v })} maxLength={254} />
                  </FormField>
                  <FormField id={`dl-cs-${i}-mobile`} label={`${role}: mobile`} optional error={issueEarly.errorOf(`dl-cs-${i}-mobile`)}>
                    <TextField type="tel" value={signerAt(i).mobile ?? ''} onChange={(v) => setSigner(i, { mobile: v })} maxLength={20} />
                  </FormField>
                </div>
              ))}
            </div>
          </Card>
        )}
        {chosen?.requiresApproval && !(preview && 'missing' in preview) && (
          <Card title="Approval before issue">
            <ApprovalTimeline steps={[{ id: 'prepared', label: 'Prepared', status: 'done', approver: 'You', at: new Date() }, { id: 'signatory', label: 'Signatory', status: 'current', approver: issue?.approverFor(person?.legalEntityId ?? null) ?? 'A company admin' }]} />
          </Card>
        )}
        <Text size="sm" tone="secondary" as="p">Issued letters are final: a reference number, a QR verification code and a sealed PDF. A correction is a new letter that supersedes this one.</Text>
      </div>
    </Drawer>
  );
}

function LiveLettersRegister({ live }: { live: LiveLetters }) {
  const [issuing, setIssuing] = useState(false);
  // A fresh sheet each time it opens: nothing left over from the last letter.
  const [sheet, setSheet] = useState(0);
  const [correcting, setCorrecting] = useState<LiveLetter | null>(null);
  // PPL-15: the draft under review, and the one being discarded (with why).
  const [reviewing, setReviewing] = useState<LiveLetter | null>(null);
  const [discarding, setDiscarding] = useState<LiveLetter | null>(null);
  const [discardReason, setDiscardReason] = useState('');
  const [discardTried, setDiscardTried] = useState(false);
  const [discardBusy, setDiscardBusy] = useState(false);
  const [discardFailed, setDiscardFailed] = useState<string | null>(null);
  // PPL-28: the held letter whose release is being confirmed.
  const [releasing, setReleasing] = useState<LiveLetter | null>(() => live.rows.find((r) => r.id === live.releaseOpen) ?? null);
  // Answer 3325: the waiting letter being recalled, or given a later accept-by date.
  const [recalling, setRecalling] = useState<LiveLetter | null>(null);
  const [extending, setExtending] = useState<LiveLetter | null>(null);
  const [papering, setPapering] = useState<LiveLetter | null>(null);
  const failedRows = live.rows.filter((r) => r.status === 'rendering' && r.renderError);
  const discard = async () => {
    setDiscardTried(true);
    if (!discarding || discardReason.trim().length < 3 || !live.draft) return;
    setDiscardBusy(true);
    setDiscardFailed(null);
    try {
      await live.draft.onDiscard(discarding, discardReason.trim());
      setDiscarding(null);
    } catch (e) {
      setDiscardFailed(e instanceof Error ? e.message : 'That did not work. Try again.');
    } finally {
      setDiscardBusy(false);
    }
  };
  const { toast } = useToast();
  const startIssue = (correct: LiveLetter | null = null) => {
    setCorrecting(correct);
    setSheet((n) => n + 1);
    setIssuing(true);
  };
  const person = live.issue?.person;
  useEffect(() => {
    if (person) startIssue();
  }, [person]);
  const cols: TableColumn<LiveLetter>[] = [
    { key: 'ref', header: 'Reference', type: 'id', value: (r) => r.referenceNo ?? '', width: 250 },
    { key: 'type', header: 'Letter', value: (r) => r.title.split(': ')[0], groupable: true, width: 190 },
    { key: 'to', header: 'To', type: 'person', value: (r) => r.person ?? '', person: (r) => ({ name: r.person ?? '' }), width: 200 },
    { key: 'issued', header: 'Issued', type: 'date', value: (r) => (r.issuedAt ? new Date(r.issuedAt) : null), width: 130 },
    { key: 'esign', header: 'Signature', value: (r) => (r.paperAt && r.personSigns ? `Signed on paper ${formatDate(new Date(r.paperAt))}` : r.status === 'recalled' ? `Recalled${r.recall?.reason ? `: ${r.recall.reason}` : ''}` : !r.personSigns ? 'Not needed' : r.acceptedAt ? (cosignText(r) ?? `Accepted ${formatDate(new Date(r.acceptedAt))}`) : r.signature?.status === 'declined' ? 'Declined' : 'Not yet'), width: 180 },
    // Answer 3318 (1): the accept-by date of a letter waiting for acceptance; past it, the status says Overdue.
    { key: 'acceptBy', header: 'Accept by', type: 'date', value: (r) => (r.acceptBy && !r.acceptedAt ? new Date(`${r.acceptBy}T00:00:00`) : null), width: 130 },
    { key: 'status', header: 'Status', type: 'status', value: (r) => (r.status === 'rendering' && r.renderError ? "Couldn't be made" : r.overdue ? 'Overdue' : LETTER_STATE[r.status]), statusTone: (v) => (v === 'Issued' ? 'success' : v === 'Superseded' || v === 'Withdrawn' || v === 'Discarded' || v === 'Recalled' ? 'neutral' : v === 'Not approved' || v === "Couldn't be made" || v === 'Overdue' ? 'danger' : 'warning'), width: 170 },
  ];
  return (
    <PeopleFrame active="Documents & letters">
      <PageHeader
        title="Letters"
        description="Issued letters with reference numbers. Numbers are gap-free per entity and letter type."
        actions={
          live.issue || live.templatesHref ? (
            <>
              {live.templatesHref && (
                <Button asChild>
                  <a href={live.templatesHref}>Letter templates</a>
                </Button>
              )}
              {live.issue && (
                <>
                  <Button icon={FileUp} onClick={live.issue.onBulk}>
                    Bulk issue
                  </Button>
                  <Button variant="primary" icon={Plus} onClick={() => startIssue()}>
                    Issue letter
                  </Button>
                </>
              )}
            </>
          ) : undefined
        }
      />
      {live.state === 'no-access' ? (
        <NoAccessState what="the letters" grantedBy="your HR admin" />
      ) : live.state === 'error' ? (
        <ErrorState title="We couldn't load the letters" description="Check your connection and try again." onRetry={live.onRetry} />
      ) : (
        <div className="yx-ppl__stack">
        {failedRows.length > 0 && (
          <InlineAlert tone="danger" title={`${failedRows.length === 1 ? 'A letter' : `${failedRows.length} letters`} couldn't be made`}>
            {failedRows.map((r) => `${r.referenceNo ?? r.title} for ${r.person ?? 'the person'}: ${r.renderError}`).join(' ')} Use Try again in the letter's menu once it is fixed.
          </InlineAlert>
        )}
        <DataTable
          label="Issued letters"
          columns={cols}
          rows={live.rows}
          getRowId={(r) => r.id}
          // Answers 241/286: the file is CSV, so the menu offers CSV only.
          exportFormats={['csv']}
          onExport={exportCsv('letters', live.rows, cols)}
          state={live.state === 'loading' ? 'loading' : 'ready'}
          rowActions={(r) =>
            r.status === 'issued' || r.status === 'superseded' ? (
              <>
                <MenuItem icon={Download} onSelect={() => live.onDownload(r)}>
                  Download PDF
                </MenuItem>
                {r.verifyCode && (
                  <MenuItem
                    onSelect={() => {
                      void navigator.clipboard?.writeText(live.verifyUrl(r.verifyCode!)).then(() => toast({ tone: 'success', title: `Check link for ${r.referenceNo ?? 'the letter'} copied` }));
                    }}
                  >
                    Copy verification link
                  </MenuItem>
                )}
                {r.status === 'issued' && live.issue && <MenuItem onSelect={() => startIssue(r)}>Issue a correction</MenuItem>}
                {live.onExtend && (waitingForAcceptance(r) || waitingForCosigner(r)) && <MenuItem onSelect={() => setExtending(r)}>Extend accept-by date</MenuItem>}
                {live.onPaperCopy && r.status === 'issued' && !r.paperAt && !r.acceptedAt && <MenuItem icon={Upload} onSelect={() => setPapering(r)}>Add paper-signed copy</MenuItem>}
                {live.onDownloadPaper && r.paperAt && (
                  <MenuItem icon={Download} onSelect={() => void live.onDownloadPaper!(r).catch((e: unknown) => toast({ tone: 'error', title: e instanceof Error ? e.message : 'That did not open. Try again.' }))}>
                    Download paper-signed copy
                  </MenuItem>
                )}
                {live.onRecall && (waitingForAcceptance(r) || waitingForCosigner(r)) && (
                  <MenuItem destructive onSelect={() => setRecalling(r)}>
                    Recall letter
                  </MenuItem>
                )}
              </>
            ) : r.status === 'draft' && live.draft ? (
              <>
                <MenuItem icon={FileUp} onSelect={() => setReviewing(r)}>
                  Review and issue
                </MenuItem>
                <MenuItem destructive onSelect={() => (setDiscarding(r), setDiscardReason(''), setDiscardTried(false), setDiscardFailed(null))}>
                  Discard draft
                </MenuItem>
              </>
            ) : r.status === 'rendering' && r.renderError && live.onRetryRender ? (
              <MenuItem onSelect={() => void live.onRetryRender!(r)}>Try again</MenuItem>
            ) : r.status === 'held' && live.onRelease ? (
              <MenuItem onSelect={() => setReleasing(r)}>Release letter</MenuItem>
            ) : null
          }
          defaultSort={{ key: 'issued', dir: 'desc' }}
          empty={
            <EmptyState
              title="No letters issued yet"
              description="Issue a letter from a template, or in bulk after a change."
              action={
                live.issue ? (
                  <Button icon={Plus} onClick={() => startIssue()}>
                    Issue letter
                  </Button>
                ) : undefined
              }
            />
          }
        />
        </div>
      )}
      {live.issue && <IssueLetterSheet key={sheet} issue={live.issue} open={issuing} onOpenChange={setIssuing} correcting={correcting} />}
      {live.onRecall && recalling && <RecallDialog key={recalling.id} letter={recalling} onRecall={live.onRecall} onClose={() => setRecalling(null)} />}
      {live.onPaperCopy && papering && <PaperCopyDialog key={papering.id} letter={papering} onPaperCopy={live.onPaperCopy} onClose={() => setPapering(null)} />}
      {live.onExtend && extending && <ExtendDialog key={extending.id} letter={extending} today={live.today ?? new Date()} onExtend={live.onExtend} onClose={() => setExtending(null)} />}
      {live.draft && reviewing && <IssueLetterSheet key={reviewing.id} issue={live.issue} open onOpenChange={(o) => !o && setReviewing(null)} reviewing={{ letter: reviewing, onPreview: live.draft.onPreview, onIssue: live.draft.onIssue }} />}
      {live.onRelease && (
        <ConfirmDialog
          open={releasing !== null}
          onOpenChange={(o) => !o && setReleasing(null)}
          title={`Release the ${(releasing?.title.split(': ')[0] ?? 'letter').toLowerCase()}?`}
          consequence={`It is made now with its reference number and sent to ${releasing?.person ?? 'the person'}. If the template needs approval, it goes for approval first.`}
          confirmLabel="Release letter"
          onConfirm={async () => {
            await live.onRelease!(releasing!);
            setReleasing(null);
          }}
        >
          {releasing?.hold && (
            <dl className="yx-ppl__rail-facts">
              <div><dt>Held by</dt><dd>{releasing.hold.by ?? 'YukthiX, on the exit'}</dd></div>
              {releasing.hold.at && <div><dt>Held on</dt><dd>{formatDate(new Date(releasing.hold.at))}</dd></div>}
              <div><dt>Why</dt><dd>{releasing.hold.reason}</dd></div>
            </dl>
          )}
        </ConfirmDialog>
      )}
      <Dialog
        open={discarding !== null}
        onOpenChange={(o) => !o && setDiscarding(null)}
        title="Discard this draft?"
        size="md"
        footer={
          <>
            <Button onClick={() => setDiscarding(null)}>Cancel</Button>
            <Button variant="danger" loading={discardBusy} onClick={() => void discard()}>
              Discard draft
            </Button>
          </>
        }
      >
        <div className="yx-ppl__stack">
          <Text as="p">{`${discarding?.title ?? 'The letter'} is not sent. It stays in the register as discarded, with your reason, for the audit.`}</Text>
          <FormField id="letter-discard" label="Reason" required error={discardTried && discardReason.trim().length < 3 ? 'Say why it is not sent (3 characters or more).' : undefined}>
            <TextArea rows={3} value={discardReason} onChange={setDiscardReason} maxLength={500} />
          </FormField>
          {discardFailed && <InlineAlert tone="danger" title="Not discarded">{discardFailed}</InlineAlert>}
        </div>
      </Dialog>
    </PeopleFrame>
  );
}

// PPL-28 · register
export function IssuedLettersRegister({ rows, live }: { rows: Letter[]; live?: LiveLetters }) {
  if (live) return <LiveLettersRegister live={live} />;
  return (
    <PeopleFrame active="Documents & letters">
      <IssuedLettersBody rows={rows} />
    </PeopleFrame>
  );
}

/** The live bulk issue (PPL-28): the API's preview per person, any one person's letter, and the typed confirmation. */
export interface LiveBulkLetters {
  state: 'ready' | 'loading' | 'error' | 'no-access';
  onRetry: () => void;
  /** The active templates. */
  templates: LetterTemplate[];
  /** People the issuer may pick (the API checks each one again). */
  people: { value: string; label: string }[];
  /** Chosen in the directory, a record or a restructure (?people=): the list starts with them. */
  picked: string[];
  /** ?type=: the letter type to start with. */
  letterType?: string;
  onCheck: (q: BulkLetterQuery) => Promise<BulkLetterCheck>;
  /** One person's letter with their real data, as a preview PDF (an object URL). */
  onPreview: (personId: string, t: LetterTemplate) => Promise<string>;
  /** `confirm` is the typed phrase: the API counts the people again and refuses another number. */
  onIssue: (q: BulkLetterQuery, confirm: string, t: LetterTemplate) => Promise<void>;
}

const lettersPhrase = (n: number) => `ISSUE ${n} ${n === 1 ? 'LETTER' : 'LETTERS'}`;
const plural = (n: number) => `${n} ${n === 1 ? 'letter' : 'letters'}`;

// PPL-28 · bulk issue, live: the designed wizard (BulkLetterWizard) with the API's checks per person.
function LiveBulkLetterWizard({ live }: { live: LiveBulkLetters }) {
  const [step, setStep] = useState('source');
  const [source, setSource] = useState<BulkLetterQuery['source']>('people');
  const [chosen, setChosen] = useState<string[]>(live.picked);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [check, setCheck] = useState<{ key: string; n: number; result: BulkLetterCheck | 'loading' | { failed: string } } | null>(null);
  const [again, setAgain] = useState(0);
  const [who, setWho] = useState<string | null>(null);
  const [preview, setPreview] = useState<LetterPreview>(null);
  const [confirm, setConfirm] = useState(false);
  const offered = live.templates.filter((x) => source === 'people' || x.letterType === 'appointment');
  const t = offered.find((x) => x.id === templateId) ?? offered.find((x) => x.letterType === live.letterType) ?? null;
  const query: BulkLetterQuery | null = t ? { templateId: t.id, source, ...(source === 'people' ? { personIds: chosen } : {}) } : null;
  const key = JSON.stringify(query);
  const result = check?.key === key ? check.result : null;
  const done = result && typeof result === 'object' && 'rows' in result ? result : null;
  const ready = done?.rows.filter((r) => r.ready) ?? [];
  const fails = done?.rows.filter((r) => !r.ready) ?? [];
  const shown = ready.find((r) => r.personId === who) ?? ready[0] ?? null;
  // Checked by the API when the preview opens, again whenever the list or the template changed, and on "Check again".
  useEffect(() => {
    if ((step !== 'preview' && step !== 'delivery') || !query || (check?.key === key && check.n === again)) return;
    let gone = false;
    setCheck({ key, n: again, result: 'loading' });
    live.onCheck(query).then(
      (r) => !gone && setCheck({ key, n: again, result: r }),
      (e) => !gone && setCheck({ key, n: again, result: { failed: failText(e) } }),
    );
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the query is the key
  }, [step, key, again]);
  useEffect(() => {
    setPreview(null);
    if (!shown || !t) return;
    let gone = false;
    live.onPreview(shown.personId, t).then(
      (url) => !gone && setPreview({ url }),
      (e) => !gone && setPreview({ failed: failText(e) }),
    );
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new preview only when the person or the template changes
  }, [shown?.personId, t?.id]);
  const nameOf = (r: BulkLetterCheck['rows'][number]) => r.name ?? 'Someone you cannot issue letters to';
  const language = t ? (LANGUAGE.of(t.language) ?? t.language) : '';
  const checkAgain = (label: string) => (
    <Button size="sm" onClick={() => setAgain((n) => n + 1)}>
      {label}
    </Button>
  );
  return (
    <PeopleFrame active="Documents & letters">
      <PageHeader title="Bulk issue letters" description="For example, increment letters for everyone in the October revision. Each person's letter is previewed; failures are listed for retry." />
      {live.state === 'no-access' ? (
        <NoAccessState what="bulk issue" grantedBy="your HR admin" />
      ) : live.state === 'error' ? (
        <ErrorState title="We couldn't load the letter templates" description="Check your connection and try again." onRetry={live.onRetry} />
      ) : live.state === 'loading' ? (
        <Skeleton height="var(--yx-space-16)" />
      ) : (
        <Stepper
          title="Bulk issue"
          onCurrentChange={setStep}
          continueBlocked={step === 'source' && source === 'people' && !chosen.length ? 'Choose at least one person.' : step === 'template' && !t ? 'Choose a template first.' : undefined}
          finishLabel={`Issue ${plural(ready.length)}`}
          onFinish={() => setConfirm(true)}
          finishBlocked={!done ? 'Checking the letters…' : !ready.length ? 'No one can get this letter yet: see the preview.' : undefined}
          steps={[
            {
              id: 'source',
              title: 'Who gets a letter',
              summary: source === 'people' ? `People you chose · ${chosen.length}` : 'Employees with no appointment letter on file',
              content: (
                <div className="yx-ppl__form">
                  <FormField label="Source" required>
                    <RadioGroup
                      value={source}
                      onChange={(v) => setSource(v as BulkLetterQuery['source'])}
                      options={[
                        { value: 'people', label: `People you choose${chosen.length ? ` (${chosen.length})` : ''}` },
                        { value: 'no_appointment', label: 'Employees with no appointment letter on file (go-live)' },
                      ]}
                    />
                  </FormField>
                  {source === 'people' && (
                    <FormField label="People" required>
                      <MultiSelect aria-label="People" options={live.people} value={chosen} onChange={setChosen} searchable />
                    </FormField>
                  )}
                </div>
              ),
            },
            {
              id: 'template',
              title: 'Template',
              summary: t ? `${t.name} v${t.version} · ${language}` : 'Not chosen',
              content: (
                <div className="yx-ppl__form">
                  <FormField label="Template" required>
                    <Select aria-label="Template" options={offered.map((x) => ({ value: x.id, label: `${x.name} v${x.version}` }))} value={t?.id ?? null} onChange={setTemplateId} />
                  </FormField>
                  <FormField label="Language" helper="Letter templates are in English for now.">
                    <Select aria-label="Language" options={t ? [{ value: t.language, label: language }] : []} value={t?.language ?? null} onChange={() => {}} disabled />
                  </FormField>
                </div>
              ),
            },
            {
              id: 'preview',
              title: 'Preview',
              ...(fails.length ? { status: 'error' as const, statusNote: `${plural(fails.length)} can’t be generated` } : {}),
              summary: done ? `${ready.length} ready · ${fails.length} failed` : 'Not checked yet',
              content:
                !result || result === 'loading' ? (
                  <Skeleton height="var(--yx-space-16)" />
                ) : 'failed' in result ? (
                  <InlineAlert tone="danger" title="We couldn't check the letters" actions={checkAgain('Try again')}>
                    {result.failed}
                  </InlineAlert>
                ) : (
                  <div className="yx-ppl__stack">
                    {fails.length > 0 && (
                      <>
                        <InlineAlert tone="warning" title={`${plural(fails.length)} can't be generated`} actions={checkAgain('Check again')}>
                          {ready.length ? `Fix these and retry, or issue the other ${ready.length} now.` : 'Fix these and retry.'}
                        </InlineAlert>
                        <ul className="yx-ppl__successors">
                          {fails.map((f) => (
                            <li key={f.personId}>
                              <span>{nameOf(f)}</span>
                              <Text size="sm" tone="danger">
                                {f.reason}
                              </Text>
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                    {shown && t && (
                      <>
                        <FormField label="Preview the letter for">
                          <Select aria-label="Preview the letter for" options={ready.map((r) => ({ value: r.personId, label: nameOf(r) }))} value={shown.personId} onChange={setWho} searchable />
                        </FormField>
                        {preview && 'failed' in preview ? (
                          <InlineAlert tone="danger" title="We couldn't make the preview">
                            {preview.failed}
                          </InlineAlert>
                        ) : (
                          <div className="yx-ppl__letter" tabIndex={0} role="region" aria-label="Letter preview">
                            {preview && 'url' in preview ? <PdfPages url={preview.url} label={`${t.name} for ${nameOf(shown)}, preview`} /> : <Skeleton height="var(--yx-space-16)" />}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                ),
            },
            {
              id: 'delivery',
              title: 'Delivery',
              summary: "To each person's documents with a notification",
              content: (
                <Text as="p">
                  Each letter goes to the person&apos;s documents, with a notification.{t?.requiresApproval ? ' This template needs approval, so each letter waits for the signatory first.' : ''}
                </Text>
              ),
            },
          ]}
        />
      )}
      {query && t && (
        <TypeToConfirmDialog
          open={confirm}
          onOpenChange={setConfirm}
          title={`Issue ${ready.length} ${t.letterType.replace(/_/g, ' ')} ${ready.length === 1 ? 'letter' : 'letters'}?`}
          consequence="Issued letters can't be edited. Corrections are new letters that supersede these."
          confirmLabel="Issue letters"
          objectName={lettersPhrase(ready.length)}
          onConfirm={() => live.onIssue(query, lettersPhrase(ready.length), t)}
        />
      )}
    </PeopleFrame>
  );
}

// PPL-28 · bulk issue
export function BulkLetterWizard({ live, ...sample }: { current?: string; confirmOpen?: boolean; live?: LiveBulkLetters }) {
  if (live) return <LiveBulkLetterWizard live={live} />;
  return <SampleBulkLetterWizard {...sample} />;
}

function SampleBulkLetterWizard({ current = 'source', confirmOpen = false }: { current?: string; confirmOpen?: boolean }) {
  const [confirm, setConfirm] = useState(confirmOpen);
  const fails = [
    { name: 'Thomas George', why: 'Missing field: new grade (compensation not saved)' },
    { name: 'Aisha Khan', why: 'Letter already issued for this change (KF/HR/2026/0413)' },
  ];
  return (
    <PeopleFrame active="Documents & letters">
      <PageHeader title="Bulk issue letters" description="For example, increment letters for everyone in the October revision. Each person's letter is previewed; failures are listed for retry." />
      <Stepper
        title="Bulk issue"
        defaultCurrent={current}
        finishLabel="Issue 38 letters"
        onFinish={() => setConfirm(true)}
        onSaveAndExit={() => {}}
        steps={[
          {
            id: 'source',
            title: 'Who gets a letter',
            summary: 'Annual increment 2026 · 40 people',
            content: (
              <div className="yx-ppl__form">
                <FormField label="Source" required>
                  <RadioGroup value="change" onChange={() => {}} options={[{ value: 'change', label: 'People in a bulk change: Annual increment 2026 (40)' }, { value: 'list', label: 'A saved list or filter' }, { value: 'golive', label: 'Employees with no appointment letter on file (go-live)' }]} />
                </FormField>
              </div>
            ),
          },
          {
            id: 'template',
            title: 'Template',
            summary: 'Increment letter v3 · English and Tamil',
            content: (
              <div className="yx-ppl__form">
                <FormField label="Template" required>
                  <Select options={[{ value: 'inc', label: 'Increment letter v3' }]} value="inc" onChange={() => {}} />
                </FormField>
                <FormField label="Language">
                  <Select options={[{ value: 'pref', label: "Each person's preferred language" }]} value="pref" onChange={() => {}} />
                </FormField>
              </div>
            ),
          },
          {
            id: 'preview',
            title: 'Preview',
            status: 'error',
            statusNote: '2 letters can’t be generated',
            summary: '38 ready · 2 failed',
            content: (
              <div className="yx-ppl__stack">
                <InlineAlert tone="warning" title="2 letters can't be generated">
                  Fix these and retry, or issue the other 38 now.
                </InlineAlert>
                <ul className="yx-ppl__successors">
                  {fails.map((f) => (
                    <li key={f.name}>
                      <span>{f.name}</span>
                      <Text size="sm" tone="danger">{f.why}</Text>
                    </li>
                  ))}
                </ul>
                <div className="yx-ppl__letter" tabIndex={0} role="region" aria-label="Sample increment letter preview">
                  <LetterDocument data={{ ...PROMOTION_LETTER, subject: 'Revision of your salary', reference: 'KF/HR/2026/0421', body: <><p>Dear Arjun,</p><p>Your annual CTC is revised to ₹7,45,200 from 1 October 2026 after the 2026 review.</p></> }} />
                </div>
              </div>
            ),
          },
          {
            id: 'delivery',
            title: 'Delivery',
            summary: "To each person's documents with a notification · ZIP for HR",
            content: (
              <div className="yx-ppl__form">
                <RadioGroup value="vault" onChange={() => {}} options={[{ value: 'vault', label: "Each person's documents, with a notification" }, { value: 'zip', label: 'Also download a ZIP for HR files' }]} />
              </div>
            ),
          },
        ]}
      />
      <TypeToConfirmDialog open={confirm} onOpenChange={setConfirm} title="Issue 38 increment letters?" consequence="Issued letters can't be edited. Corrections are new letters that supersede these." confirmLabel="Issue letters" objectName="ISSUE 38 LETTERS" onConfirm={() => setConfirm(false)} />
    </PeopleFrame>
  );
}

/* ================================================================== PPL-29 templates */

type Tpl = (typeof TEMPLATES)[number];

// PPL-29 · list
export function LetterTemplatesList({ rows, live }: { rows: Tpl[]; live?: LiveLetterTemplates }) {
  if (live) return <LiveTemplatesList live={live} />;
  const cols: TableColumn<Tpl>[] = [
    { key: 'name', header: 'Template', value: (r) => r.name, width: 280 },
    { key: 'type', header: 'Letter type', value: (r) => r.type, groupable: true, width: 180 },
    { key: 'source', header: 'Made with', value: (r) => r.source, width: 160 },
    { key: 'languages', header: 'Languages', value: (r) => r.languages, width: 150 },
    { key: 'version', header: 'Version', type: 'number', value: (r) => r.version, width: 90 },
    { key: 'approval', header: 'Before issue', value: (r) => (r.approval ? 'Approval' : 'Instant'), width: 120 },
    { key: 'status', header: 'Status', type: 'status', value: (r) => r.status, statusTone: (v) => (v === 'Active' ? 'success' : 'neutral'), width: 110 },
  ];
  return (
    <PeopleFrame active="Documents & letters">
      <PageHeader
        title="Letter templates"
        description="Every template is a Word file: upload your own or build it in the editor. Starter templates are yours to edit; updates never overwrite your copy."
        actions={
          <>
            <Button>Signatories</Button>
            <Button icon={Upload}>Upload Word</Button>
            <Button variant="primary" icon={Plus}>
              New template
            </Button>
          </>
        }
      />
      <DataTable label="Letter templates" columns={cols} rows={rows} getRowId={(r) => r.id} rowActions={(r) => (<><MenuItem>Open</MenuItem><MenuItem icon={Download}>Download as Word</MenuItem><MenuItem>Duplicate</MenuItem>{r.status === 'Active' && <MenuItem>Stop using</MenuItem>}{r.status === 'Not in use' && <MenuItem>Use again</MenuItem>}{r.source === 'Starter template' && <MenuItem>Get the new starter version</MenuItem>}</>)} empty={<EmptyState title="No templates" description="Start from the starter library or upload a Word letter." action={<Button variant="primary">Open starter library</Button>} />} />
    </PeopleFrame>
  );
}

export type TemplateTab = 'upload' | 'editor' | 'fields' | 'test';

/** A template's settings: a new one (not saved yet) or the next version of one. */
export interface TemplateSpec {
  letterType: string;
  name: string;
  /** The letterhead: one legal entity's, or each person's own (null). */
  legalEntityId: string | null;
  requiresApproval: boolean;
  personSigns: boolean;
  /** One issued letter of this type per person; another is refused unless it is a correction. */
  onePerPerson: boolean;
}

/** The live app's letter templates (design audit step 3; Settings › Letter templates). */
export interface LiveLetterTemplates {
  state: 'ready' | 'loading' | 'error' | 'no-access';
  onRetry: () => void;
  data: LetterTemplates | null;
  entities: { value: string; label: string }[];
  /** The test render's sample employees: people the user may issue letters to (letter.issue). */
  people: { value: string; label: string }[];
  /** A Word file saved as a template (a new one, or the next version); fixes are "Use suggestion" renames. */
  onUpload: (x: TemplateSpec & { file: File; fixes?: Record<string, string> }) => Promise<LetterTemplate>;
  /** The editor saved as a template (a new one, or the next version). */
  onCompose: (x: TemplateSpec & { paragraphs: EditorParagraph[] }) => Promise<LetterTemplate>;
  onStarter: (letterType: string) => Promise<LetterTemplate>;
  onParagraphs: (t: LetterTemplate) => Promise<EditorParagraph[]>;
  onWord: (t: LetterTemplate) => void;
  /** The template's Word file, to duplicate an uploaded template. */
  wordFile: (t: LetterTemplate) => Promise<File>;
  /** The test render as a PDF URL, sample data or a real person; seeing it allows switching the template on. */
  onTestRender: (t: LetterTemplate, personId: string | null) => Promise<string>;
  onStatus: (t: LetterTemplate, status: 'active' | 'retired') => Promise<void>;
  /** Answer 3327: the template's extra signers' roles, in signing order (offered when the company switched them on). */
  onCosigners?: (t: LetterTemplate, roles: string[]) => Promise<void>;
  /** letter.signatory.manage: who signs, in a drawer the page renders (children). */
  onSignatories?: () => void;
  /** The list's address: the workspace's breadcrumb leads back to it. */
  listHref: string;
  children?: ReactNode;
}

const TEMPLATE_STATE: Record<LetterTemplate['status'], string> = { draft: 'Draft', active: 'Active', retired: 'Not in use' };
const MADE_WITH: Record<LetterTemplate['source'], string> = { upload: 'Uploaded Word', editor: 'In-app editor', starter: 'Starter template' };
const FIELD_CLASS: Record<LetterTemplates['fields'][number]['cls'], FieldClass> = { internal: 'Internal', personal: 'Personal', pay: 'Confidential' };
const typeName = (d: LetterTemplates | null, letterType: string) => d?.starters.find((s) => s.letterType === letterType)?.name ?? letterType[0].toUpperCase() + letterType.slice(1).replace(/_/g, ' ');
const tagOf = (f: { key: string; flag: boolean }) => (f.flag ? `{{#${f.key}}}` : `{{${f.key}}}`);
const ONE_PER_PERSON = 'One only: while a person has an issued letter of this type, another is refused. Issue a correction replaces it.';
const PER_PERSON = [{ value: 'one' as const, label: 'One only' }, { value: 'many' as const, label: 'Can repeat' }];
const specOf = (t: LetterTemplate): TemplateSpec => ({ letterType: t.letterType, name: t.name, legalEntityId: t.legalEntityId, requiresApproval: t.requiresApproval, personSigns: t.personSigns, onePerPerson: t.onePerPerson });
const failText = (e: unknown) => (e instanceof Error ? e.message : 'That did not work. Try again.');

// The editor's HTML and a template's paragraphs: every style the letter editor offers (it hides Code) round-trips.
const escHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function runHtml(r: EditorRun) {
  let h = escHtml(r.text).replace(/\n/g, '<br>');
  if (r.bold) h = `<strong>${h}</strong>`;
  if (r.italic) h = `<em>${h}</em>`;
  if (r.underline) h = `<u>${h}</u>`;
  if (r.strike) h = `<s>${h}</s>`;
  const style = [r.color && `color: ${r.color}`, r.size && `font-size: ${r.size}pt`].filter(Boolean).join('; ');
  if (style) h = `<span style="${escHtml(style)}">${h}</span>`;
  if (r.highlight) h = `<mark data-color="${escHtml(r.highlight)}" style="background-color: ${escHtml(r.highlight)}; color: inherit">${h}</mark>`;
  return r.link ? `<a href="${escHtml(r.link)}">${h}</a>` : h;
}
export function toHtml(ps: EditorParagraph[]) {
  let out = '';
  const open: string[] = []; // the lists around the current item, each with its <li> still open
  const close = (n: number) => {
    while (open.length > n) out += `</li></${open.pop()}>`;
  };
  ps.forEach((p, i) => {
    const inner = p.runs.map(runHtml).join('');
    if (p.kind === 'bullet' || p.kind === 'numbered') {
      const tag = p.kind === 'bullet' ? 'ul' : 'ol';
      const level = Math.min(p.level ?? 0, open.length);
      close(level + 1);
      if (open.length === level + 1 && open[level] !== tag) close(level);
      if (open.length === level + 1) out += '</li><li>';
      else {
        out += `<${tag}><li>`;
        open.push(tag);
      }
      out += `<p>${inner}</p>`;
      return;
    }
    close(0);
    if (p.kind === 'quote') out += `${ps[i - 1]?.kind === 'quote' ? '' : '<blockquote>'}<p>${inner}</p>${ps[i + 1]?.kind === 'quote' ? '' : '</blockquote>'}`;
    else out += p.kind === 'heading' ? `<h2>${inner}</h2>` : p.kind === 'subheading' ? `<h3>${inner}</h3>` : `<p>${inner}</p>`;
  });
  close(0);
  return out;
}
const FLAGS: Record<string, 'bold' | 'italic' | 'underline' | 'strike'> = { STRONG: 'bold', B: 'bold', EM: 'italic', I: 'italic', U: 'underline', S: 'strike', DEL: 'strike', STRIKE: 'strike' };
const hex = (c: string) => (c.match(/^rgb\((\d+), ?(\d+), ?(\d+)\)$/)?.slice(1).reduce((h, n) => h + Number(n).toString(16).padStart(2, '0'), '#') ?? c).toUpperCase();
// Pasted text can bring any colour or size: only the editor's presets are kept (the server takes nothing else).
const COLOURS = TEXT_COLOURS.map((c) => c.value);
const HIGHLIGHTS = HIGHLIGHT_COLOURS.map((c) => c.value);
const SIZES = FONT_SIZES.map((f) => f.value).filter(Boolean);
function runsOf(node: Node, marks: Omit<EditorRun, 'text'>): EditorRun[] {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ? [{ ...marks, text: node.textContent }] : [];
  if (!(node instanceof HTMLElement)) return [];
  if (node.tagName === 'BR') return [{ ...marks, text: '\n' }];
  const m = { ...marks };
  if (FLAGS[node.tagName]) m[FLAGS[node.tagName]] = true;
  if (node.tagName === 'A' && node.getAttribute('href')) m.link = node.getAttribute('href')!;
  const highlight = node.tagName === 'MARK' && hex(node.dataset.color || node.style.backgroundColor);
  const color = node.tagName !== 'MARK' && node.style.color && hex(node.style.color);
  if (highlight && HIGHLIGHTS.includes(highlight)) m.highlight = highlight;
  if (color && COLOURS.includes(color)) m.color = color;
  if (SIZES.includes(node.style.fontSize)) m.size = parseFloat(node.style.fontSize);
  return [...node.childNodes].flatMap((c) => runsOf(c, m));
}
const marksKey = ({ text: _, ...m }: EditorRun) => JSON.stringify(m, Object.keys(m).sort());
const blockRuns = (el: Element) =>
  [...el.childNodes]
    .flatMap((n) => runsOf(n, {}))
    .reduce<EditorRun[]>((all, r) => {
      const last = all[all.length - 1];
      if (last && marksKey(last) === marksKey(r)) last.text += r.text;
      else all.push(r);
      return all;
    }, []);
export function fromHtml(html: string): EditorParagraph[] {
  const out: EditorParagraph[] = [];
  const list = (el: Element, level: number) => {
    for (const li of el.children)
      for (const part of li.children) {
        if (part.tagName === 'UL' || part.tagName === 'OL') list(part, level + 1);
        else out.push({ kind: el.tagName === 'UL' ? 'bullet' : 'numbered', level: Math.min(level, 3), runs: blockRuns(part) });
      }
  };
  for (const el of new DOMParser().parseFromString(html, 'text/html').body.children) {
    if (el.tagName === 'UL' || el.tagName === 'OL') list(el, 0);
    else if (el.tagName === 'BLOCKQUOTE') for (const p of el.children) out.push({ kind: 'quote', runs: blockRuns(p) });
    else out.push({ kind: el.tagName === 'H2' ? 'heading' : el.tagName === 'H3' ? 'subheading' : 'normal', runs: blockRuns(el) });
  }
  return out;
}
// A new letter starts as a proper one: letterhead, reference, date, addressee, subject, body and who signs.
const BLANK_LETTER = toHtml(
  [['{{legal_entity}}', 'h'], [''], ['Ref: {{reference_no}}'], ['Date: {{today}}'], [''], ['{{employee_name}}'], ['{{designation}}'], [''], ['Subject: ', 'b'], [''], ['Dear {{first_name}},'], [''], [''], ['For {{legal_entity}}'], [''], ['{{signatory_name}}', 'b'], ['{{signatory_title}}']].map(([text, k]) => ({ kind: k === 'h' ? 'heading' : 'normal', runs: text ? [k === 'b' ? { text, bold: true } : { text }] : [] })),
);

type Workspace = { t: LetterTemplate | null; spec: TemplateSpec; tab: TemplateTab };

/** Answer 3327: up to 2 extra signers after the person accepts, by role, in the order they sign. */
function CosignerRolesDialog({ t, onSave, onClose }: { t: LetterTemplate; onSave: (t: LetterTemplate, roles: string[]) => Promise<void>; onClose: () => void }) {
  const [roles, setRoles] = useState<[string, string]>([t.cosignerRoles?.[0] ?? '', t.cosignerRoles?.[1] ?? '']);
  const [tried, setTried] = useState(false);
  const { busy, error, run } = useRunOnce();
  const short = (r: string) => r.trim().length > 0 && r.trim().length < 2;
  const bad = short(roles[0]) || short(roles[1]) || (!roles[0].trim() && Boolean(roles[1].trim()));
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Extra signers of ${t.name}`}
      size="md"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} onClick={() => (setTried(true), bad ? undefined : void run(async () => (await onSave(t, roles.map((r) => r.trim()).filter(Boolean)), onClose())))}>
            Save signers
          </Button>
        </>
      }
    >
      <div className="yx-ppl__stack">
        <Text as="p">After the person accepts, each extra signer gets an email link in this order and signs with a one-time code. HR names them when issuing. Leave both empty for none.</Text>
        <FormField id="tpl-cs-1" label="First signer's role" optional helper="For example: Reporting manager" error={tried && short(roles[0]) ? 'A role needs 2 characters or more.' : undefined}>
          <TextField value={roles[0]} onChange={(v) => setRoles([v, roles[1]])} maxLength={60} />
        </FormField>
        <FormField id="tpl-cs-2" label="Second signer's role" optional error={tried && (short(roles[1]) || (!roles[0].trim() && roles[1].trim())) ? (short(roles[1]) ? 'A role needs 2 characters or more.' : 'Fill the first signer first.') : undefined}>
          <TextField value={roles[1]} onChange={(v) => setRoles([roles[0], v])} maxLength={60} />
        </FormField>
        {error && <InlineAlert tone="danger" title="Not saved">{error}</InlineAlert>}
      </div>
    </Dialog>
  );
}

// PPL-29 · list, live: the designed list with the API's templates; a row opens the designed workspace.
function LiveTemplatesList({ live }: { live: LiveLetterTemplates }) {
  const [ws, setWs] = useState<Workspace | null>(null);
  const [cosigning, setCosigning] = useState<LetterTemplate | null>(null);
  const [starting, setStarting] = useState<'new' | 'upload' | null>(null);
  const { toast } = useToast();
  const d = live.data;
  const open = (t: LetterTemplate, tab: TemplateTab = 'upload') => {
    setStarting(null);
    setWs({ t, spec: specOf(t), tab });
  };
  const act = (title: string, fn: () => Promise<unknown>) =>
    fn().then(
      () => toast({ tone: 'success', title }),
      (e) => toast({ tone: 'error', title: failText(e) }),
    );
  const newStarter = async (letterType: string) => {
    const t = await live.onStarter(letterType);
    toast({ tone: 'success', title: `${t.name} version ${t.version} added as a draft` });
    open(t, 'test');
  };
  const close = useViewInUrl('template', ws ? (ws.t?.id ?? 'new') : null, Boolean(d), (id) => {
    const t = id ? d?.templates.find((x) => x.id === id) : undefined;
    if (t) open(t);
    else setWs(null);
    return Boolean(t);
  });
  if (ws) return <TemplateWorkspace key={ws.t?.id ?? 'new'} live={live} ws={ws} onChange={setWs} onClose={close} />;
  const cols: TableColumn<LetterTemplate>[] = [
    { key: 'name', header: 'Template', value: (r) => r.name, width: 280 },
    { key: 'type', header: 'Letter type', value: (r) => typeName(d, r.letterType), groupable: true, width: 180 },
    { key: 'source', header: 'Made with', value: (r) => MADE_WITH[r.source], width: 160 },
    { key: 'languages', header: 'Languages', value: (r) => LANGUAGE.of(r.language) ?? r.language, width: 150 },
    { key: 'version', header: 'Version', type: 'number', value: (r) => r.version, width: 90 },
    { key: 'approval', header: 'Before issue', value: (r) => (r.requiresApproval ? 'Approval' : 'Instant'), width: 120 },
    ...(live.onCosigners && d?.switches?.cosigners ? [{ key: 'cosigners', header: 'Extra signers', value: (r: LetterTemplate) => r.cosignerRoles?.join(', ') || '-', width: 200 }] : []),
    { key: 'status', header: 'Status', type: 'status', value: (r) => TEMPLATE_STATE[r.status], statusTone: (v) => (v === 'Active' ? 'success' : 'neutral'), width: 110 },
  ];
  return (
    <PeopleFrame active="Documents & letters">
      <PageHeader
        title="Letter templates"
        description="Every template is a Word file: upload your own or build it in the editor. Starter templates are yours to edit; updates never overwrite your copy."
        actions={
          <>
            {live.onSignatories && <Button onClick={live.onSignatories}>Signatories</Button>}
            <Button icon={Upload} onClick={() => setStarting('upload')}>
              Upload Word
            </Button>
            <Button variant="primary" icon={Plus} onClick={() => setStarting('new')}>
              New template
            </Button>
          </>
        }
      />
      {live.state === 'no-access' ? (
        <NoAccessState what="letter templates" grantedBy="your System Admin" />
      ) : live.state === 'error' ? (
        <ErrorState title="We couldn't load the letter templates" description="Check your connection and try again." onRetry={live.onRetry} />
      ) : (
        <DataTable
          label="Letter templates"
          columns={cols}
          rows={d?.templates ?? []}
          getRowId={(r) => r.id}
          state={live.state === 'loading' ? 'loading' : 'ready'}
          onRowClick={(r) => open(r)}
          rowActions={(r) => (
            <>
              <MenuItem onSelect={() => open(r)}>Open</MenuItem>
              <MenuItem icon={Download} onSelect={() => live.onWord(r)}>
                Download as Word
              </MenuItem>
              <MenuItem
                onSelect={() => {
                  const spec = { ...specOf(r), name: `${r.name} (copy)`.slice(0, 100) };
                  void act(`${spec.name} saved as a draft`, async () => (r.source === 'upload' ? live.onUpload({ ...spec, file: await live.wordFile(r) }) : live.onCompose({ ...spec, paragraphs: await live.onParagraphs(r) })));
                }}
              >
                Duplicate
              </MenuItem>
              {live.onCosigners && d?.switches?.cosigners && r.personSigns && <MenuItem onSelect={() => setCosigning(r)}>Extra signers</MenuItem>}
              {r.status === 'active' && <MenuItem onSelect={() => void act(`${r.name} is no longer used`, () => live.onStatus(r, 'retired'))}>Stop using</MenuItem>}
              {r.status === 'retired' && <MenuItem onSelect={() => void act(`${r.name} is in use again`, () => live.onStatus(r, 'active'))}>Use again</MenuItem>}
              {r.source === 'starter' && d?.starters.some((s) => s.letterType === r.letterType && s.update) && (
                <MenuItem onSelect={() => void newStarter(r.letterType).catch((e) => toast({ tone: 'error', title: failText(e) }))}>Get the new starter version</MenuItem>
              )}
            </>
          )}
          empty={<EmptyState title="No templates" description="Start from the starter library or upload a Word letter." action={<Button variant="primary" onClick={() => setStarting('new')}>Open starter library</Button>} />}
        />
      )}
      {live.onCosigners && cosigning && (
        <CosignerRolesDialog
          key={cosigning.id}
          t={cosigning}
          onSave={async (t, roles) => {
            await live.onCosigners!(t, roles);
            toast({ tone: 'success', title: roles.length ? `${t.name}: ${roles.join(' then ')} sign after the person` : `${t.name} has no extra signers` });
          }}
          onClose={() => setCosigning(null)}
        />
      )}
      {starting && d && (
        <NewTemplateDrawer
          mode={starting}
          data={d}
          entities={live.entities}
          onClose={() => setStarting(null)}
          onStarter={newStarter}
          onSpec={(spec) => {
            setStarting(null);
            setWs({ t: null, spec, tab: starting === 'upload' ? 'upload' : 'editor' });
          }}
        />
      )}
      {live.children}
    </PeopleFrame>
  );
}

// "Upload Word" and "New template" (the starter library): what the template is called and how it is issued.
function NewTemplateDrawer({ mode, data, entities, onClose, onStarter, onSpec }: { mode: 'new' | 'upload'; data: LetterTemplates; entities: { value: string; label: string }[]; onClose: () => void; onStarter: (letterType: string) => Promise<void>; onSpec: (spec: TemplateSpec) => void }) {
  const [from, setFrom] = useState('blank');
  const [name, setName] = useState('');
  const [type, setType] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [entity, setEntity] = useState('');
  const [approval, setApproval] = useState<'instant' | 'approval'>('instant');
  const [signs, setSigns] = useState<'no' | 'yes'>('no');
  const [once, setOnce] = useState<'one' | 'many'>('many');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const starter = mode === 'new' && from !== 'blank';
  const known = [...new Set([...data.starters.map((s) => s.letterType), ...data.templates.map((t) => t.letterType), ...(type ? [type] : [])])].map((value) => ({ value, label: typeName(data, value) }));
  // A new letter type from what was typed: "Transfer letter" becomes transfer_letter.
  const slug = query.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^[^a-z]+|_+$/g, '').slice(0, 40);
  const types = [...known.filter((k) => k.label.toLowerCase().includes(query.toLowerCase())), ...(slug.length >= 2 && !known.some((k) => k.value === slug) ? [{ value: slug, label: `New letter type: ${query.trim()}` }] : [])];
  const specEarly = useTooEarly(starter ? [] : [...(name.trim().length < 2 ? [{ fieldId: 'ts-name', message: 'Name the template (at least 2 letters).' }] : []), ...(!type ? [{ fieldId: 'ts-type', message: 'Choose or type the letter type.' }] : [])]);
  const go = async () => {
    if (specEarly.stop()) return;
    if (!starter) {
      onSpec({ letterType: type!, name: name.trim(), legalEntityId: entity || null, requiresApproval: approval === 'approval', personSigns: signs === 'yes', onePerPerson: once === 'one' });
      return;
    }
    setBusy(true);
    setFailed(null);
    try {
      await onStarter(from);
    } catch (e) {
      setFailed(failText(e));
      setBusy(false);
    }
  };
  return (
    <Drawer
      open
      onOpenChange={(o) => !o && onClose()}
      size="md"
      title={mode === 'upload' ? 'Upload a Word template' : 'New template'}
      notice={failed && <InlineAlert tone="danger" title={failed} />}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} onClick={() => void go()}>
            {starter ? 'Add starter' : 'Continue'}
          </Button>
        </>
      }
    >
      <div className="yx-ppl__form">
        {mode === 'new' && (
          <FormField label="Start from" required>
            <Select aria-label="Start from" options={[{ value: 'blank', label: 'A blank letter' }, ...data.starters.map((s) => ({ value: s.letterType, label: s.update ? `${s.name} (new version)` : s.name }))]} value={from} onChange={(v) => setFrom(v ?? 'blank')} />
          </FormField>
        )}
        {!starter && (
          <>
            <FormField id="ts-name" label="Name" required error={specEarly.errorOf('ts-name')}>
              <TextField value={name} onChange={setName} maxLength={100} />
            </FormField>
            <FormField id="ts-type" label="Letter type" required helper="A letter type can have several templates. Type a new one to add it." error={specEarly.errorOf('ts-type')}>
              <Select
                aria-label="Letter type"
                options={types}
                value={type}
                onChange={(v) => {
                  setType(v);
                  // The starter's default: one appointment, confirmation or relieving letter per person; certificates repeat.
                  setOnce(data.starters.find((s) => s.letterType === v)?.onePerPerson ? 'one' : 'many');
                  // An offer is accepted by the candidate, so it starts on "Accepts it" (answer check 3102).
                  if (v === 'offer') setSigns('yes');
                }}
                searchable
                onSearchChange={setQuery}
              />
            </FormField>
            {entities.length > 1 && (
              <FormField label="Letterhead">
                <Select aria-label="Letterhead" options={[{ value: '', label: "Each person's legal entity" }, ...entities]} value={entity} onChange={(v) => setEntity(v ?? '')} />
              </FormField>
            )}
            <FormField label="Before issue" helper="Approval: the legal entity's signatory approves each letter first.">
              <Segment label="Before issue" value={approval} onChange={setApproval} options={[{ value: 'instant', label: 'Instant' }, { value: 'approval', label: 'Approval' }]} />
            </FormField>
            {/* Answer 2523: an offer letter's e-sign is set here only (no longer on Settings 6.1 Hiring). */}
            <FormField label="The person" helper={type === 'offer' ? 'For an offer letter, "Accepts it" means the candidate signs it with a one-time code sent to their email.' : undefined}>
              <Segment label="The person" value={signs} onChange={setSigns} options={[{ value: 'no', label: 'Only receives it' }, { value: 'yes', label: 'Accepts it' }]} />
            </FormField>
            <FormField label="Per person" helper={ONE_PER_PERSON}>
              <Segment label="Per person" value={once} onChange={setOnce} options={PER_PERSON} />
            </FormField>
          </>
        )}
      </div>
    </Drawer>
  );
}

type UploadReport = { file: File; fixes: Record<string, string>; unknown?: Record<string, string>; refused?: string };

// PPL-29 · template workspace: one template (or a new one not saved yet); the stories give it sample data.
function TemplateWorkspace({ live, ws, onChange, onClose }: { live: LiveLetterTemplates; ws: Workspace; onChange: (ws: Workspace) => void; onClose: () => void }) {
  const { t, spec } = ws;
  const d = live.data;
  const { toast } = useToast();
  const { say } = useSay();
  const [viewed, setViewed] = useState(t?.previewViewed ?? false);
  const [activating, setActivating] = useState(false);
  const [fileName, setFileName] = useState(t ? `${t.letterType}-v${t.version}.docx` : '');
  const [report, setReport] = useState<UploadReport | null>(null);
  // The editor: a template made in YukthiX loads its paragraphs; kept here so switching tabs keeps unsaved text.
  const [html, setHtml] = useState<string | null>(t && t.source !== 'upload' ? null : BLANK_LETTER);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!t || t.source === 'upload') return;
    live.onParagraphs(t).then(
      (ps) => setHtml(toHtml(ps)),
      (e) => setEditorError(failText(e)),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per template version (the workspace is keyed by it)
  }, []);
  const saved = (n: LetterTemplate) => {
    toast({ tone: 'success', title: `${n.name} version ${n.version} saved as a draft` });
    onChange({ t: n, spec: specOf(n), tab: ws.tab });
  };
  const send = async (file: File, fixes: Record<string, string>) => {
    setFileName(file.name);
    try {
      saved(await live.onUpload({ ...spec, file, ...(Object.keys(fixes).length ? { fixes } : {}) }));
      return true;
    } catch (e) {
      const err = e as { code?: string; body?: { errors?: Record<string, string> } };
      setReport({ file, fixes, ...(err.code === 'TEMPLATE_FIELDS' ? { unknown: err.body?.errors ?? {} } : { refused: failText(e) }) });
      return false;
    }
  };
  const activate = async () => {
    setActivating(true);
    try {
      await live.onStatus(t!, 'active');
      toast({ tone: 'success', title: `${t!.name} is now in use` });
      onChange({ ...ws, t: { ...t!, status: 'active' } });
    } catch (e) {
      toast({ tone: 'error', title: failText(e) });
    } finally {
      setActivating(false);
    }
  };
  const saveEditor = async () => {
    setSaving(true);
    setEditorError(null);
    try {
      saved(await live.onCompose({ ...spec, paragraphs: fromHtml(html ?? '') }));
    } catch (e) {
      setEditorError(failText(e));
      setSaving(false);
    }
  };
  // The company's policy, saved with the next version (as the letterhead is).
  const perPerson = (
    <FormField label="Per person" helper={`${ONE_PER_PERSON}${t ? ' Saved with the next version.' : ''}`}>
      <Segment label="Per person" value={spec.onePerPerson ? 'one' : 'many'} onChange={(v) => onChange({ ...ws, spec: { ...spec, onePerPerson: v === 'one' } })} options={PER_PERSON} />
    </FormField>
  );
  const used = (d?.fields ?? []).filter((f) => t?.fields.includes(f.key));
  const madeWith = t ? MADE_WITH[t.source][0].toLowerCase() + MADE_WITH[t.source].slice(1) : null;
  const draft = t?.status !== 'active';
  return (
    <PeopleFrame active="Documents & letters">
      <ObjectHeader
        breadcrumbs={<Breadcrumbs items={[{ label: 'Letter templates', href: live.listHref, onClick: onClose }, { label: spec.name }]} />}
        name={spec.name}
        icon={FileUp}
        secondary={t ? `${typeName(d, spec.letterType)} · ${madeWith} · ${LANGUAGE.of(t.language) ?? t.language} · version ${t.version}` : `${typeName(d, spec.letterType)} · not saved yet`}
        status={<Badge tone={draft ? 'neutral' : 'success'}>{draft ? 'Draft' : 'Active'}</Badge>}
        actions={
          <>
            <Button icon={Download} onClick={() => say(!t && 'Save the template first, then download it.', () => t && live.onWord(t))}>
              Download as Word
            </Button>
            {draft && (
              <Button variant="primary" loading={activating} onClick={() => say((!t && 'Save the template first.') || (!viewed && 'View the test render first, on the Test render tab. Then activate it.'), () => void activate())}>
                Activate
              </Button>
            )}
          </>
        }
      />
      {draft && !viewed && <InlineAlert tone="info">View a test render with a sample employee before you activate this template.</InlineAlert>}
      <Tabs value={ws.tab} onValueChange={(v) => onChange({ ...ws, tab: v as TemplateTab })}>
        <TabsList aria-label="Template">
          <TabsTrigger value="upload">Word upload</TabsTrigger>
          <TabsTrigger value="editor">Editor</TabsTrigger>
          <TabsTrigger value="fields">Field cheat-sheet</TabsTrigger>
          <TabsTrigger value="test">Test render</TabsTrigger>
        </TabsList>
        <TabsContent value="upload">
          <div className="yx-ppl__stack">
            {perPerson}
            <FileUpload
              upload={async (file) => {
                if (!(await send(file, {}))) throw new Error('Not saved: see the validation report.');
              }}
              accept={['.docx']}
              maxSize={20 * 1024 * 1024}
              multiple={false}
            />
            {(report || t) && (
              <Card title={`Validation report · ${report?.file.name ?? fileName}`}>
                <ul className="yx-ppl__successors">
                  {report?.refused && (
                    <li>
                      <span>{report.refused}</span>
                      <Badge tone="danger">Refused</Badge>
                    </li>
                  )}
                  {report?.unknown &&
                    Object.entries(report.unknown).map(([k, s]) => (
                      <li key={k}>
                        <span>
                          Unknown placeholder <code className="yx-ppl__code">{`{{${k}}}`}</code>.
                          {s && (
                            <>
                              {' '}
                              Did you mean <code className="yx-ppl__code">{`{{${s}}}`}</code>?
                            </>
                          )}
                        </span>
                        {s ? (
                          <Button size="sm" onClick={() => void send(report.file, { ...report.fixes, [k]: s })}>
                            Use suggestion
                          </Button>
                        ) : (
                          <Badge tone="danger">Fix in Word</Badge>
                        )}
                      </li>
                    ))}
                  {!report && t && (
                    <>
                      <li>
                        <span>{`${t.fields.length} ${t.fields.length === 1 ? 'placeholder matches' : 'placeholders match'} the field registry`}</span>
                        <Badge tone="success">OK</Badge>
                      </li>
                      {used
                        .filter((f) => f.flag)
                        .map((f) => (
                          <li key={f.key}>
                            <span>
                              Conditional <code className="yx-ppl__code">{tagOf(f)}</code>
                            </span>
                            <Badge tone="success">OK</Badge>
                          </li>
                        ))}
                      {used
                        .filter((f) => f.cls !== 'internal')
                        .map((f) => (
                          <li key={f.key}>
                            <span>
                              <code className="yx-ppl__code">{tagOf(f)}</code> is {FIELD_CLASS[f.cls]}. Issuers without that class can't generate this letter.
                            </span>
                            <Badge tone="warning">Check</Badge>
                          </li>
                        ))}
                    </>
                  )}
                </ul>
              </Card>
            )}
          </div>
        </TabsContent>
        <TabsContent value="editor">
          {t?.source === 'upload' ? (
            <InlineAlert tone="info" title="This template is a Word file">
              Download it, change it in Word and upload it again: it becomes the next version.
            </InlineAlert>
          ) : (
            <div className="yx-ppl__stack">
              {editorError && <InlineAlert tone="danger" title={editorError} />}
              {perPerson}
              <div className="yx-ppl__row">
                <Select aria-label="Letterhead" size="sm" options={[{ value: '', label: "Letterhead: each person's legal entity" }, ...live.entities.map((e) => ({ value: e.value, label: `Letterhead: ${e.label}` }))]} value={spec.legalEntityId ?? ''} onChange={(v) => onChange({ ...ws, spec: { ...spec, legalEntityId: v || null } })} />
                <Select aria-label="Language" size="sm" options={[{ value: 'en', label: 'English' }]} value="en" onChange={() => {}} disabled />
              </div>
              {html === null ? (
                <Skeleton height="var(--yx-space-16)" />
              ) : (
                <RichTextEditor
                  aria-label="Letter body"
                  // A letter becomes Word and PDF, which keep only the formatting the letters API accepts.
                  hide={['code', ...RICH_TOOLS]}
                  value={html}
                  onChange={setHtml}
                  // A yes / no field goes in as its section: {{#probation}} … {{/probation}}.
                  mergeFields={(d?.fields ?? []).map((f) => ({ value: f.flag ? `#${f.key}}} … {{/${f.key}` : f.key, label: f.label }))}
                />
              )}
              <div>
                <Button variant="primary" loading={saving} onClick={() => say(html === null && 'Wait for the letter to load, then save.', () => void saveEditor())}>
                  {t ? 'Save as a new version' : 'Save draft'}
                </Button>
              </div>
            </div>
          )}
        </TabsContent>
        <TabsContent value="fields">
          <Card title="Fields you can use">
            <ul className="yx-ppl__cheats">
              {(d?.fields ?? []).map((f) => (
                <li key={f.key}>
                  <span>
                    <code className="yx-ppl__code">{tagOf(f)}</code> {f.label}
                  </span>
                  <span className="yx-ppl__row">
                    <ClassBadge cls={FIELD_CLASS[f.cls]} />
                    <IconButton
                      icon={Copy}
                      size="sm"
                      label={`Copy ${tagOf(f)}`}
                      onClick={() => void navigator.clipboard?.writeText(f.flag ? `{{#${f.key}}} … {{/${f.key}}}` : tagOf(f)).then(() => toast({ tone: 'success', title: `${tagOf(f)} copied` }))}
                    />
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </TabsContent>
        <TabsContent value="test">{t ? <TestRender live={live} t={t} viewed={viewed} onViewed={() => setViewed(true)} /> : <InlineAlert tone="info">Upload a Word file or save the editor first. Then make a test render.</InlineAlert>}</TabsContent>
      </Tabs>
    </PeopleFrame>
  );
}

// PPL-29 · test render, live: the server's PDF for sample data or a real person; making it counts as viewing it.
function TestRender({ live, t, viewed, onViewed }: { live: LiveLetterTemplates; t: LetterTemplate; viewed: boolean; onViewed: () => void }) {
  const [who, setWho] = useState('sample');
  const [preview, setPreview] = useState<LetterPreview>(null);
  const [attempt, setAttempt] = useState(0);
  const { say } = useSay();
  const person = live.people.find((p) => p.value === who);
  useEffect(() => {
    setPreview(null);
    let gone = false;
    live.onTestRender(t, person?.value ?? null).then(
      (url) => {
        if (gone) return;
        setPreview({ url });
        onViewed();
      },
      (e: { code?: string; body?: { errors?: Record<string, string> } }) => {
        if (gone) return;
        const missing = e?.code === 'LETTER_FIELDS_MISSING' ? e.body?.errors : undefined;
        setPreview(missing ? { missing } : { failed: failText(e) });
      },
    );
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new render when the person changes or on retry
  }, [who, attempt]);
  return (
    <div className="yx-ppl__stack">
      <FormField label="Sample employee">
        <Select aria-label="Sample employee" options={[{ value: 'sample', label: 'Sample data (a made-up person)' }, ...live.people]} value={who} onChange={(v) => setWho(v ?? 'sample')} />
      </FormField>
      {preview && 'missing' in preview ? (
        <InlineAlert tone="danger" title="We can't generate this letter yet">
          {missingText(person?.label.split(' ')[0] ?? 'the person', preview.missing)}
        </InlineAlert>
      ) : preview && 'failed' in preview ? (
        <InlineAlert tone="danger" title="We couldn't make the test render">
          {preview.failed}
        </InlineAlert>
      ) : (
        <div className="yx-ppl__letter" tabIndex={0} role="region" aria-label="Test render preview">
          {preview ? <PdfPages url={preview.url} label={`${t.name}, test render`} /> : <Skeleton height="var(--yx-space-16)" />}
        </div>
      )}
      <div>
        <Button onClick={() => say((viewed && 'This preview is already marked as viewed.') || (!preview && 'Wait for the preview to load.'), () => setAttempt((n) => n + 1))}>
          {viewed ? 'Preview viewed' : 'Mark preview as viewed'}
        </Button>
      </div>
    </div>
  );
}

/* ================================================================== PPL-30 my documents */

type Doc = { id: string; name: string; kind: string; status: string; date: Date | null; size: number | null };
const docTone = (s: string) =>
  s.startsWith('Verified') || s.startsWith('Accepted') || s.startsWith('Published') || s.startsWith('Acknowledged') || s.startsWith('Valid') || s.startsWith('Issued')
    ? 'success'
    : s.startsWith('Expiring') || s.startsWith('Pending') || s.startsWith('Waiting') || s.startsWith('HR asked')
      ? 'warning'
      : s.startsWith('Expired') || s.startsWith('Not accepted')
        ? 'danger'
        : s.startsWith('Being')
          ? 'info'
          : 'neutral';
const docColumns = <R extends Doc>(): TableColumn<R>[] => [
  { key: 'name', header: 'Document', value: (r) => r.name, width: 320 },
  { key: 'kind', header: 'Kind', value: (r) => r.kind, groupable: true, width: 120 },
  { key: 'date', header: 'Date', type: 'date', value: (r) => r.date, width: 130 },
  { key: 'size', header: 'Size', value: (r) => (r.size == null ? '' : formatBytes(r.size)), width: 100 },
  { key: 'status', header: 'Status', type: 'status', value: (r) => r.status, statusTone: (v) => docTone(String(v)), width: 200 },
];
const MY_DOCS_TEXT = 'Your uploads, letters, payslips, tax forms, certificates and policies. After you leave, you can still download payslips, Form 16 and letters for 7 years.';
const SHARE_TEXT = 'For a loan or visa application. The link expires and every download is logged.';
const SHARE_DAYS = [
  { value: '1', label: '1 day' },
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
];
const NO_DOCS = 'Upload your PAN, bank proof and certificates. Letters from HR appear here when issued.';

/** One of the person's own pay documents (GET /payroll/me/documents). */
export interface MyPayDocument {
  id: string;
  kind: string;
  kindLabel: string;
  title: string;
  referenceNo: string;
  status: 'awaiting_signature' | 'issued' | 'superseded';
  issuedAt: string;
  verifyCode: string | null;
  size?: number | null;
}
export type MyLetter = LiveLetter & { size?: number | null };
export type MyDocSource = { kind: 'upload'; doc: QueueDocument } | { kind: 'letter'; letter: MyLetter } | { kind: 'pay'; doc: MyPayDocument };

/** The live Me › Documents and letters (PPL-30): uploads, issued letters and pay documents in one list. The API checks every call. */
export interface LiveMyDocuments {
  state: 'ready' | 'loading' | 'error';
  onRetry: () => void;
  uploads: QueueDocument[];
  letters: MyLetter[];
  pay: MyPayDocument[];
  /** The person agreed to accept letters electronically (else the acceptance asks first). */
  esignAccepted: boolean;
  /** Document types the person may upload themselves. */
  uploadTypes: { key: string; name: string; expiryTracked: boolean }[];
  /** The person's links that still work. */
  shares: { id: string; source: string; sourceId: string }[];
  onDownload: (d: MyDocSource, which?: 'acceptance') => Promise<unknown>;
  onUpload: (typeKey: string, file: File, expiresOn: string | null) => Promise<unknown>;
  /** Request a certificate (PPL-31), its own page. */
  certificateHref: string;
  /** Makes a link and returns it as a full address. */
  onShare: (source: 'letter' | 'pay', id: string, days: number) => Promise<string>;
  onStopSharing: (shareIds: string[]) => Promise<unknown>;
  onSignCode: (l: LiveLetter) => Promise<unknown>;
  onSign: (l: LiveLetter, input: { code: string; accept: boolean; disclosureAccepted: boolean }) => Promise<unknown>;
  verifyUrl: (code: string) => string;
  /** Answer 3300 (10): my private locker (HR sees only how many files); absent: not offered. */
  locker?: MyLocker;
}

export interface MyLocker {
  enabled: boolean;
  maxMb: number;
  usedBytes: number;
  items: { id: string; name: string; mime: string; size: number; addedAt: string; scanStatus: string }[];
  onAdd: (file: File) => Promise<unknown>;
  onDownload: (id: string, name: string) => Promise<unknown>;
  onRemove: (id: string) => Promise<unknown>;
}

/** Answer 3300 (10): the private locker drawer: only the person sees the files; HR sees how many there are. */
function LockerDrawer({ locker, open, onOpenChange }: { locker: MyLocker; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { toast } = useToast();
  const [removing, setRemoving] = useState<MyLocker['items'][number] | null>(null);
  const fail = (e: unknown) => toast({ tone: 'error', title: "That didn't work", description: e instanceof Error ? e.message : undefined });
  const left = locker.maxMb * 1024 * 1024 - locker.usedBytes;
  return (
    <Drawer open={open} onOpenChange={onOpenChange} title="Private locker" subtitle={`${formatBytes(locker.usedBytes)} of ${locker.maxMb} MB used`}>
      <div className="yx-ppl__stack">
        <InlineAlert tone="info" title="Only you can open these files">
          HR sees how many files you keep here, never the files or their names.
        </InlineAlert>
        {locker.enabled ? (
          <FormField id="locker-add" label="Add a file" helper="PDF, JPG or PNG. Checked for viruses before you can open it.">
            <FileUpload
              id="locker-add"
              upload={async (f) => {
                if (f.size > left) throw new Error(`Your locker holds up to ${locker.maxMb} MB. Remove a file to make room.`);
                await locker.onAdd(f);
                toast({ tone: 'success', title: `${f.name} added to your locker` });
              }}
              accept={['.pdf', '.jpg', '.jpeg', '.png']}
              maxSize={Math.min(20 * 1024 * 1024, locker.maxMb * 1024 * 1024)}
              multiple={false}
            />
          </FormField>
        ) : (
          <InlineAlert tone="warning" title="The locker is closed for new files">
            Your company turned it off. You can still download or remove what you kept.
          </InlineAlert>
        )}
        {locker.items.length ? (
          <ul className="yx-pay-cards" aria-label="Files in my locker">
            {locker.items.map((i) => (
              <li key={i.id}>
                <div className="yx-pay-cards__row">
                  <strong>{i.name}</strong>
                  <span>
                    {i.scanStatus === 'clean' && <IconButton icon={Download} label={`Download ${i.name}`} size="sm" variant="secondary" onClick={() => void locker.onDownload(i.id, i.name).catch(fail)} />}
                    <Button size="sm" onClick={() => setRemoving(i)}>
                      Remove
                    </Button>
                  </span>
                </div>
                <Text size="sm" tone="secondary" as="div">
                  {formatBytes(i.size)} · added {formatDate(new Date(i.addedAt))}
                  {i.scanStatus === 'pending' ? ' · being checked' : i.scanStatus === 'infected' ? ' · failed the virus check' : ''}
                </Text>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState compact title="Nothing in your locker" description="Keep personal files here, such as certificates or receipts." />
        )}
      </div>
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${removing?.name ?? 'this file'}?`}
        consequence="The file is deleted for good. Nobody can get it back."
        confirmLabel="Remove"
        destructive
        onConfirm={async () => {
          await locker.onRemove(removing!.id);
          toast({ tone: 'success', title: `${removing!.name} removed` });
          setRemoving(null);
        }}
      />
    </Drawer>
  );
}

type LiveDoc = Doc & { src: MyDocSource };
const EXPIRY_WARN_DAYS = 30;
const PAY_KIND: Record<string, string> = { payslip: 'Payslip', form16: 'Tax form', form130: 'Tax form', form131: 'Tax form', revision_letter: 'Letter' };
const at = (iso: string | null | undefined) => (iso ? new Date(iso) : null);
const onDay = (key: string) => new Date(`${key}T00:00:00`);

function uploadStatus(d: QueueDocument, soon: string) {
  if (d.status === 'requested') return 'HR asked for it';
  if (d.status === 'rejected') return 'Not accepted';
  if (d.status === 'expired') return 'Expired';
  if (d.status === 'uploaded') return d.file?.scanStatus === 'pending' ? 'Being checked' : 'Pending verification';
  if (d.expiresOn) return `${d.expiresOn <= soon ? 'Expiring' : 'Valid to'} ${formatDate(onDay(d.expiresOn))}`;
  return 'Verified';
}

function liveRows(live: LiveMyDocuments, soon: string): LiveDoc[] {
  const uploads = live.uploads.map<LiveDoc>((d) => ({ id: `u-${d.id}`, name: d.typeName, kind: 'Upload', date: at(d.uploadedAt), size: d.file?.size ?? null, status: uploadStatus(d, soon), src: { kind: 'upload', doc: d } }));
  const letters = live.letters.map<LiveDoc>((l) => ({
    id: `l-${l.id}`,
    name: [l.title.split(': ')[0], l.referenceNo].filter(Boolean).join(' '),
    kind: l.letterType.includes('certificate') ? 'Certificate' : 'Letter',
    date: at(l.issuedAt),
    size: l.size ?? null,
    status: l.status === 'superseded' ? 'Superseded' : l.status === 'recalled' ? 'Recalled' : l.signature?.status === 'open' ? `Waiting for your acceptance${l.acceptBy ? ` by ${formatDate(new Date(`${l.acceptBy}T00:00:00`))}` : ''}` : l.acceptedAt ? 'Accepted' : 'Issued',
    src: { kind: 'letter', letter: l },
  }));
  const pay = live.pay.map<LiveDoc>((d) => ({ id: `p-${d.id}`, name: d.title, kind: PAY_KIND[d.kind] ?? d.kindLabel, date: at(d.issuedAt), size: d.size ?? null, status: d.status === 'superseded' ? 'Superseded' : d.status === 'issued' ? 'Published' : 'Being signed', src: { kind: 'pay', doc: d } }));
  // Newest first; a document HR asked for (no file yet) at the top.
  return [...uploads, ...letters, ...pay].sort((a, b) => (b.date?.getTime() ?? Infinity) - (a.date?.getTime() ?? Infinity));
}

const shareable = (s: MyDocSource) => (s.kind === 'letter' ? s.letter.status === 'issued' : s.kind === 'pay' && s.doc.status === 'issued');
const idOf = (s: MyDocSource) => (s.kind === 'letter' ? s.letter.id : s.doc.id);
// A recalled letter (answer 3325 (1)) is no longer opened by the person.
const hasFile = (s: MyDocSource) => (s.kind === 'upload' ? s.doc.file?.scanStatus === 'clean' : s.kind === 'letter' ? s.letter.status !== 'recalled' : true);
const codeOf = (s: MyDocSource) => (s.kind === 'letter' ? s.letter.verifyCode : s.kind === 'pay' ? s.doc.verifyCode : null);

function LiveMyDocumentsPage({ live }: { live: LiveMyDocuments }) {
  const { toast } = useToast();
  const today = dayKey(new Date());
  const soon = dayKey(new Date(Date.now() + EXPIRY_WARN_DAYS * 86_400_000));
  const rows = liveRows(live, soon);
  const [share, setShare] = useState<LiveDoc | null>(null);
  const [upload, setUpload] = useState<{ typeKey: string | null } | null>(null);
  const [accepting, setAccepting] = useState<LiveLetter | null>(null);
  const [lockerOpen, setLockerOpen] = useState(false);
  const fail = (e: unknown) => toast({ tone: 'error', title: "That didn't work", description: e instanceof Error ? e.message : undefined });
  const expiring = live.uploads.filter((d) => d.expiresOn && d.status !== 'requested' && d.expiresOn <= soon).sort((a, b) => a.expiresOn!.localeCompare(b.expiresOn!));
  const first = expiring[0];
  const sharesOf = (s: MyDocSource) => (s.kind === 'upload' ? [] : live.shares.filter((x) => x.source === s.kind && x.sourceId === idOf(s)));
  const uploadable = (s: MyDocSource) => (s.kind === 'upload' && live.uploadTypes.some((t) => t.key === s.doc.typeKey) ? s.doc : null);
  const startUpload = live.uploadTypes.length ? () => setUpload({ typeKey: null }) : undefined;
  return (
    <MeFrame active="Documents & letters">
      <PageHeader
        title="Documents and letters"
        description={MY_DOCS_TEXT}
        actions={
          <>
            <Button asChild>
              <a href={live.certificateHref}>
                <Icon icon={Mail} />
                <span className="yx-button__label">Request a certificate</span>
              </a>
            </Button>
            {live.locker && (live.locker.enabled || live.locker.items.length > 0) && <Button onClick={() => setLockerOpen(true)}>Private locker</Button>}
            {startUpload && (
              <Button variant="primary" icon={Upload} onClick={startUpload}>
                Upload
              </Button>
            )}
          </>
        }
      />
      {live.locker && <LockerDrawer locker={live.locker} open={lockerOpen} onOpenChange={setLockerOpen} />}
      {first && (
        <InlineAlert tone="warning" title={`${first.typeName} ${first.expiresOn! < today ? 'expired' : 'expires'} on ${formatDate(onDay(first.expiresOn!))}`}>
          {`Upload the renewed ${first.typeName} so it stays valid.${expiring.length > 1 ? ` ${expiring.length - 1} more ${expiring.length === 2 ? 'document expires' : 'documents expire'} soon.` : ''}`}
        </InlineAlert>
      )}
      {live.state === 'error' ? (
        <ErrorState title="We couldn't load your documents" description="Check your connection and try again." onRetry={live.onRetry} />
      ) : (
        <DataTable
          label="My documents"
          columns={docColumns<LiveDoc>()}
          rows={rows}
          getRowId={(r) => r.id}
          state={live.state === 'loading' ? 'loading' : 'ready'}
          rowButtons={(r) => (hasFile(r.src) ? <IconButton icon={Download} label={`Download ${r.name}`} size="sm" variant="secondary" onClick={() => void live.onDownload(r.src).catch(fail)} /> : null)}
          rowActions={(r) => {
            const s = r.src;
            const links = sharesOf(s);
            const code = codeOf(s);
            const up = uploadable(s);
            const items = [
              shareable(s) && (
                <MenuItem key="share" icon={Share2} onSelect={() => setShare(r)}>
                  Share a link
                </MenuItem>
              ),
              links.length > 0 && (
                <MenuItem
                  key="stop"
                  onSelect={() =>
                    void live
                      .onStopSharing(links.map((x) => x.id))
                      .then(() => toast({ tone: 'success', title: `Sharing stopped for ${r.name}`, description: 'The link no longer opens.' }))
                      .catch(fail)
                  }
                >
                  Stop sharing
                </MenuItem>
              ),
              s.kind === 'letter' && s.letter.status === 'issued' && s.letter.signature?.status === 'open' && (
                <MenuItem key="accept" onSelect={() => setAccepting(s.letter)}>
                  Read and accept
                </MenuItem>
              ),
              // Signed on paper (answer 3325 (3)): no accepted copy was made in YukthiX.
              s.kind === 'letter' && s.letter.signature?.status === 'signed' && !s.letter.paperAt && (
                <MenuItem key="accepted" icon={Download} onSelect={() => void live.onDownload(s, 'acceptance').catch(fail)}>
                  Download accepted copy
                </MenuItem>
              ),
              code && (
                <MenuItem key="verify" icon={Copy} onSelect={() => void navigator.clipboard?.writeText(new URL(live.verifyUrl(code), window.location.origin).href).then(() => toast({ tone: 'success', title: 'Check link copied' }))}>
                  Copy verification link
                </MenuItem>
              ),
              up && (
                <MenuItem key="upload" icon={Upload} onSelect={() => setUpload({ typeKey: up.typeKey })}>
                  {up.file ? 'Upload a new version' : 'Upload'}
                </MenuItem>
              ),
            ].filter(Boolean);
            return items.length ? <>{items}</> : null;
          }}
          empty={
            <EmptyState
              title="No documents yet"
              description={NO_DOCS}
              action={
                startUpload ? (
                  <Button variant="primary" onClick={startUpload}>
                    Upload
                  </Button>
                ) : undefined
              }
            />
          }
        />
      )}
      {share && <ShareDialog key={share.id} row={share} onShare={live.onShare} onClose={() => setShare(null)} />}
      {upload && <UploadDialog types={live.uploadTypes} typeKey={upload.typeKey} today={today} onClose={() => setUpload(null)} onUpload={live.onUpload} />}
      {accepting && (
        <AcceptDialog
          letter={accepting}
          disclosureNeeded={!live.esignAccepted}
          onClose={() => setAccepting(null)}
          onCode={() => live.onSignCode(accepting)}
          onSign={async (x) => {
            await live.onSign(accepting, x);
            toast({ tone: 'success', title: `${accepting.title.split(': ')[0]} accepted`, description: 'Your sealed copy is in the list.' });
          }}
        />
      )}
    </MeFrame>
  );
}

function ShareDialog({ row, onShare, onClose }: { row: LiveDoc; onShare: LiveMyDocuments['onShare']; onClose: () => void }) {
  const { toast } = useToast();
  const [days, setDays] = useState<string | null>('7');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const copy = async () => {
    setBusy(true);
    setError(null);
    try {
      // One link per dialog: made on the first copy; after that its length is fixed.
      const url = link || (await onShare(row.src.kind as 'letter' | 'pay', idOf(row.src), Number(days)));
      setLink(url);
      await navigator.clipboard?.writeText(url);
      toast({ tone: 'success', title: 'Link copied', description: `It works for ${SHARE_DAYS.find((d) => d.value === days)?.label} and opens only this document.` });
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't make the link. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Share ${row.name}`}
      description={SHARE_TEXT}
      footer={
        <>
          <Button onClick={onClose}>Close</Button>
          <Button variant="primary" icon={Link2} loading={busy} onClick={() => void copy()}>
            Copy link
          </Button>
        </>
      }
    >
      <div className="yx-ppl__stack">
        <FormField label="Link works for">
          <Select aria-label="Link works for" options={SHARE_DAYS} value={days} onChange={setDays} disabled={Boolean(link)} />
        </FormField>
        <TextField readOnly value={link} placeholder="The link appears here when you copy it" aria-label="Share link" />
        {error && <InlineAlert tone="danger" title={error} />}
      </div>
    </Dialog>
  );
}

function UploadDialog({ types, typeKey, today, onClose, onUpload }: { types: LiveMyDocuments['uploadTypes']; typeKey: string | null; today: string; onClose: () => void; onUpload: LiveMyDocuments['onUpload'] }) {
  const { toast } = useToast();
  const [key, setKey] = useState<string | null>(typeKey ?? (types.length === 1 ? types[0].key : null));
  const [file, setFile] = useState<File | null>(null);
  const [expires, setExpires] = useState<Date | null>(null);
  const [tried, setTried] = useState(false);
  const type = types.find((t) => t.key === key);
  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={type ? `Upload ${type.name}` : 'Upload a document'}
      consequence="A PDF or a photo. HR checks it before it counts."
      confirmLabel="Upload"
      onConfirm={async () => {
        setTried(true);
        if (!type || !file || (type.expiryTracked && !expires)) return false;
        await onUpload(type!.key, file!, type!.expiryTracked && expires ? dayKey(expires) : null);
        toast({ tone: 'success', title: `${type!.name} uploaded`, description: 'HR checks it. You can see its status in the list.' });
        onClose();
      }}
    >
      <div className="yx-ppl__stack">
        {/* Opened from a row: the type is fixed, so it reads as text, not a greyed-out control. */}
        <FormField label="Document type" required={!typeKey} error={tried && !type ? 'Choose the document type.' : null}>
          {typeKey ? <Text as="p">{type?.name}</Text> : <Select aria-label="Document type" options={types.map((t) => ({ value: t.key, label: t.name }))} value={key} onChange={setKey} />}
        </FormField>
        <FormField id="md-file" label="File" required error={tried && !file ? 'Add the file.' : null}>
          <FileUpload id="md-file" upload={async (f) => setFile(f)} accept={['.pdf', '.jpg', '.jpeg', '.png']} multiple={false} onItemsChange={(items) => items.length === 0 && setFile(null)} />
        </FormField>
        {type?.expiryTracked && (
          <FormField label="Expires on" required error={tried && !expires ? 'Choose the expiry date.' : null}>
            <DatePicker value={expires} onChange={setExpires} min={onDay(today)} aria-label="Expires on" />
          </FormField>
        )}
      </div>
    </ConfirmDialog>
  );
}

// PPL-30
export function MyDocuments({ rows, shareOpen = false, live }: { rows: Doc[]; shareOpen?: boolean; live?: LiveMyDocuments }) {
  if (live) return <LiveMyDocumentsPage live={live} />;
  return <SampleMyDocuments rows={rows} shareOpen={shareOpen} />;
}

function SampleMyDocuments({ rows, shareOpen }: { rows: Doc[]; shareOpen: boolean }) {
  const [share, setShare] = useState(shareOpen);
  const [days, setDays] = useState<string | null>('7');
  return (
    <MeFrame active="Documents & letters">
      <PageHeader
        title="Documents and letters"
        description={MY_DOCS_TEXT}
        actions={
          <>
            <Button icon={Mail}>Request a certificate</Button>
            <Button variant="primary" icon={Upload}>
              Upload
            </Button>
          </>
        }
      />
      <InlineAlert tone="warning" title="Forklift licence expires on 24 Oct 2026">Upload the renewed licence so your plant access continues.</InlineAlert>
      <DataTable
        label="My documents"
        columns={docColumns<Doc>()}
        rows={rows}
        getRowId={(r) => r.id}
        rowButtons={() => <IconButton icon={Download} label="Download" size="sm" variant="secondary" />}
        rowActions={() => (
          <>
            <MenuItem icon={Share2} onSelect={() => setShare(true)}>
              Share a link
            </MenuItem>
            <MenuItem icon={Upload}>Upload a new version</MenuItem>
          </>
        )}
        empty={<EmptyState title="No documents yet" description={NO_DOCS} action={<Button variant="primary">Upload</Button>} />}
      />
      <Dialog
        open={share}
        onOpenChange={setShare}
        title="Share Payslip, August 2026"
        description={SHARE_TEXT}
        footer={
          <>
            <Button onClick={() => setShare(false)}>Close</Button>
            <Button variant="primary" icon={Link2}>
              Copy link
            </Button>
          </>
        }
      >
        <div className="yx-ppl__stack">
          <FormField label="Link works for">
            <Select options={SHARE_DAYS} value={days} onChange={setDays} />
          </FormField>
          <TextField readOnly value="https://docs.kaverifoods.in/s/7Qm2-Xk9p" aria-label="Share link" />
        </div>
      </Dialog>
    </MeFrame>
  );
}

// PPL-30 · phone
const UPLOAD_STATUS: Record<QueueDocument['status'], string> = { requested: 'HR asked for it', uploaded: 'Pending verification', verified: 'Verified', rejected: 'Rejected', expired: 'Expired' };

/** T2-H: Me › Documents on a phone with the desk page's own calls; the camera is the only way in (answer 2741, item 97). */
function LiveMyDocumentsPhone({ live }: { live: LiveMyDocuments }) {
  const [camera, setCamera] = useState(false);
  const [typeKey, setTypeKey] = useState<string | null>(live.uploadTypes[0]?.key ?? null);
  const [until, setUntil] = useState<Date | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const { toast } = useToast();
  const type = live.uploadTypes.find((t) => t.key === typeKey);
  const letters = live.letters.filter((l) => l.status === 'issued' || l.status === 'awaiting_signature');
  const open = (d: MyDocSource) => {
    setFailed(null);
    void live.onDownload(d).catch((e: unknown) => setFailed(e instanceof Error ? e.message : 'That did not open. Try again.'));
  };
  return (
    <PhoneFrame tab="me" title="Documents" actions={live.uploadTypes.length ? <IconButton icon={Camera} label="Upload with camera" onClick={() => setCamera(true)} /> : undefined}>
      {live.state === 'loading' ? (
        <ListSkeleton label="Loading your documents" />
      ) : live.state === 'error' ? (
        <ErrorState title="We couldn't load your documents." description="Try again in a moment." onRetry={live.onRetry} />
      ) : live.uploads.length || letters.length ? (
        <MList label="My documents">
          {[
            ...live.uploads.map((d) => (
              <MRow key={d.id} nav={Boolean(d.file)} onClick={d.file ? () => open({ kind: 'upload', doc: d }) : undefined} title={d.typeName} sub={d.file ? `${d.file.name}${d.uploadedAt ? ` · ${formatDate(new Date(d.uploadedAt))}` : ''}` : 'Not uploaded yet'} end={<Badge tone={docTone(UPLOAD_STATUS[d.status])}>{UPLOAD_STATUS[d.status]}</Badge>} />
            )),
            ...letters.map((l) => (
              <MRow key={l.id} onClick={() => open({ kind: 'letter', letter: l })} title={l.title} sub={l.issuedAt ? `Letter · ${formatDate(new Date(l.issuedAt))}` : 'Letter'} end={<Badge tone={l.status === 'issued' ? 'success' : 'warning'}>{l.status === 'issued' ? 'Issued' : 'To sign'}</Badge>} />
            )),
          ]}
        </MList>
      ) : (
        <EmptyState compact title="No documents yet" description="Take a photo of your PAN or bank proof to upload." action={live.uploadTypes.length ? <Button variant="primary" onClick={() => setCamera(true)}>Upload with camera</Button> : undefined} />
      )}
      {failed && <InlineAlert tone="danger" title="Not opened">{failed}</InlineAlert>}
      <BottomSheet open={camera} onOpenChange={setCamera} title="Upload with camera" footer={<Button onClick={() => setCamera(false)}>Close</Button>}>
        <div className="yx-ppl__stack">
          <FormField label="Document type" required>
            <Select options={live.uploadTypes.map((t) => ({ value: t.key, label: t.name }))} value={typeKey} onChange={setTypeKey} />
          </FormField>
          {type?.expiryTracked && (
            <FormField label="Valid until" required>
              <DatePicker value={until} onChange={setUntil} />
            </FormField>
          )}
          <FormField label="Photo of the document" required helper="Hold the card inside the frame. The photo is checked for viruses before HR sees it.">
            <FileUpload
              key={typeKey ?? ''}
              accept={['.jpg', '.jpeg', '.png', '.heic']}
              multiple={false}
              capture="environment"
              upload={async (file) => {
                if (!typeKey) throw new Error('Choose the document type first.');
                if (type?.expiryTracked && !until) throw new Error('Choose the date it is valid until first.');
                await live.onUpload(typeKey, file, until ? dayKey(until) : null);
                toast({ tone: 'success', title: `${type?.name ?? 'Document'} uploaded`, description: 'HR verifies it next.' });
              }}
            />
          </FormField>
        </div>
      </BottomSheet>
    </PhoneFrame>
  );
}

export function MyDocumentsPhone({ rows, cameraOpen = false, live }: { rows: Doc[]; cameraOpen?: boolean; live?: LiveMyDocuments }) {
  if (live) return <LiveMyDocumentsPhone live={live} />;
  return <SampleMyDocumentsPhone rows={rows} cameraOpen={cameraOpen} />;
}

function SampleMyDocumentsPhone({ rows, cameraOpen }: { rows: Doc[]; cameraOpen: boolean }) {
  const [camera, setCamera] = useState(cameraOpen);
  return (
    <PhoneFrame tab="me" title="Documents" actions={<IconButton icon={Camera} label="Upload with camera" onClick={() => setCamera(true)} />}>
      {rows.length ? (
        <ul className="yx-ppl__phone-list" aria-label="My documents">
          {rows.map((r) => (
            <li key={r.id} className="yx-ppl__phone-row">
              <div className="yx-ppl__phone-btn">
                <span>
                  {r.name}
                  <Text size="sm" tone="secondary" as="div">{r.kind} · {formatDate(r.date)}</Text>
                </span>
                <Badge tone={docTone(r.status)}>{r.status}</Badge>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState compact title="No documents yet" description="Take a photo of your PAN or bank proof to upload." action={<Button variant="primary" onClick={() => setCamera(true)}>Upload with camera</Button>} />
      )}
      <BottomSheet
        open={camera}
        onOpenChange={setCamera}
        title="Upload with camera"
        footer={
          <>
            <Button onClick={() => setCamera(false)}>Cancel</Button>
            <Button variant="primary">Take photo</Button>
          </>
        }
      >
        <div className="yx-ppl__stack">
          <FormField label="Document type" required>
            <Select options={[{ value: 'fl', label: 'Forklift licence' }, { value: 'pan', label: 'PAN card' }]} value="fl" onChange={() => {}} />
          </FormField>
          <div className="yx-ppl__camera" role="img" aria-label="Camera preview placeholder">
            <svg viewBox="0 0 80 80" aria-hidden="true">
              <rect x="8" y="16" width="64" height="48" rx="4" />
              <circle cx="40" cy="40" r="12" />
            </svg>
            <span>Hold the card inside the frame</span>
          </div>
        </div>
      </BottomSheet>
    </PhoneFrame>
  );
}

/* ================================================================== PPL-31 certificate request */

export type CertType = 'salary' | 'address' | 'employment' | 'noc';
const CERT_LABEL: Record<CertType, string> = { salary: 'Salary certificate', address: 'Address proof', employment: 'Employment verification', noc: 'No objection certificate (NOC)' };
const PURPOSES = ['Home loan', 'Visa application', 'Rental agreement', 'Higher studies'].map((x) => ({ value: x, label: x }));
const NEEDS_HR = 'Needs HR approval (company setting)';
const INSTANT = 'Ready instantly';
const SAMPLE_CERTS = (Object.keys(CERT_LABEL) as CertType[]).map((k) => ({ value: k, label: CERT_LABEL[k], description: k === 'noc' ? NEEDS_HR : INSTANT }));

interface CertForm {
  type: string | null;
  purpose: string | null;
  to: string;
}

/** What Generate / Send to HR found missing, shown under the field on click (never a disabled button). */
type CertErrors = { type?: string | null; purpose?: string | null };

function CertFields({ options, form, onChange, errors = {} }: { options: { value: string; label: string; description: string; disabled?: boolean }[]; form: CertForm; onChange: (f: CertForm) => void; errors?: CertErrors }) {
  return (
    <div className="yx-ppl__form">
      <FormField label="Certificate" required error={errors.type}>
        <div id="cert-type">
          <RadioGroup value={form.type ?? ''} onChange={(v) => onChange({ ...form, type: v })} options={options} />
        </div>
      </FormField>
      <FormField id="cert-purpose" label="Purpose" required error={errors.purpose}>
        <Select aria-label="Purpose" options={PURPOSES} value={form.purpose} onChange={(v) => onChange({ ...form, purpose: v })} />
      </FormField>
      <FormField label="Addressed to" optional>
        <TextField aria-label="Addressed to" value={form.to} maxLength={160} onChange={(v) => onChange({ ...form, to: v })} />
      </FormField>
    </div>
  );
}

/** One certificate the employee may ask for (GET /letters/me/certificates): switched on by the company. */
export interface MyCertificateKind {
  letterType: string;
  name: string;
  requiresApproval: boolean;
  /** Still waiting for HR, and who holds it. */
  pending: { requestedAt: string; approvers: string[] } | null;
}

/** The live PPL-31: the certificates the company switched on, made at once or sent to HR. The API checks every call. */
export interface LiveCertificateRequest {
  state: 'ready' | 'loading' | 'error' | 'no-access';
  onRetry: () => void;
  kinds: MyCertificateKind[];
  /** Documents and letters (Cancel goes back there). */
  backHref: string;
  onRequest: (x: { letterType: string; purpose: string; addressedTo?: string }) => Promise<LiveLetter>;
  /** The issued certificate as a PDF address for the preview. */
  onOpen: (l: LiveLetter) => Promise<string>;
  onDownload: (l: LiveLetter) => Promise<unknown>;
  onShare: LiveMyDocuments['onShare'];
}

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const listOf = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
const shortName = (name: string) => name.match(/\(([^)]+)\)$/)?.[1] ?? name;
function certText(kinds: MyCertificateKind[]) {
  const instant = kinds.filter((k) => !k.requiresApproval).map((k, i) => (i ? lowerFirst(k.name) : k.name));
  return instant.length
    ? `${listOf(instant)} ${instant.length > 1 ? 'are' : 'is'} generated instantly with the company signatory and a QR code anyone can verify.`
    : 'HR approves each certificate first. It comes with the company signatory and a QR code anyone can verify.';
}

function LiveCertificatePage({ live, today, phone }: { live: LiveCertificateRequest; today: Date; phone?: boolean }) {
  const { toast } = useToast();
  const free = live.kinds.find((k) => !k.pending);
  const [form, setForm] = useState<CertForm>({ type: null, purpose: null, to: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ letter: LiveLetter; kind: MyCertificateKind; url: string | null } | null>(null);
  const [sharing, setSharing] = useState(false);
  const [tried, setTried] = useState(false);
  const type = form.type ?? (free ?? live.kinds[0])?.letterType ?? null;
  const kind = live.kinds.find((k) => k.letterType === type);
  const options = live.kinds.map((k) => ({
    value: k.letterType,
    label: k.name,
    description: k.pending ? `Sent to HR on ${formatDate(new Date(k.pending.requestedAt))}. Waiting for ${listOf(k.pending.approvers) || 'HR'}.` : k.requiresApproval ? NEEDS_HR : INSTANT,
    disabled: Boolean(k.pending),
  }));
  const errors: CertErrors = tried
    ? {
        type: !kind ? 'Choose the certificate.' : kind.pending ? `You asked for this on ${formatDate(new Date(kind.pending.requestedAt))}. It is still waiting for ${listOf(kind.pending.approvers) || 'HR'}.` : null,
        purpose: form.purpose ? null : 'Choose the purpose.',
      }
    : {};
  const send = async () => {
    setTried(true);
    if (!kind || kind.pending || !form.purpose) {
      // The first field to fix gets the focus: the certificate's chosen (or first) option, else the purpose.
      const radio = (q: string) => document.querySelector<HTMLElement>(`#cert-type [role=radio]${q}:not([disabled])`);
      const at = !kind || kind.pending ? (radio('[aria-checked=true]') ?? radio('')) : document.getElementById('cert-purpose');
      at?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const letter = await live.onRequest({ letterType: kind.letterType, purpose: form.purpose, ...(form.to.trim() ? { addressedTo: form.to.trim() } : {}) });
      const url = letter.status === 'issued' ? await live.onOpen(letter).catch(() => null) : null;
      setDone({ letter, kind, url });
      toast({ tone: 'success', title: letter.status === 'pending_approval' ? `${shortName(kind.name)} request sent to HR` : letter.status === 'issued' ? `${kind.name} ready` : `${kind.name} is being prepared` });
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const fail = (e: unknown) => toast({ tone: 'error', title: "That didn't work", description: e instanceof Error ? e.message : undefined });
  const body = () => {
    if (live.state === 'loading') return <Skeleton height="var(--yx-space-16)" />;
    if (live.state === 'error') return <ErrorState title="We couldn't load the certificates" description="Check your connection and try again." onRetry={live.onRetry} />;
    if (live.state === 'no-access') return <EmptyState title="Certificates are for current employees" description="Ask HR if you need a letter about your time here." />;
    if (!live.kinds.length) return <EmptyState title="No certificates to ask for yet" description="Your company has not switched on any certificates. Ask HR." />;
    if (done?.letter.status === 'issued') {
      const l = done.letter;
      return (
        <div className="yx-ppl__stack">
          <InlineAlert tone="info" title={`${done.kind.name} · ${l.referenceNo}`}>{`It is in your documents. Verification code ${l.verifyCode}. HR can see that you requested it.`}</InlineAlert>
          <div className="yx-ppl__letter" tabIndex={0} role="region" aria-label="Certificate preview">
            {done.url ? <PdfPages url={done.url} label={`${done.kind.name} ${l.referenceNo}`} /> : <InlineAlert tone="info" title="The preview did not open">Download the PDF to read it.</InlineAlert>}
          </div>
          <div className="yx-ppl__row">
            <Button icon={Share2} onClick={() => setSharing(true)}>
              Share a link
            </Button>
            <Button variant="primary" icon={Download} onClick={() => void live.onDownload(l).catch(fail)}>
              Download PDF
            </Button>
          </div>
          {sharing && <ShareDialog row={{ id: l.id, name: `${done.kind.name} ${l.referenceNo}`, kind: 'Certificate', status: 'Issued', date: today, size: null, src: { kind: 'letter', letter: l } }} onShare={live.onShare} onClose={() => setSharing(false)} />}
        </div>
      );
    }
    if (done?.letter.status === 'pending_approval') {
      const waiting = live.kinds.find((k) => k.letterType === done.kind.letterType)?.pending;
      return (
        <Card title={`${shortName(done.kind.name)} request sent`}>
          <ApprovalTimeline now={today} steps={[{ id: '1', label: 'Requested', status: 'done', approver: 'You', at: waiting ? new Date(waiting.requestedAt) : today }, { id: '2', label: 'HR', status: 'current', approver: listOf(waiting?.approvers ?? []) || 'HR' }]} />
        </Card>
      );
    }
    if (done) return <InlineAlert tone="info" title={`${done.kind.name} is being prepared`}>It appears in your documents in a few minutes.</InlineAlert>;
    return (
      <>
        <CertFields options={options} form={{ ...form, type }} onChange={setForm} errors={errors} />
        {error && <InlineAlert tone="danger" title={error} />}
        {phone ? (
          <Button variant="primary" fullWidth loading={busy} onClick={() => void send()}>
            {kind?.requiresApproval ? 'Send to HR' : 'Generate certificate'}
          </Button>
        ) : (
          <div className="yx-ppl__row">
            <Button asChild>
              <a href={live.backHref}>Cancel</a>
            </Button>
            <Button variant="primary" loading={busy} onClick={() => void send()}>
              {kind?.requiresApproval ? 'Send to HR' : 'Generate certificate'}
            </Button>
          </div>
        )}
      </>
    );
  };
  return (
    <MePageFrame phone={phone} active="Documents & letters" title={phone ? 'Certificate' : 'Request a certificate'} description={certText(live.kinds)}>
      {body()}
    </MePageFrame>
  );
}

// PPL-31
export function CertificateRequest({ type: initial = 'salary', generated = false, today, live, phone }: { type?: CertType; generated?: boolean; today: Date; live?: LiveCertificateRequest; /** T2-H: the phone layout (CertificateRequestPhone). */ phone?: boolean }) {
  if (live) return <LiveCertificatePage live={live} today={today} phone={phone} />;
  return <SampleCertificateRequest initial={initial} generated={generated} today={today} />;
}

function SampleCertificateRequest({ initial, generated, today }: { initial: CertType; generated: boolean; today: Date }) {
  const [form, setForm] = useState<CertForm>({ type: initial, purpose: 'Home loan', to: 'The Branch Manager, Canara Bank, Hosur' });
  const type = form.type as CertType;
  return (
    <MeFrame active="Documents & letters">
      <PageHeader title="Request a certificate" description="Salary certificate, address proof and employment verification are generated instantly with the company signatory and a QR code anyone can verify." />
      {generated && type !== 'noc' ? (
        <div className="yx-ppl__stack">
          <InlineAlert tone="info" title={`${CERT_LABEL[type]} · KF/HR/2026/0422`}>It is in your documents. Verification code 7QM2-XK9P. HR can see that you requested it.</InlineAlert>
          <div className="yx-ppl__letter" tabIndex={0} role="region" aria-label="Certificate preview">
            <LetterDocument
              data={{
                company: KAVERI,
                date: today,
                reference: 'KF/HR/2026/0422',
                recipient: { name: 'The Branch Manager', lines: ['Canara Bank, Hosur'] },
                subject: 'Salary certificate',
                body: <><p>This is to certify that Divya Raghunathan (KF-0001) is employed with Kaveri Foods Pvt Ltd as Senior QA Engineer since 4 July 2019. Her gross monthly salary is ₹1,12,400.</p><p>This certificate is issued at her request for a home loan.</p></>,
                signatory: { name: 'Lakshmi Venkatesan', designation: 'Head of People' },
              }}
            />
          </div>
          <div className="yx-ppl__row">
            <Button icon={Share2}>Share a link</Button>
            <Button variant="primary" icon={Download}>
              Download PDF
            </Button>
          </div>
        </div>
      ) : generated && type === 'noc' ? (
        <Card title="NOC request sent">
          <ApprovalTimeline now={today} steps={[{ id: '1', label: 'Requested', status: 'done', approver: 'You', at: today }, { id: '2', label: 'HR', status: 'current', approver: 'Lakshmi Venkatesan' }]} />
        </Card>
      ) : (
        <>
          <CertFields options={SAMPLE_CERTS} form={form} onChange={setForm} />
          <div className="yx-ppl__row">
            <Button>Cancel</Button>
            <Button variant="primary">{type === 'noc' ? 'Send to HR' : 'Generate certificate'}</Button>
          </div>
        </>
      )}
    </MeFrame>
  );
}

// PPL-31 · phone
export function CertificateRequestPhone({ live, today }: { /** T2-H: Me › Request a certificate on a phone, the same form and calls. */ live?: LiveCertificateRequest; today?: Date } = {}) {
  if (live) return <CertificateRequest live={live} today={today ?? new Date()} phone />;
  return <SampleCertificateRequestPhone />;
}

function SampleCertificateRequestPhone() {
  const [form, setForm] = useState<CertForm>({ type: 'address', purpose: 'Home loan', to: 'The Branch Manager, Canara Bank, Hosur' });
  return (
    <PhoneFrame tab="requests" title="Certificate">
      <CertFields options={SAMPLE_CERTS} form={form} onChange={setForm} />
      <Button variant="primary" fullWidth>
        {form.type === 'noc' ? 'Send to HR' : 'Generate certificate'}
      </Button>
    </PhoneFrame>
  );
}
