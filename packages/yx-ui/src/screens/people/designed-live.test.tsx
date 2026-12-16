import type { ReactElement } from 'react';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { joinerCard, JourneyRecord, OnboardingBoard, ProbationQueue, ReadyToOnboardQueue, type ProbRow, type ReadyRow } from './onboarding';
import { MyChecklistTasks, LifeEventsList } from './checklists';
import { AbscondingTimeline, ClearanceSignoffs, ExitCaseWorkspace, StartAbscondingDialog } from './exits';
import { AssetRegister, type Asset } from './assets';
import { DocumentVerificationQueue } from './documents';
import { OrgChartScreen, TeamPage } from './directory';
import { PersonWorkspace, type LiveRecord } from './record';
import { ChangeActionSheet, ScheduledChangesScreen } from './changes';
import { AddJoinerDrawer, ImportDrawer } from './live/lifecycle';
import type { AbscondingRow, AssetRow, ExitWorkspace, Handoff, Journey, JourneyTask, JoinerPlaces, MyClearanceItem, QueueDocument } from './live/types';
import type { ExitCaseScreenProps } from './live/exits';

// The designed People screens with the live app's data (design audit step 3): what each page must do once it is live.

const ue = userEvent.setup({ pointerEventsCheck: 0 });
const day = (iso: string) => new Date(`${iso}T00:00:00`);
const wrap = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);
const PLACES: JoinerPlaces = {
  entities: [{ value: 'e1', label: 'Kaveri Foods Pvt Ltd' }],
  locations: [{ value: 'l1', label: 'Hosur plant', entityId: 'e1' }],
  departments: [{ value: 'd1', label: 'Production' }],
  designations: [{ value: 'g1', label: 'Production Supervisor' }],
  employmentTypes: [{ value: 't1', label: 'Permanent' }],
  managers: [{ value: 'm1', label: 'Divya Raghunathan' }],
};
const task = (o: Partial<JourneyTask>): JourneyTask => ({
  id: 't1',
  key: 'welcome_call',
  title: 'Call the joiner before day one',
  kind: 'tick',
  ownerType: 'manager',
  ownerLabel: 'Manager',
  assignee: 'Divya Raghunathan',
  dueOn: '2026-10-16',
  dueOffsetDays: -3,
  status: 'open',
  overdue: false,
  required: true,
  locked: false,
  form: null,
  documentType: null,
  answers: null,
  link: null,
  completedAt: null,
  completedBy: null,
  skipReason: null,
  canComplete: true,
  canSkip: false,
  version: 1,
  ...o,
});

describe('Onboarding board (PPL-11)', () => {
  const columns = [
    { id: 'pre', title: 'Pre-boarding', slaDays: 30, cards: [joinerCard('jr1', 'Sneha Pillai', 'Production Supervisor', 'joins 14 Oct', 25, 3, 'Hosur plant', { text: 'Collect the PAN card · 8 Oct', owner: 'HR', overdue: true }), joinerCard('jr2', 'Asha Rao', '', 'joins 20 Nov', 0, 1, 'Chennai office', { text: 'Welcome call · 13 Nov', owner: 'Manager' })] },
    { id: 'day1', title: 'Day 1', cards: [] },
  ];
  it('the stage follows the dates: no Move menu; a card opens the checklist; Only overdue narrows', async () => {
    const onOpenCard = vi.fn();
    wrap(<OnboardingBoard columns={columns} live={{ error: false, onRetry: vi.fn(), onAdd: vi.fn(), onImport: vi.fn(), onOpenCard }} />);
    expect(screen.queryByRole('button', { name: /^Move / })).toBeNull();
    await ue.click(screen.getByRole('button', { name: 'Sneha Pillai' }));
    expect(onOpenCard).toHaveBeenCalledWith('jr1');
    await ue.click(screen.getByRole('button', { name: 'Only overdue (1)' }));
    expect(screen.queryByRole('button', { name: 'Asha Rao' })).toBeNull();
  });

  it('Add joiner and Import joiners call the page; an empty board offers both', async () => {
    const onAdd = vi.fn();
    const onImport = vi.fn();
    wrap(<OnboardingBoard columns={[{ id: 'pre', title: 'Pre-boarding', cards: [] }]} live={{ error: false, onRetry: vi.fn(), onAdd, onImport, onOpenCard: vi.fn() }} />);
    expect(screen.getByText('No one is onboarding right now')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Add joiner' }));
    await ue.click(screen.getByRole('button', { name: 'Import joiners' }));
    expect(onAdd).toHaveBeenCalled();
    expect(onImport).toHaveBeenCalled();
  });

  it('Add joiner shows what is missing only after Save', async () => {
    const onAdd = vi.fn(async () => undefined);
    render(<AddJoinerDrawer places={PLACES} today="2026-10-09" onClose={vi.fn()} onAdd={onAdd} />);
    const sheet = screen.getByRole('dialog');
    expect(within(sheet).queryByText('Enter the first name.')).toBeNull();
    await ue.click(within(sheet).getByRole('button', { name: 'Add joiner' }));
    expect(onAdd).not.toHaveBeenCalled();
    expect(within(sheet).getAllByText('Enter the first name.').length).toBeGreaterThan(0);
  });

  it('import checks the file first and shows each row’s problem', async () => {
    const onImport = vi.fn(async (_csv: string, commit: boolean) => ({ committed: commit, added: commit ? 1 : 0, rows: [{ line: 2, name: 'Asha Rao', joiningOn: '2026-11-20', ok: true, problem: null }, { line: 3, name: 'Bad Row', joiningOn: null, ok: false, problem: 'No location "NOWHERE".' }] }));
    render(<ImportDrawer onClose={vi.fn()} onImport={onImport} onDone={vi.fn()} />);
    const sheet = screen.getByRole('dialog');
    await ue.type(within(sheet).getByRole('textbox'), 'given_name');
    await ue.click(within(sheet).getByRole('button', { name: 'Check the file' }));
    expect(onImport).toHaveBeenLastCalledWith('given_name', false);
    expect(within(sheet).getByText('No location "NOWHERE".')).toBeInTheDocument();
    await ue.click(within(sheet).getByRole('button', { name: 'Add 1 joiner' }));
    expect(onImport).toHaveBeenLastCalledWith('given_name', true);
  });
});

describe('Checklist record (PPL-13)', () => {
  const JOURNEY: Journey = {
    id: 'jr1',
    kind: 'onboarding',
    person: 'Sneha Pillai',
    personId: 'p1',
    subjectType: 'preboarding',
    subjectId: 'j1',
    anchorOn: '2026-10-19',
    status: 'active',
    progress: 25,
    template: 'Standard onboarding',
    owner: 'Lakshmi Venkatesan',
    canManage: true,
    today: '2026-10-09',
    tasks: [
      task({}),
      task({ id: 't2', key: 'appointment_letter', title: 'Issue the appointment letter', kind: 'letter', letterType: 'appointment', canComplete: false, ownerType: 'hr', ownerLabel: 'HR', assignee: 'Lakshmi Venkatesan', locked: true, dueOn: '2026-10-19', dueOffsetDays: 0 }),
      task({ id: 't3', key: 'esic', title: 'Register with ESIC where ESI applies', ownerType: 'payroll', ownerLabel: 'Payroll', required: false, canSkip: true, dueOffsetDays: 3 }),
      task({ id: 't4', key: 'collect_pan', title: 'Collect the PAN card', kind: 'document', documentType: 'pan_card', canComplete: false, dueOn: '2026-10-08', overdue: true, dueOffsetDays: -11 }),
      task({ id: 't5', key: 'laptop', title: 'Laptop or work device', kind: 'desk_request', status: 'done', canComplete: false, completedBy: 'Farah Khan', link: { type: 'sd_ticket', id: 'x' } }),
    ],
  };
  const live = (actions = {}) => ({ state: 'ready' as const, onRetry: vi.fn(), journey: JOURNEY, joiner: { role: 'Production Supervisor', location: 'Hosur plant', manager: 'Divya Raghunathan', buddy: null }, actions: { onComplete: vi.fn(), onSkip: vi.fn(), onUpload: vi.fn(), onIssueLetter: vi.fn(), onPreviewLetter: vi.fn(), ...actions } });
  const rowOf = (title: RegExp) => screen.getByText(title).closest('li') as HTMLElement;

  it('the law’s task is never skipped or ticked: it is issued; an optional task needs a reason to skip', async () => {
    const onSkip = vi.fn(async () => ({}));
    const onIssueLetter = vi.fn(async () => ({}));
    wrap(<JourneyRecord tasks={[]} joining={day('2026-10-19')} today={day('2026-10-09')} live={live({ onSkip, onIssueLetter })} />);
    const law = rowOf(/Issue the appointment letter/);
    expect(within(law).getByText(/Required by law/)).toBeInTheDocument();
    expect(within(law).queryByRole('button', { name: 'Skip' })).toBeNull();
    expect(within(law).queryByRole('button', { name: 'Mark done' })).toBeNull();
    await ue.click(within(law).getByRole('button', { name: 'Issue letter' }));
    let dialog = screen.getByRole('dialog');
    await ue.click(within(dialog).getByRole('button', { name: 'Issue letter' }));
    expect(onIssueLetter).toHaveBeenCalledWith(expect.objectContaining({ id: 't2' }));
    await ue.click(within(rowOf(/ESIC/)).getByRole('button', { name: 'Skip' }));
    dialog = screen.getByRole('dialog');
    await ue.click(within(dialog).getByRole('button', { name: 'Skip task' }));
    expect(within(dialog).getByText('Enter a reason of at least 3 characters.')).toBeInTheDocument();
    expect(onSkip).not.toHaveBeenCalled();
    await ue.type(within(dialog).getByRole('textbox'), 'ESI does not apply');
    await ue.click(within(dialog).getByRole('button', { name: 'Skip task' }));
    expect(onSkip).toHaveBeenCalledWith(expect.objectContaining({ id: 't3' }), 'ESI does not apply');
  });

  it('a document task is uploaded by HR, never ticked; done tasks fold away; phases follow the joining day', () => {
    wrap(<JourneyRecord tasks={[]} joining={day('2026-10-19')} today={day('2026-10-09')} live={live()} />);
    const pan = rowOf(/Collect the PAN card/);
    expect(within(pan).queryByRole('button', { name: 'Mark done' })).toBeNull();
    expect(within(pan).getByRole('button', { name: 'Upload' })).toBeInTheDocument();
    expect(within(pan).getByText(/Overdue/)).toBeInTheDocument();
    expect(screen.getByText('Done (1)')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Before joining' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Joining day' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'After joining' })).toBeInTheDocument();
  });

  it('PPL-15: a cancelled joiner shows why, with no countdown, ring or task count; the alert stays', () => {
    const cancelled = { ...JOURNEY, status: 'cancelled' as const, joiner: { status: 'cancelled', outcome: 'reneged', joined: false } };
    wrap(<JourneyRecord tasks={[]} joining={day('2026-10-19')} today={day('2026-10-09')} live={{ ...live(), journey: cancelled }} />);
    expect(screen.getByText('Cancelled: reneged')).toBeInTheDocument();
    expect(screen.getByText(/was to join 19 Oct 2026/)).toBeInTheDocument();
    expect(screen.queryByText(/in 10 days/)).toBeNull();
    expect(screen.queryByText('Tasks done')).toBeNull();
    expect(screen.queryByRole('img', { name: /% done/ })).toBeNull();
    expect(screen.getByText('This checklist was cancelled.')).toBeInTheDocument();
  });

  it('PPL-15: a joining day that passed without being marked joined is "was due to join", never "joined"', () => {
    const due = { ...JOURNEY, joiner: { status: 'invited', outcome: null, joined: false } };
    const { unmount } = wrap(<JourneyRecord tasks={[]} joining={day('2026-10-19')} today={day('2026-10-21')} live={{ ...live(), journey: due }} />);
    expect(screen.getByText(/was due to join 19 Oct 2026 \(2 days ago\)/)).toBeInTheDocument();
    expect(screen.queryByText(/· joined 19 Oct 2026/)).toBeNull();
    unmount();
    wrap(<JourneyRecord tasks={[]} joining={day('2026-10-19')} today={day('2026-10-21')} live={{ ...live(), journey: { ...JOURNEY, joiner: { status: 'joined', outcome: null, joined: true } } }} />);
    expect(screen.getByText(/joined 19 Oct 2026/)).toBeInTheDocument();
  });

  it('PPL-13: an IT or manager owner sees how many of the tasks are theirs; HR does not get the line', () => {
    const own = { ...JOURNEY, canManage: false, ownTasksOnly: true, taskTotal: 9 };
    const { unmount } = wrap(<JourneyRecord tasks={[]} joining={day('2026-10-19')} today={day('2026-10-09')} live={{ ...live(), journey: own }} />);
    expect(screen.getByText(`You see the ${JOURNEY.tasks.filter((t) => t.status !== 'cancelled').length} tasks you own. HR sees all 9.`)).toBeInTheDocument();
    unmount();
    wrap(<JourneyRecord tasks={[]} joining={day('2026-10-19')} today={day('2026-10-09')} live={live()} />);
    expect(screen.queryByText(/tasks you own/)).toBeNull();
  });
});

describe('My checklist tasks (PPL-47) and Life events (PPL-48)', () => {
  it('groups tasks by person and opens their checklist', async () => {
    const onOpen = vi.fn();
    wrap(<MyChecklistTasks tasks={[task({ person: 'Sneha Pillai', anchorOn: '2026-10-19', journeyId: 'jr1', journeyKind: 'onboarding' }), task({ id: 't9', title: 'Handover plan', person: 'Meera Iyer', anchorOn: '2026-10-31', journeyId: 'jr2', journeyKind: 'offboarding' })]} today={day('2026-10-09')} onOpen={onOpen} />);
    expect(screen.getByRole('heading', { name: 'Sneha Pillai · joining' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Meera Iyer · leaving' })).toBeInTheDocument();
    await ue.click(screen.getAllByRole('button', { name: 'Open checklist' })[0]);
    expect(onOpen).toHaveBeenCalledWith('jr1');
  });

  it('HR gets the row action here too: Upload for a document task (PPL-47)', async () => {
    const onUpload = vi.fn(async () => undefined);
    const doc = task({ id: 'd1', title: 'Collect the PAN card', kind: 'document', documentType: 'pan', canComplete: false, person: 'Sneha Pillai', personId: 'p1', journeyId: 'jr1', journeyKind: 'onboarding' });
    const { unmount } = wrap(<MyChecklistTasks tasks={[doc]} today={day('2026-10-09')} actions={{ onComplete: vi.fn(), onSkip: vi.fn(), onUpload }} />);
    expect(screen.queryByRole('button', { name: 'Upload' })).toBeNull(); // not without HR's grant
    unmount();
    wrap(<MyChecklistTasks tasks={[doc]} today={day('2026-10-09')} actions={{ onComplete: vi.fn(), onSkip: vi.fn(), onUpload }} canManage />);
    expect(screen.getByRole('button', { name: 'Upload' })).toBeInTheDocument();
  });

  it('Life events lists running checklists with progress and opens one', async () => {
    const onOpen = vi.fn();
    render(<LifeEventsList rows={[{ id: 'jr9', kind: 'transfer', kindLabel: 'Transfer', person: 'Ravi Kumar', anchorOn: '2026-10-15', progress: 40 }]} today={day('2026-10-09')} onOpen={onOpen} />);
    expect(screen.getByText('40%')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Open checklist' }));
    expect(onOpen).toHaveBeenCalledWith('jr9');
  });
});

describe('Ready to onboard (PPL-12)', () => {
  const row = (o: Partial<ReadyRow>): ReadyRow => ({ id: 'o1', name: 'Priya Menon', role: 'Plant Engineer', dept: '', location: '', entity: '', manager: '', joining: day('2026-12-01'), offerAccepted: day('2026-10-19'), personType: 'New person', source: 'Accepted offer', note: '', live: { offerId: 'o1', email: 'priya@example.test', internal: false }, ...o });
  it('a current employee is sent to job changes, never onboarded; the create form waits for the place', async () => {
    const onJobChange = vi.fn();
    const onCreate = vi.fn(async () => undefined);
    render(<ReadyToOnboardQueue rows={[row({}), row({ id: 'o2', name: 'Arjun Kulkarni', personType: 'Current employee', live: { offerId: 'o2', email: 'a@example.test', internal: true } })]} live={{ state: 'ready', onRetry: vi.fn(), today: day('2026-10-20'), places: PLACES, onCreate, onJobChange }} />);
    await ue.click(screen.getByRole('button', { name: 'Job change' }));
    expect(onJobChange).toHaveBeenCalled();
    await ue.click(screen.getByRole('button', { name: 'Create employee' }));
    const sheet = screen.getByRole('dialog');
    expect(within(sheet).queryByText('Choose the location.')).toBeNull();
    await ue.click(within(sheet).getByRole('button', { name: 'Create and start pre-boarding' }));
    expect(onCreate).not.toHaveBeenCalled();
    expect(within(sheet).getByText('Choose the location.')).toBeInTheDocument();
  });
});

// Answer 3328: the probation review boxes are the rich text editor (jsdom cannot type into it); set its content directly.
const setRich = async (el: HTMLElement, html: string) => {
  await waitFor(() => expect((el as unknown as { editor?: unknown }).editor).toBeTruthy());
  await act(() => {
    (el as unknown as { editor: { commands: { setContent: (h: string, o: { emitUpdate: boolean }) => void } } }).editor.commands.setContent(html, { emitUpdate: true });
  });
};

describe('Probation (PPL-16 / PPL-17)', () => {
  const r: ProbRow = { id: 'e', name: 'Arun', role: 'Machine Operator', manager: 'Divya Raghunathan', start: day('2026-08-10'), end: day('2026-10-25'), extended: 0, reviewDone: false, live: { stage: 'review due', reviewDueOn: day('2026-10-10'), canReview: true, maxMonthsLeft: 6 } };
  it('the direct manager reviews: extending sends the months and the comments', async () => {
    const onReview = vi.fn(async () => undefined);
    render(<ProbationQueue rows={[r]} today={day('2026-10-20')} persona="mgr" live={{ state: 'ready', onRetry: vi.fn(), canDecide: false, onReview, onOpenApproval: vi.fn() }} />);
    await ue.click(within(screen.getByRole('row', { name: /Arun/ })).getByRole('button', { name: 'Review' }));
    const sheet = screen.getByRole('dialog');
    await ue.click(within(sheet).getByRole('radio', { name: /Extend/ }));
    await ue.type(within(sheet).getByRole('textbox', { name: /Extend by/ }), '3');
    await setRich(within(sheet).getByRole('textbox', { name: /Comments/ }), `<p>${'x'.repeat(2001)}</p>`);
    await setRich(within(sheet).getByRole('textbox', { name: /What needs to improve/ }), `<p>${'y'.repeat(1001)}</p>`);
    await ue.click(within(sheet).getByRole('button', { name: 'Extend probation' }));
    expect(onReview).not.toHaveBeenCalled(); // the words over the limit are refused
    expect(within(sheet).getByText('Keep your comments to 2,000 characters.')).toBeInTheDocument();
    await setRich(within(sheet).getByRole('textbox', { name: /Comments/ }), '<p>More time <strong>on the line</strong></p>');
    await ue.click(within(sheet).getByRole('button', { name: 'Extend probation' }));
    expect(onReview).not.toHaveBeenCalled();
    expect(within(sheet).getByText('Keep it to 1,000 characters.')).toBeInTheDocument();
    await setRich(within(sheet).getByRole('textbox', { name: /What needs to improve/ }), '<ul><li>Line audits</li></ul>');
    await ue.click(within(sheet).getByRole('button', { name: 'Extend probation' }));
    expect(onReview).toHaveBeenCalledWith('e', 'extend', 3, expect.objectContaining({ comments: '<p>More time <strong>on the line</strong></p>', improve: '<ul><li><p>Line audits</p></li></ul><p></p>' }));
  });

  it('HR decides an escalated review with the designed form (recommend ending included); a waiting confirmation opens the change list', async () => {
    const onReview = vi.fn(async () => undefined);
    const onOpenApproval = vi.fn();
    render(<ProbationQueue rows={[{ ...r, live: { ...r.live!, canReview: false } }, { ...r, id: 'w', name: 'Wasim', live: { ...r.live!, stage: 'waiting', canReview: false } }]} today={day('2026-10-20')} persona="hr" live={{ state: 'ready', onRetry: vi.fn(), canDecide: true, onReview, onOpenApproval }} />);
    await ue.click(within(screen.getByRole('row', { name: /Wasim/ })).getByRole('button', { name: 'Review' }));
    expect(onOpenApproval).toHaveBeenCalled();
    await ue.click(within(screen.getByRole('row', { name: /Arun/ })).getByRole('button', { name: 'Decide' }));
    const sheet = screen.getByRole('dialog');
    expect(within(sheet).getByRole('radio', { name: /Recommend ending/ })).toBeInTheDocument();
    await ue.click(within(sheet).getByRole('button', { name: /^Confirm/ }));
    expect(onReview).not.toHaveBeenCalled();
    await setRich(within(sheet).getByRole('textbox', { name: /Comments/ }), '<p><em> </em></p>');
    await ue.click(within(sheet).getByRole('button', { name: /^Confirm/ }));
    expect(onReview).not.toHaveBeenCalled(); // formatting with no words is still empty
    await setRich(within(sheet).getByRole('textbox', { name: /Comments/ }), 'Did well');
    await ue.click(within(sheet).getByRole('button', { name: /^Confirm/ }));
    expect(onReview).toHaveBeenCalledWith('e', 'confirm', null, expect.objectContaining({ comments: '<p>Did well</p>' }));
  });
});

describe('Exit case (PPL-19 / PPL-20)', () => {
  const base: ExitWorkspace = {
    id: 'k', employeeId: 'e', exitType: 'resignation', typeLabel: 'Resignation', initiatedBy: 'employee', reasonCode: null, reasonText: 'Closer to home', submittedOn: '2026-10-01', requestedLwd: null, noticePeriod: '30d', noticeLabel: '30 days', standardLwd: '2026-10-31', approvedLwd: '2026-10-31', lastDay: '2026-10-31', noticeArrangement: null, status: 'accepted', pendingChange: null, lettersHeld: false, version: 3,
    name: 'Ravi Kumar', employeeCode: 'E1', journeyId: null, interview: 'sent', hr: null, can: { manage: false, confidential: false, interview: false },
    clearance: [{ id: 'c1', department: 'finance', title: 'Advances settled', owner: 'Lakshmi', status: 'open', note: null, recoveryAmount: null, recoveryReason: null, signedOffAt: null, version: 1 }],
  };
  const props = (o: Partial<ExitCaseScreenProps>): ExitCaseScreenProps => ({ state: 'ready', data: base, today: '2026-10-09', onBack: vi.fn(), onNotice: vi.fn(), onHrFacts: vi.fn(), onSignOff: vi.fn(), interviewHref: '/iv', checklistHref: () => '#', ...o });

  it('a manager sees no HR facts and cannot sign off or change the day', () => {
    wrap(<ExitCaseWorkspace today={day('2026-10-09')} persona="mgr" live={props({})} />);
    expect(screen.getByText('HR handles case checks for exits.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Change last day' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sign off' })).toBeNull();
  });

  it('an answered exit interview opens on its own page for HR with the confidential key, never for others', () => {
    const { unmount } = wrap(<ExitCaseWorkspace today={day('2026-10-09')} live={props({ data: { ...base, interview: 'submitted', can: { manage: true, confidential: true, interview: true } } })} />);
    expect(screen.getByText('Open interview').closest('a')).toHaveAttribute('href', '/iv');
    unmount();
    wrap(<ExitCaseWorkspace today={day('2026-10-09')} live={props({ data: { ...base, interview: 'submitted' } })} />);
    expect(screen.getByText('Ravi answered the exit interview.')).toBeInTheDocument();
    expect(screen.queryByText('Open interview')).toBeNull();
  });

  it('HR records a recovery only with an amount and what it is for', async () => {
    const onSignOff = vi.fn(async () => ({}));
    wrap(<ExitCaseWorkspace today={day('2026-10-09')} live={props({ onSignOff, data: { ...base, can: { manage: true, confidential: true, interview: true } } })} />);
    await ue.click(screen.getByRole('button', { name: 'Sign off' }));
    const dialog = screen.getByRole('dialog');
    await ue.click(within(dialog).getByRole('checkbox', { name: /recovery/ }));
    await ue.click(within(dialog).getByRole('button', { name: 'Sign off' }));
    expect(within(dialog).getByText('Enter an amount above 0.')).toBeInTheDocument();
    expect(within(dialog).getByText('Enter what it is for, at least 3 characters.')).toBeInTheDocument();
    expect(onSignOff).not.toHaveBeenCalled();
    await ue.type(within(dialog).getByRole('textbox', { name: /Amount/ }), '15000');
    await ue.type(within(dialog).getByRole('textbox', { name: /For/ }), 'Phone not returned');
    await ue.click(within(dialog).getByRole('button', { name: 'Sign off' }));
    expect(onSignOff).toHaveBeenCalledWith(base.clearance[0], { action: 'clear', note: null, recoveryAmount: '15000', recoveryReason: 'Phone not returned' });
  });

  it('after the last day: a failed step can be retried; F&F shows the hand-off and closes as settled outside', async () => {
    const ws: ExitWorkspace = { ...base, exitType: 'end_of_contract', typeLabel: 'End of contract', initiatedBy: 'company', status: 'exited', lastDay: '2026-10-30', clearance: [], can: { manage: true, confidential: false, interview: false } };
    const handoff: Handoff = { current: { revision: 2, cause: 'exited', lwd: '2026-10-30', wagesDueBy: '2026-11-03', noticePeriod: '0d', noticeServedDays: 0, recoveries: [{ source: 'asset', title: 'Return ThinkPad', amount: '50000.00', reason: 'Not returned yet', status: 'open' }], holds: { letters: false }, frozenAt: '2026-10-31T00:00:00Z' }, earlier: [], settledOutside: null, canSettle: true };
    const onRetryStep = vi.fn(async () => ({}));
    const onSettledOutside = vi.fn(async () => ({}));
    wrap(<ExitCaseWorkspace today={day('2026-11-02')} live={props({ data: ws, today: '2026-11-02', steps: [{ handler: 'desk.revoke', label: 'Close the accounts', timing: 't0', status: 'failed', attempts: 3, lastError: 'The desk did not answer.', doneAt: null }], onRetryStep, onStepDone: vi.fn(), handoff, onSettledOutside })} />);
    await ue.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetryStep).toHaveBeenCalled();
    await ue.click(screen.getByRole('button', { name: /^F&F/ }));
    expect(screen.getAllByText(/3 Nov 2026/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Possible recovery/)).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Settled outside YukthiX' }));
    const dialog = screen.getByRole('dialog');
    await ue.click(within(dialog).getByRole('button', { name: 'Close the exit' }));
    expect(within(dialog).getByText('Enter how it was settled, at least 3 characters.')).toBeInTheDocument();
    expect(onSettledOutside).not.toHaveBeenCalled();
    await ue.type(within(dialog).getByRole('textbox', { name: /How/ }), 'Bank transfer');
    await ue.click(within(dialog).getByRole('button', { name: 'Close the exit' }));
    expect(onSettledOutside).toHaveBeenCalledWith({ settledOn: '2026-11-02', reason: 'Bank transfer' });
  });

  it('HR withdraws an exit HR started: a reason is required on click, then the dialog closes; not for a resignation or after the last day', async () => {
    const ws: ExitWorkspace = { ...base, exitType: 'end_of_contract', typeLabel: 'End of contract', initiatedBy: 'company', can: { manage: true, confidential: false, interview: false } };
    const onWithdraw = vi.fn(async () => ({}));
    wrap(<ExitCaseWorkspace today={day('2026-10-09')} live={props({ data: ws, onWithdraw })} />);
    await ue.click(screen.getByRole('button', { name: 'Withdraw exit' }));
    const dialog = screen.getByRole('dialog');
    const confirm = within(dialog).getByRole('button', { name: 'Withdraw exit' });
    expect(confirm).toBeEnabled(); // never a disabled confirm
    await ue.click(confirm);
    expect(within(dialog).getByText('Enter a reason of at least 3 characters.')).toBeInTheDocument();
    expect(onWithdraw).not.toHaveBeenCalled();
    await ue.type(within(dialog).getByRole('textbox', { name: /Why/ }), 'Contract renewed');
    await ue.click(confirm);
    expect(onWithdraw).toHaveBeenCalledWith('Contract renewed');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull()); // the page shows the toast
  });

  it('no Withdraw exit for a resignation, without the key, or once the last day has passed', () => {
    const company: ExitWorkspace = { ...base, initiatedBy: 'company', can: { manage: true, confidential: false, interview: false } };
    const { unmount } = wrap(<ExitCaseWorkspace today={day('2026-10-09')} live={props({ data: { ...company, initiatedBy: 'employee' }, onWithdraw: vi.fn() })} />);
    expect(screen.queryByRole('button', { name: 'Withdraw exit' })).toBeNull();
    unmount();
    const second = wrap(<ExitCaseWorkspace today={day('2026-10-09')} live={props({ data: { ...company, can: { manage: false, confidential: false, interview: false } }, onWithdraw: vi.fn() })} />);
    expect(screen.queryByRole('button', { name: 'Withdraw exit' })).toBeNull();
    second.unmount();
    // On the last working day (31 Oct) HR may still withdraw, as an employee may; the day after, not.
    const onDay = wrap(<ExitCaseWorkspace today={day('2026-10-31')} live={props({ data: company, today: '2026-10-31', onWithdraw: vi.fn() })} />);
    expect(screen.getByRole('button', { name: 'Withdraw exit' })).toBeInTheDocument();
    onDay.unmount();
    wrap(<ExitCaseWorkspace today={day('2026-11-01')} live={props({ data: company, today: '2026-11-01', onWithdraw: vi.fn() })} />);
    expect(screen.queryByRole('button', { name: 'Withdraw exit' })).toBeNull();
  });

  it('an answered exit interview reads Done and opens while clearance is still open', async () => {
    wrap(<ExitCaseWorkspace today={day('2026-10-09')} live={props({ data: { ...base, interview: 'submitted' } })} />);
    expect(screen.getByRole('button', { name: /Clearance/ })).toHaveTextContent(/0 of 1 signed off/);
    const interview = screen.getByRole('button', { name: /Exit interview/ });
    expect(interview).toHaveTextContent('Done');
    await userEvent.click(interview);
    expect(interview).toHaveAttribute('aria-current', 'step');
    // Not answered yet: Open, never Not started, and still reachable.
    wrap(<ExitCaseWorkspace today={day('2026-10-09')} live={props({ data: { ...base, interview: 'sent' } })} />);
    expect(screen.getAllByRole('button', { name: /Exit interview/ })[1]).toHaveTextContent(/Open · not answered yet/);
  });

  it('a withdrawn exit shows its unfinished steps as Stopped, not In progress', () => {
    wrap(<ExitCaseWorkspace today={day('2026-10-09')} live={props({ data: { ...base, initiatedBy: 'company', status: 'withdrawn', withdrawalReason: 'Started by mistake' } })} />);
    expect(screen.getAllByText(/Stopped · exit withdrawn/)).toHaveLength(4);
    expect(screen.queryByText(/In progress/)).toBeNull();
    // It opens on the approval step, not on an F&F that was cancelled.
    expect(screen.getByRole('button', { name: /Approval and notice/ })).toHaveAttribute('aria-current', 'step');
  });

  it('Clearance: waiving needs a note', async () => {
    const rows: MyClearanceItem[] = [{ ...base.clearance[0], exitCaseId: 'k', person: 'Ravi Kumar', lastDay: '2026-10-31' }];
    const onSignOff = vi.fn(async () => ({}));
    wrap(<ClearanceSignoffs live={{ state: 'ready', onRetry: vi.fn(), rows, onSignOff }} />);
    expect(screen.getByText('Ravi Kumar')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Sign off' }));
    const dialog = screen.getByRole('dialog');
    await ue.click(within(dialog).getByRole('radio', { name: 'Waive' }));
    await ue.click(within(dialog).getByRole('button', { name: 'Waive' }));
    expect(within(dialog).getByText('Enter a note of at least 3 characters.')).toBeInTheDocument();
    expect(onSignOff).not.toHaveBeenCalled();
  });
});

describe('Absconding (PPL-24)', () => {
  const r: AbscondingRow = { id: 'a1', employeeId: 'e', name: 'Karthik Raja', designation: 'Warehouse Associate', location: 'Hosur plant', lastPresentOn: '2026-10-12', firstAbsentOn: '2026-10-13', policy: 'Starter template v1 (company-edited)', salaryHeldSince: '2026-10-15', salaryReleased: false, status: 'running', stoppedReason: null, exitCaseId: null, version: 1, steps: [{ key: 'notice_1', label: 'Notice 1', day: 7, dueOn: '2026-10-19', doneAt: '2026-10-19T05:00:00Z', note: null, dispatchRef: null }] };
  it('a running timeline can be stopped; a sent notice asks for dispatch proof', async () => {
    const onStop = vi.fn();
    const onDispatch = vi.fn();
    wrap(<AbscondingTimeline today={day('2026-10-20')} live={{ state: 'ready', onRetry: vi.fn(), rows: [r], onStart: vi.fn(), onStop, onResume: vi.fn(), onDispatch, onOpenExit: vi.fn() }} />);
    expect(screen.getByText('8')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Stop timeline' }));
    expect(onStop).toHaveBeenCalledWith(r);
    await ue.click(screen.getByRole('button', { name: 'Add dispatch proof' }));
    expect(onDispatch).toHaveBeenCalledWith(r, 'notice_1');
  });
  it('the header names the role, place, first day absent, policy and salary hold; a dispatched notice shows its post number', () => {
    const sent = { ...r, steps: [{ ...r.steps[0], note: 'Notice issued in YukthiX', dispatchRef: 'RK 4471 2291 IN' }] };
    wrap(<AbscondingTimeline today={day('2026-10-20')} live={{ state: 'ready', onRetry: vi.fn(), rows: [sent], onStart: vi.fn(), onStop: vi.fn(), onResume: vi.fn(), onDispatch: vi.fn(), onOpenExit: vi.fn() }} />);
    expect(screen.getByText('Warehouse Associate · Hosur plant · first absent 13 Oct 2026 · last present 12 Oct 2026')).toBeInTheDocument();
    expect(screen.getByText('Starter template v1 (company-edited)')).toBeInTheDocument();
    expect(screen.getByText('On hold since 15 Oct')).toBeInTheDocument();
    expect(screen.getByText('Sent by registered post RK 4471 2291 IN')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add dispatch proof' })).toBeNull();
  });

  // Answers 3311 (1) and 3335: the absent-days alert opens the start form filled in; HR still decides and confirms.
  it('opened from the absent-days alert: person and last day filled in, HR confirms', async () => {
    const onStart = vi.fn(async () => undefined);
    wrap(<StartAbscondingDialog people={[{ value: 'e1', label: 'Anil Kumar, SF-030' }]} today={day('2026-12-15')} initial={{ employeeId: 'e1', lastPresentOn: day('2026-12-08') }} onStart={onStart} onClose={vi.fn()} />);
    expect(screen.getByRole('combobox', { name: 'Person' })).toHaveTextContent('Anil Kumar');
    await ue.click(screen.getByRole('button', { name: 'Start timeline' }));
    await waitFor(() => expect(onStart).toHaveBeenCalledWith('e1', '2026-12-08'));
  });
  it('negative: without the alert nothing is filled in and starting shows what is missing', async () => {
    const onStart = vi.fn(async () => undefined);
    wrap(<StartAbscondingDialog people={[{ value: 'e1', label: 'Anil Kumar, SF-030' }]} today={day('2026-12-15')} onStart={onStart} onClose={vi.fn()} />);
    await ue.click(screen.getByRole('button', { name: 'Start timeline' }));
    expect(await screen.findByText('Choose the person.')).toBeInTheDocument();
    expect(onStart).not.toHaveBeenCalled();
  });
});

describe('No access (people audit, cross-cutting a)', () => {
  it('a page opened without the permission shows the designed no-access state, never "check your connection"', () => {
    wrap(<AssetRegister rows={[]} live={{ state: 'no-access', onRetry: vi.fn(), rows: [], today: day('2026-10-09'), people: [], onIssue: vi.fn(), onReturn: vi.fn() }} />);
    expect(screen.getByText("You don't have access to the assets")).toBeInTheDocument();
    expect(screen.getByText('Ask your HR admin to give you access.')).toBeInTheDocument();
    expect(screen.queryByText(/Check your connection/)).toBeNull();
  });
});

describe('Assets (PPL-25)', () => {
  const api: AssetRow = { id: 'a', category: 'Laptop', name: 'ThinkPad', tag: 'LT-1', serial: null, legalEntityId: null, locationId: null, purchasedOn: '2026-04-01', cost: '62000.00', status: 'assigned', version: 1, canManage: true, holder: { assignmentId: 'x', employeeId: 'e', name: 'Ravi', issuedOn: '2026-10-01', condition: 'New', acknowledged: false } };
  const row: Asset & { live: AssetRow } = { id: 'a', tag: 'LT-1', type: 'Laptop', name: 'ThinkPad', serial: '', location: 'Hosur plant', status: 'Assigned', holder: 'Ravi', cost: 62000, purchased: day('2026-04-01'), live: api };
  it('a return as "not returned" needs what happened and keeps the clearance open for a recovery', async () => {
    const onReturn = vi.fn(async () => undefined);
    wrap(<AssetRegister rows={[]} live={{ state: 'ready', onRetry: vi.fn(), rows: [row], today: day('2026-10-09'), people: [], onIssue: vi.fn(), onReturn }} />);
    expect(screen.getByText('Waiting for confirmation')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Return' }));
    const dialog = screen.getByRole('dialog');
    await ue.click(within(dialog).getByRole('combobox', { name: /Return condition/ }));
    await ue.click(screen.getByRole('option', { name: 'Not returned' }));
    expect(within(dialog).getByText(/stays open for a recovery/)).toBeInTheDocument();
    await ue.click(within(dialog).getByRole('button', { name: 'Mark not returned' }));
    expect(within(dialog).getByText('Say what happened (at least 3 letters).')).toBeInTheDocument();
    expect(within(dialog).getByRole('textbox', { name: /What happened/ })).toHaveFocus();
    expect(onReturn).not.toHaveBeenCalled();
    await ue.type(within(dialog).getByRole('textbox', { name: /What happened/ }), 'Lost on the train');
    await ue.click(within(dialog).getByRole('button', { name: 'Mark not returned' }));
    expect(onReturn).toHaveBeenCalledWith(api, expect.objectContaining({ status: 'lost', condition: 'Not returned: Lost on the train' }));
  });

  // IT assets part 1 (answers 2711, 2712).
  const leaving: AssetRow = { ...api, holder: { ...api.holder!, leavingOn: '2026-10-30', recoveryDefault: '45000.00' } };
  const live = (over: object = {}, r: AssetRow = leaving) => ({ state: 'ready' as const, onRetry: vi.fn(), rows: [{ ...row, live: r }], today: day('2026-10-09'), people: [], onIssue: vi.fn(), onReturn: vi.fn(async () => undefined), ...over });
  it("a leaver's damaged asset starts from the category default recovery (Settings 2.8)", async () => {
    const l = live({ recovery: { toFnf: true, basis: 'category_default' } });
    wrap(<AssetRegister rows={[]} live={l} />);
    expect(screen.getByRole('columnheader', { name: /Cost/ })).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Return' }));
    const dialog = screen.getByRole('dialog');
    await ue.click(within(dialog).getByRole('combobox', { name: /Return condition/ }));
    await ue.click(screen.getByRole('option', { name: 'Damaged' }));
    expect(within(dialog).getByRole('textbox', { name: /Recovery amount/ })).toHaveValue('45,000');
    await ue.click(within(dialog).getByRole('button', { name: 'Record return' }));
    expect(l.onReturn).toHaveBeenCalledWith(leaving, expect.objectContaining({ status: 'in_repair', recoveryAmount: '45000.00' }));
  });

  it('negative: recovery to F&F off offers no recovery; without money there is no Cost column (2711)', async () => {
    wrap(<AssetRegister rows={[]} live={live({ money: false, recovery: { toFnf: false, basis: 'category_default' } })} />);
    expect(screen.queryByRole('columnheader', { name: /Cost/ })).toBeNull();
    await ue.click(screen.getByRole('button', { name: 'Return' }));
    const dialog = screen.getByRole('dialog');
    await ue.click(within(dialog).getByRole('combobox', { name: /Return condition/ }));
    await ue.click(screen.getByRole('option', { name: 'Damaged' }));
    expect(within(dialog).queryByRole('textbox', { name: /Recovery amount/ })).toBeNull();
  });

  it('2714: an ended warranty shows in red on the register; one still running shows its end; none shows a dash', () => {
    const ended = { ...row, id: 'w1', tag: 'W-1', warrantyEndsOn: '2026-10-01', live: { ...api, id: 'w1' } };
    const running = { ...row, id: 'w2', tag: 'W-2', warrantyEndsOn: '2027-03-01', live: { ...api, id: 'w2' } };
    const none = { ...row, id: 'w3', tag: 'W-3', warrantyEndsOn: null, live: { ...api, id: 'w3' } };
    wrap(<AssetRegister rows={[]} live={live({ rows: [ended, running, none] })} />);
    expect(screen.getByRole('columnheader', { name: /Warranty/ })).toBeInTheDocument();
    const red = within(screen.getByRole('row', { name: /W-1/ })).getByText(/^Ended 1 Oct 2026$/);
    expect(red.closest('.yx-badge')).toHaveAttribute('data-tone', 'danger');
    expect(within(screen.getByRole('row', { name: /W-2/ })).getByText(/^Ends 1 Mar 2027$/)).toBeInTheDocument();
    expect(within(screen.getByRole('row', { name: /W-2/ })).queryByText(/Ended/)).toBeNull();
    expect(within(screen.getByRole('row', { name: /W-3/ })).queryByText(/Ends|Ended/)).toBeNull();
  });
});

describe('Document verification (PPL-27)', () => {
  const DOC: QueueDocument = { id: 'd1', personId: 'p1', person: 'Sneha Pillai', typeKey: 'pan_card', typeName: 'PAN card', sensitivity: 'confidential', status: 'uploaded', expiresOn: null, rejectReason: null, file: { name: 'pan.png', scanStatus: 'clean', size: 1000 }, uploadedAt: '2026-10-09T05:00:00Z', version: 2 };
  it('a file still being scanned offers nothing; Reject sends the reason to the person; Mark verified verifies', async () => {
    const onDecide = vi.fn(async () => undefined);
    const loadFile = vi.fn(async () => ({ url: 'blob:x', name: 'pan.png', type: 'image/png' }));
    wrap(<DocumentVerificationQueue rows={[]} live={{ state: 'ready', onRetry: vi.fn(), rows: [DOC, { ...DOC, id: 'd2', person: 'Asha Rao', file: { name: 'x.pdf', scanStatus: 'pending', size: 5 } }], loadFile, onDownload: vi.fn(), onDecide }} />);
    const asha = screen.getByRole('row', { name: /Asha Rao/ });
    expect(within(asha).queryByRole('button', { name: 'Review' })).toBeNull();
    expect(within(asha).getByText('Scanning')).toBeInTheDocument();
    await ue.click(within(screen.getByRole('row', { name: /Sneha Pillai/ })).getByRole('button', { name: 'Review' }));
    expect(loadFile).toHaveBeenCalledWith(DOC);
    let sheet = screen.getByRole('dialog');
    await ue.click(within(sheet).getByRole('button', { name: 'Reject' }));
    await ue.type(within(sheet).getByRole('textbox'), 'Upload the front side');
    await ue.click(within(sheet).getByRole('button', { name: 'Reject and ask to re-upload' }));
    expect(onDecide).toHaveBeenCalledWith(DOC, 'reject', 'Name does not match the record. Upload the front side');
    await ue.click(within(screen.getByRole('row', { name: /Sneha Pillai/ })).getByRole('button', { name: 'Review' }));
    sheet = screen.getByRole('dialog');
    await ue.click(within(sheet).getByRole('button', { name: 'Mark verified' }));
    expect(onDecide).toHaveBeenLastCalledWith(DOC, 'verify', undefined);
  });
});

describe('Org chart (PPL-02) and My team (PPL-08)', () => {
  const people = [{ id: 'p1', name: 'Ramesh Iyengar', role: 'Managing Director', department: 'Management', managerId: null }, { id: 'p2', name: 'Divya Raghunathan', role: 'Senior QA Engineer', department: 'Quality', managerId: 'p1' }];
  it('the date and the export are offered only when the page allows them', async () => {
    const onExportCsv = vi.fn();
    const { rerender } = render(<OrgChartScreen people={people} asOn={day('2026-10-20')} today={day('2026-10-20')} persona="emp" live={{ state: 'ready', onRetry: vi.fn(), companyName: 'Kaveri Foods', truncated: false }} />);
    expect(screen.queryByLabelText('View as on')).toBeNull();
    expect(screen.queryByRole('button', { name: /Export/ })).toBeNull();
    rerender(<OrgChartScreen people={people} asOn={day('2026-08-01')} today={day('2026-10-20')} live={{ state: 'ready', onRetry: vi.fn(), companyName: 'Kaveri Foods', truncated: false, onAsOn: vi.fn(), onExportCsv }} />);
    expect(screen.getByText(/^Showing the org as on 1 Aug 2026\./)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Position' })).toBeNull();
    await ue.click(screen.getByRole('button', { name: /Export/ }));
    await ue.click(await screen.findByRole('menuitem', { name: 'Spreadsheet (CSV)' }));
    expect(onExportCsv).toHaveBeenCalled();
  });

  it('the Position switch stays when nothing is open, and says why: a past date, or a company with no openings', async () => {
    const base = { state: 'ready' as const, onRetry: vi.fn(), companyName: 'Kaveri Foods', truncated: false, onAsOn: vi.fn(), positions: true };
    const { rerender } = render(<OrgChartScreen people={people} asOn={day('2026-08-01')} today={day('2026-10-20')} live={base} />);
    await ue.click(screen.getByRole('button', { name: 'Position' }));
    expect(screen.getByText('No open positions on this date. Openings show on today’s chart.')).toBeInTheDocument();
    rerender(<OrgChartScreen people={people} asOn={day('2026-10-20')} today={day('2026-10-20')} live={{ ...base, noPositionsText: 'No open positions for Kaveri Foods Pvt Ltd' }} />);
    await ue.click(screen.getByRole('button', { name: 'Position' }));
    expect(screen.getByText('No open positions for Kaveri Foods Pvt Ltd')).toBeInTheDocument();
  });

  it('My team: today and upcoming per person; a row opens the record; no Nudge', async () => {
    const onOpenMember = vi.fn();
    const onStartChange = vi.fn();
    wrap(<TeamPage members={[{ id: 'p2', name: 'Arjun Kulkarni', role: 'Quality Analyst', today: 'Present · in 9:05 am', upcoming: 'Probation ends 14 Nov' }]} approvals={[]} tasks={[]} today={day('2026-10-20')} live={{ state: 'ready', onRetry: vi.fn(), asOf: '20 Oct 2026, 10:21 am', onOpenMember, onStartChange, approvalsHref: '#', onReview: vi.fn(), onOpenTask: vi.fn() }} />);
    expect(screen.getByText('1 person · 1 present, 0 on leave, 0 late as of 20 Oct 2026, 10:21 am')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Nudge/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Request a hire' })).toBeNull();
    await ue.click(screen.getByRole('button', { name: 'Start a change' }));
    expect(onStartChange).toHaveBeenCalled();
  });

  it('My team: Nudge only for someone not checked in; Request a hire for who may raise a requisition', async () => {
    const onNudge = vi.fn();
    const onRequestHire = vi.fn();
    wrap(<TeamPage members={[{ id: 'p1', name: 'Kavya Reddy', role: 'Supervisor', today: 'Not checked in', upcoming: '' }, { id: 'p2', name: 'Arjun Kulkarni', role: 'Quality Analyst', today: 'Present · in 9:05 am', upcoming: '' }]} approvals={[]} tasks={[]} today={day('2026-10-20')} live={{ state: 'ready', onRetry: vi.fn(), asOf: null, approvalsHref: '#', onReview: vi.fn(), onOpenTask: vi.fn(), onNudge, onRequestHire }} />);
    expect(screen.getAllByRole('button', { name: /^Nudge/ })).toHaveLength(1);
    await ue.click(within(screen.getByRole('row', { name: /Kavya/ })).getByRole('button', { name: /^Nudge/ }));
    expect(onNudge).toHaveBeenCalledWith('p1');
    await ue.click(screen.getByRole('button', { name: 'Request a hire' }));
    expect(onRequestHire).toHaveBeenCalled();
  });
});

describe('Person record (PPL-03)', () => {
  const live = (o: Partial<LiveRecord>): LiveRecord => ({
    directoryHref: '/d', name: 'Arjun Kulkarni', role: 'Quality Analyst', department: 'Quality', location: 'Bengaluru head office', code: 'KF-0142', manager: 'Divya Raghunathan', joined: day('2024-07-01'), grade: 'G2', badges: [{ label: 'Active', tone: 'success' }], facts: [], events: [],
    personal: null, identity: null, pending: [], job: [['Designation', 'Quality Analyst']], scheduled: [], pastChanges: 1, pay: { kind: 'none', grantedBy: 'HR' }, time: null, documents: null, assets: null, history: null, asOf: null, onAsOf: vi.fn(), ...o,
  });
  it('a masked identifier asks the server for the full value, and the look is recorded', async () => {
    const reveal = vi.fn(async () => 'AKDPK4821M');
    wrap(<PersonWorkspace persona="hr" relation="other" today={day('2026-10-20')} live={live({ identity: [{ label: 'PAN', value: '•••• 821M', masked: '•••• 821M', cls: 'Confidential', mono: true, canReveal: true, reveal }, { label: 'Aadhaar', value: '•••• 1942', masked: '•••• 1942', cls: 'Special', mono: true, canReveal: false }] })} />);
    expect(screen.getByText('•••• 821M')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Show / })).toHaveLength(1);
    await ue.click(screen.getByRole('button', { name: /^Show PAN/ }));
    expect(reveal).toHaveBeenCalled();
    expect(await screen.findByText('AKDPK4821M')).toBeInTheDocument();
  });

  it('a manager without pay access sees why, and only the tabs the live record has', async () => {
    wrap(<PersonWorkspace persona="mgr" relation="team" today={day('2026-10-20')} live={live({})} />);
    expect(screen.getByText('Personal, identity and bank details are for Arjun, HR and payroll.')).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Learning' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Performance' })).toBeNull();
    await ue.click(screen.getByRole('tab', { name: 'Pay' }));
    expect(screen.getByText(/have access to pay details for Arjun Kulkarni/)).toBeInTheDocument();
  });

  it('pay: the table total is the header CTC, in whole rupees; empty cards say so', async () => {
    wrap(<PersonWorkspace persona="hr" relation="other" today={day('2026-10-20')} live={live({ pay: { kind: 'shown', ctc: 583200, currency: 'INR', from: day('2026-04-01'), lines: [{ label: 'Basic', monthly: 19440 }, { label: 'Special allowance', monthly: 28659.38 }, { label: 'Employer PF (12% of ₹15,000)', monthly: 500.62 }], outside: [{ label: 'Gratuity provision', monthly: 934.62 }], banks: [], lastNet: null, taxRegime: null } })} />);
    await ue.click(screen.getByRole('tab', { name: 'Pay' }));
    expect(screen.getAllByText('₹5,83,200')).toHaveLength(2);
    expect(screen.getByText('₹48,600')).toBeInTheDocument();
    expect(screen.queryByText(/\.\d\d$/)).toBeNull();
    expect(screen.getByText('No payslip yet.')).toBeInTheDocument();
    expect(screen.getByText('Not chosen for this tax year yet.')).toBeInTheDocument();
  });

  it('Additional details: label, class and value as the server sends them, "Not set" when empty, Edit only when given', async () => {
    const onEdit = vi.fn();
    const rows = [
      { label: 'Forklift licence number', value: 'TN70 2019 0004412', cls: 'Internal' as const, selfEdit: false },
      { label: 'T-shirt size', value: null, cls: 'Public' as const, selfEdit: false },
    ];
    const { unmount } = wrap(<PersonWorkspace persona="hr" relation="other" today={day('2026-10-20')} live={live({ custom: { rows, onEdit } })} />);
    const card = screen.getByRole('heading', { name: 'Additional details' }).closest('.yx-card') as HTMLElement;
    expect(within(card).getByText('TN70 2019 0004412')).toBeInTheDocument();
    expect(within(card).getByText('Not set')).toBeInTheDocument();
    expect(within(card).getByText('Internal')).toBeInTheDocument();
    await ue.click(within(card).getByRole('button', { name: 'Edit' }));
    expect(onEdit).toHaveBeenCalled();
    unmount();
    // A manager with read-only fields: no Edit; nothing to see: no card at all.
    const second = wrap(<PersonWorkspace persona="mgr" relation="team" today={day('2026-10-20')} live={live({ custom: { rows } })} />);
    expect(screen.getByText('Additional details')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    second.unmount();
    wrap(<PersonWorkspace persona="mgr" relation="team" today={day('2026-10-20')} live={live({ custom: { rows: [] } })} />);
    expect(screen.queryByText('Additional details')).toBeNull();
  });

  it('pay is shown only after "Show pay"', async () => {
    const onShow = vi.fn();
    wrap(<PersonWorkspace persona="hr" relation="other" today={day('2026-10-20')} live={live({ pay: { kind: 'ask', onShow } })} />);
    await ue.click(screen.getByRole('tab', { name: 'Pay' }));
    await ue.click(screen.getByRole('button', { name: 'Show pay' }));
    expect(onShow).toHaveBeenCalled();
  });
});

describe('Change action (PPL-04) and Scheduled (PPL-05)', () => {
  it('Start change waits for a person; a waiting change opens its review', async () => {
    const onStart = vi.fn();
    const onOpenWaiting = vi.fn();
    render(<ChangeActionSheet persona="hr" kind="Promotion" effective={day('2026-10-20')} today={day('2026-10-20')} live={{ state: 'ready', onRetry: vi.fn(), people: [{ id: 'p1', name: 'Arjun Kulkarni', role: 'Quality Analyst', department: 'Quality' }], waiting: [{ id: 'c1', name: 'Kavya Reddy', kind: 'Manager change', effective: day('2026-11-16'), note: 'raised 19 Oct 2026', canOpen: true }], onStart, onOpenWaiting }} />);
    await ue.click(screen.getByRole('button', { name: 'Start change' }));
    expect(screen.getByText('Choose the person.')).toBeInTheDocument();
    expect(onStart).not.toHaveBeenCalled();
    await ue.click(screen.getByRole('button', { name: 'Open' }));
    expect(onOpenWaiting).toHaveBeenCalledWith('c1');
  });

  it('an inter-entity transfer waits beside the job changes, counted in the heading; the design shows one (founder 28 Oct 2026)', async () => {
    const onOpenWaiting = vi.fn();
    render(<ChangeActionSheet persona="hr" kind="Promotion" effective={day('2026-10-20')} today={day('2026-10-20')} live={{ state: 'ready', onRetry: vi.fn(), people: [], waiting: [{ id: 'c1', name: 'Kavya Reddy', kind: 'Manager change', effective: day('2026-11-16'), note: 'raised 19 Oct 2026', canOpen: false }, { id: 'r1', name: 'Rahul Sharma', kind: 'Inter-entity transfer', effective: day('2026-11-01'), note: 'waiting for Lakshmi Venkatesan', canOpen: true }], onStart: vi.fn(), onOpenWaiting }} />);
    expect(screen.getByText('Waiting for approval (2)')).toBeInTheDocument();
    expect(screen.getByText('Rahul Sharma · Inter-entity transfer')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Open' }));
    expect(onOpenWaiting).toHaveBeenCalledWith('r1');
  });

  it('cancelling a scheduled change needs a reason of 5 characters', async () => {
    const onCancel = vi.fn(async () => undefined);
    render(<ScheduledChangesScreen rows={[{ id: 's1', name: 'Arjun Kulkarni', code: 'KF-0142', type: 'Promotion', effective: day('2026-11-01'), summary: 'Quality Lead · G3', raisedBy: '', status: 'Scheduled' }]} today={day('2026-10-20')} live={{ state: 'ready', onRetry: vi.fn(), onEdit: vi.fn(), onOpen: vi.fn(), onCancel }} />);
    await ue.click(screen.getByRole('button', { name: /More actions|Actions/ }));
    await ue.click(await screen.findByRole('menuitem', { name: 'Cancel change' }));
    const dialog = screen.getByRole('dialog');
    await ue.type(within(dialog).getByRole('textbox'), 'Not');
    await ue.click(within(dialog).getByRole('button', { name: 'Cancel change' }));
    expect(within(dialog).getByText('Enter a reason of at least 5 characters.')).toBeInTheDocument();
    expect(onCancel).not.toHaveBeenCalled();
    await ue.type(within(dialog).getByRole('textbox'), ' now');
    await ue.click(within(dialog).getByRole('button', { name: 'Cancel change' }));
    await waitFor(() => expect(onCancel).toHaveBeenCalledWith('s1', 'Not now'));
  });
});
