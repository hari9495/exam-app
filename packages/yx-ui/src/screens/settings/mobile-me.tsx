// Mobile tab map (APX-D §5): Requests tab and Me tab flows, Me › More, and MOB-03 settings & security.
// Request sheet (PLT-05), My requests (PLT-06), approvals inbox (PLT-04) and delegation (PLT-07) are PLT screens, linked only.
import { useState, type ReactNode } from 'react';
import {
  Award,
  BookOpen,
  Briefcase,
  CalendarDays,
  ClipboardCheck,
  DoorOpen,
  Eye,
  FileText,
  FolderKanban,
  HardHat,
  Headphones,
  KeyRound,
  Languages,
  LifeBuoy,
  LogOut,
  Megaphone,
  MessagesSquare,
  Monitor,
  Package,
  ScrollText,
  ShieldAlert,
  Smartphone,
  Target,
  UserRound,
  Users,
  Ambulance,
} from 'lucide-react';
import { Avatar, Badge, PersonLabel, type BadgeTone } from '../../components/display';
import { Button } from '../../components/button';
import { Checkbox, RadioGroup } from '../../components/choice';
import { EmptyState, ErrorState, InlineAlert, Meter, Skeleton } from '../../components/feedback';
import { useToast } from '../../components/notify';
import { FormField } from '../../components/field';
import { TextArea, TextField } from '../../components/inputs';
import { Select } from '../../components/select';
import { TimesheetApprovalCard } from '../../components/notify';
import { ConfirmDialog } from '../../components/overlay';
import { formatDate, formatINR } from '../../lib/format';
import { useRequestStatus, useRequestWhere, useYxT, type RequestWhere } from '../../i18n';
import { StatusBadge as DeskStatusBadge } from '../desk/desk-kit';
import type { MyTicketRow } from '../desk/types';
import { MessageBody } from '../desk/desk-kit';
import { LiveAcknowledge, type LivePolicyLibrary } from '../ops/helpdesk-policy-live';
import { ME } from '../_kit/data';
import { PhoneFrame } from '../_kit/frames';
import { WithdrawConsentDialog } from '../time/field';
import { PreRegisterScreen, type LivePreRegister } from '../ops/visitors';
import { ProbationQueue, type LiveProbation, type ProbRow } from '../people/onboarding';
import type { LiveEnrolment } from '../growth/learn-live';
import { BackButton, MCard, MList, MPin, MRow, MSection, Segment } from './mobile-kit';
import './settings.css';

/* ============================== Requests tab ============================== */

/** T2-H: the Requests tab with My requests and the approvals waiting for the person (the same calls as their pages). */
export interface LiveMobileRequests {
  /** `where` (2951): the parts of the line under the title; the kit words them (`sub` is the fallback). */
  mine: { id: string; title: string; sub: string; where?: RequestWhere; status: string; tone: BadgeTone; href: string }[];
  /** Waiting for the person to decide; null when they approve nothing. */
  team: { id: string; title: string; sub: string; due?: string; dueSoon?: boolean; href: string }[] | null;
  /** New request (the request type picker), when the person can raise one. */
  newHref?: string;
  state?: 'ready' | 'loading' | 'error';
  onRetry?: () => void;
  onNavigate: (href: string) => void;
}

export function MobileRequestsTabScreen({ defaultSegment = 'mine', manager = true, live }: { defaultSegment?: 'mine' | 'team'; manager?: boolean; live?: LiveMobileRequests }) {
  const [seg, setSeg] = useState(defaultSegment);
  // T2-G 2914: the status words in the reader's language.
  const sw = useRequestStatus();
  const where = useRequestWhere();
  if (live) {
    const go = (href: string) => () => live.onNavigate(href);
    const list = seg === 'mine' || !live.team ? live.mine : null;
    return (
      <PhoneFrame tab="requests" title="Requests">
        {live.newHref && (
          <MPin>
            <Button variant="primary" fullWidth onClick={go(live.newHref)}>
              New request
            </Button>
          </MPin>
        )}
        {live.team && <Segment label="Show" value={seg} onChange={setSeg} options={[{ value: 'mine', label: 'Mine' }, { value: 'team', label: `Team · ${live.team.length}` }]} />}
        {live.state === 'loading' ? (
          <Skeleton height={120} />
        ) : live.state === 'error' ? (
          <ErrorState title="We couldn't load your requests." description="Try again in a moment." onRetry={live.onRetry} />
        ) : list ? (
          list.length ? (
            <MList label="My requests">
              {list.map((r) => (
                <MRow key={r.id} title={r.title} sub={r.where ? where.short(r.where) : r.sub} onClick={go(r.href)} end={<Badge tone={r.tone}>{sw(r.status)}</Badge>} />
              ))}
            </MList>
          ) : (
            <EmptyState compact title="No requests yet." description="Leave, attendance fixes, claims and letters you ask for show here." />
          )
        ) : live.team!.length ? (
          <MList label="Waiting for you">
            {live.team!.map((r) => (
              <MRow key={r.id} title={r.title} sub={r.sub} onClick={go(r.href)} end={r.due ? <Badge tone={r.dueSoon ? 'warning' : 'neutral'}>{r.due}</Badge> : undefined} />
            ))}
          </MList>
        ) : (
          <EmptyState compact title="Nothing waiting for you." description="Requests from your team that need your decision show here." />
        )}
      </PhoneFrame>
    );
  }
  return (
    <PhoneFrame tab="requests" title="Requests">
      <MPin>
        <Button variant="primary" fullWidth>
          New request
        </Button>
      </MPin>
      {manager && <Segment label="Show" value={seg} onChange={setSeg} options={[{ value: 'mine', label: 'Mine' }, { value: 'team', label: 'Team · 3' }]} />}
      {seg === 'mine' ? (
        <MList label="My requests">
          <MRow title="Casual leave · 1–2 Oct" sub="With Karthik Subramanian since 27 Sep" end={<Badge tone="info">Pending</Badge>} />
          <MRow title="Uniform request · Safety shoes" sub="Raised on your behalf by Ravi Menon" end={<Badge tone="info">Pending</Badge>} />
          <MRow title="Address change" sub="Approved 21 Sep" end={<Badge tone="success">Approved</Badge>} />
        </MList>
      ) : (
        <MList label="Waiting for you">
          <MRow title="Probation review · Rohit Bhat" sub="Probation ends 5 Oct" end={<Badge tone="warning">Due in 6 days</Badge>} />
          <MRow title="Timesheets · Quality automation" sub="4 people · week of 21 Sep" end={<Badge tone="info">32 h</Badge>} />
          <MRow title="Leave · Arjun Kulkarni" sub="2 days casual leave" end={<Badge tone="warning">Due today</Badge>} />
        </MList>
      )}
      <p className="yx-m-muted">Request sheet PLT-05, my requests PLT-06, approvals inbox PLT-04.</p>
    </PhoneFrame>
  );
}

/** T2-H: the request types the person may raise, each opening the page that takes it (the same as "+ New"). */
export interface LiveRequestTypePicker {
  rows: { section: 'Common' | 'Money and help'; id: 'leave' | 'regularise' | 'letter' | 'expense' | 'loan' | 'ticket' | 'resign'; title: string; href: string }[];
  onNavigate: (href: string) => void;
}

const PICK_ICON = { leave: CalendarDays, regularise: ClipboardCheck, letter: FileText, expense: FileText, loan: FileText, ticket: LifeBuoy, resign: DoorOpen };

/** Requests › New request › type picker with company-defined (custom) types (P18, B20). */
export function MobileRequestTypePickerScreen({ live }: { live?: LiveRequestTypePicker } = {}) {
  if (live)
    return (
      <PhoneFrame tab="requests" title="New request" back={<BackButton />}>
        {live.rows.length === 0 && <EmptyState compact title="No requests you can raise here." description="Ask HR if you need something that is not listed." />}
        {(['Common', 'Money and help'] as const).map((section) => {
          const rows = live.rows.filter((r) => r.section === section);
          return rows.length ? (
            <MSection key={section} title={section}>
              <MList>
                {rows.map((r) => (
                  <MRow key={r.id} icon={PICK_ICON[r.id]} title={r.title} onClick={() => live.onNavigate(r.href)} />
                ))}
              </MList>
            </MSection>
          ) : null;
        })}
      </PhoneFrame>
    );
  return (
    <PhoneFrame tab="requests" title="New request" back={<BackButton />}>
      <MSection title="Common">
        <MList>
          <MRow icon={CalendarDays} title="Leave" />
          <MRow icon={ClipboardCheck} title="Attendance fix, WFH, on-duty" />
          <MRow icon={FileText} title="Letter or certificate" />
        </MList>
      </MSection>
      <MSection title="Kaveri Foods requests">
        <MList>
          <MRow icon={Package} title="Uniform request" sub="Custom type · Hosur plant" />
          <MRow icon={HardHat} title="Safety incident near-miss" sub="Custom type · all locations" />
          <MRow icon={Monitor} title="Laptop accessory" sub="Custom type · desk staff" />
        </MList>
      </MSection>
      <MSection title="Money and help">
        <MList>
          <MRow icon={FileText} title="Expense or trip" />
          <MRow icon={FileText} title="Loan or salary advance" />
          <MRow icon={LifeBuoy} title="Ask HR (helpdesk)" />
          <MRow icon={BookOpen} title="Training" />
          <MRow icon={DoorOpen} title="Resignation" />
        </MList>
      </MSection>
    </PhoneFrame>
  );
}

/** Custom request type form (mobile-enabled layout from the form builder, PLT-23). */
export function MobileCustomRequestScreen({ sent }: { sent?: boolean }) {
  const [size, setSize] = useState<string | null>('8');
  return (
    <PhoneFrame tab="requests" title="Uniform request" back={<BackButton />}>
      {sent ? (
        <InlineAlert tone="success" title="Request sent to Stores, Hosur plant">
          You'll get a notification when the uniform is ready to collect. Track it in Requests › Mine.
        </InlineAlert>
      ) : (
        <>
          <FormField label="Item" required>
            <RadioGroup aria-label="Item" defaultValue="Safety shoes" options={['Safety shoes', 'Coverall', 'Hair net pack'].map((v) => ({ value: v, label: v }))} />
          </FormField>
          <FormField label="Size (UK)" required>
            <Select value={size} onChange={setSize} options={['6', '7', '8', '9', '10'].map((v) => ({ value: v, label: v }))} />
          </FormField>
          <FormField label="Reason" optional>
            <TextArea rows={2} defaultValue="Sole worn out" />
          </FormField>
          <MCard title="What happens next">
            <p className="yx-m-muted">Goes to Stores, Hosur plant. One pair of shoes a year is free; this is your first this year.</p>
          </MCard>
          <MPin>
            <Button variant="primary" fullWidth>
              Send request
            </Button>
          </MPin>
        </>
      )}
    </PhoneFrame>
  );
}

/** T2-H: the Probation page's queue and review call, on a phone. */
export interface LiveMobileProbation {
  rows: ProbRow[];
  today: Date;
  persona: 'hr' | 'mgr';
  live: LiveProbation;
}

/** Requests › Team › Probation review form (manager, M01 §3.4). With live: the Probation page's queue, then this review. */
export function MobileProbationReviewScreen({ decision = 'confirm', errors, live }: { decision?: 'confirm' | 'extend' | 'terminate'; errors?: boolean; live?: LiveMobileProbation }) {
  if (live) return <ProbationQueue rows={live.rows} today={live.today} persona={live.persona} live={live.live} phone />;
  return <SampleProbationReview decision={decision} errors={errors} />;
}
function SampleProbationReview({ decision = 'confirm', errors }: { decision?: 'confirm' | 'extend' | 'terminate'; errors?: boolean }) {
  const [value, setValue] = useState(decision);
  return (
    <PhoneFrame tab="requests" title="Probation review" back={<BackButton />}>
      <PersonLabel name="Rohit Bhat" secondary="Quality Inspector · joined 5 Apr 2026" size={40} />
      <MCard title="Probation ends 5 Oct 2026" end={<Badge tone="warning">Due in 6 days</Badge>}>
        <p className="yx-m-muted">6 months · 2 goals met · attendance 97%</p>
      </MCard>
      <FormField label="Your decision" required>
        <RadioGroup
          aria-label="Your decision"
          value={value}
          onChange={(v) => setValue(v as typeof value)}
          options={[
            { value: 'confirm', label: 'Confirm', description: 'Confirmation letter goes out after HR approves.' },
            { value: 'extend', label: 'Extend probation', description: 'Up to 3 more months (company limit).' },
            { value: 'terminate', label: 'Do not confirm', description: 'HR contacts you before anything is shared.' },
          ]}
        />
      </FormField>
      {value === 'extend' && (
        <FormField label="Extend by" required>
          <Select value="2" onChange={() => {}} options={['1', '2', '3'].map((m) => ({ value: m, label: `${m} months` }))} />
        </FormField>
      )}
      <FormField label="Comments for HR" required={value !== 'confirm'} error={errors ? 'Add a reason. HR needs it before the decision can go ahead.' : undefined}>
        <TextArea rows={3} defaultValue={errors ? '' : 'Consistent inspection quality; ready for line audits.'} />
      </FormField>
      <MPin>
        <Button variant="primary" fullWidth>
          Send to HR
        </Button>
      </MPin>
    </PhoneFrame>
  );
}

/** Requests › Team › Timesheet approvals for project managers (M12). */
export function MobileTimesheetApprovalsScreen({ empty }: { empty?: boolean }) {
  return (
    <PhoneFrame tab="requests" title="Timesheets" back={<BackButton />}>
      {empty ? (
        <EmptyState compact title="No timesheets waiting." description="Submitted weeks for your projects appear here." />
      ) : (
        <>
          <p className="yx-m-muted">Quality automation · 4 people · week of 21 Sep 2026</p>
          <TimesheetApprovalCard
            employee={{ name: 'Sana Nizami', secondary: 'Quality Inspector' }}
            weekLabel="Week of 21 Sep 2026"
            lines={[
              { id: 'l1', project: 'Quality automation', task: 'Line sensor tests', hours: 22, billable: true },
              { id: 'l2', project: 'Quality automation', task: 'Supplier audit', hours: 12, billable: true },
              { id: 'l3', project: 'Internal', task: 'Training', hours: 6 },
            ]}
            onApprove={() => {}}
            onSendBack={() => {}}
          />
        </>
      )}
    </PhoneFrame>
  );
}

/* ============================== Me tab ============================== */

/** T2-H: the Me tab; each row is a live page the person may open (the others are left out). */
export interface LiveMobileMe {
  name: string;
  secondary: string;
  /** Serving notice: the person's own exit page. */
  exit?: { title: string; href: string };
  groups: { label: 'About me' | 'Growth' | 'Help' | 'Settings'; rows: { id: string; title: string; sub?: string; badge?: string; href: string }[] }[];
  onNavigate: (href: string) => void;
}

const ME_ICON: Record<string, typeof UserRound> = {
  profile: UserRound,
  documents: FileText,
  policies: ScrollText,
  goals: Target,
  learning: BookOpen,
  jobs: Briefcase,
  help: LifeBuoy,
  speakup: ShieldAlert,
  accident: Ambulance,
  visitors: DoorOpen,
  delegation: Users,
  privacy: Eye,
  settings: KeyRound,
  more: FolderKanban,
};

export function MobileMeTabScreen({ servingNotice, hasVisitors = true, live }: { servingNotice?: boolean; hasVisitors?: boolean; live?: LiveMobileMe }) {
  if (live) {
    const go = (href: string) => () => live.onNavigate(href);
    return (
      <PhoneFrame tab="me" title="Me">
        <PersonLabel name={live.name} secondary={live.secondary} size={40} />
        {live.exit && (
          <MCard title={live.exit.title}>
            <Button fullWidth onClick={go(live.exit.href)}>
              Open my exit
            </Button>
          </MCard>
        )}
        {live.groups
          .filter((g) => g.rows.length)
          .map((g) => (
            <MList key={g.label} label={g.label}>
              {g.rows.map((r) => (
                <MRow key={r.id} icon={ME_ICON[r.id]} title={r.title} sub={r.sub} onClick={go(r.href)} end={r.badge ? <Badge tone="warning">{r.badge}</Badge> : undefined} />
              ))}
            </MList>
          ))}
      </PhoneFrame>
    );
  }
  return (
    <PhoneFrame tab="me" title="Me">
      <PersonLabel name={ME.name} secondary={`${ME.code} · ${ME.role} · ${ME.location}`} size={40} />
      {servingNotice && (
        <MCard title="Your exit · last day 30 Oct 2026" end={<Badge tone="warning">3 steps left</Badge>}>
          <Button fullWidth>Open my exit</Button>
        </MCard>
      )}
      <MList label="About me">
        <MRow icon={UserRound} title="Profile" sub="1 change waiting for approval" />
        <MRow icon={FileText} title="Documents and letters" />
        <MRow icon={ScrollText} title="Policies" end={<Badge tone="warning">1 to acknowledge</Badge>} />
      </MList>
      <MList label="Growth">
        <MRow icon={Target} title="Goals, feedback and 1:1s" sub="Self-review due 10 Oct" />
        <MRow icon={BookOpen} title="Learning and my tests" sub="1 test assigned" />
        <MRow icon={Briefcase} title="Internal jobs and referrals" />
        <MRow icon={Award} title="Rewards" sub="340 points" />
      </MList>
      <MList label="Help">
        <MRow icon={LifeBuoy} title="Help centre and my tickets" />
        <MRow icon={ShieldAlert} title="Speak up" sub="Grievance, POSH or ethics concern" />
        <MRow icon={Ambulance} title="Report an accident" sub="An injury at work, yours or someone else's" />
      </MList>
      <MList label="Settings">
        {hasVisitors && <MRow icon={DoorOpen} title="My visitors" sub="1 expected today" />}
        <MRow icon={Monitor} title="Attendance presence" sub="Desktop agent consent" />
        <MRow icon={Users} title="Delegation" sub="Off" />
        <MRow icon={Eye} title="Privacy" sub="My data, who accessed my data" />
        <MRow icon={KeyRound} title="Settings and security" />
        <MRow icon={LifeBuoy} title="Help and tours" />
        <MRow icon={FolderKanban} title="More" sub="People, Helpdesk, Engage and other areas" />
      </MList>
    </PhoneFrame>
  );
}

/** T2-H: the areas of the person's own menu that have no tab, each opening its first page. */
export interface LiveMobileMore {
  areas: { id: string; title: string; sub?: string; href: string }[];
  onNavigate: (href: string) => void;
}

const MORE_ICON: Record<string, typeof Users> = { people: Users, engage: MessagesSquare, helpdesk: Headphones, performance: Target, learning: BookOpen, projects: FolderKanban };

/** Me › More: rail areas that have no tab, filtered to the person's grants. */
export function MobileMoreScreen({ live }: { live?: LiveMobileMore } = {}) {
  if (live)
    return (
      <PhoneFrame tab="me" title="More" back={<BackButton />}>
        {live.areas.length ? (
          <MList label="Areas">
            {live.areas.map((a) => (
              <MRow key={a.id} icon={MORE_ICON[a.id] ?? FolderKanban} title={a.title} sub={a.sub} onClick={() => live.onNavigate(a.href)} />
            ))}
          </MList>
        ) : (
          <EmptyState compact title="No other areas for your role." />
        )}
        <p className="yx-m-muted">Only areas your role can open are listed.</p>
      </PhoneFrame>
    );
  return (
    <PhoneFrame tab="me" title="More" back={<BackButton />}>
      <MList label="Areas">
        <MRow icon={Users} title="People directory" />
        <MRow icon={MessagesSquare} title="Engage" sub="Feed, surveys, recognition" />
        <MRow icon={Headphones} title="Helpdesk" />
        <MRow icon={Target} title="Performance" />
        <MRow icon={BookOpen} title="Learning" />
        <MRow icon={FolderKanban} title="Projects" />
        <MRow icon={Megaphone} title="Announcements" />
      </MList>
      <p className="yx-m-muted">Only areas your role can open are listed. Admin screens open read-only on phones.</p>
    </PhoneFrame>
  );
}

/** T2-H (answer 2930): my profile on a phone from my own record; each row opens that section of the record. */
export interface LiveMobileProfile {
  name: string;
  secondary: string;
  /** Changes waiting for approval (the record's own list). */
  pending: { id: string; label: string; detail: string }[];
  rows: { id: 'personal' | 'contact' | 'bank' | 'family' | 'emergency'; title: string; sub?: string; href: string }[];
  /** "Reports to …", opening the Job tab. */
  job: { text: string; href: string } | null;
  state?: 'ready' | 'loading' | 'error';
  onRetry?: () => void;
  onNavigate: (href: string) => void;
}

function LiveProfile({ live }: { live: LiveMobileProfile }) {
  const go = (href: string) => () => live.onNavigate(href);
  return (
    <PhoneFrame tab="me" title="Profile" back={<BackButton />}>
      {live.state === 'loading' ? (
        <Skeleton height={160} />
      ) : live.state === 'error' ? (
        <ErrorState title="We couldn't load your profile." description="Try again in a moment." onRetry={live.onRetry} />
      ) : (
        <>
          <PersonLabel name={live.name} secondary={live.secondary} size={64} />
          {live.pending.map((p) => (
            <InlineAlert key={p.id} tone="info" title={`${p.label} waiting for approval`}>
              {p.detail}
            </InlineAlert>
          ))}
          <MList label="Details">
            {[
              ...live.rows.map((r) => <MRow key={r.id} title={r.title} sub={r.sub} onClick={go(r.href)} />),
              ...(live.job ? [<MRow key="job" title="Job" sub={live.job.text} onClick={go(live.job.href)} />] : []),
            ]}
          </MList>
        </>
      )}
    </PhoneFrame>
  );
}

/** Me › Profile and change requests (profile change sheet is PPL-32). */
export function MobileProfileScreen({ pending = true, live }: { pending?: boolean; live?: LiveMobileProfile }) {
  if (live) return <LiveProfile live={live} />;
  return (
    <PhoneFrame tab="me" title="Profile" back={<BackButton />}>
      <PersonLabel name={ME.name} secondary={`${ME.role} · ${ME.department}`} size={64} />
      {pending && (
        <InlineAlert tone="info" title="Bank account change waiting for approval">
          Sent 27 Sep to Lakshmi Venkatesan. Pay goes to your current account until approved.
        </InlineAlert>
      )}
      <MList label="Details">
        <MRow title="Personal" sub="Name, date of birth, address" />
        <MRow title="Contact" sub="+91 98•••• 4521 · divya.r@kaverifoods.in" />
        <MRow title="Bank" sub="Cauvery Co-operative Bank ••4521" />
        <MRow title="Family and nominees" sub="3 people" />
        <MRow title="Emergency contact" sub="Ramesh Raghunathan" />
        <MRow title="Job" sub={`Reports to ${ME.manager}`} nav={false} />
      </MList>
    </PhoneFrame>
  );
}

/** Me › Documents, letters, certificates (full list is PPL-30). */
export function MobileDocumentsScreen() {
  return (
    <PhoneFrame tab="me" title="Documents" back={<BackButton />}>
      <MPin>
        <Button variant="primary" fullWidth>
          Get a letter
        </Button>
      </MPin>
      <MList label="Letters">
        <MRow icon={FileText} title="Employment certificate" sub="Issued 12 Sep 2026 · QR verified" />
        <MRow icon={FileText} title="Appointment letter" sub="5 Apr 2019" />
        <MRow icon={FileText} title="Form 16 · FY 2025–26" sub="15 Jun 2026" />
      </MList>
      <MList label="My uploads">
        <MRow icon={FileText} title="PAN card" end={<Badge tone="success">Verified</Badge>} />
        <MRow icon={FileText} title="Passport" end={<Badge tone="warning">Expires 2 Nov 2026</Badge>} />
      </MList>
    </PhoneFrame>
  );
}

/** T2-H: one policy on a phone with the policy library's own calls and acknowledgement (click, typed name or code). */
function LivePolicyAck({ live }: { live: LivePolicyLibrary }) {
  const [full, setFull] = useState(false);
  const p = live.policy;
  if (!p)
    return (
      <PhoneFrame tab="me" title="Policy" back={<BackButton />}>
        {live.policyState === 'error' || live.policyState === 'no-access' ? <ErrorState title="We couldn't open this policy." description="It may no longer apply to you. Try again in a moment." onRetry={live.onRetry} /> : <Skeleton height={160} />}
      </PhoneFrame>
    );
  return (
    <PhoneFrame tab="me" title={`${p.title} ${p.version}`} back={<BackButton />}>
      {p.status !== 'acknowledged' && p.dueOn && <Badge tone={p.status === 'overdue' ? 'danger' : 'warning'}>{`Acknowledge by ${formatDate(new Date(`${p.dueOn}T00:00:00`))}`}</Badge>}
      {p.changeSummary && (
        <MCard title="What changed">
          <p className="yx-m-muted">{p.changeSummary}</p>
        </MCard>
      )}
      <Button fullWidth icon={FileText} onClick={() => setFull(!full)} aria-expanded={full}>
        {full ? 'Hide the policy' : 'Read full policy'}
      </Button>
      {full && <MessageBody html={p.bodyHtml} />}
      {p.files.map((f) => (
        <Button key={f.id} fullWidth icon={FileText} onClick={() => live.onOpenFile(p.id, f.id)}>
          {f.name}
        </Button>
      ))}
      <LiveAcknowledge live={live} policy={p} />
    </PhoneFrame>
  );
}

/** Me › Policies and acknowledgement (click or OTP, M08 Q6). */
export function MobilePolicyAckScreen({ method = 'click', done, live }: { method?: 'click' | 'otp'; done?: boolean; live?: LivePolicyLibrary }) {
  const [read, setRead] = useState(false);
  if (live) return <LivePolicyAck live={live} />;
  return (
    <PhoneFrame tab="me" title="POSH policy v3" back={<BackButton />}>
      <Badge tone="warning">Acknowledge by 30 Sep 2026</Badge>
      <p className="yx-m-muted">Major version: everyone acknowledges again. 6 min read.</p>
      <MCard title="What changed">
        <p className="yx-m-muted">New Internal Committee members for Hosur plant; complaints can now be filed from the app.</p>
      </MCard>
      <Button fullWidth icon={FileText}>
        Read full policy
      </Button>
      {done ? (
        <InlineAlert tone="success" title="Acknowledged on 29 Sep 2026" />
      ) : (
        <MPin>
          <Checkbox checked={read} onChange={setRead} label="I have read and understood this policy" />
          {method === 'otp' && (
            <FormField label="Code sent to +91 98•••• 4521" required>
              <TextField inputMode="numeric" className="yx-m-otp" placeholder="6 digits" />
            </FormField>
          )}
          <Button variant="primary" fullWidth disabled={!read}>
            Acknowledge
          </Button>
        </MPin>
      )}
    </PhoneFrame>
  );
}

/** Me › Goals, check-ins, quick feedback, 1:1s, review acknowledgement, PIP acknowledgement (M06). */
export function MobileGrowthScreen({ pip }: { pip?: boolean }) {
  return (
    <PhoneFrame tab="me" title="Goals and reviews" back={<BackButton />}>
      {pip && (
        <MCard title="Performance improvement plan" end={<Badge tone="warning">Acknowledge</Badge>}>
          <p className="yx-m-muted">60 days from 1 Oct 2026 with Karthik Subramanian. Acknowledging means you have read it, not that you agree.</p>
          <Button fullWidth>Read and acknowledge</Button>
        </MCard>
      )}
      <MCard title="H1 2026 review" end={<Badge tone="info">Self-review due 10 Oct</Badge>}>
        <Button fullWidth>Start self-review</Button>
      </MCard>
      <MSection title="Goals">
        {[
          ['Cut line rejection rate to 1.5%', 72],
          ['Automate 3 inspection checks', 40],
          ['Train 4 new inspectors', 75],
        ].map(([g, v]) => (
          <MCard key={g as string} title={g}>
            <Meter value={v as number} max={100} label={`${g} progress`} />
            <Button size="sm">Check in</Button>
          </MCard>
        ))}
      </MSection>
      <MList label="Conversations">
        <MRow title="1:1 with Karthik Subramanian" sub="Thu 1 Oct · 3 agenda items" />
        <MRow title="Quick feedback" sub="2 received this month" />
      </MList>
    </PhoneFrame>
  );
}

/** T2-H: Me › Learning on a phone with the My learning page's own data (GET /learning/me). */
export interface LiveMobileLearning {
  state: 'ready' | 'loading' | 'error';
  onRetry: () => void;
  data: { today: string; employee: boolean; enrolments: LiveEnrolment[]; catalogue: { id: string }[] } | null;
  /** Opens an enrolment (the course player). */
  onOpen: (enrolmentId: string) => void;
  catalogueHref: string;
  skillsHref: string;
  onNavigate: (href: string) => void;
}

const dueDay = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`);

function LiveLearning({ live }: { live: LiveMobileLearning }) {
  const d = live.data;
  // What is still to do, the soonest due first (no due date last).
  const open = (d?.enrolments ?? []).filter((e) => e.status !== 'Completed' && e.status !== 'Requested').sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999'));
  return (
    <PhoneFrame tab="me" title="Learning" back={<BackButton />}>
      {live.state === 'loading' || (live.state === 'ready' && !d) ? (
        <Skeleton height={160} />
      ) : live.state === 'error' || !d ? (
        <ErrorState title="We couldn't load your learning." description="Try again in a moment." onRetry={live.onRetry} />
      ) : (
        <>
          {open.length ? (
            open.map((e) => (
              <MCard key={e.id} title={e.course.title} end={e.status === 'Overdue' ? <Badge tone="danger">Overdue</Badge> : e.due ? <Badge tone="warning">{`Due ${formatDate(dueDay(e.due))}`}</Badge> : undefined}>
                <Meter value={e.progress} max={100} label={`${e.course.title} progress`} valueText={`${e.progress}% done`} />
                {e.nextSession && <p className="yx-m-muted">{e.nextSession}</p>}
                <Button fullWidth onClick={() => live.onOpen(e.id)}>
                  {e.progress > 0 ? 'Continue' : 'Start'}
                </Button>
              </MCard>
            ))
          ) : (
            <EmptyState compact title="Nothing assigned to you right now." description="Courses you are enrolled in appear here with their due dates." />
          )}
          <MList label="Skills">
            <MRow title="Skills" onClick={() => live.onNavigate(live.skillsHref)} />
            <MRow title="Catalogue" sub={`${d.catalogue.length} ${d.catalogue.length === 1 ? 'course' : 'courses'}`} onClick={() => live.onNavigate(live.catalogueHref)} />
          </MList>
        </>
      )}
    </PhoneFrame>
  );
}

/** Me › Learning, My tests, skills (M07, T03 D2). With live (T2-H): my courses from the My learning page (tests are on their own page). */
export function MobileLearningScreen({ live }: { live?: LiveMobileLearning } = {}) {
  if (live) return <LiveLearning live={live} />;
  return (
    <PhoneFrame tab="me" title="Learning" back={<BackButton />}>
      <MCard title="Food safety refresher" end={<Badge tone="warning">Due 15 Oct</Badge>}>
        <Meter value={3} max={5} label="Modules done" valueText="3 of 5 modules" />
        <Button fullWidth>Continue</Button>
      </MCard>
      <MSection title="My tests">
        <MList>
          <MRow title="HACCP level 2 assessment" sub="Opens 5 Oct, 10:00 am · 45 min · proctored" end={<Badge tone="info">Assigned</Badge>} />
          <MRow title="Excel for inspectors" sub="Scored 82% · 12 Sep" end={<Badge tone="success">Passed</Badge>} />
        </MList>
      </MSection>
      <MList label="Skills">
        <MRow title="Skills" sub="2 suggestions to confirm" />
        <MRow title="Catalogue" sub="46 courses" />
      </MList>
    </PhoneFrame>
  );
}

/** T2-H: the Help centre on a phone with its own calls; the words are the Help centre's (in Hindi for a Hindi reader). */
export interface LiveMobileHelp {
  state: 'ready' | 'loading' | 'error' | 'no-access';
  onRetry: () => void;
  tickets: MyTicketRow[];
  /** Help articles matching the words (the Help centre's suggest call). */
  onSearch: (q: string) => Promise<{ id: string; number: number; title: string; href?: string }[]>;
  articleHref: (number: number) => string;
  ticketHref: (id: string) => string;
  raiseHref: string;
  onNavigate: (href: string) => void;
}

function LiveHelpTickets({ live }: { live: LiveMobileHelp }) {
  const t = useYxT('helpCentre');
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<{ id: string; number: number; title: string; href?: string }[] | null>(null);
  const search = (v: string) => {
    setQ(v);
    if (v.trim().length < 2) return setHits(null);
    void live.onSearch(v.trim()).then(setHits).catch(() => setHits([]));
  };
  return (
    <PhoneFrame tab="me" title={t('title')} back={<BackButton />}>
      <FormField label={t('searchLabel')} hideLabel>
        <TextField type="search" value={q} onChange={search} placeholder={t('search')} />
      </FormField>
      {hits && (
        <MSection title={t('results')}>
          {hits.length ? (
            <MList>
              {hits.map((h) => (
                <MRow key={h.id} title={h.title} onClick={() => live.onNavigate(h.href ?? live.articleHref(h.number))} />
              ))}
            </MList>
          ) : (
            <EmptyState compact title={t('noMatch')} description={t('noMatchText')} />
          )}
        </MSection>
      )}
      <MSection title={t('tickets')}>
        {live.state === 'loading' ? (
          <Skeleton height={96} />
        ) : live.state === 'error' ? (
          <ErrorState title={t('loadError')} description={t('loadErrorText')} onRetry={live.onRetry} />
        ) : live.tickets.length ? (
          <MList>
            {live.tickets.map((tk) => (
              <MRow key={tk.id} title={tk.subject} sub={`${tk.number} · ${tk.desk} · ${t('raised', { date: formatDate(new Date(tk.createdAt)) })}`} end={<DeskStatusBadge label={tk.status} state={tk.systemState} />} onClick={() => live.onNavigate(live.ticketHref(tk.id))} />
            ))}
          </MList>
        ) : (
          <EmptyState compact title={t('none')} description={t('noneText')} />
        )}
      </MSection>
      <MPin>
        <Button variant="primary" fullWidth onClick={() => live.onNavigate(live.raiseHref)}>
          {t('raise')}
        </Button>
      </MPin>
    </PhoneFrame>
  );
}

/** Me › Help centre and my tickets (M08). */
export function MobileHelpTicketsScreen({ empty, live }: { empty?: boolean; live?: LiveMobileHelp }) {
  if (live) return <LiveHelpTickets live={live} />;
  return (
    <PhoneFrame tab="me" title="Help centre" back={<BackButton />}>
      <FormField label="Search help" hideLabel>
        <TextField type="search" placeholder="Search help, e.g. change bank account" />
      </FormField>
      <MSection title="My tickets">
        {empty ? (
          <EmptyState compact title="No tickets yet." description="Ask HR anything; most answers come within one working day." />
        ) : (
          <MList>
            <MRow title="Form 16 shows old address" sub="HR-2381 · reply due by 1 Oct, 5:00 pm" end={<Badge tone="info">In progress</Badge>} />
            <MRow title="Canteen card not working" sub="HR-2290 · closed 18 Sep" end={<Badge tone="success">Resolved</Badge>} />
          </MList>
        )}
      </MSection>
      <MPin>
        <Button variant="primary" fullWidth>
          Ask HR
        </Button>
      </MPin>
    </PhoneFrame>
  );
}

/** Me › Speak up: grievance / POSH / whistleblower, my cases, show-cause reply (M08). */
export function MobileSpeakUpScreen({ anonymousDone }: { anonymousDone?: boolean }) {
  const [kind, setKind] = useState('grievance');
  const [anon, setAnon] = useState(true);
  if (anonymousDone)
    return (
      <PhoneFrame tab="me" title="Report sent" back={<BackButton />} hideTabs>
        <InlineAlert tone="success" title="Your report was sent to the ethics desk" />
        <p>Save this access code. It's the only way to see replies, and we can't show it again.</p>
        <p className="yx-m-code"><span className="yx-visually-hidden">Access code: </span>KF7-Q2M-84XT</p>
        <MPin>
          <Button variant="primary" fullWidth>
            Copy code
          </Button>
          <Button fullWidth>I've saved it</Button>
        </MPin>
      </PhoneFrame>
    );
  return (
    <PhoneFrame tab="me" title="Speak up" back={<BackButton />}>
      <FormField label="What do you want to raise?">
        <RadioGroup
          aria-label="What do you want to raise?"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'grievance', label: 'Grievance', description: 'A problem at work you want HR to look into.' },
            { value: 'posh', label: 'Sexual harassment (POSH)', description: 'Goes only to the Internal Committee.' },
            { value: 'ethics', label: 'Ethics or fraud concern', description: 'Goes to the ethics officer. Can be anonymous.' },
          ]}
        />
      </FormField>
      {kind !== 'posh' && <Checkbox checked={anon} onChange={setAnon} label="Report anonymously" description="No name or device details are stored. You get an access code to follow up." />}
      <MList label="My cases">
        <MRow title="Show-cause notice SC-014" sub="Reply by 3 Oct 2026" end={<Badge tone="warning">Reply due</Badge>} />
      </MList>
      <MPin>
        <Button variant="primary" fullWidth>
          Continue
        </Button>
      </MPin>
    </PhoneFrame>
  );
}

/** Me › Referrals and internal jobs (M10). */
export function MobileCareersScreen() {
  return (
    <PhoneFrame tab="me" title="Jobs and referrals" back={<BackButton />}>
      <MSection title="Internal jobs">
        <MList>
          <MRow title="Quality Manager" sub="Hosur plant · posted 22 Sep" end={<Badge tone="success">You match 4 of 5</Badge>} />
          <MRow title="Senior Software Engineer" sub="Bengaluru head office" />
        </MList>
      </MSection>
      <MSection title="My referrals">
        <MList>
          <MRow title="Aisha Khan · Account Executive" sub={`Interviewing · bonus ${formatINR(25000)} after 90 days`} />
        </MList>
      </MSection>
      <MPin>
        <Button variant="primary" fullWidth>
          Refer someone
        </Button>
      </MPin>
    </PhoneFrame>
  );
}

/** Me › Rewards (points, catalogue). */
export function MobileRewardsScreen() {
  return (
    <PhoneFrame tab="me" title="Rewards" back={<BackButton />}>
      <MCard title="Your points">
        <span className="yx-m-big">340</span>
        <p className="yx-m-muted">1 point = ₹1 · expires 31 Mar 2027</p>
      </MCard>
      <MList label="Catalogue">
        <MRow title="Book voucher" sub="250 points" end={<Button size="sm">Redeem</Button>} nav={false} />
        <MRow title="Extra half-day off" sub="400 points · needs manager approval" end={<Badge tone="neutral">60 more</Badge>} nav={false} />
      </MList>
    </PhoneFrame>
  );
}

/** Me › My visitors: pre-register, arrival alert (M02 §B11; invite sheet is VIS-02). With live (T2-H): the VIS-02 phone screen with the My visitors page's calls. */
export function MobileVisitorsScreen({ arrived, live }: { arrived?: boolean; live?: LivePreRegister }) {
  if (live) return <PreRegisterScreen device="phone" visits={[]} today={live.today} live={live} />;
  return (
    <PhoneFrame tab="me" title="My visitors" back={<BackButton />}>
      {arrived && (
        <InlineAlert tone="info" title="Anand Rao has arrived at reception" actions={<Button size="sm">I'm coming</Button>}>
          Chennai office · 9:38 am · badge V-0412
        </InlineAlert>
      )}
      <MList label="Expected">
        <MRow lead={<Avatar name="Anand Rao" size={32} />} title="Anand Rao · Nilgiri Packaging" sub="Today, 9:30 am · Chennai office" end={<Badge tone={arrived ? 'success' : 'info'}>{arrived ? 'Arrived' : 'Expected'}</Badge>} />
      </MList>
      <MPin>
        <Button variant="primary" fullWidth>
          Invite a visitor
        </Button>
      </MPin>
    </PhoneFrame>
  );
}

/** T2-H: my presence consent on a phone with the Presence days page's own data and call (/me/presence). */
export interface LiveMobilePresenceConsent {
  state: 'ready' | 'loading' | 'error' | 'no-access' | 'no-record';
  onRetry?: () => void;
  mine: { enabled: boolean; notice: string; consent: { givenAt: string } | null } | null;
  onConsent: (action: 'give' | 'withdraw') => Promise<unknown>;
}

function LivePresenceConsent({ live }: { live: LiveMobilePresenceConsent }) {
  const [ask, setAsk] = useState<'give' | 'withdraw' | null>(null);
  const m = live.mine;
  const given = Boolean(m?.consent);
  return (
    <PhoneFrame tab="me" title="Attendance presence" back={<BackButton />}>
      {live.state === 'loading' || (live.state === 'ready' && !m) ? (
        <Skeleton height={160} />
      ) : live.state === 'error' ? (
        <ErrorState title="We couldn't load your presence settings." description="Try again in a moment." onRetry={live.onRetry} />
      ) : live.state === 'no-access' || live.state === 'no-record' || !m ? (
        <EmptyState compact title="You have no employee record here." />
      ) : !m.enabled && !given ? (
        <EmptyState compact title="Presence attendance is not used at your company." description="You check in from the app as usual." />
      ) : (
        <>
          <p>Your company can mark you present from the desktop agent on your work laptop. It reads only sign-in and idle times, never screens or keystrokes.</p>
          <MCard title="Status" end={<Badge tone={given ? 'success' : 'neutral'}>{given ? `Consent given ${formatDate(new Date(m.consent!.givenAt))}` : 'Not given'}</Badge>}>
            <p className="yx-m-muted">If you withdraw, you check in from the app instead. Nothing else changes.</p>
          </MCard>
          <MPin>{given ? <Button variant="danger" fullWidth onClick={() => setAsk('withdraw')}>Withdraw consent</Button> : <Button variant="primary" fullWidth onClick={() => setAsk('give')}>Give consent</Button>}</MPin>
          <ConfirmDialog
            open={ask === 'give'}
            onOpenChange={(o) => !o && setAsk(null)}
            title="Let presence decide your work-from-home days?"
            consequence={`${m.notice}. You can withdraw it at any time; from then on nothing more is read.`}
            confirmLabel="Give consent"
            onConfirm={async () => {
              await live.onConsent('give');
            }}
          />
          <WithdrawConsentDialog open={ask === 'withdraw'} onOpenChange={(o) => !o && setAsk(null)} kind="presence" onConfirm={() => live.onConsent('withdraw')} />
        </>
      )}
    </PhoneFrame>
  );
}

/** Me › Attendance presence consent (desktop agent / chat presence), withdraw (M02 §B10). */
export function MobilePresenceConsentScreen({ given = true, live }: { given?: boolean; live?: LiveMobilePresenceConsent }) {
  if (live) return <LivePresenceConsent live={live} />;
  return (
    <PhoneFrame tab="me" title="Attendance presence" back={<BackButton />}>
      <p>Your company can mark you present from the desktop agent on your work laptop. It reads only sign-in and idle times, never screens or keystrokes.</p>
      <MCard title="Status" end={<Badge tone={given ? 'success' : 'neutral'}>{given ? 'Consent given 2 Jul 2026' : 'Not given'}</Badge>}>
        <p className="yx-m-muted">If you withdraw, you check in from the app instead. Nothing else changes.</p>
      </MCard>
      <MPin>{given ? <Button variant="danger" fullWidth>Withdraw consent</Button> : <Button variant="primary" fullWidth>Give consent</Button>}</MPin>
    </PhoneFrame>
  );
}

/** 2994: my exit as GET /lifecycle/me/exit sends it (read only: the leaver changes nothing here). */
export interface MyExitSummary {
  today: string;
  exit: {
    status: 'submitted' | 'accepted' | 'cleared' | 'exited' | string;
    submittedOn: string;
    lastDay: string;
    interview: string | null;
    clearance: { id: string; department: string; title: string; status: 'open' | 'cleared' | 'waived' | string; doneOn: string | null }[];
    assets: { id: string; name: string; tag: string | null; category: string }[];
  } | null;
}

export interface LiveMobileMyExit {
  state: 'ready' | 'loading' | 'error' | 'no-record';
  onRetry: () => void;
  data: MyExitSummary | null;
  /** The resignation itself (details, withdraw while it may be withdrawn) and the exit interview. */
  resignationHref: string;
  interviewHref: string;
  onNavigate: (href: string) => void;
}

const EXIT_STATUS: Record<string, { label: string; tone: BadgeTone; title: string }> = {
  submitted: { label: 'Waiting', tone: 'info', title: 'Resignation sent' },
  accepted: { label: 'Serving notice', tone: 'warning', title: 'Resignation accepted' },
  cleared: { label: 'Cleared', tone: 'success', title: 'Clearance complete' },
  exited: { label: 'Left', tone: 'neutral', title: 'You have left' },
};
const DEPT: Record<string, string> = { manager_handover: 'Handover to your manager', it: 'IT', admin: 'Admin', finance: 'Finance', hr: 'HR', asset: 'Asset return', custom: 'Other' };
const isoLocal = (iso: string) => new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));

function LiveMyExit({ live }: { live: LiveMobileMyExit }) {
  const x = live.data?.exit;
  const left = x && live.data ? Math.round((isoLocal(x.lastDay).getTime() - isoLocal(live.data.today).getTime()) / 86_400_000) : 0;
  const s = x ? (EXIT_STATUS[x.status] ?? { label: x.status, tone: 'neutral' as BadgeTone, title: 'Your exit' }) : null;
  const done = x ? x.clearance.filter((c) => c.status !== 'open').length : 0;
  return (
    <PhoneFrame tab="me" title="My exit" back={<BackButton />}>
      {live.state === 'loading' && <Skeleton height={160} />}
      {live.state === 'error' && <ErrorState title="We couldn't load your exit." description="Try again in a moment." onRetry={live.onRetry} />}
      {live.state === 'no-record' && <EmptyState compact title="You have no employee record here." />}
      {live.state === 'ready' && !x && <EmptyState compact title="You have not resigned." description="If you decide to leave, resign from the Resign page." />}
      {live.state === 'ready' && x && s && (
        <>
          <MCard title={s.title} end={<Badge tone={s.tone}>{s.label}</Badge>}>
            <p className="yx-m-muted">
              Last working day {formatDate(isoLocal(x.lastDay))}
              {left > 0 ? ` · ${left} ${left === 1 ? 'day' : 'days'} left` : ''}
            </p>
          </MCard>
          <MList label="Steps">
            <MRow title="Your resignation" sub={`Sent ${formatDate(isoLocal(x.submittedOn))}`} onClick={() => live.onNavigate(live.resignationHref)} />
            <MRow
              title="Exit interview"
              sub={x.interview === 'submitted' ? 'Answered, thank you' : x.interview ? 'Takes about 8 minutes' : 'HR sends it before your last day'}
              nav={x.interview === 'sent'}
              onClick={x.interview === 'sent' ? () => live.onNavigate(live.interviewHref) : undefined}
              end={<Badge tone={x.interview === 'submitted' ? 'success' : x.interview ? 'warning' : 'neutral'}>{x.interview === 'submitted' ? 'Done' : x.interview ? 'To do' : 'Later'}</Badge>}
            />
            <MRow title="Full and final settlement" sub="Worked out after your last day" nav={false} end={<Badge tone="neutral">Later</Badge>} />
          </MList>
          <MSection title={`Exit clearance · ${done} of ${x.clearance.length} done`}>
            {x.clearance.length ? (
              <MList label="Exit clearance">
                {x.clearance.map((c) => (
                  <MRow key={c.id} nav={false} title={c.title} sub={c.status === 'open' ? `${DEPT[c.department] ?? c.department} · waiting` : `${DEPT[c.department] ?? c.department} · ${c.status === 'waived' ? 'not needed' : 'done'}${c.doneOn ? ` ${formatDate(isoLocal(c.doneOn))}` : ''}`} end={<Badge tone={c.status === 'open' ? 'warning' : 'success'}>{c.status === 'open' ? 'Open' : c.status === 'waived' ? 'Waived' : 'Done'}</Badge>} />
                ))}
              </MList>
            ) : (
              <p className="yx-m-muted">HR adds the clearance steps once your resignation is accepted.</p>
            )}
          </MSection>
          <MSection title="Assets to return">
            {x.assets.length ? (
              <MList label="Assets to return">
                {x.assets.map((a) => (
                  <MRow key={a.id} nav={false} title={a.name} sub={[a.category, a.tag].filter(Boolean).join(' · ')} />
                ))}
              </MList>
            ) : (
              <p className="yx-m-muted">Nothing to return.</p>
            )}
          </MSection>
        </>
      )}
    </PhoneFrame>
  );
}

/** Me › My exit while serving notice: resignation status, clearance, exit interview, asset return (M01 §3.7). */
export function MobileMyExitScreen({ live }: { live?: LiveMobileMyExit } = {}) {
  if (live) return <LiveMyExit live={live} />;
  return (
    <PhoneFrame tab="me" title="My exit" back={<BackButton />}>
      <MCard title="Resignation accepted" end={<Badge tone="warning">Serving notice</Badge>}>
        <p className="yx-m-muted">Last working day 30 Oct 2026 · 31 days left</p>
      </MCard>
      <MList label="Steps">
        <MRow title="Exit clearance" sub="IT done · Finance, Admin pending" end={<Badge tone="info">1 of 3</Badge>} />
        <MRow title="Exit interview" sub="Takes about 8 minutes" end={<Badge tone="warning">To do</Badge>} />
        <MRow title="Return assets" sub="Laptop KF-LT-0231, ID card" end={<Badge tone="warning">2 items</Badge>} />
        <MRow title="Full and final settlement" sub="Estimated after your last day" end={<Badge tone="neutral">Later</Badge>} />
      </MList>
    </PhoneFrame>
  );
}

/** T2-H: Me › Privacy on a phone with the Privacy page's own calls. */
export interface LiveMobilePrivacy {
  state: 'ready' | 'loading' | 'error' | 'no-record';
  onRetry: () => void;
  /** The newest views of my sensitive data (the access log). */
  recent: { id: string; title: string; sub: string }[];
  onDownload: () => Promise<unknown>;
  allHref: string;
  onNavigate: (href: string) => void;
}

/** Me › Privacy: My data, Who accessed my data (P02 §7, P08 Q6). */
export function MobilePrivacyScreen({ live }: { live?: LiveMobilePrivacy } = {}) {
  const { toast } = useToast();
  if (live)
    return (
      <PhoneFrame tab="me" title="Privacy" back={<BackButton />}>
        {live.state === 'loading' && <Skeleton height={120} />}
        {live.state === 'error' && <ErrorState title="We couldn't load your privacy page." description="Try again in a moment." onRetry={live.onRetry} />}
        {live.state === 'no-record' && <EmptyState compact title="You have no employee record here." />}
        {live.state === 'ready' && (
          <>
            <MList label="My data">
              <MRow
                title="Download my data"
                sub="A copy of everything we hold about you"
                onClick={() => void live.onDownload().catch((e: unknown) => toast({ tone: 'error', title: 'Not downloaded', description: e instanceof Error ? e.message : 'Try again in a moment.' }))}
              />
            </MList>
            <MSection title="Who accessed my data">
              {live.recent.length ? (
                <MList>
                  {live.recent.map((r) => (
                    <MRow key={r.id} nav={false} title={r.title} sub={r.sub} />
                  ))}
                </MList>
              ) : (
                <EmptyState compact title="No one has viewed your sensitive data." />
              )}
              <MRow title="See everyone who viewed it" onClick={() => live.onNavigate(live.allHref)} />
            </MSection>
          </>
        )}
      </PhoneFrame>
    );
  return (
    <PhoneFrame tab="me" title="Privacy" back={<BackButton />}>
      <MList label="My data">
        <MRow title="Download my data" sub="A copy of everything we hold about you" />
        <MRow title="Correct or erase" sub="Raise a data request" />
      </MList>
      <MSection title="Who accessed my data · last 30 days">
        <MList>
          <MRow nav={false} title="Lakshmi Venkatesan · HR" sub="Viewed bank details · 27 Sep, 4:12 pm · approving your change" />
          <MRow nav={false} title="Suresh Pillai · Payroll" sub="Viewed salary · 24 Sep, 11:02 am · payroll run" />
        </MList>
      </MSection>
    </PhoneFrame>
  );
}

/* ============================== MOB-03 · Settings & security ============================== */

/** T2-H: Settings and security on a phone, with the calls of Me › Language, Notification preferences and My security. */
export interface LiveMobileSettings {
  /** The person's language; left out when the company has one language. */
  language?: { value: string; choices: { value: string; label: string }[]; onChange: (value: string) => Promise<void> };
  /** Each kind of notification: app (push, when the company has push) and email; a change saves at once. */
  types: { type: string; label: string; app?: boolean; email: boolean }[];
  onToggle: (type: string, channel: 'app' | 'email', on: boolean) => Promise<void>;
  quietHours?: { text: string; href: string };
  devices: { id: string; title: string; sub: string; current: boolean }[];
  onSignOutDevice: (id: string) => Promise<void>;
  /** Signs out every other device (this one stays signed in). */
  onSignOutOthers: () => Promise<void>;
  securityHref: string;
  state?: 'ready' | 'loading' | 'error';
  onRetry?: () => void;
  onNavigate: (href: string) => void;
}

export function MobileSettingsScreen({ confirmSignOut, live }: { confirmSignOut?: boolean; live?: LiveMobileSettings }) {
  if (live) return <LiveSettingsBody live={live} />;
  return <DesignSettings confirmSignOut={confirmSignOut} />;
}

/** The notification channels table (one per screen; the cells are its checkboxes). */
function ChannelMatrix({ columns, rows }: { columns: string[]; rows: { key: string; label: string; cells: ReactNode[] }[] }) {
  return (
    <div className="yx-scroll-x" tabIndex={0} role="region" aria-label="Notification channels, scrolls sideways on small screens">
      <table className="yx-m-matrix">
        <caption className="yx-visually-hidden">Notification channels</caption>
        <thead>
          <tr>
            <th scope="col">Type</th>
            {columns.map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <th scope="row">{r.label}</th>
              {r.cells.map((c, i) => (
                <td key={i}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LiveSettingsBody({ live }: { live: LiveMobileSettings }) {
  const { toast } = useToast();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (key: string, fn: () => Promise<void>, done: string) => {
    setBusy(key);
    try {
      await fn();
      toast({ tone: 'success', title: done });
    } catch (e) {
      toast({ tone: 'error', title: 'Not saved', description: e instanceof Error ? e.message : 'Try again in a moment.' });
    } finally {
      setBusy(null);
    }
  };
  const app = live.types.some((t) => t.app !== undefined);
  let body: ReactNode;
  if (live.state === 'loading') body = <Skeleton height={160} />;
  else if (live.state === 'error') body = <ErrorState title="We couldn't load your settings." description="Try again in a moment." onRetry={live.onRetry} />;
  else
    body = (
      <>
        {live.language && (
          <FormField label="Language">
            <Select value={live.language.value} onChange={(v) => v && void run('lang', () => live.language!.onChange(v), 'Language saved')} options={live.language.choices} />
          </FormField>
        )}
        <MSection title="Notifications">
          <ChannelMatrix
            columns={app ? ['App', 'Email'] : ['Email']}
            rows={live.types.map((t) => ({
              key: t.type,
              label: t.label,
              cells: [
                ...(app ? [t.app === undefined ? null : <Checkbox key="app" checked={t.app} disabled={busy === `${t.type}:app`} onChange={(on) => void run(`${t.type}:app`, () => live.onToggle(t.type, 'app', on), 'Saved')} aria-label={`${t.label} in app`} />] : []),
                <Checkbox key="email" checked={t.email} disabled={busy === `${t.type}:email`} onChange={(on) => void run(`${t.type}:email`, () => live.onToggle(t.type, 'email', on), 'Saved')} aria-label={`${t.label} by email`} />,
              ],
            }))}
          />
          {live.quietHours && <MRow title="Quiet hours" sub={live.quietHours.text} onClick={() => live.onNavigate(live.quietHours!.href)} />}
        </MSection>
        <MSection title="Devices">
          <MList>
            {live.devices.map((d) => (
              <MRow
                key={d.id}
                icon={/mobile|android|iphone/i.test(d.title) ? Smartphone : Monitor}
                nav={false}
                title={d.current ? `This device · ${d.title}` : d.title}
                sub={d.sub}
                end={d.current ? undefined : <Button size="sm" loading={busy === `dev:${d.id}`} onClick={() => void run(`dev:${d.id}`, () => live.onSignOutDevice(d.id), `Signed out ${d.title}`)}>Sign out</Button>}
              />
            ))}
          </MList>
        </MSection>
        <MList label="Security">
          <MRow icon={KeyRound} title="Sign-in and security" sub="Passkeys, codes and sign-in history" onClick={() => live.onNavigate(live.securityHref)} />
        </MList>
        {live.devices.some((d) => !d.current) && (
          <MPin>
            <Button variant="danger" fullWidth icon={LogOut} onClick={() => setConfirm(true)}>
              Sign out of all other devices
            </Button>
          </MPin>
        )}
      </>
    );
  return (
    <PhoneFrame tab="me" title="Settings and security" back={<BackButton />}>
      {body}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Sign out of all other devices?"
        consequence="You'll need to sign in again on each of them. This phone stays signed in."
        confirmLabel="Sign out everywhere else"
        destructive
        onConfirm={async () => {
          await live.onSignOutOthers();
          toast({ tone: 'success', title: 'Signed out of your other devices' });
        }}
      />
    </PhoneFrame>
  );
}

function DesignSettings({ confirmSignOut }: { confirmSignOut?: boolean }) {
  const [lang, setLang] = useState<string | null>('English');
  const rows: [string, boolean, boolean, boolean][] = [
    ['Approvals', true, true, false],
    ['Announcements', true, false, true],
    ['Payslips', true, true, false],
    ['Reminders', true, false, false],
  ];
  return (
    <PhoneFrame tab="me" title="Settings and security" back={<BackButton />}>
      <FormField label="Language">
        <Select value={lang} onChange={setLang} options={['English', 'हिन्दी', 'தமிழ்', 'తెలుగు'].map((l) => ({ value: l, label: l }))} />
      </FormField>
      <MSection title="Notifications">
        <ChannelMatrix columns={['App', 'Email', 'WhatsApp']} rows={rows.map(([t, a, e, w]) => ({ key: t, label: t, cells: [<Checkbox key="a" defaultChecked={a} aria-label={`${t} in app`} />, <Checkbox key="e" defaultChecked={e} aria-label={`${t} by email`} />, <Checkbox key="w" defaultChecked={w} aria-label={`${t} on WhatsApp`} />] }))} />
        <MRow title="Quiet hours" sub="10:00 pm – 7:00 am" />
      </MSection>
      <MSection title="Devices">
        <MList>
          <MRow icon={Smartphone} nav={false} title="This phone · Android 15" sub="Linked for check-in · signed in 29 Sep" />
          <MRow icon={Monitor} nav={false} title="Work laptop · browser" sub="Last used 28 Sep, 6:10 pm" end={<Button size="sm">Sign out</Button>} />
        </MList>
      </MSection>
      <MList label="Security">
        <MRow icon={KeyRound} title="Re-check on sensitive screens" sub="Payslips, bank details · fingerprint" />
        <MRow icon={Languages} title="Help and tours" sub="Replay the app intro" />
      </MList>
      <p className="yx-m-muted">You stay signed in for 30 days on this phone.</p>
      <MPin>
        <Button variant="danger" fullWidth icon={LogOut}>
          Sign out of all devices
        </Button>
      </MPin>
      <ConfirmDialog
        defaultOpen={confirmSignOut}
        title="Sign out of all devices?"
        consequence="You'll need a new one-time code on each device, including this phone."
        confirmLabel="Sign out everywhere"
        destructive
        onConfirm={() => {}}
      />
    </PhoneFrame>
  );
}
