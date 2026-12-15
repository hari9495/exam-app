import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';
import { ToastProvider } from '../../components/notify';

// Answer 3328: the probation review boxes are the rich text editor (jsdom cannot type into it); set its content directly.
const setRich = async (el: HTMLElement, html: string) => {
  await waitFor(() => expect((el as unknown as { editor?: unknown }).editor).toBeTruthy());
  await act(() => {
    (el as unknown as { editor: { commands: { setContent: (h: string, o: { emitUpdate: boolean }) => void } } }).editor.commands.setContent(html, { emitUpdate: true });
  });
};
import { liveGiveKudos } from '../growth/engage-live-samples';
import type { LiveEnrolment } from '../growth/learn-live';
import type { ProbRow } from '../people/onboarding';
import type { VisitView } from '../ops/visitors-data';
import { MobileKudosScreen } from './mobile-home';
import { MobileLearningScreen, MobilePresenceConsentScreen, MobileProbationReviewScreen, MobileVisitorsScreen, type LiveMobileLearning } from './mobile-me';

// T2-H part 4: presence consent, my visitors, kudos, probation review and learning on a phone, with the desk pages'
// own data and calls (positive and negative).
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const show = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);
const day = (iso: string) => new Date(`${iso}T00:00:00`);

describe('presence consent', () => {
  const mine = (consent: { givenAt: string } | null, enabled = true) => ({ enabled, notice: 'Presence notice v1', consent });

  it('given: withdraw asks first; Keep it changes nothing; Withdraw consent calls the API once', async () => {
    const onConsent = vi.fn(async () => ({}));
    show(<MobilePresenceConsentScreen live={{ state: 'ready', mine: mine({ givenAt: '2026-07-02T04:00:00Z' }), onConsent }} />);
    expect(screen.getByText('Consent given 2 Jul 2026')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Withdraw consent' }));
    await ue.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Keep it' }));
    expect(onConsent).not.toHaveBeenCalled();
    await ue.click(screen.getByRole('button', { name: 'Withdraw consent' }));
    await ue.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Withdraw consent' }));
    await waitFor(() => expect(onConsent).toHaveBeenCalledWith('withdraw'));
    expect(onConsent).toHaveBeenCalledTimes(1);
  });

  it('not given: Give consent shows the notice first; off for the company says so; a failed load retries', async () => {
    const onConsent = vi.fn(async () => ({}));
    const r = show(<MobilePresenceConsentScreen live={{ state: 'ready', mine: mine(null), onConsent }} />);
    await ue.click(screen.getByRole('button', { name: 'Give consent' }));
    const d = screen.getByRole('dialog');
    expect(within(d).getByText(/Presence notice v1/)).toBeInTheDocument();
    await ue.click(within(d).getByRole('button', { name: 'Give consent' }));
    await waitFor(() => expect(onConsent).toHaveBeenCalledWith('give'));
    r.unmount();
    const r2 = show(<MobilePresenceConsentScreen live={{ state: 'ready', mine: mine(null, false), onConsent }} />);
    expect(screen.getByText('Presence attendance is not used at your company.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Give consent' })).not.toBeInTheDocument();
    r2.unmount();
    const onRetry = vi.fn();
    show(<MobilePresenceConsentScreen live={{ state: 'error', onRetry, mine: null, onConsent }} />);
    await ue.click(screen.getByRole('button', { name: /Try again|Retry/ }));
    expect(onRetry).toHaveBeenCalled();
  });
});

describe('my visitors', () => {
  const TODAY = new Date(2026, 10, 12);
  const v: VisitView = { id: 'v1', name: 'Rahul Menon', mobile: '+919840122871', email: 'rahul@x.test', company: 'Nilgiri Pharma Ltd', purpose: 'meeting', host: 'Divya', location: 'Chennai office', locationId: 'maa', startsAt: '2026-11-12T08:30:00.000Z', endsAt: '2026-11-12T09:30:00.000Z', status: 'expected', statusText: 'Expected', passCode: 'V-7KQ2-MX4P', badge: null, vehicle: null, noticeAcceptedAt: null, checkedInAt: null, checkedOutAt: null };
  const pre = (over = {}) => ({ state: 'ready' as const, onRetry: vi.fn(), visits: [v], locations: [{ value: 'maa', label: 'Chennai office' }], today: TODAY, canChange: true, onInvite: vi.fn(async () => ({ ...v, emailed: true })), onCancel: vi.fn(async () => undefined), ...over });

  it('the list with Cancel visit; Invite opens the phone form; Send too early names what is missing and sends nothing', async () => {
    const live = pre();
    show(<MobileVisitorsScreen live={live} />);
    expect(screen.getByRole('heading', { name: 'My visitors' })).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Cancel visit' }));
    await waitFor(() => expect(live.onCancel).toHaveBeenCalledWith('v1'));
    await ue.click(screen.getByRole('button', { name: 'Invite a visitor' }));
    expect(screen.getByRole('heading', { name: 'Invite a visitor' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Send invite' }));
    expect(await screen.findByText("Enter the visitor's name.")).toBeInTheDocument();
    expect(live.onInvite).not.toHaveBeenCalled();
  });

  it('acting for someone else: no invite or cancel; a failed load retries', async () => {
    const r = show(<MobileVisitorsScreen live={pre({ canChange: false })} />);
    expect(screen.queryByRole('button', { name: 'Invite a visitor' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel visit' })).not.toBeInTheDocument();
    r.unmount();
    const live = pre({ state: 'error' as const });
    show(<MobileVisitorsScreen live={live} />);
    await ue.click(screen.getByRole('button', { name: /Try again|Retry/ }));
    expect(live.onRetry).toHaveBeenCalled();
  });
});

describe('give kudos', () => {
  it('the phone form: Send with nothing chosen says what is missing; filled in, it sends and closes', async () => {
    const onSend = vi.fn().mockResolvedValue({ held: false });
    const onClose = vi.fn();
    const r1 = show(<MobileKudosScreen live={liveGiveKudos({ onSend, onClose })} />);
    expect(screen.getByRole('heading', { name: 'Give kudos' })).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Send kudos' }));
    expect(await screen.findByText('Choose at least one person to thank.')).toBeInTheDocument();
    expect(onSend).not.toHaveBeenCalled();
    r1.unmount();
    show(<MobileKudosScreen live={liveGiveKudos({ onSend, onClose, defaults: { to: ['p1'] } })} />);
    await ue.click(screen.getByRole('radio', { name: 'Own it' }));
    await ue.type(screen.getByRole('textbox', { name: /Message/ }), 'Closed the audit on time.');
    await ue.click(screen.getByRole('button', { name: 'Send kudos' }));
    expect(onSend).toHaveBeenCalledWith({ to: ['p1'], value: 'Own it', message: 'Closed the audit on time.' });
    expect(onClose).toHaveBeenCalled();
  });

  it('a refusal shows and stays on the page', async () => {
    const onClose = vi.fn();
    show(<MobileKudosScreen live={liveGiveKudos({ onClose, defaults: { to: ['p1'] }, onSend: vi.fn().mockRejectedValue(new Error('Pick one of the company values.')) })} />);
    await ue.click(screen.getByRole('radio', { name: 'Own it' }));
    await ue.type(screen.getByRole('textbox', { name: /Message/ }), 'Thanks');
    await ue.click(screen.getByRole('button', { name: 'Send kudos' }));
    expect(await screen.findByText('Pick one of the company values.')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('probation review', () => {
  const r: ProbRow = { id: 'e', name: 'Arun', role: 'Machine Operator', manager: 'Divya Raghunathan', start: day('2026-08-10'), end: day('2026-10-25'), extended: 0, reviewDone: false, live: { stage: 'review due', reviewDueOn: day('2026-10-10'), canReview: true, maxMonthsLeft: 6 } };
  const probation = (onReview = vi.fn(async () => undefined)) => ({ rows: [r], today: day('2026-10-20'), persona: 'mgr' as const, live: { state: 'ready' as const, onRetry: vi.fn(), canDecide: false, onReview, onOpenApproval: vi.fn() } });

  it('the cards, then the review page: no comments sends nothing; extending sends the months and the comments', async () => {
    const onReview = vi.fn(async () => undefined);
    show(<MobileProbationReviewScreen live={probation(onReview)} />);
    expect(screen.getByRole('heading', { name: 'Probation reviews' })).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Review' }));
    expect(screen.getByRole('heading', { name: 'Probation review' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Confirm Arun' }));
    expect(onReview).not.toHaveBeenCalled();
    await ue.click(screen.getByRole('radio', { name: /Extend/ }));
    await ue.type(screen.getByRole('textbox', { name: /Extend by/ }), '3');
    await setRich(screen.getByRole('textbox', { name: /Comments/ }), 'More time on the line');
    await ue.click(screen.getByRole('button', { name: 'Extend probation' }));
    expect(onReview).toHaveBeenCalledWith('e', 'extend', 3, expect.objectContaining({ comments: '<p>More time on the line</p>' }));
  });

  it('Back returns to the cards; a review not yet open offers no review; a failed load retries', async () => {
    const r1 = show(<MobileProbationReviewScreen live={probation()} />);
    await ue.click(screen.getByRole('button', { name: 'Review' }));
    await ue.click(screen.getByRole('button', { name: 'Back to probation reviews' }));
    expect(screen.getByRole('heading', { name: 'Probation reviews' })).toBeInTheDocument();
    r1.unmount();
    const p = probation();
    const r2 = show(<MobileProbationReviewScreen live={{ ...p, rows: [{ ...r, live: { ...r.live!, stage: 'running', canReview: false } }] }} />);
    expect(screen.queryByRole('button', { name: 'Review' })).not.toBeInTheDocument();
    r2.unmount();
    const err = probation();
    show(<MobileProbationReviewScreen live={{ ...err, live: { ...err.live, state: 'error' as const } }} />);
    await ue.click(screen.getByRole('button', { name: /Try again|Retry/ }));
    expect(err.live.onRetry).toHaveBeenCalled();
  });
});

describe('learning', () => {
  const course = (id: string, title: string) => ({ id, title, type: 'Self-paced' as const, source: 'Kaveri Foods' as const, duration: '2 h', skills: [], cost: 0 });
  const enr = (id: string, title: string, over: Partial<LiveEnrolment> = {}): LiveEnrolment => ({ id, course: course(id, title), status: 'In progress', source: 'Assigned', due: null, progress: 60, ...over });
  const learning = (over: Partial<LiveMobileLearning> = {}): LiveMobileLearning => ({
    state: 'ready',
    onRetry: vi.fn(),
    data: { today: '2026-10-01', employee: true, enrolments: [enr('a', 'Food safety refresher', { due: '2026-10-15' }), enr('b', 'Excel basics', { progress: 0, status: 'Enrolled' }), enr('c', 'Done course', { status: 'Completed', progress: 100 })], catalogue: [{ id: 'x' }, { id: 'y' }] },
    onOpen: vi.fn(),
    catalogueHref: '/yx/learning/catalogue',
    skillsHref: '/yx/learning/skills',
    onNavigate: vi.fn(),
    ...over,
  });

  it('my open courses, due first; Continue and Start open the course; the catalogue row opens it', async () => {
    const live = learning();
    show(<MobileLearningScreen live={live} />);
    expect(screen.getByText('Due 15 Oct 2026')).toBeInTheDocument();
    expect(screen.queryByText('Done course')).not.toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Continue' }));
    expect(live.onOpen).toHaveBeenCalledWith('a');
    await ue.click(screen.getByRole('button', { name: 'Start' }));
    expect(live.onOpen).toHaveBeenCalledWith('b');
    await ue.click(screen.getByRole('button', { name: /Catalogue/ }));
    expect(live.onNavigate).toHaveBeenCalledWith('/yx/learning/catalogue');
  });

  it('nothing open says so; a failed load retries', async () => {
    const r = show(<MobileLearningScreen live={learning({ data: { today: '2026-10-01', employee: true, enrolments: [], catalogue: [] } })} />);
    expect(screen.getByText('Nothing assigned to you right now.')).toBeInTheDocument();
    r.unmount();
    const live = learning({ state: 'error', data: null });
    show(<MobileLearningScreen live={live} />);
    await ue.click(screen.getByRole('button', { name: /Try again|Retry/ }));
    expect(live.onRetry).toHaveBeenCalled();
  });
});
