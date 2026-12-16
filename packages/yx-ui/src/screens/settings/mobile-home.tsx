// Mobile tab map (APX-D §5): first run (MOB-01), Home tab (MOB-02 + Home flows), Time and Pay tab landings, expenses.
// Flows that are TIM / PAY / PLT screen IDs are only linked from here (built by those areas).
import { useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  Bell,
  CalendarDays,
  Camera,
  CheckCircle2,
  Clock,
  FileText,
  Fingerprint,
  Gift,
  Globe2,
  HandCoins,
  Landmark,
  MapPin,
  Megaphone,
  Moon,
  Receipt,
  Repeat,
  Search,
  Smartphone,
  Sun,
  Timer,
  Users,
  WalletCards,
  WifiOff,
} from 'lucide-react';
import { Avatar, Badge, PersonLabel } from '../../components/display';
import { Button, IconButton } from '../../components/button';
import { Checkbox, RadioGroup } from '../../components/choice';
import { EmptyState, ErrorState, InlineAlert, Skeleton } from '../../components/feedback';
import { FormField } from '../../components/field';
import { CodeField, TextArea, TextField } from '../../components/inputs';
import { PageBanner } from '../../components/notify';
import { formatDate, formatINR } from '../../lib/format';
import { COMPANY, ME } from '../_kit/data';
import { PhoneFrame } from '../_kit/frames';
import { GiveKudosScreen } from '../growth/engage-recognition';
import type { LiveGiveKudos } from '../growth/engage-recognition-live';
import { EWA_INPUT } from '../pay/pay-data';
import { EWA_STARTER, ewaAvailable } from '../pay/pay-logic';
import { NudgeButton, partOfDay, type TeamToday } from '../platform-a/shell-home';
import { MessageBody } from '../desk/desk-kit';
import { BottomSheet } from '../../components/overlay';
import { FileUpload } from '../../components/upload';
import { DatePicker } from '../../components/date';
import { useToast } from '../../components/notify';
import { StepDots } from '../portals/portals-kit';
import { BackButton, MCard, MList, MPin, MRow, MSection, Segment } from './mobile-kit';
import './settings.css';
import { useYxT } from '../../i18n';

const d = (day: number, month = 8) => new Date(2026, month, day);

/* ============================== MOB-01 · First run ============================== */

export type FirstRunStep = 'otp' | 'language' | 'notifications' | 'device' | 'install';
const FIRST_RUN: { id: FirstRunStep; label: string }[] = [
  { id: 'otp', label: 'Sign in' },
  { id: 'language', label: 'Language' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'device', label: 'This phone' },
  { id: 'install', label: 'Add to home screen' },
];

/** T2-H (answer 2928): the first-run steps on a person's first phone sign-in (sign-in and phone linking are skipped). */
export interface LiveFirstRun {
  company: string;
  firstName: string;
  /** Left out when the company has one language. */
  language?: { value: string; choices: { value: string; label: string }[]; onChange: (value: string) => Promise<unknown> };
  /** Push on this phone (the Notification preferences' own calls); left out when the company has no push. */
  push?: { state: 'on' | 'off' | 'blocked' | 'unsupported' | 'ios-install'; onAllow: () => Promise<unknown> };
  /** Add to Home Screen: the browser's own prompt where it offers one; on an iPhone, how to do it. */
  install: { canPrompt: boolean; ios: boolean; onInstall: () => Promise<unknown> };
  /** Answer 3347: in the store app, link this phone for check-in (its own key); left out in a browser. */
  device?: LiveDeviceLink;
  /** Finished or skipped: both count, and it is not shown again (kept on the server for the person). */
  onDone: (status: 'completed' | 'skipped') => Promise<unknown>;
}

/** Answer 3347: this phone's check-in link. Waiting: HR approves it (phone binding on); lost: reported lost, never checks in. */
export type DeviceLinkState = 'unlinked' | 'waiting' | 'approved' | 'lost';
export interface LiveDeviceLink {
  state: DeviceLinkState;
  /** The company links check-in to one approved phone (attendance.phone_binding). */
  restricted: boolean;
  model: string;
  onLink: () => Promise<unknown>;
  onWithdraw: () => Promise<unknown>;
}

/** The "This phone" step, sample and live alike (MOB-01 device binding, with the waiting, approved and lost states). */
function DeviceLinkStatus({ link, restricted, model, sub }: { link: DeviceLinkState; restricted: boolean; model: string; sub: string }) {
  return (
    <>
      {link === 'unlinked' &&
        (restricted ? (
          <InlineAlert tone="warning" title="Your company links check-in to one phone">
            HR approves the phone you link. If you change phones, link the new one and say the old one is lost or replaced.
          </InlineAlert>
        ) : (
          <p>Linking this phone lets you check in with your location. You can unlink it in Me › Settings › Devices.</p>
        ))}
      {link === 'waiting' && (
        <InlineAlert tone="info" title="Waiting for HR to approve this phone">
          You can use the app for everything else now. Check-in from this phone starts once HR approves it.
        </InlineAlert>
      )}
      {link === 'approved' && (
        <InlineAlert tone="success" title="This phone is linked for check-in">
          Every check-in from it is signed by this phone, also when you are offline.
        </InlineAlert>
      )}
      {link === 'lost' && (
        <InlineAlert tone="danger" title="This phone was reported lost">
          It cannot check in, and check-ins saved on it offline are not accepted. Use your new phone or a kiosk. If this is a mistake, ask HR.
        </InlineAlert>
      )}
      <MCard>
        <MRow nav={false} icon={Smartphone} title={`This phone · ${model}`} sub={sub} end={link === 'waiting' ? <Badge tone="info">Waiting</Badge> : link === 'approved' ? <Badge tone="success">Linked</Badge> : link === 'lost' ? <Badge tone="danger">Lost</Badge> : undefined} />
      </MCard>
    </>
  );
}

function DeviceLinkStep({ link, restricted, model, sub, busy, onLink, onWithdraw, onNext, skip }: { link: DeviceLinkState; restricted: boolean; model: string; sub: string; busy?: boolean; onLink?: () => void; onWithdraw?: () => void; onNext?: () => void; skip?: ReactNode }) {
  return (
    <>
      <h2 className="yx-m-card__title">{link === 'lost' ? 'This phone cannot check in' : 'Use this phone for check-in'}</h2>
      <DeviceLinkStatus link={link} restricted={restricted} model={model} sub={sub} />
      <MPin>
        {link === 'unlinked' && (
          <Button variant="primary" fullWidth loading={busy} onClick={onLink}>
            Link this phone
          </Button>
        )}
        {link === 'waiting' && (
          <>
            <Button variant="primary" fullWidth disabled={busy} onClick={onNext}>
              Continue
            </Button>
            <Button fullWidth loading={busy} onClick={onWithdraw}>
              Withdraw the request
            </Button>
          </>
        )}
        {(link === 'approved' || link === 'lost') && (
          <Button variant="primary" fullWidth disabled={busy} onClick={onNext}>
            Continue
          </Button>
        )}
        {link === 'unlinked' && !restricted && skip}
      </MPin>
    </>
  );
}

/** Answer 3353: "This phone" once signed in (linked, or reported lost), inside the app shell under Time. */
export interface LiveThisPhone {
  state: DeviceLinkState;
  restricted: boolean;
  model: string;
  sub: string;
  onBack: () => void;
}

export function MobileThisPhoneScreen({ link = 'approved', live }: { link?: DeviceLinkState; live?: LiveThisPhone }) {
  return (
    <PhoneFrame tab="time" title="This phone" back={live ? <IconButton icon={ArrowLeft} label="Back to Time" onClick={live.onBack} /> : <BackButton label="Back to Time" />}>
      <DeviceLinkStatus link={live?.state ?? link} restricted={live?.restricted ?? true} model={live?.model ?? 'Redmi Note 13'} sub={live?.sub ?? 'Android 15 · added 29 Sep 2026'} />
    </PhoneFrame>
  );
}

const LIVE_STEPS = ['language', 'notifications', 'device', 'install'] as const;

function LiveFirstRunScreen({ live }: { live: LiveFirstRun }) {
  const steps = LIVE_STEPS.filter((s) => (s === 'language' ? Boolean(live.language) : s === 'notifications' ? Boolean(live.push) && live.push!.state !== 'unsupported' : s === 'device' ? Boolean(live.device) : true));
  const [i, setI] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [lang, setLang] = useState(live.language?.value ?? '');
  const step = steps[i];
  const go = async (fn: () => Promise<unknown>, after: () => unknown) => {
    setBusy(true);
    setFailed(null);
    try {
      await fn();
      await after();
    } catch (e) {
      setFailed(e instanceof Error ? e.message : 'That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const next = () => (i + 1 < steps.length ? setI(i + 1) : live.onDone('completed'));
  const skip = <Button fullWidth disabled={busy} onClick={() => void go(() => live.onDone('skipped'), () => undefined)}>Skip setting up</Button>;
  return (
    // Answer 3353: the MOB-01 first-run header (back, step dots) and the action area at the bottom.
    <PhoneFrame tab="home" title="Set up the app" hideTabs back={i > 0 ? <IconButton icon={ArrowLeft} label="Back" disabled={busy} onClick={() => setI(i - 1)} /> : undefined}>
      <StepDots steps={steps.map((s) => FIRST_RUN.find((f) => f.id === s)!.label)} current={i} />
      {failed && <InlineAlert tone="danger" title="Not saved">{failed}</InlineAlert>}
      {step === 'language' && live.language && (
        <>
          <h2 className="yx-m-card__title">Choose your language</h2>
          <RadioGroup aria-label="App language" value={lang} onChange={setLang} options={live.language.choices} />
          <p className="yx-m-muted">You can change this later in Me › Language.</p>
          <MPin>
            <Button variant="primary" fullWidth loading={busy} onClick={() => void go(() => (lang !== live.language!.value ? live.language!.onChange(lang) : Promise.resolve()), next)}>
              Continue
            </Button>
            {skip}
          </MPin>
        </>
      )}
      {step === 'notifications' && live.push && (
        <>
          <h2 className="yx-m-card__title">Get told when something needs you</h2>
          <MList>
            <MRow nav={false} icon={CheckCircle2} title="Approvals and replies" sub="Your leave and requests" />
            <MRow nav={false} icon={Megaphone} title="Announcements to acknowledge" />
            <MRow nav={false} icon={WalletCards} title="Payslip published" />
          </MList>
          {live.push.state === 'blocked' && <InlineAlert tone="warning" title="Notifications are blocked for this site">Allow them in the browser's site settings, then turn push on in Me › Notification preferences.</InlineAlert>}
          {live.push.state === 'ios-install' && <InlineAlert tone="info" title="On an iPhone, add YukthiX to the Home Screen first">Then open it from there to turn on notifications.</InlineAlert>}
          <MPin>
            {live.push.state === 'off' ? (
              <Button variant="primary" fullWidth icon={Bell} loading={busy} onClick={() => void go(live.push!.onAllow, next)}>
                Allow notifications
              </Button>
            ) : (
              <Button variant="primary" fullWidth onClick={next}>
                Continue
              </Button>
            )}
            {live.push.state === 'off' && (
              <Button fullWidth disabled={busy} onClick={next}>
                Not now
              </Button>
            )}
          </MPin>
        </>
      )}
      {step === 'device' && live.device && (
        <DeviceLinkStep
          link={live.device.state}
          restricted={live.device.restricted}
          model={live.device.model}
          sub={live.device.restricted ? 'Check-in only from the phone HR approved' : 'Check in with your location'}
          busy={busy}
          onLink={() => void go(live.device!.onLink, () => undefined)}
          onWithdraw={() => void go(live.device!.onWithdraw, () => undefined)}
          onNext={next}
          skip={
            <Button fullWidth disabled={busy} onClick={next}>
              Skip for now
            </Button>
          }
        />
      )}
      {step === 'install' && (
        <>
          <h2 className="yx-m-card__title">You're all set, {live.firstName}</h2>
          <p>
            {live.install.ios ? `To open ${live.company} like an app, tap Share, then Add to Home Screen.` : `Add ${live.company} to your home screen to open it like an app.`}
          </p>
          <MPin>
            {live.install.canPrompt && (
              <Button variant="primary" fullWidth loading={busy} onClick={() => void go(live.install.onInstall, () => live.onDone('completed'))}>
                Add to home screen
              </Button>
            )}
            <Button fullWidth variant={live.install.canPrompt ? undefined : 'primary'} disabled={busy} onClick={() => void go(() => live.onDone('completed'), () => undefined)}>
              Go to Home
            </Button>
          </MPin>
        </>
      )}
    </PhoneFrame>
  );
}

export function MobileFirstRunScreen({ step = 'otp', otpError, restricted, link = 'unlinked', live }: { step?: FirstRunStep; otpError?: boolean; restricted?: boolean; /** Answer 3347: the device step's state. */ link?: DeviceLinkState; live?: LiveFirstRun }) {
  if (live) return <LiveFirstRunScreen live={live} />;
  return <SampleFirstRunScreen step={step} otpError={otpError} restricted={restricted} link={link} />;
}

function SampleFirstRunScreen({ step, otpError, restricted, link }: { step: FirstRunStep; otpError?: boolean; restricted?: boolean; link: DeviceLinkState }) {
  const [lang, setLang] = useState('English');
  const idx = FIRST_RUN.findIndex((s) => s.id === step);
  return (
    <PhoneFrame tab="home" title="Set up the app" hideTabs back={idx > 0 ? <BackButton /> : undefined}>
      <StepDots steps={FIRST_RUN.map((f) => f.label)} current={idx} />
      {step === 'otp' && (
        <>
          <h2 className="yx-m-card__title">Sign in with your mobile number</h2>
          <FormField label="Mobile number" helper="We sent a 6-digit code to +91 98•••• 4521. It expires in 5 minutes.">
            <TextField value="98•••• 4521" prefix="+91" readOnly />
          </FormField>
          <FormField label="One-time code" required error={otpError ? 'That code did not match. Check the SMS and enter the 6 digits again.' : undefined}>
            <CodeField className="yx-m-otp" defaultValue={otpError ? '482915' : ''} placeholder="6 digits" />
          </FormField>
          <MPin>
            <Button variant="primary" fullWidth>
              Verify and continue
            </Button>
            <Button fullWidth>Resend code in 0:42</Button>
          </MPin>
        </>
      )}
      {step === 'language' && (
        <>
          <h2 className="yx-m-card__title">Choose your language</h2>
          <RadioGroup aria-label="App language" value={lang} onChange={setLang} options={['English', 'हिन्दी', 'தமிழ்', 'తెలుగు'].map((l) => ({ value: l, label: l }))} />
          <p className="yx-m-muted">You can change this later in Me › Settings.</p>
          <MPin>
            <Button variant="primary" fullWidth>
              Continue
            </Button>
          </MPin>
        </>
      )}
      {step === 'notifications' && (
        <>
          <h2 className="yx-m-card__title">Get told when something needs you</h2>
          <MList>
            <MRow nav={false} icon={CheckCircle2} title="Approvals and replies" sub="Your leave and requests" />
            <MRow nav={false} icon={Megaphone} title="Announcements to acknowledge" />
            <MRow nav={false} icon={WalletCards} title="Payslip published" />
          </MList>
          <p className="yx-m-muted">Quiet hours 10:00 pm to 7:00 am are on. Nothing else is sent at night.</p>
          <MPin>
            <Button variant="primary" fullWidth icon={Bell}>
              Allow notifications
            </Button>
            <Button fullWidth>Not now</Button>
          </MPin>
        </>
      )}
      {step === 'device' && <DeviceLinkStep link={link} restricted={Boolean(restricted)} model="Redmi Note 13" sub="Android 15 · added 29 Sep 2026" skip={<Button fullWidth>Skip for now</Button>} />}
      {step === 'install' && (
        <>
          <h2 className="yx-m-card__title">You're all set, {ME.name.split(' ')[0]}</h2>
          <p>Add {COMPANY.shortName} to your home screen to open it like an app.</p>
          <MPin>
            <Button variant="primary" fullWidth>
              Add to home screen
            </Button>
            <Button fullWidth>Go to Home</Button>
          </MPin>
        </>
      )}
    </PhoneFrame>
  );
}

/* ============================== Store app (answer 3347) ============================== */

/** Answer 3347: the store app opens locked; fingerprint or face (checked by the phone itself) unlocks it. */
export interface LiveAppLock {
  company: string;
  onUnlock: () => Promise<boolean>;
  /** Signs out of this phone (the person then signs in with their password or code). */
  onSignOut: () => Promise<unknown>;
}

export function MobileAppLockScreen({ failed: failedInit = false, company = COMPANY.shortName, live }: { failed?: boolean; company?: string; live?: LiveAppLock }) {
  const [failed, setFailed] = useState(failedInit);
  const [busy, setBusy] = useState(false);
  const unlock = async () => {
    if (!live) return;
    setBusy(true);
    try {
      setFailed(!(await live.onUnlock()));
    } finally {
      setBusy(false);
    }
  };
  return (
    <PhoneFrame tab="home" title={live?.company ?? company} hideTabs>
      <h2 className="yx-m-card__title">Unlock {live?.company ?? company}</h2>
      <p>Use your fingerprint or face to open the app. It is checked on this phone; nothing about it is sent to us.</p>
      {failed && (
        <InlineAlert tone="warning" title="Not recognised">
          Try again, or sign out and sign in with your password.
        </InlineAlert>
      )}
      <MPin>
        <Button variant="primary" fullWidth icon={Fingerprint} loading={busy} onClick={() => void unlock()}>
          {failed ? 'Try again' : 'Unlock'}
        </Button>
        <Button fullWidth disabled={busy} onClick={() => void live?.onSignOut()}>
          Sign out of this phone
        </Button>
      </MPin>
    </PhoneFrame>
  );
}

/** A check-in taken offline, waiting on this phone until it can be sent. */
export interface QueuedPunch {
  id: string;
  kind: 'in' | 'out';
  at: Date;
  /** Older than the company allows (attendance.offline_max_hours): it will be refused; ask for a regularisation. */
  tooOld?: boolean;
}

const OFFLINE_QUEUE: QueuedPunch[] = [
  { id: 'q1', kind: 'in', at: new Date(2026, 9, 12, 9, 18) },
  { id: 'q2', kind: 'out', at: new Date(2026, 9, 12, 18, 41) },
];

const clock12 = (t: Date) => t.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });

/**
 * Answer 3347: the store app's own check-in when our servers cannot be reached. Each punch is signed by this phone and
 * kept on it, then sent in order when the phone is back online (the server checks the signature, the order and the
 * phone's clock). shortcut: the bundled page that runs this waits for the founder's OK to add the native SQLite plugin.
 */
export function MobileOfflineCheckInScreen({ queue = OFFLINE_QUEUE, maxHours = 72, now = new Date(2026, 9, 12, 18, 45), onPunch }: { queue?: QueuedPunch[]; maxHours?: number; now?: Date; onPunch?: (kind: 'in' | 'out') => void }) {
  const last = queue[queue.length - 1];
  const next: 'in' | 'out' = last?.kind === 'in' ? 'out' : 'in';
  const old = queue.filter((q) => q.tooOld);
  return (
    // Answer 3353: inside the app shell (header and tab bar, Time active).
    <PhoneFrame tab="time" title="Check in">
      <InlineAlert tone="warning" title="You are offline">
        Check-ins are saved on this phone and sent when you are back online. Send them within {maxHours} hours.
      </InlineAlert>
      <MCard title="Now">
        <p className="yx-m-card__title">{clock12(now)}</p>
        <p className="yx-m-muted">{formatDate(now)} · location from this phone</p>
        <MPin>
          <Button variant="primary" fullWidth icon={next === 'in' ? Clock : Timer} onClick={() => onPunch?.(next)}>
            {next === 'in' ? 'Check in' : 'Check out'}
          </Button>
        </MPin>
      </MCard>
      {old.length > 0 && (
        <InlineAlert tone="danger" title={old.length === 1 ? 'One check-in is too old to send' : `${old.length} check-ins are too old to send`}>
          Ask your manager to fix those days as a regularisation.
        </InlineAlert>
      )}
      <MSection title="Waiting to sync">
        {queue.length ? (
          <MList>
            {queue.map((q) => (
              <MRow key={q.id} nav={false} icon={WifiOff} title={q.kind === 'in' ? 'Check in' : 'Check out'} sub={`${formatDate(q.at)}, ${clock12(q.at)}`} end={q.tooOld ? <Badge tone="danger">Too old</Badge> : <Badge tone="warning">Pending sync</Badge>} />
            ))}
          </MList>
        ) : (
          <EmptyState title="Nothing waiting" description="Check-ins you make while offline show here until they are sent." />
        )}
      </MSection>
    </PhoneFrame>
  );
}

/* ============================== MOB-02 · Home ============================== */

export interface TodoItem {
  id: string;
  title: string;
  sub: string;
  due?: string;
  kind: 'approval' | 'review' | 'proof' | 'task' | 'policy';
}

export const TODOS: TodoItem[] = [
  { id: 't1', title: 'Approve leave · Arjun Kulkarni', sub: '2 days casual leave, 1–2 Oct', due: 'Due today', kind: 'approval' },
  { id: 't2', title: 'Acknowledge POSH policy v3', sub: 'Updated 22 Sep 2026', due: 'Due 30 Sep', kind: 'policy' },
  { id: 't3', title: 'Upload rent receipts', sub: 'Tax proofs for FY 2026–27', due: 'Due 15 Oct', kind: 'proof' },
  { id: 't4', title: 'Self-review · H1 2026', sub: 'Performance cycle', due: 'Due 10 Oct', kind: 'review' },
];

export const TEAM_TODAY = [
  { name: 'Arjun Kulkarni', status: 'In · 9:12 am', tone: 'success' as const },
  { name: 'Sana Nizami', status: 'Late · 10:05 am', tone: 'warning' as const },
  { name: 'Prakash Menon', status: 'On leave', tone: 'neutral' as const },
  { name: 'Thomas George', status: 'Missing punch', tone: 'danger' as const },
  { name: 'Kavya Reddy', status: 'Work from home', tone: 'info' as const },
];

/** T2-H (answer 2741): Home on a phone with the desk Home's own data and calls (one source, the same API). */
export interface LiveMobileHome {
  firstName: string;
  /** "Today": the live Attendance today card (check in and out with all its checks); left out without an attendance record. */
  clock?: ReactNode;
  /** Needs your action and my tasks, each opening the page that handles it. */
  todos: { id: string; title: string; sub?: string; due?: string; dueToday?: boolean; href: string }[];
  /** 2996: the full to-do list page; Home then shows the first five and "See all". */
  todosHref?: string;
  /** Birthdays and work anniversaries this week in the person's circle. */
  celebrations?: { id: string; name: string; text: string }[];
  /** Give kudos and the pulse survey, where those pages are open to the person. */
  kudosHref?: string;
  surveyHref?: string;
  quickActions: { label: string; href: string; kind: 'leave' | 'expense' | 'payslip' | 'fix' }[];
  /** Managers: the Team segment, from "My team today". */
  team?: TeamToday;
  onNudge?: (row: { id: string; name: string }) => Promise<void>;
  onRetry?: () => void;
  onNavigate: (href: string) => void;
}

export interface MobileHomeProps {
  manager?: boolean;
  defaultSegment?: 'me' | 'team';
  todos?: TodoItem[];
  checkedIn?: boolean;
  state?: 'ready' | 'loading' | 'error' | 'offline';
  live?: LiveMobileHome;
}

const QUICK_ICON = { leave: CalendarDays, expense: Receipt, payslip: WalletCards, fix: Clock };

export function MobileHomeScreen({ manager, defaultSegment = 'me', todos = TODOS, checkedIn, state = 'ready', live }: MobileHomeProps) {
  const [seg, setSeg] = useState<'me' | 'team'>(defaultSegment);
  if (live) return <LiveMobileHomeBody live={live} state={state} seg={seg} setSeg={setSeg} />;
  return (
    <PhoneFrame tab="home" title={`Good morning, ${ME.name.split(' ')[0]}`} actions={<IconButton icon={Search} label="Search records and actions" />}>
      {state === 'offline' && <PageBanner tone="warning">You're offline. Check-in and requests are saved and sent when you reconnect.</PageBanner>}
      {manager && <Segment label="Show" value={seg} onChange={setSeg} options={[{ value: 'me', label: 'Me' }, { value: 'team', label: 'Team' }]} />}
      {state === 'loading' && (
        <div role="status" aria-busy="true" aria-label="Loading home" className="yx-m-actions">
          <Skeleton height={120} />
          <Skeleton height={64} />
          <Skeleton height={64} />
        </div>
      )}
      {state === 'error' && <ErrorState title="We couldn't load your home." description="Pull down to retry. Your check-in still works." onRetry={() => {}} reference="MOB-2C81" />}
      {(state === 'ready' || state === 'offline') && seg === 'me' && (
        <>
          <MCard title="Today · Tue 29 Sep" end={<Badge tone={checkedIn ? 'success' : 'neutral'}>{checkedIn ? 'Checked in 9:28 am' : 'Not checked in'}</Badge>}>
            <p className="yx-m-muted">General shift · 9:30 am – 6:30 pm · Chennai office</p>
            <Button variant="primary" fullWidth icon={MapPin}>
              {checkedIn ? 'Check out' : 'Check in'}
            </Button>
            <p className="yx-m-muted">Check-in sheet: TIM-12</p>
          </MCard>
          <MSection title={`To do (${todos.length})`}>
            {todos.length ? (
              <MList label="To do">
                {todos.map((t) => (
                  <MRow key={t.id} title={t.title} sub={t.sub} end={t.due && <Badge tone={t.due === 'Due today' ? 'warning' : 'neutral'}>{t.due}</Badge>} />
                ))}
              </MList>
            ) : (
              <EmptyState compact title="Nothing to do right now." description="Approvals, proofs and acknowledgements appear here when they are due." />
            )}
          </MSection>
          <MSection title="Announcement">
            <MCard title="Deepavali shutdown at Hosur plant" end={<Badge tone="warning">Acknowledge</Badge>}>
              <p className="yx-m-muted">Plant closed 7–9 Nov. Posted by Fatima Shaikh, 28 Sep.</p>
              <Button fullWidth>Read and acknowledge</Button>
            </MCard>
          </MSection>
          <MSection title="Celebrations">
            {/* Scrolls sideways, so it takes keyboard focus (axe scrollable-region-focusable). */}
            <div className="yx-m-strip" role="region" aria-label="Celebrations" tabIndex={0}>
              {[
                ['Meera Iyer', 'Birthday'],
                ['Imran Qureshi', '5 years'],
                ['Kavya Reddy', 'Birthday'],
                ['Rohit Bhat', 'Joined today'],
              ].map(([n, w]) => (
                <div key={n}>
                  <Avatar name={n} size={40} />
                  <span>{n.split(' ')[0]}</span>
                  <span className="yx-m-muted">{w}</span>
                </div>
              ))}
            </div>
            <div className="yx-m-grid2">
              <Button icon={Gift}>Give kudos</Button>
              <Button>Take pulse survey</Button>
            </div>
          </MSection>
          <MSection title="Quick actions">
            <div className="yx-m-grid2">
              <Button icon={CalendarDays}>Apply leave</Button>
              <Button icon={Receipt}>Add expense</Button>
              <Button icon={WalletCards}>Latest payslip</Button>
              <Button icon={Clock}>Fix attendance</Button>
            </div>
          </MSection>
        </>
      )}
      {(state === 'ready' || state === 'offline') && seg === 'team' && <TeamSegment />}
    </PhoneFrame>
  );
}

function LiveMobileHomeBody({ live, state, seg, setSeg }: { live: LiveMobileHome; state: NonNullable<MobileHomeProps['state']>; seg: 'me' | 'team'; setSeg: (s: 'me' | 'team') => void }) {
  // T2-G 84b (2911): the phone Home in the reader's language (the same words as the desk Home).
  const t = useYxT('home');
  const go = (href: string) => () => live.onNavigate(href);
  const ready = state === 'ready' || state === 'offline';
  return (
    <PhoneFrame tab="home" title={t(partOfDay(new Date()), { name: live.firstName })}>
      {state === 'offline' && <PageBanner tone="warning">{t('offline')}</PageBanner>}
      {live.team && <Segment label={t('show')} value={seg} onChange={setSeg} options={[{ value: 'me', label: t('me') }, { value: 'team', label: t('teamSeg') }]} />}
      {state === 'loading' && (
        <div role="status" aria-busy="true" aria-label={t('loadingHome')} className="yx-m-actions">
          <Skeleton height={120} />
          <Skeleton height={64} />
        </div>
      )}
      {state === 'error' && <ErrorState title={t('loadError')} description={t('loadErrorText')} onRetry={live.onRetry} />}
      {ready && seg === 'me' && (
        <>
          {live.clock}
          <MSection title={t('todo', { n: live.todos.length })}>
            {live.todos.length ? (
              <MList label={t('todoLabel')}>
                {(live.todosHref ? live.todos.slice(0, 5) : live.todos).map((x) => (
                  <MRow key={x.id} title={x.title} sub={x.sub} onClick={go(x.href)} end={x.due && <Badge tone={x.dueToday ? 'warning' : 'neutral'}>{x.due}</Badge>} />
                ))}
                {live.todosHref && live.todos.length > 5 && <MRow title={t('seeAll', { n: live.todos.length })} onClick={go(live.todosHref)} />}
              </MList>
            ) : (
              <EmptyState compact title={t('nothing')} description={t('nothingText')} />
            )}
          </MSection>
          {(live.celebrations?.length ?? 0) > 0 && (
            <MSection title={t('celebrations')}>
              <div className="yx-m-strip" role="region" aria-label={t('celebrations')} tabIndex={0}>
                {live.celebrations!.map((c) => (
                  <div key={c.id}>
                    <Avatar name={c.name} size={40} />
                    <span>{c.name.split(' ')[0]}</span>
                    <span className="yx-m-muted">{c.text}</span>
                  </div>
                ))}
              </div>
              {(live.kudosHref || live.surveyHref) && (
                <div className="yx-m-grid2">
                  {live.kudosHref && (
                    <Button icon={Gift} onClick={go(live.kudosHref)}>
                      {t('kudos')}
                    </Button>
                  )}
                  {live.surveyHref && <Button onClick={go(live.surveyHref)}>{t('survey')}</Button>}
                </div>
              )}
            </MSection>
          )}
          {live.quickActions.length > 0 && (
            <MSection title={t('quick')}>
              <div className="yx-m-grid2">
                {live.quickActions.map((a) => (
                  <Button key={a.href} icon={QUICK_ICON[a.kind]} onClick={go(a.href)}>
                    {a.label}
                  </Button>
                ))}
              </div>
            </MSection>
          )}
        </>
      )}
      {ready && seg === 'team' && live.team && <TeamSegment live={{ team: live.team, onNudge: live.onNudge, onNavigate: live.onNavigate }} />}
    </PhoneFrame>
  );
}

const TEAM_TONE = { leave: 'neutral', not_in: 'danger', late: 'warning', away: 'info' } as const;

/** The Team segment with "My team today": counts, the late and not-in people (with Nudge), then everyone counted. */
function TeamTodaySegment({ team, onNudge, onNavigate }: { team: TeamToday; onNudge?: (row: { id: string; name: string }) => Promise<void>; onNavigate: (href: string) => void }) {
  const exceptions = team.groups.filter((g) => g.key === 'late' || g.key === 'not_in').flatMap((g) => g.people.map((p) => ({ ...p, group: g })));
  const everyone = team.groups.flatMap((g) => g.people.map((p) => ({ ...p, group: g })));
  return (
    <>
      <MCard title={`Team today · ${team.total} ${team.total === 1 ? 'person' : 'people'}`}>
        <div className="yx-m-grid2">
          {team.groups.map((g) => (
            <p key={g.key} className="yx-m-muted">
              {g.label} · {g.people.length}
            </p>
          ))}
        </div>
      </MCard>
      <MSection title="Exceptions">
        {exceptions.length ? (
          <MList label="Team exceptions">
            {exceptions.map((p) => (
              <MRow key={p.id} lead={<Avatar name={p.name} size={32} />} title={p.name} sub={p.secondary ?? p.group.label} nav={false} end={p.nudge && onNudge ? <NudgeButton name={p.name} reminded={p.reminded} onNudge={() => onNudge(p)} /> : undefined} />
            ))}
          </MList>
        ) : (
          <EmptyState compact title="No late or missing check-ins today." />
        )}
      </MSection>
      {everyone.length > 0 && (
        <MSection title="Everyone">
          <MList label="Team">
            {everyone.map((p) => (
              <MRow key={`${p.group.key}-${p.id}`} lead={<Avatar name={p.name} size={32} />} title={p.name} nav={Boolean(team.memberHref)} onClick={team.memberHref ? () => onNavigate(team.memberHref!(p.id)) : undefined} end={<Badge tone={TEAM_TONE[p.group.key]}>{p.group.label}</Badge>} />
            ))}
          </MList>
        </MSection>
      )}
      <Button fullWidth icon={CalendarDays} onClick={() => onNavigate(team.href)}>
        Team today
      </Button>
    </>
  );
}

function TeamSegment({ live }: { live?: { team: TeamToday; onNudge?: (row: { id: string; name: string }) => Promise<void>; onNavigate: (href: string) => void } } = {}) {
  if (live) return <TeamTodaySegment {...live} />;
  return (
    <>
      <MCard title="Team today · 5 people">
        <div className="yx-m-grid2">
          <p className="yx-m-muted">2 in · 1 late</p>
          <p className="yx-m-muted">1 on leave · 1 missing</p>
        </div>
      </MCard>
      <MSection title="Exceptions">
        <MList label="Team exceptions">
          {TEAM_TODAY.filter((p) => p.tone === 'warning' || p.tone === 'danger').map((p) => (
            <MRow key={p.name} lead={<Avatar name={p.name} size={32} />} title={p.name} sub={p.status} nav={false} end={<Button size="sm">Nudge</Button>} />
          ))}
        </MList>
      </MSection>
      <MSection title="Everyone">
        <MList label="Team">
          {TEAM_TODAY.map((p) => (
            <MRow key={p.name} lead={<Avatar name={p.name} size={32} />} title={p.name} end={<Badge tone={p.tone}>{p.status}</Badge>} />
          ))}
        </MList>
      </MSection>
      <Button fullWidth icon={CalendarDays}>
        Team calendar
      </Button>
    </>
  );
}

/** 2995: one person as GET /time/team/:employeeId/summary sends it (the manager chain only; no pay or personal fields). */
export interface TeamMemberSummary {
  today: string;
  person: { id: string; name: string; role: string | null; team: string | null; location: string | null; manager: string | null; direct: boolean };
  todayState: { state: 'in' | 'late' | 'not_in' | 'leave' | 'off' | 'wfh' | 'on_duty' | string; firstIn: string | null; lateMinutes: number | null };
  month: { present: number; late: number; missing: number; absent: number; leave: number };
  balances: { name: string; available: number }[];
  requests: { id: string; kind: string; title: string; from: string; to: string; days: number | null }[];
}

export interface LiveMobileTeamMember {
  state: 'ready' | 'loading' | 'error' | 'not-found';
  onRetry: () => void;
  data: TeamMemberSummary | null;
  /** 3017: remind the person to check in (the existing check-in nudge); shown only while they are not in yet today. */
  onNudge?: () => Promise<unknown>;
}

const TODAY_WORD: Record<string, { label: string; tone: 'success' | 'warning' | 'info' | 'neutral' | 'danger' }> = {
  in: { label: 'In', tone: 'success' },
  late: { label: 'Late', tone: 'warning' },
  not_in: { label: 'Not in yet', tone: 'neutral' },
  leave: { label: 'On leave', tone: 'info' },
  off: { label: 'Off today', tone: 'neutral' },
  wfh: { label: 'Working from home', tone: 'info' },
  on_duty: { label: 'On duty', tone: 'info' },
};
const REQUEST_WORD: Record<string, string> = { regularise: 'Attendance fix', wfh: 'Work from home', on_duty: 'On duty', permission: 'Hourly permission' };
const isoDate = (iso: string) => new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function LiveTeamMember({ live }: { live: LiveMobileTeamMember }) {
  const d = live.data;
  const { toast } = useToast();
  const [nudge, setNudge] = useState<{ busy: boolean; sent: boolean; failed: string | null }>({ busy: false, sent: false, failed: null });
  const sendNudge = async () => {
    if (!live.onNudge || !d) return;
    setNudge({ busy: true, sent: false, failed: null });
    try {
      await live.onNudge();
      setNudge({ busy: false, sent: true, failed: null });
      toast({ tone: 'success', title: `${d.person.name} was reminded to check in` });
    } catch (e) {
      setNudge({ busy: false, sent: false, failed: e instanceof Error && e.message ? e.message : 'Try again in a moment.' });
    }
  };
  const p = d?.person;
  const w = d ? (TODAY_WORD[d.todayState.state] ?? { label: d.todayState.state, tone: 'neutral' as const }) : null;
  const first = p ? p.name.split(' ')[0] : '';
  return (
    <PhoneFrame tab="home" title={p?.name ?? 'Team member'} back={<BackButton />}>
      {live.state === 'loading' && <Skeleton height={160} />}
      {live.state === 'error' && <ErrorState title="We couldn't load this person." description="Try again in a moment." onRetry={live.onRetry} />}
      {live.state === 'not-found' && <EmptyState compact title="This person is not in your team." description="You see the people who report to you, directly or through your managers." />}
      {live.state === 'ready' && d && p && w && (
        <>
          <PersonLabel name={p.name} secondary={[p.role, p.team, p.location].filter(Boolean).join(' · ')} size={40} />
          {!p.direct && p.manager && <p className="yx-m-muted">Reports to {p.manager}</p>}
          <MCard title="Today" end={<Badge tone={w.tone}>{d.todayState.lateMinutes ? `Late ${d.todayState.lateMinutes} min` : w.label}</Badge>}>
            <p className="yx-m-muted">{d.todayState.firstIn ? `Checked in ${new Date(d.todayState.firstIn).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })}` : 'No check-in yet today'}</p>
          </MCard>
          <MList label={`${first}'s details`}>
            <MRow icon={CalendarDays} nav={false} title="Leave balance" sub={d.balances.length ? d.balances.map((b) => `${b.name} ${b.available}`).join(' · ') : 'No balances'} />
            <MRow icon={Clock} nav={false} title="Attendance this month" sub={`${d.month.present} present · ${d.month.late} late · ${plural(d.month.missing, 'missing punch', 'missing punches')}${d.month.leave ? ` · ${d.month.leave} on leave` : ''}`} />
          </MList>
          <MSection title={`Open requests (${d.requests.length})`}>
            {d.requests.length ? (
              <MList label="Open requests">
                {d.requests.map((r) => (
                  <MRow key={r.id} nav={false} title={r.kind === 'leave' ? r.title : (REQUEST_WORD[r.kind] ?? r.title)} sub={r.from === r.to ? formatDate(isoDate(r.from)) : `${formatDate(isoDate(r.from))} to ${formatDate(isoDate(r.to))}`} end={<Badge tone="info">Waiting</Badge>} />
                ))}
              </MList>
            ) : (
              <p className="yx-m-muted">Nothing waiting.</p>
            )}
          </MSection>
          <p className="yx-m-muted">Salary and personal details are not shown to managers (P02 Q3).</p>
          {nudge.failed && (
            <InlineAlert tone="warning" title={`${first} was not reminded`}>
              {nudge.failed}
            </InlineAlert>
          )}
          {live.onNudge && d.todayState.state === 'not_in' && (
            <MPin>
              <Button fullWidth loading={nudge.busy} onClick={nudge.sent ? undefined : () => void sendNudge()} aria-disabled={nudge.sent || undefined}>
                {nudge.sent ? 'Reminded' : 'Send a nudge'}
              </Button>
            </MPin>
          )}
        </>
      )}
    </PhoneFrame>
  );
}

/** Home › Team › member profile (M04 Q5): only what the manager's grant reaches. */
export function MobileTeamMemberScreen({ live }: { live?: LiveMobileTeamMember } = {}) {
  if (live) return <LiveTeamMember live={live} />;
  return (
    <PhoneFrame tab="home" title="Sana Nizami" back={<BackButton />}>
      <PersonLabel name="Sana Nizami" secondary="Quality Inspector · Quality · Chennai office" size={40} />
      <MCard title="Today" end={<Badge tone="warning">Late 35 min</Badge>}>
        <p className="yx-m-muted">Checked in 10:05 am · General shift 9:30 am</p>
      </MCard>
      <MList label="Sana's details">
        <MRow icon={CalendarDays} title="Leave balance" sub="Casual 4 · Earned 11.5 · Sick 6" />
        <MRow icon={Clock} title="Attendance this month" sub="18 present · 2 late · 1 missing punch" />
        <MRow icon={FileText} title="Goals" sub="3 goals · 62% average progress" />
      </MList>
      <p className="yx-m-muted">Salary and personal details are not shown to managers (P02 Q3).</p>
      <MPin>
        <Button fullWidth>Send a nudge</Button>
      </MPin>
    </PhoneFrame>
  );
}

/** 2996: the kinds of to-do the full list filters by (one choice at a time: the Segment, never chips). */
const TODO_KIND: Record<TodoItem['kind'], string> = { approval: 'Approvals', policy: 'Policies', proof: 'Proofs', review: 'Reviews', task: 'My tasks' };

/** 2996: Home's to-do list as the full list, with the desk Home's own items (each opens the page that handles it). */
export interface LiveMobileTodos {
  todos: { id: string; title: string; sub?: string; due?: string; dueToday?: boolean; href: string; kind: TodoItem['kind'] }[];
  state?: 'ready' | 'loading';
  onNavigate: (href: string) => void;
}

/** Home › To-dos, the full list, filtered by kind with the single-choice Segment (founder answer 2996). */
export function MobileTodosScreen({ todos = TODOS, live }: { todos?: TodoItem[]; live?: LiveMobileTodos }) {
  const [kind, setKind] = useState<'all' | TodoItem['kind']>('all');
  const rows: { id: string; title: string; sub?: string; due?: string; dueToday?: boolean; href?: string; kind: TodoItem['kind'] }[] = live ? live.todos : todos;
  // Only the kinds there are: a choice that would show nothing is never offered.
  const kinds = (Object.keys(TODO_KIND) as TodoItem['kind'][]).filter((k) => rows.some((t) => t.kind === k));
  const current = kind !== 'all' && !kinds.includes(kind) ? 'all' : kind;
  const shown = rows.filter((t) => current === 'all' || t.kind === current);
  return (
    <PhoneFrame tab="home" title="To do" back={<BackButton />}>
      {live?.state === 'loading' ? (
        <Skeleton height={160} />
      ) : rows.length === 0 ? (
        <EmptyState compact title="Nothing to do right now." description="Approvals, proofs and acknowledgements appear here when they are due." />
      ) : (
        <>
          {kinds.length > 1 && <Segment label="Show" value={current} onChange={setKind} options={[{ value: 'all', label: 'All' }, ...kinds.map((k) => ({ value: k, label: TODO_KIND[k] }))]} />}
          <MList label="To do">
            {shown.map((t) => (
              <MRow key={t.id} title={t.title} sub={t.sub} onClick={live && t.href ? () => live.onNavigate(t.href!) : undefined} end={t.due && (live ? <Badge tone={t.dueToday ? 'warning' : 'neutral'}>{t.due}</Badge> : t.due)} />
            ))}
          </MList>
        </>
      )}
    </PhoneFrame>
  );
}

/** T2-H: one announcement on a phone with the feed's own acknowledge call. */
export interface LiveMobileAnnouncement {
  /** null while it loads; undefined when it is not one of mine. */
  post: { id: string; title: string; body: string; author: string; at: string; ack: { due: string | null; done: boolean } | null } | null | undefined;
  onAck: (id: string) => Promise<unknown>;
}

function LiveAnnouncement({ live }: { live: LiveMobileAnnouncement }) {
  const p = live.post;
  const [read, setRead] = useState(false);
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  if (p === null)
    return (
      <PhoneFrame tab="home" title="Announcement" back={<BackButton />}>
        <Skeleton height={160} />
      </PhoneFrame>
    );
  if (!p)
    return (
      <PhoneFrame tab="home" title="Announcement" back={<BackButton />}>
        <EmptyState compact title="This announcement is not for you, or it was taken down." />
      </PhoneFrame>
    );
  const acked = done || Boolean(p.ack?.done);
  const ack = async () => {
    setTried(true);
    if (!read) return;
    setBusy(true);
    setFailed(null);
    try {
      await live.onAck(p.id);
      setDone(true);
    } catch (e) {
      setFailed(e instanceof Error ? e.message : 'Not acknowledged. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <PhoneFrame tab="home" title="Announcement" back={<BackButton />}>
      <h2 className="yx-m-card__title">{p.title}</h2>
      <p className="yx-m-muted">
        {p.author} · {formatDate(new Date(p.at))}
      </p>
      <MessageBody html={p.body} />
      {p.ack &&
        (acked ? (
          <InlineAlert tone="success" title="Acknowledged" />
        ) : (
          <MPin>
            <FormField label="Read and understood" hideLabel error={tried && !read ? 'Tick that you have read and understood it.' : undefined}>
              <Checkbox checked={read} onChange={setRead} label="I have read and understood this announcement" />
            </FormField>
            {failed && <InlineAlert tone="danger" title="Not acknowledged">{failed}</InlineAlert>}
            <Button variant="primary" fullWidth loading={busy} onClick={() => void ack()}>
              Acknowledge
            </Button>
            {p.ack.due && <p className="yx-m-muted">{`Acknowledge by ${formatDate(new Date(`${p.ack.due.slice(0, 10)}T00:00:00`))}`}</p>}
          </MPin>
        ))}
    </PhoneFrame>
  );
}

/** Home › Announcement with acknowledgement (P04 Q8). */
export function MobileAnnouncementScreen({ acknowledged, live }: { acknowledged?: boolean; live?: LiveMobileAnnouncement }) {
  if (live) return <LiveAnnouncement live={live} />;
  return <SampleAnnouncement acknowledged={acknowledged} />;
}

function SampleAnnouncement({ acknowledged }: { acknowledged?: boolean }) {
  const [read, setRead] = useState(Boolean(acknowledged));
  const [done, setDone] = useState(Boolean(acknowledged));
  return (
    <PhoneFrame tab="home" title="Announcement" back={<BackButton />}>
      <Badge tone="info">Hosur plant · Operations</Badge>
      <h2 className="yx-m-card__title">Deepavali shutdown at Hosur plant</h2>
      <p className="yx-m-muted">Fatima Shaikh · Internal Communications · 28 Sep 2026</p>
      <p>The plant is closed from 7 Nov to 9 Nov 2026 for Deepavali and annual maintenance. Shifts resume with Plant A at 6:00 am on 10 Nov. Maintenance staff on the standby roster get a separate notice.</p>
      {done ? (
        <InlineAlert tone="success" title="Acknowledged on 29 Sep 2026, 9:40 am" />
      ) : (
        <MPin>
          <Checkbox checked={read} onChange={setRead} label="I have read and understood this announcement" />
          <Button variant="primary" fullWidth disabled={!read} onClick={() => setDone(true)}>
            Acknowledge
          </Button>
          <p className="yx-m-muted">Reminder in 2 days if not acknowledged.</p>
        </MPin>
      )}
    </PhoneFrame>
  );
}

/** Home › Give kudos (quick, from the celebrations strip). With live (T2-H): the Give kudos page's options and send. */
export function MobileKudosScreen({ sent, live }: { sent?: boolean; live?: LiveGiveKudos }) {
  if (live) return <GiveKudosScreen live={live} phone />;
  return (
    <PhoneFrame tab="home" title="Give kudos" back={<BackButton />}>
      {sent ? (
        <InlineAlert tone="success" title="Kudos sent to Meera Iyer">
          It shows on the recognition wall. 20 points added from your monthly budget (80 left).
        </InlineAlert>
      ) : (
        <>
          <FormField label="To" required>
            <TextField defaultValue="Meera Iyer" />
          </FormField>
          <FormField label="Value">
            <RadioGroup aria-label="Company value" defaultValue="Ownership" options={['Customer first', 'Ownership', 'Do it right'].map((v) => ({ value: v, label: v }))} />
          </FormField>
          <FormField label="Message" required helper="Visible to the whole company.">
            <TextArea defaultValue="Thanks for closing the Q2 audit a week early." rows={3} />
          </FormField>
          <p className="yx-m-muted">Points: 20 of your 100 this month</p>
          <MPin>
            <Button variant="primary" fullWidth>
              Send kudos
            </Button>
          </MPin>
        </>
      )}
    </PhoneFrame>
  );
}

/* ============================== Time tab landing ============================== */

/** T2-H: the Time tab with live data; each row is a live page the person may open (the others are left out). */
export interface LiveMobileTime {
  /** "Today": the live Attendance today card; left out without an attendance record. */
  clock?: ReactNode;
  attendance: { id: 'attendance' | 'requests' | 'shifts' | 'timesheet' | 'field' | 'open-shifts' | 'standby'; title: string; sub?: string; fix?: number; href: string }[];
  /** Leave balances (the first four types that keep one). */
  balances: { name: string; value: number }[];
  applyLeaveHref?: string;
  leave: { id: 'leave' | 'holidays'; title: string; sub?: string; href: string }[];
  state?: 'ready' | 'loading' | 'error';
  onRetry?: () => void;
  onNavigate: (href: string) => void;
}

const TIME_ICON = { attendance: CalendarDays, requests: Repeat, shifts: Clock, timesheet: Timer, field: MapPin, 'open-shifts': Users, standby: Moon, leave: Sun, holidays: Gift };

/** Time tab: every flow lives in a TIM screen; this landing only routes to them. */
export function MobileTimeTabScreen({ longLeave, live }: { longLeave?: boolean; live?: LiveMobileTime }) {
  if (live) {
    const go = (href: string) => () => live.onNavigate(href);
    return (
      <PhoneFrame tab="time" title="Time">
        {live.state === 'loading' && <Skeleton height={120} />}
        {live.state === 'error' && <ErrorState title="We couldn't load your time." description="Try again in a moment." onRetry={live.onRetry} />}
        {live.clock}
        {live.attendance.length > 0 && (
          <MSection title="Attendance">
            <MList label="Attendance">
              {live.attendance.map((r) => (
                <MRow key={r.id} icon={TIME_ICON[r.id]} title={r.title} sub={r.sub} onClick={go(r.href)} end={r.fix ? <Badge tone="danger">{`Fix ${r.fix}`}</Badge> : undefined} />
              ))}
            </MList>
          </MSection>
        )}
        {(live.balances.length > 0 || live.applyLeaveHref || live.leave.length > 0) && (
          <MSection title="Leave">
            {(live.balances.length > 0 || live.applyLeaveHref) && (
              <MCard>
                {live.balances.length > 0 && (
                  <div className="yx-m-grid2">
                    {live.balances.map((b) => (
                      <div key={b.name}>
                        <span className="yx-m-big">{b.value}</span>
                        <p className="yx-m-muted">{b.name}</p>
                      </div>
                    ))}
                  </div>
                )}
                {live.applyLeaveHref && (
                  <Button variant="secondary" fullWidth icon={CalendarDays} onClick={go(live.applyLeaveHref)}>
                    Apply leave
                  </Button>
                )}
              </MCard>
            )}
            {live.leave.length > 0 && (
              <MList label="Leave">
                {live.leave.map((r) => (
                  <MRow key={r.id} icon={TIME_ICON[r.id]} title={r.title} sub={r.sub} onClick={go(r.href)} />
                ))}
              </MList>
            )}
          </MSection>
        )}
      </PhoneFrame>
    );
  }
  return (
    <PhoneFrame tab="time" title="Time">
      {longLeave && (
        <InlineAlert tone="info" title="On maternity leave until 4 Jan 2027">
          Paid leave · 26 weeks. Status and pay effect: TIM-25.
        </InlineAlert>
      )}
      <MCard title="Today" end={<Badge tone="success">Checked in 9:28 am</Badge>}>
        <Button variant="primary" fullWidth icon={MapPin}>
          Check out
        </Button>
      </MCard>
      <MSection title="Attendance">
        <MList label="Attendance">
          <MRow icon={CalendarDays} title="My attendance" sub="2 late · 1 missing punch this month" end={<Badge tone="danger">Fix 1</Badge>} />
          <MRow icon={Repeat} title="Regularise, WFH, on-duty, OT" />
          <MRow icon={Clock} title="My shifts and swaps" sub="Next: General, Wed 30 Sep" />
          <MRow icon={Timer} title="Timesheets" sub="Week of 28 Sep · 16 of 40 hours" />
          <MRow icon={MapPin} title="Field visits" sub="Beat plan: 4 visits today" />
          <MRow icon={Users} title="Open shifts" sub="3 shifts you can claim" />
        </MList>
      </MSection>
      <MSection title="Leave">
        <MCard>
          <div className="yx-m-grid2">
            <div>
              <span className="yx-m-big">11.5</span>
              <p className="yx-m-muted">Earned leave</p>
            </div>
            <div>
              <span className="yx-m-big">4</span>
              <p className="yx-m-muted">Casual leave</p>
            </div>
            <div>
              <span className="yx-m-big">6</span>
              <p className="yx-m-muted">Sick leave</p>
            </div>
            <div>
              <span className="yx-m-big">2</span>
              <p className="yx-m-muted">Unpaid leave taken</p>
            </div>
          </div>
          <Button variant="secondary" fullWidth icon={CalendarDays}>
            Apply leave
          </Button>
        </MCard>
        <MList label="Leave">
          <MRow icon={Sun} title="Comp-off claim" sub="1 day available to claim" />
          <MRow icon={Gift} title="Optional holidays" sub="Choose 2 of 6 · 1 chosen" />
        </MList>
      </MSection>
      <p className="yx-m-muted">Built as TIM-03, 07, 08, 12, 15, 17, 18, 21, 22, 23, 25, 33, 35.</p>
    </PhoneFrame>
  );
}

/* ============================== Pay tab landing + expenses ============================== */

/** T2-H: the Pay tab with the person's own payslips; each row is a live page the person may open. */
export interface LiveMobilePay {
  /** The latest published payslip; null when none is published yet. */
  latest: { month: string; net: number; status: string; href: string } | null;
  rows: { id: 'payslips' | 'tax' | 'loans' | 'expenses' | 'ewa'; title: string; sub?: string; href: string }[];
  state?: 'ready' | 'loading' | 'error';
  onRetry?: () => void;
  onNavigate: (href: string) => void;
}

const PAY_ICON = { payslips: FileText, tax: Landmark, loans: HandCoins, expenses: Receipt, ewa: WalletCards };

export function MobilePayTabScreen({ ewa = true, live }: { ewa?: boolean; live?: LiveMobilePay }) {
  if (live) {
    const go = (href: string) => () => live.onNavigate(href);
    return (
      <PhoneFrame tab="pay" title="Pay">
        {live.state === 'loading' && <Skeleton height={120} />}
        {live.state === 'error' && <ErrorState title="We couldn't load your pay." description="Try again in a moment." onRetry={live.onRetry} />}
        {live.state !== 'loading' && live.state !== 'error' &&
          (live.latest ? (
            <MCard title={`${live.latest.month} payslip`} end={<Badge tone="success">{live.latest.status}</Badge>}>
              <span className="yx-m-big">{formatINR(live.latest.net)}</span>
              <p className="yx-m-muted">Net pay</p>
              <Button fullWidth onClick={go(live.latest.href)}>
                View payslip
              </Button>
            </MCard>
          ) : (
            <EmptyState compact title="No payslip yet." description="Your payslip shows here once payroll publishes it." />
          ))}
        {live.rows.length > 0 && (
          <MList label="Pay">
            {live.rows.map((r) => (
              <MRow key={r.id} icon={PAY_ICON[r.id]} title={r.title} sub={r.sub} onClick={go(r.href)} />
            ))}
          </MList>
        )}
      </PhoneFrame>
    );
  }
  return (
    <PhoneFrame tab="pay" title="Pay">
      <MCard title="September 2026 payslip" end={<Badge tone="success">Published</Badge>}>
        <span className="yx-m-big">{formatINR(84250)}</span>
        <p className="yx-m-muted">Net pay · credited 30 Sep to Cauvery Co-operative Bank ••4521</p>
        <Button fullWidth>View payslip</Button>
      </MCard>
      <MList label="Pay">
        <MRow icon={FileText} title="Payslips and YTD" sub="Raise a query from any payslip" />
        <MRow icon={Landmark} title="Tax" sub="New regime · 3 proofs pending · Form 16" />
        <MRow icon={HandCoins} title="Loans and salary advances" sub="1 active · ₹6,500 EMI" />
        <MRow icon={Receipt} title="Expenses, trips and advances" sub="2 claims in review" />
        {ewa && <MRow icon={WalletCards} title="Earned wage access" sub={`Up to ${formatINR(ewaAvailable(EWA_STARTER, EWA_INPUT).available)} available now`} />}
      </MList>
      <p className="yx-m-muted">Built as PAY-18, 21, 22, 26 and EXP-02, 04, 05.</p>
    </PhoneFrame>
  );
}

export interface ClaimRow {
  id: string;
  title: string;
  amount: number;
  date: Date;
  status: 'Draft' | 'In review' | 'Approved' | 'Paid' | 'Sent back' | 'Not approved' | 'Withdrawn';
}

export const CLAIMS: ClaimRow[] = [
  { id: 'c1', title: 'Client visit · Hosur plant', amount: 2340, date: d(24), status: 'In review' },
  { id: 'c2', title: 'Team lunch · audit close', amount: 4800, date: d(19), status: 'Sent back' },
  { id: 'c3', title: 'Cab to airport', amount: 1150, date: d(8), status: 'Paid' },
  { id: 'c4', title: 'Mobile bill · August', amount: 799, date: d(3), status: 'Approved' },
];
const CLAIM_TONE = { Draft: 'neutral', 'In review': 'info', Approved: 'success', Paid: 'success', 'Sent back': 'warning', 'Not approved': 'danger', Withdrawn: 'neutral' } as const;

/** T2-H (item 97): Pay › Expenses on a phone with the Expenses page's own calls. The camera is the only way to add a receipt; nothing is read from the photo (98 waits on 2749), so the amount and date are typed. */
export interface LiveMobileExpenses {
  state: 'ready' | 'loading' | 'error';
  onRetry: () => void;
  claims: { id: string; title: string; amount: number; date: Date | null; status: ClaimRow['status'] }[];
  onOpen: (id: string) => void;
  /** Saves the expense with its photo to "Saved expenses" (POST /expenses/me/items), to put on a claim later. */
  onSnap: (x: { receipt: File; amount: string; spentOn: string; merchant: string }) => Promise<unknown>;
  rows: { id: 'trips' | 'advances'; title: string; href: string }[];
  onNavigate: (href: string) => void;
}

function LiveExpenses({ live }: { live: LiveMobileExpenses }) {
  const { toast } = useToast();
  const [snap, setSnap] = useState(false);
  const [amount, setAmount] = useState('');
  const [spent, setSpent] = useState<Date | null>(null);
  const [merchant, setMerchant] = useState('');
  const [round, setRound] = useState(0);
  const amountOk = /^\d+(\.\d{1,2})?$/.test(amount.trim()) && Number(amount) > 0;
  return (
    <PhoneFrame tab="pay" title="Expenses" back={<BackButton />}>
      <MPin>
        <Button variant="primary" fullWidth icon={Camera} onClick={() => setSnap(true)}>
          Snap a receipt
        </Button>
      </MPin>
      {live.state === 'loading' ? (
        <Skeleton height={120} />
      ) : live.state === 'error' ? (
        <ErrorState title="We couldn't load your claims." description="Try again in a moment." onRetry={live.onRetry} />
      ) : live.claims.length ? (
        <MList label="My claims">
          {live.claims.map((c) => (
            <MRow key={c.id} title={c.title} sub={`${c.date ? `${formatDate(c.date)} · ` : ''}${formatINR(c.amount)}`} end={<Badge tone={CLAIM_TONE[c.status]}>{c.status}</Badge>} onClick={() => live.onOpen(c.id)} />
          ))}
        </MList>
      ) : (
        <EmptyState compact title="No expense claims yet." description="Snap a receipt to save the expense, then put it on a claim." />
      )}
      {live.rows.length > 0 && (
        <MList label="More">
          {live.rows.map((r) => (
            <MRow key={r.id} icon={r.id === 'trips' ? Globe2 : HandCoins} title={r.title} onClick={() => live.onNavigate(r.href)} />
          ))}
        </MList>
      )}
      <BottomSheet open={snap} onOpenChange={setSnap} title="Snap a receipt" footer={<Button onClick={() => setSnap(false)}>Close</Button>}>
        <div className="yx-m-actions">
          <FormField label="Amount (₹)" required error={amount && !amountOk ? 'Enter the amount in rupees, for example 450 or 450.50.' : undefined}>
            <TextField value={amount} onChange={setAmount} inputMode="decimal" />
          </FormField>
          <FormField label="Date spent" required>
            <DatePicker value={spent} onChange={setSpent} max={new Date()} />
          </FormField>
          <FormField label="Shop or merchant" optional>
            <TextField value={merchant} onChange={setMerchant} maxLength={120} />
          </FormField>
          <FormField label="Photo of the receipt" required helper="Opens the camera. The amount and date are what you typed above.">
            <FileUpload
              key={round}
              accept={['.jpg', '.jpeg', '.png', '.heic']}
              multiple={false}
              capture="environment"
              upload={async (file) => {
                if (!amountOk) throw new Error('Enter the amount first.');
                if (!spent) throw new Error('Choose the date spent first.');
                await live.onSnap({ receipt: file, amount: amount.trim(), spentOn: `${spent.getFullYear()}-${String(spent.getMonth() + 1).padStart(2, '0')}-${String(spent.getDate()).padStart(2, '0')}`, merchant: merchant.trim() });
                toast({ tone: 'success', title: 'Expense saved', description: 'Put it on a claim from Expenses when you are ready.' });
                setAmount('');
                setSpent(null);
                setMerchant('');
                setRound((n) => n + 1);
                setSnap(false);
              }}
            />
          </FormField>
        </div>
      </BottomSheet>
    </PhoneFrame>
  );
}

/** Pay › Expenses (camera-first claims). The claim composer itself is EXP-02. */
export function MobileExpensesScreen({ claims = CLAIMS, live }: { claims?: ClaimRow[]; live?: LiveMobileExpenses }) {
  if (live) return <LiveExpenses live={live} />;
  return (
    <PhoneFrame tab="pay" title="Expenses" back={<BackButton />}>
      <MPin>
        <Button variant="primary" fullWidth icon={Camera}>
          Snap a receipt
        </Button>
      </MPin>
      {claims.length ? (
        <MList label="My claims">
          {claims.map((c) => (
            <MRow key={c.id} title={c.title} sub={`${formatDate(c.date)} · ${formatINR(c.amount)}`} end={<Badge tone={CLAIM_TONE[c.status]}>{c.status}</Badge>} />
          ))}
        </MList>
      ) : (
        <EmptyState compact title="No expense claims yet." description="Take a photo of a receipt and we fill in the amount, date and GST for you." />
      )}
      <MList label="More">
        <MRow icon={Globe2} title="Trips" sub="1 upcoming · Pune, 12–14 Oct" />
        <MRow icon={HandCoins} title="Advances" sub={`${formatINR(5000)} to settle by 20 Oct`} />
      </MList>
    </PhoneFrame>
  );
}

