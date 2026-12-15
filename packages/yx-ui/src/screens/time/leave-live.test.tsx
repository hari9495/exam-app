import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { YxI18nProvider } from '../../i18n';
import { LeaveCardScreen, LeaveHomePhone, LeaveHomeScreen, TeamLeaveCalendarPhone, TeamLeaveCalendarScreen, type LiveLeaveCard, type LiveLeaveHome, type LiveTeamLeave } from './leave';
import type { HrBalances, LeavePlan, MyLeave, TeamCalendar } from './live/types';

// The designed leave screens (TIM-17 … TIM-23) with the live app's data: what /yx/time/leave, /team and /balances do.

const ue = userEvent.setup({ pointerEventsCheck: 0 });

const EL = { id: 'el', code: 'EL', name: 'Earned leave', colour: 'blue', medical: false };
const LEAVE: MyLeave = {
  employee: { id: 'e1', name: 'Arjun Kulkarni', code: 'KF-0142' },
  today: '2026-10-09',
  year: { start: '2026-01-01', end: '2026-12-31' },
  balances: [
    { leaveTypeId: 'el', code: 'EL', name: 'Earned leave', kind: 'earned', colour: 'blue', paid: true, hasBalance: true, balance: 21, pending: 2, available: 19, takenThisYear: 0, entitlement: 18, negativeLimit: 0 },
    { leaveTypeId: 'lop', code: 'LOP', name: 'Leave without pay', kind: 'lop', colour: 'grey', paid: false, hasBalance: false, balance: 0, pending: 0, available: 0, takenThisYear: 2, entitlement: null, negativeLimit: 0 },
  ],
  requests: [
    { id: 'r1', employeeId: 'e1', type: EL, from: '2026-10-20', to: '2026-10-21', fromHalf: 'full', toHalf: 'full', days: 2, status: 'pending', certificate: 'none', reason: 'Family function', createdAt: '2026-10-01T05:00:00Z', decidedAt: null },
    { id: 'r2', employeeId: 'e1', type: EL, from: '2026-09-22', to: '2026-09-22', fromHalf: 'full', toHalf: 'full', days: 1, status: 'approved', certificate: 'none', reason: null, createdAt: '2026-09-01T05:00:00Z', decidedAt: '2026-09-02T05:00:00Z' },
  ],
  holidays: {
    calendar: { id: 'c', name: 'Bengaluru holidays', optionalLimit: 1 },
    list: [
      { id: 'h1', on: '2026-11-09', name: 'Balipadyami', kind: 'festival', halfDay: false },
      { id: 'o1', on: '2026-11-24', name: 'Karthigai Deepam', kind: 'optional', halfDay: false, chosen: false },
      { id: 'o2', on: '2026-12-24', name: 'Christmas Eve', kind: 'optional', halfDay: false, chosen: false },
    ],
  },
};
const PLAN: LeavePlan = { type: { id: 'el', code: 'EL', name: 'Earned leave', kind: 'earned', rules: { certificateAfterDays: null, medical: false, halfDays: true } }, days: [], total: 2, holidaysExcluded: 0, sandwichDays: 0, balance: null, balanceAfter: 17, othersOff: 1, certificateNeeded: false, blocks: [], warnings: [] };

const home = (over: Partial<LiveLeaveHome> = {}): LiveLeaveHome => ({
  state: 'ready',
  data: LEAVE,
  onPreview: vi.fn(async () => PLAN),
  onApply: vi.fn(async () => ({})),
  onWithdraw: vi.fn(async () => ({})),
  onCancel: vi.fn(async () => ({})),
  onChooseHoliday: vi.fn(async () => ({})),
  onFindPeople: vi.fn(async () => []),
  ...over,
});
const typeDate = async (field: HTMLElement, text: string) => {
  await ue.clear(field);
  await ue.type(field, text);
  await ue.tab();
};

describe('My leave (TIM-17 live)', () => {
  it('shows what is free to apply for, "taken this year" for unpaid leave, and each request with its actions', () => {
    render(<LeaveHomeScreen live={home()} />);
    expect(screen.getByText('19')).toBeInTheDocument();
    expect(screen.getByText(/days taken this year/)).toBeInTheDocument();
    const list = screen.getByRole('list', { name: 'My leave requests' });
    expect(within(list).getByRole('button', { name: 'Withdraw' })).toBeInTheDocument();
    expect(within(list).getByRole('button', { name: 'Ask to cancel' })).toBeInTheDocument();
    expect(screen.getByText('Balipadyami')).toBeInTheDocument();
  });

  it('loading, could not load (with retry) and no access are the design’s states', async () => {
    const onRetry = vi.fn();
    const { rerender } = render(<LeaveHomeScreen live={home({ state: 'loading', data: null })} />);
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    rerender(<LeaveHomeScreen live={home({ state: 'error', data: null, onRetry })} />);
    await ue.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalled();
    rerender(<LeaveHomeScreen live={home({ state: 'no-access', data: null })} />);
    expect(screen.queryByRole('button', { name: 'Apply leave' })).toBeNull();
  });

  it('a new joiner sees no requests yet with Apply leave', () => {
    render(<LeaveHomeScreen live={home({ data: { ...LEAVE, requests: [] } })} />);
    expect(screen.getByText('No leave requests yet')).toBeInTheDocument();
  });

  it('asked to apply while already on the page (Ctrl K, N L), the sheet opens', () => {
    const { rerender } = render(<LeaveHomeScreen live={home()} />);
    expect(screen.queryByRole('dialog', { name: 'Apply leave' })).toBeNull();
    rerender(<LeaveHomeScreen live={home({ startApplying: true })} />);
    expect(screen.getByRole('dialog', { name: 'Apply leave' })).toBeInTheDocument();
  });
});

describe('Apply leave (TIM-18 live)', () => {
  it('no errors while typing; Send too early shows what to fix; the summary comes from the server; Send calls the API', async () => {
    const live = home({ startApplying: true });
    render(<LeaveHomeScreen live={live} />);
    const sheet = screen.getByRole('dialog', { name: 'Apply leave' });
    expect(within(sheet).queryByText('Choose the first day.')).toBeNull();
    const send = within(sheet).getByRole('button', { name: 'Send request' });
    expect(send).not.toBeDisabled();
    await ue.click(send);
    expect(within(sheet).getAllByText('Choose the first day.').length).toBeGreaterThan(0);
    expect(live.onApply).not.toHaveBeenCalled();
    await typeDate(within(sheet).getByLabelText(/^From/), '20 Oct 2026');
    await typeDate(within(sheet).getByLabelText(/^To/), '21 Oct 2026');
    await waitFor(() => expect(live.onPreview).toHaveBeenCalledWith({ leaveTypeId: 'el', from: '2026-10-20', to: '2026-10-21', fromHalf: 'full', toHalf: 'full' }));
    const summary = within(sheet).getByRole('region', { name: 'Leave summary' });
    expect(await within(summary).findByText('1 other is off then')).toBeInTheDocument();
    expect(within(summary).getByText('Balance after').nextSibling?.textContent).toBe('17');
    await ue.click(send);
    await waitFor(() => expect(live.onApply).toHaveBeenCalledWith(expect.objectContaining({ leaveTypeId: 'el', from: '2026-10-20', to: '2026-10-21' })));
  });

  it('the rules refuse the dates: the reason shows on Send and nothing is sent', async () => {
    const live = home({ startApplying: true, onPreview: vi.fn(async () => ({ ...PLAN, blocks: ['Earned leave needs 3 days’ notice.'] })) });
    render(<LeaveHomeScreen live={live} />);
    const sheet = screen.getByRole('dialog', { name: 'Apply leave' });
    await typeDate(within(sheet).getByLabelText(/^From/), '10 Oct 2026');
    await within(sheet).findByText('1 other is off then');
    await ue.click(within(sheet).getByRole('button', { name: 'Send request' }));
    expect(within(sheet).getAllByText('Earned leave needs 3 days’ notice.').length).toBeGreaterThan(0);
    expect(live.onApply).not.toHaveBeenCalled();
  });

  it('a certificate is asked for when the rules need one, and the server’s refusal stays in the sheet', async () => {
    const live = home({ startApplying: true, onPreview: vi.fn(async () => ({ ...PLAN, certificateNeeded: true })), onApply: vi.fn(async () => Promise.reject(new Error('You already have leave on 20 Oct 2026.'))) });
    render(<LeaveHomeScreen live={live} />);
    const sheet = screen.getByRole('dialog', { name: 'Apply leave' });
    await typeDate(within(sheet).getByLabelText(/^From/), '20 Oct 2026');
    await within(sheet).findByText('I will give a certificate to HR');
    await ue.click(within(sheet).getByRole('button', { name: 'Send request' }));
    expect(within(sheet).getAllByText('Tick that you will give a certificate to HR.').length).toBeGreaterThan(0);
    await ue.click(within(sheet).getByRole('checkbox', { name: /I will give a certificate/ }));
    await ue.click(within(sheet).getByRole('button', { name: 'Send request' }));
    expect(await within(sheet).findByText('You already have leave on 20 Oct 2026.')).toBeInTheDocument();
  });
});

describe('Leave request (TIM-19 live)', () => {
  it('asking to cancel approved leave needs a reason, then sends it', async () => {
    const live = home();
    render(<LeaveHomeScreen live={live} />);
    await ue.click(within(screen.getByRole('list', { name: 'My leave requests' })).getByRole('button', { name: 'Ask to cancel' }));
    const dialog = screen.getByRole('dialog', { name: /Ask to cancel/ });
    await ue.click(within(dialog).getByRole('button', { name: 'Ask to cancel' }));
    expect(within(dialog).getByText('Say why you are cancelling.')).toBeInTheDocument();
    expect(live.onCancel).not.toHaveBeenCalled();
    await ue.type(within(dialog).getByLabelText(/Why/), 'Trip called off');
    await ue.click(within(dialog).getByRole('button', { name: 'Ask to cancel' }));
    await waitFor(() => expect(live.onCancel).toHaveBeenCalledWith('r2', 'Trip called off'));
  });

  it('Sent back for changes: the note shows; Change and send again starts from the request and resends it; refused, it says why', async () => {
    const back = { id: 'r3', employeeId: 'e1', type: EL, from: '2026-11-09', to: '2026-11-10', fromHalf: 'full' as const, toHalf: 'full' as const, days: 2, status: 'sent_back' as const, certificate: 'none' as const, reason: 'Cousin wedding', createdAt: '2026-10-01T05:00:00Z', decidedAt: '2026-10-02T05:00:00Z', sentBack: { reason: 'The audit runs that week. Move it by a week?', by: 'Kavya Rao', at: '2026-10-02T05:00:00Z' } };
    const onResend = vi.fn().mockRejectedValueOnce(new Error('You already have leave on 16 Nov 2026.')).mockResolvedValueOnce({});
    const live = home({ onResend, data: { ...LEAVE, requests: [back, ...LEAVE.requests] } });
    render(<LeaveHomeScreen live={live} />);
    const list = screen.getByRole('list', { name: 'My leave requests' });
    expect(within(list).getByText('Sent back for changes')).toBeInTheDocument();
    await ue.click(within(list).getAllByRole('button', { name: 'View' })[0]!);
    const drawer = await screen.findByRole('dialog', { name: /Earned leave · Arjun Kulkarni/ });
    expect(within(drawer).getByText('Kavya Rao sent it back for changes')).toBeInTheDocument();
    expect(within(drawer).getByText('The audit runs that week. Move it by a week?')).toBeInTheDocument();
    await ue.click(within(drawer).getByRole('button', { name: 'Change and send again' }));
    const sheet = await screen.findByRole('dialog', { name: 'Change and send again' });
    expect(within(sheet).getByText('Kavya Rao asked for changes')).toBeInTheDocument();
    await typeDate(within(sheet).getByLabelText(/^From/), '16 Nov 2026');
    await typeDate(within(sheet).getByLabelText(/^To/), '17 Nov 2026');
    await within(sheet).findByText('1 other is off then');
    await ue.click(within(sheet).getByRole('button', { name: 'Send again' }));
    // Negative: the server refuses (overlap): the reason stays in the sheet.
    expect(await within(sheet).findByText('You already have leave on 16 Nov 2026.')).toBeInTheDocument();
    await ue.click(within(sheet).getByRole('button', { name: 'Send again' }));
    await waitFor(() => expect(onResend).toHaveBeenLastCalledWith('r3', expect.objectContaining({ leaveTypeId: 'el', from: '2026-11-16', to: '2026-11-17', reason: 'Cousin wedding' })));
    expect(live.onApply).not.toHaveBeenCalled();
  });

  it('a withdraw the server refuses says why', async () => {
    const live = home({ onWithdraw: vi.fn(async () => Promise.reject(new Error('This request was approved a moment ago; cancel it instead.'))) });
    render(<LeaveHomeScreen live={live} />);
    await ue.click(within(screen.getByRole('list', { name: 'My leave requests' })).getByRole('button', { name: 'Withdraw' }));
    await ue.click(screen.getByRole('button', { name: 'Withdraw request' }));
    expect(await screen.findByText('This request was approved a moment ago; cancel it instead.')).toBeInTheDocument();
  });
});

describe('Copilot Edit (part 2)', () => {
  it('Apply leave opens filled in from the card; the person sends it; an unknown type starts empty', async () => {
    const live = home({ startApplying: true, startDraft: { leaveTypeId: 'el', from: '2026-10-20', to: '2026-10-21', reason: 'Cousin wedding' } });
    const { unmount } = render(<LeaveHomeScreen live={live} />);
    const sheet = screen.getByRole('dialog', { name: 'Apply leave' });
    await waitFor(() => expect(live.onPreview).toHaveBeenCalledWith({ leaveTypeId: 'el', from: '2026-10-20', to: '2026-10-21', fromHalf: 'full', toHalf: 'full' }));
    expect(within(sheet).getByRole('textbox', { name: /Reason/ })).toHaveValue('Cousin wedding');
    expect(live.onApply).not.toHaveBeenCalled();
    await within(sheet).findByText('1 other is off then');
    await ue.click(within(sheet).getByRole('button', { name: 'Send request' }));
    await waitFor(() => expect(live.onApply).toHaveBeenCalledWith(expect.objectContaining({ leaveTypeId: 'el', from: '2026-10-20', to: '2026-10-21', reason: 'Cousin wedding' })));
    unmount();
    const other = home({ startApplying: true, startDraft: { leaveTypeId: 'gone', from: '2026-10-20', to: '2026-10-21' } });
    render(<LeaveHomeScreen live={other} />);
    await ue.click(within(screen.getByRole('dialog', { name: 'Apply leave' })).getByRole('button', { name: 'Send request' }));
    expect(screen.getAllByText('Choose the first day.').length).toBeGreaterThan(0);
  });

  it('withdraw: the request opens with Withdraw asked; the person confirms; an unknown id opens nothing', async () => {
    const live = home({ startOpen: 'r1' });
    const { unmount } = render(<LeaveHomeScreen live={live} />);
    await ue.click(await screen.findByRole('button', { name: 'Withdraw request' }));
    await waitFor(() => expect(vi.mocked(live.onWithdraw).mock.calls[0]?.[0]).toBe('r1'));
    unmount();
    render(<LeaveHomeScreen live={home({ startOpen: 'nope' })} />);
    expect(screen.queryByRole('button', { name: 'Withdraw request' })).toBeNull();
  });
});

describe('Optional holidays (TIM-23 live)', () => {
  it('at the limit the others lock with the reason; Save sends the choice', async () => {
    const live = home();
    render(<LeaveHomeScreen live={live} />);
    await ue.click(screen.getByRole('button', { name: /Optional holidays · 0 chosen · 1 left/ }));
    const sheet = screen.getByRole('dialog', { name: 'Optional holidays' });
    await ue.click(within(sheet).getByRole('checkbox', { name: /Karthigai Deepam/ }));
    expect(within(sheet).getByRole('checkbox', { name: /Christmas Eve/ })).toBeDisabled();
    expect(within(sheet).getByText('Limit reached · untick one to swap')).toBeInTheDocument();
    await ue.click(within(sheet).getByRole('button', { name: 'Save choices' }));
    await waitFor(() => expect(live.onChooseHoliday).toHaveBeenCalledWith('o1', true));
  });
});

const CAL: TeamCalendar = {
  from: '2026-10-12',
  to: '2026-10-25',
  scope: 'team',
  people: [{ id: 'a', name: 'Kavya Reddy', code: null, me: false, holidays: [], days: [{ on: '2026-10-12', part: 'full', status: 'pending', code: 'SL', colour: 'orange', name: 'Sick leave' }, { on: '2026-10-13', part: 'full', status: 'pending', code: 'SL', colour: 'orange', name: 'Sick leave' }] }],
};
const team = (over: Partial<LiveTeamLeave> = {}): LiveTeamLeave => ({ state: 'ready', data: CAL, onRange: vi.fn(), approvalsHref: '/yx/approvals', onNavigate: vi.fn(), ...over });

describe('Leave calendar (TIM-20 live)', () => {
  it('marks waiting leave; Review goes to Approvals; the week arrows ask for the next range', async () => {
    const live = team();
    render(<TeamLeaveCalendarScreen live={live} />);
    expect(screen.getAllByLabelText(/Kavya Reddy, .*Sick leave · pending approval/).length).toBe(2);
    await ue.click(screen.getByRole('button', { name: 'Review' }));
    expect(live.onNavigate).toHaveBeenCalledWith('/yx/approvals');
    await ue.click(screen.getByRole('button', { name: 'Next week' }));
    expect(live.onRange).toHaveBeenCalledWith('2026-10-19', '2026-11-01');
  });

  // Batch C item 15 (answer 2509): attendance dots for the manager's own team, with the legend; a dot opens the day card.
  it('dots and legend for the people the server marks as the team; a dot opens their day card; none without attendance', async () => {
    const onOpenDay = vi.fn();
    const withDots: TeamCalendar = { ...CAL, people: [{ ...CAL.people[0]!, attendance: [{ on: '2026-10-14', dot: 'late' }, { on: '2026-10-15', dot: 'remote' }] }, { id: 'b', name: 'Ravi Kumar', code: null, me: false, holidays: [], days: [] }] };
    render(<TeamLeaveCalendarScreen live={team({ data: withDots, onOpenDay })} />);
    const legend = screen.getByRole('list', { name: 'Legend' });
    expect(within(legend).getByText('Late')).toBeInTheDocument();
    expect(within(legend).getByText('Worked from home')).toBeInTheDocument();
    expect(within(legend).queryByText('Absent')).toBeNull();
    await ue.click(screen.getByRole('button', { name: /Kavya Reddy, .*: Late\. Open the day card/ }));
    expect(onOpenDay).toHaveBeenCalledWith('a', '2026-10-14');
    expect(screen.queryByRole('button', { name: /Ravi Kumar, .*Open the day card/ })).toBeNull();
  });

  it('only dots (no leave) still shows the calendar, not "No one is away"', () => {
    render(<TeamLeaveCalendarScreen live={team({ data: { ...CAL, people: [{ ...CAL.people[0]!, days: [], attendance: [{ on: '2026-10-14', dot: 'present' }] }] } })} />);
    expect(screen.queryByText(/No one is away/)).toBeNull();
    expect(within(screen.getByRole('list', { name: 'Legend' })).getByText('Present')).toBeInTheDocument();
  });

  it('no one away shows the empty state with the next range; no people says so', async () => {
    const live = team({ data: { ...CAL, people: [{ ...CAL.people[0]!, days: [] }] } });
    const { rerender } = render(<TeamLeaveCalendarScreen live={live} />);
    expect(screen.getByText(/No one is away/)).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Next 2 weeks' }));
    expect(live.onRange).toHaveBeenCalledWith('2026-10-26', '2026-11-08');
    rerender(<TeamLeaveCalendarScreen live={team({ data: { ...CAL, people: [] } })} />);
    expect(screen.getByText('No one to show')).toBeInTheDocument();
  });
});

const HR: HrBalances = {
  types: [{ id: 'el', code: 'EL', name: 'Earned leave', kind: 'earned' }],
  people: [
    { employeeId: 'p1', name: 'Meera Krishnan', code: 'KF-0007', canAdjust: true, balances: [LEAVE.balances[0]!] },
    { employeeId: 'p2', name: 'Ravi Kumar', code: 'KF-0008', canAdjust: false, balances: [LEAVE.balances[0]!] },
  ],
};
const card = (over: Partial<LiveLeaveCard> = {}): LiveLeaveCard => ({
  state: 'ready',
  data: HR,
  onLedger: vi.fn(async () => [{ id: 'l1', on: '2026-01-01', type: 'EL', kind: 'accrual', days: 18, reason: '2026 credit' }]),
  onAdjust: vi.fn(async () => ({})),
  ...over,
});

describe('Leave card (TIM-21 HR live)', () => {
  it('shows the first person’s card and ledger; Adjust too early shows the field errors; a filled one posts a signed number', async () => {
    const live = card();
    render(<LeaveCardScreen live={live} />);
    expect(screen.getByRole('heading', { name: 'Leave card · Meera Krishnan' })).toBeInTheDocument();
    expect(await screen.findByText(/Credited \+18 EL · 2026 credit/)).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Adjust balance' }));
    const dialog = screen.getByRole('dialog', { name: 'Adjust balance' });
    const post = within(dialog).getByRole('button', { name: 'Post adjustment' });
    expect(post).not.toBeDisabled();
    await ue.click(post);
    expect(within(dialog).getByText('Enter the days.')).toBeInTheDocument();
    expect(live.onAdjust).not.toHaveBeenCalled();
    await ue.click(within(dialog).getByRole('radio', { name: 'Deduct' }));
    await ue.type(within(dialog).getByLabelText(/^Days/), '1.5');
    await ue.type(within(dialog).getByLabelText(/^Reason/), 'Leave taken without applying');
    await ue.click(post);
    await waitFor(() => expect(live.onAdjust).toHaveBeenCalledWith('p1', { leaveTypeId: 'el', days: -1.5, reason: 'Leave taken without applying' }));
  });

  it('HR who can only read gets no Adjust; the server’s refusal shows in the dialog', async () => {
    const { unmount } = render(<LeaveCardScreen live={card({ data: { ...HR, people: [HR.people[1]!] } })} />);
    expect(screen.queryByRole('button', { name: 'Adjust balance' })).toBeNull();
    unmount();
    render(<LeaveCardScreen live={card({ onAdjust: vi.fn(async () => Promise.reject(new Error('October is locked.'))) })} />);
    await ue.click(screen.getByRole('button', { name: 'Adjust balance' }));
    const dialog = screen.getByRole('dialog', { name: 'Adjust balance' });
    await ue.type(within(dialog).getByLabelText(/^Days/), '1');
    await ue.type(within(dialog).getByLabelText(/^Reason/), 'Comp-off agreed');
    await ue.click(within(dialog).getByRole('button', { name: 'Post adjustment' }));
    expect(await within(dialog).findByText('October is locked.')).toBeInTheDocument();
  });

  it('no one in scope says so', () => {
    render(<LeaveCardScreen live={card({ data: { ...HR, people: [] } })} />);
    expect(screen.getByText('No one to show')).toBeInTheDocument();
  });
});

describe('answer 2760: peers away (live)', () => {
  it('shows each day with the names of peers away, and only "away"', () => {
    render(<LeaveHomeScreen live={home({ peers: { data: { from: '2026-11-26', to: '2026-12-09', peers: 3, days: [{ on: '2026-11-27', names: ['Ravi Kumar', 'Meera Krishnan'] }] } } })} />);
    const list = screen.getByRole('list', { name: 'Peers away' });
    expect(within(list).getByText('Ravi Kumar, Meera Krishnan · away')).toBeInTheDocument();
    expect(within(list).queryByText(/leave|Sick|Casual|half|:/i)).not.toBeInTheDocument();
  });

  it('negative: no peers, or none away, say so; no data shows no card', () => {
    const { unmount } = render(<LeaveHomeScreen live={home({ peers: { data: { from: '2026-11-26', to: '2026-12-09', peers: 0, days: [] } } })} />);
    expect(screen.getByText('No one else has your manager.')).toBeInTheDocument();
    unmount();
    const second = render(<LeaveHomeScreen live={home({ peers: { data: { from: '2026-11-26', to: '2026-12-09', peers: 2, days: [] } } })} />);
    expect(screen.getByText('None of your peers is away in the next two weeks.')).toBeInTheDocument();
    second.unmount();
    render(<LeaveHomeScreen live={home()} />);
    expect(screen.queryByText('Peers away')).not.toBeInTheDocument();
  });
});

// T2-H (answer 2741): My leave on a phone with the same data, sheets and calls.
describe('My leave phone (live)', () => {
  it('balances, my requests with their actions and holidays; Apply leave opens the live sheet', async () => {
    render(<LeaveHomePhone live={home()} />);
    expect(screen.getByText('19')).toBeInTheDocument();
    const list = screen.getByRole('list', { name: 'My leave requests' });
    expect(within(list).getByRole('button', { name: 'Withdraw' })).toBeInTheDocument();
    expect(screen.getByText('Balipadyami')).toBeInTheDocument();
    await ue.click(screen.getAllByRole('button', { name: 'Apply leave' })[0]);
    expect(screen.getByRole('dialog', { name: 'Apply leave' })).toBeInTheDocument();
  });

  it('Send too early shows what to fix and sends nothing; error offers a retry', async () => {
    const l = home({ startApplying: true });
    const { unmount } = render(<LeaveHomePhone live={l} />);
    const sheet = screen.getByRole('dialog', { name: 'Apply leave' });
    await ue.click(within(sheet).getByRole('button', { name: 'Send request' }));
    expect(within(sheet).getAllByText('Choose the first day.').length).toBeGreaterThan(0);
    expect(l.onApply).not.toHaveBeenCalled();
    unmount();
    const onRetry = vi.fn();
    render(<LeaveHomePhone live={home({ state: 'error', data: null, onRetry })} />);
    await ue.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalled();
  });
});

// T2-G 84b (answer 2743): My leave in Hindi for a Hindi reader; English otherwise.
describe('T2-G 84b: My leave in Hindi', () => {
  it('a Hindi reader sees the page words and statuses in Hindi', () => {
    render(<YxI18nProvider locale="hi"><LeaveHomeScreen live={home()} /></YxI18nProvider>);
    expect(screen.getByRole('heading', { name: 'मेरी छुट्टी', level: 1 })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /छुट्टी के लिए आवेदन करें/ }).length).toBeGreaterThan(0);
    expect(screen.getByText('आने वाली छुट्टियाँ')).toBeInTheDocument();
  });
  it('negative: English without the provider', () => {
    render(<LeaveHomeScreen live={home()} />);
    expect(screen.getByRole('heading', { name: 'My leave', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('Upcoming holidays')).toBeInTheDocument();
  });
});

// T2-G 84b (2911): the dialogs, drawers and cards opened from My leave in Hindi; English without the reader language.
describe('T2-G 84b: My leave dialogs and cards in Hindi', () => {
  const hi = (live = home()) => render(<YxI18nProvider locale="hi"><LeaveHomeScreen live={live} /></YxI18nProvider>);
  it('the balance cards and Apply leave read in Hindi', async () => {
    hi();
    expect(screen.getByText(/दिन इस साल लिए/)).toBeInTheDocument();
    await ue.click(screen.getAllByRole('button', { name: 'छुट्टी के लिए आवेदन करें' })[0]!);
    const drawer = await screen.findByRole('dialog', { name: 'छुट्टी के लिए आवेदन करें' });
    expect(within(drawer).getByText('छुट्टी का प्रकार')).toBeInTheDocument();
    expect(within(drawer).getByRole('button', { name: 'अनुरोध भेजें' })).toBeInTheDocument();
  });
  it('the request drawer and the cancel dialog read in Hindi; the reason is still required', async () => {
    const live = home();
    hi(live);
    await ue.click(within(screen.getByRole('list', { name: 'मेरे छुट्टी अनुरोध' })).getByRole('button', { name: 'रद्द करने को कहें' }));
    const dialog = screen.getByRole('dialog', { name: /मंज़ूर छुट्टी रद्द करने को कहें/ });
    await ue.click(within(dialog).getByRole('button', { name: 'रद्द करने को कहें' }));
    expect(within(dialog).getByText('बताएँ कि आप क्यों रद्द कर रहे हैं।')).toBeInTheDocument();
    expect(live.onCancel).not.toHaveBeenCalled();
  });
  it('negative: the same dialogs stay English without the reader language', async () => {
    render(<LeaveHomeScreen live={home()} />);
    await ue.click(screen.getAllByRole('button', { name: 'Apply leave' })[0]!);
    expect(await screen.findByRole('dialog', { name: 'Apply leave' })).toBeInTheDocument();
  });
});

// 2911: My leave on a phone reads the same Hindi words.
describe('T2-G 84b: LeaveHomePhone in Hindi', () => {
  it('a Hindi reader sees the phone page in Hindi', () => {
    render(<YxI18nProvider locale="hi"><LeaveHomePhone live={home()} /></YxI18nProvider>);
    expect(screen.getByRole('heading', { name: 'छुट्टी', level: 1 })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'छुट्टी के लिए आवेदन करें' }).length).toBeGreaterThan(0);
    expect(screen.getByText('आने वाली छुट्टियाँ')).toBeInTheDocument();
  });
  it('negative: English without the reader language', () => {
    render(<LeaveHomePhone live={home()} />);
    expect(screen.getByRole('heading', { name: 'Leave', level: 1 })).toBeInTheDocument();
  });
});

// T2-H (answer 2741): who is away on a phone, the same calendar call; Review goes to Approvals.
describe("Who's away phone (TIM-20 phone, live)", () => {
  it('waiting leave has Review; Next 2 weeks asks for the next range; nobody away says so', async () => {
    const live = team();
    const { unmount } = render(<TeamLeaveCalendarPhone live={live} />);
    expect(screen.getByText(/Kavya Reddy/)).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Review' }));
    expect(live.onNavigate).toHaveBeenCalledWith('/yx/approvals');
    await ue.click(screen.getByRole('button', { name: 'Next 2 weeks' }));
    expect(live.onRange).toHaveBeenCalledWith('2026-10-12', '2026-11-08');
    unmount();
    render(<TeamLeaveCalendarPhone live={team({ data: { ...CAL, people: [{ ...CAL.people[0]!, days: [] }] } })} />);
    expect(screen.getByText(/No one is away/)).toBeInTheDocument();
  });
});

// T2-G 2913: optional holidays in Hindi; English without the reader language.
describe('T2-G 2913: optional holidays in Hindi', () => {
  it('a Hindi reader: the sheet, its limit reason and its count in Hindi', async () => {
    render(<YxI18nProvider locale="hi"><LeaveHomeScreen live={home()} /></YxI18nProvider>);
    await ue.click(screen.getByRole('button', { name: /वैकल्पिक छुट्टियाँ · 0 चुनी · 1 बाकी/ }));
    const sheet = screen.getByRole('dialog', { name: 'वैकल्पिक छुट्टियाँ' });
    await ue.click(within(sheet).getByRole('checkbox', { name: /Karthigai Deepam/ }));
    expect(within(sheet).getByText('सीमा पूरी · बदलने के लिए एक हटाएँ')).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'चुनाव सहेजें' })).toBeInTheDocument();
  });
});

// 3013: the me-vs-team strip on the phone (the same data as the desk page), only for a team of 3 or more others.
describe('3013: me vs my team on the phone My leave', () => {
  const insights = (team: number | null) => ({ data: { year: 2026, compare: { hoursPerDay: { me: 8, team: 8, teamSize: 4 }, leaveDays: { me: 3, team, teamSize: team === null ? 2 : 4 } }, usage: { me: { types: [], months: [] }, team: null } } });

  it('shows my leave days and the team average, the strip only (no chart)', () => {
    render(<LeaveHomePhone live={home({ insights: insights(4.5) })} />);
    const strip = screen.getByLabelText('Leave taken this year');
    expect(strip).toHaveTextContent('You 3 days');
    expect(strip).toHaveTextContent('Team average 4.5 days (4 others)');
    expect(screen.queryByText(/Leave taken in 2026/)).not.toBeInTheDocument();
  });

  it('no strip for a small team or with the setting off', () => {
    const { unmount } = render(<LeaveHomePhone live={home({ insights: insights(null) })} />);
    expect(screen.queryByLabelText('Leave taken this year')).not.toBeInTheDocument();
    unmount();
    render(<LeaveHomePhone live={home({ insights: { data: { year: 2026, compare: null, usage: { me: { types: [], months: [] }, team: null } } } })} />);
    expect(screen.queryByLabelText('Leave taken this year')).not.toBeInTheDocument();
  });
});

// Answer 3299 (b) / (c): a quarter day or hours of one day, only when the type allows it.
describe('My leave: quarter days and hours (answer 3299)', () => {
  const PART: LeavePlan = { ...PLAN, type: { ...PLAN.type, rules: { ...PLAN.type.rules, quarterDays: true, inHours: true, hoursPerDay: 8 } } };
  it('a quarter of the day and 3 hours are sent with the one-day request', async () => {
    const live = home({ startApplying: true, onPreview: vi.fn(async () => PART) });
    render(<LeaveHomeScreen live={live} />);
    const sheet = screen.getByRole('dialog', { name: 'Apply leave' });
    await typeDate(within(sheet).getByLabelText(/^From/), '20 Oct 2026');
    await typeDate(within(sheet).getByLabelText(/^To/), '20 Oct 2026');
    await ue.click(await within(sheet).findByRole('combobox', { name: 'Part of the day' }));
    await ue.click(await screen.findByRole('option', { name: 'A quarter of the day' }));
    await waitFor(() => expect(live.onPreview).toHaveBeenCalledWith(expect.objectContaining({ from: '2026-10-20', to: '2026-10-20', dayPortion: 0.25 })));
    await ue.type(within(sheet).getByLabelText(/^Hours/), '3');
    await waitFor(() => expect(live.onPreview).toHaveBeenCalledWith(expect.objectContaining({ hours: 3 })));
    expect(live.onPreview).not.toHaveBeenCalledWith(expect.objectContaining({ hours: 3, dayPortion: 0.25 }));
  });

  it('a type without them offers no quarter day and no hours (negative)', async () => {
    const live = home({ startApplying: true });
    render(<LeaveHomeScreen live={live} />);
    const sheet = screen.getByRole('dialog', { name: 'Apply leave' });
    await typeDate(within(sheet).getByLabelText(/^From/), '20 Oct 2026');
    await typeDate(within(sheet).getByLabelText(/^To/), '20 Oct 2026');
    await ue.click(await within(sheet).findByRole('combobox', { name: 'Part of the day' }));
    expect(await screen.findByRole('option', { name: 'First half only' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'A quarter of the day' })).toBeNull();
    expect(within(sheet).queryByLabelText(/^Hours/)).toBeNull();
  });
});
