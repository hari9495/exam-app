import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { CapacityPlannerScreen } from './delivery';
import { ProctorPlannerScreen } from './live';
import { plannerGrid, shortBy, type LiveProctorPlanner, type PlannerSlot } from './planner-live';
import { capacityProblems, type LiveCapacityPlan } from './capacity-live';

// Proctoring part 6 (PRC-14, PRC-09; answers 3231, 3232): the proctor planner and a drive's capacity plan, live.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const wrap = (ui: React.ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);
const at = (day: string, hm: string) => `${day}T${hm}:00+05:30`;

const SLOTS: PlannerSlot[] = [
  { id: 's1', examId: 'e1', test: 'Java L2', startsAt: at('2030-12-09', '09:00'), endsAt: at('2030-12-09', '10:30'), seats: 40, booked: 30, centre: null, needsProctors: true, need: 3, shifts: [{ id: 'x1', userId: 'u1', name: 'Divya Menon' }], missedStart: false },
  { id: 's2', examId: 'e1', test: 'Java L2', startsAt: at('2030-12-10', '09:00'), endsAt: at('2030-12-10', '10:30'), seats: 12, booked: 12, centre: null, needsProctors: true, need: 1, shifts: [{ id: 'x2', userId: 'u2', name: 'Karthik Rao' }], missedStart: true },
  { id: 's3', examId: 'e1', test: 'Java L2', startsAt: at('2030-12-11', '14:00'), endsAt: at('2030-12-11', '15:30'), seats: 60, booked: 50, centre: 'Pune Hall', needsProctors: false, need: 0, shifts: [], missedStart: false },
];
const planner = (o: Partial<LiveProctorPlanner> = {}): LiveProctorPlanner => ({
  state: 'ready',
  onRetry: () => undefined,
  from: '2030-12-09',
  onWeek: vi.fn(),
  ratio: 12,
  proctors: [
    { id: 'u1', name: 'Divya Menon' },
    { id: 'u2', name: 'Karthik Rao' },
    { id: 'u3', name: 'Meera Pillai' },
  ],
  slots: SLOTS,
  onAddShift: vi.fn().mockResolvedValue(undefined),
  onRemoveShift: vi.fn().mockResolvedValue(undefined),
  ...o,
});

describe('proctor planner rules', () => {
  it('short by the proctors still needed; a centre or Open slot never is', () => {
    expect(shortBy(SLOTS[0]!)).toBe(2);
    expect(shortBy(SLOTS[1]!)).toBe(0);
    expect(shortBy(SLOTS[2]!)).toBe(0);
  });

  it('the grid: Mon to Fri, one row per India start time in time order', () => {
    const late = { ...SLOTS[0]!, id: 'late', startsAt: at('2030-12-09', '23:30') };
    const g = plannerGrid('2030-12-09', [late, ...SLOTS]);
    expect(g.days).toEqual(['2030-12-09', '2030-12-10', '2030-12-11', '2030-12-12', '2030-12-13']);
    expect(g.times).toEqual(['9:00 am', '2:00 pm', '11:30 pm']);
    expect(g.cell('2030-12-09', '9:00 am').map((s) => s.id)).toEqual(['s1']);
  });
});

describe('ProctorPlannerScreen (live)', () => {
  it('shows need, own staff and the gap per slot, a centre slot as invigilators, and a missed start', () => {
    wrap(<ProctorPlannerScreen live={planner()} />);
    const grid = screen.getByRole('table', { name: 'Proctors needed and staffed' });
    expect(within(grid).getByText('30 booked · need 3')).toBeTruthy();
    expect(within(grid).getByText('Short by 2')).toBeTruthy();
    expect(within(grid).getByText('Covered')).toBeTruthy();
    expect(within(grid).getByText('At Pune Hall: invigilators')).toBeTruthy();
    expect(screen.getByText(/Missed start on Tue 10 Dec, 9:00 am/)).toBeTruthy();
    // Answer 3232: no YukthiX pool, no request or buy buttons.
    expect(screen.queryByText(/YukthiX/)).toBeNull();
  });

  it('puts a proctor on a slot from its Staff button; negative: Add without a proctor says so inline', async () => {
    const live = planner();
    wrap(<ProctorPlannerScreen live={live} />);
    await ue.click(screen.getByRole('button', { name: /Staff Java L2 on Mon 9 Dec at 9:00 am/ }));
    const drawer = await screen.findByRole('dialog');
    await ue.click(within(drawer).getByRole('button', { name: 'Add to shift' }));
    expect(within(drawer).getByText('Choose a proctor.')).toBeTruthy();
    expect(live.onAddShift).not.toHaveBeenCalled();
    await ue.click(within(drawer).getByRole('combobox'));
    // Someone already on the shift is not offered again.
    expect(screen.queryByRole('option', { name: 'Divya Menon' })).toBeNull();
    await ue.click(await screen.findByRole('option', { name: 'Meera Pillai' }));
    await ue.click(within(drawer).getByRole('button', { name: 'Add to shift' }));
    expect(live.onAddShift).toHaveBeenCalledWith('s1', 'u3');
    expect((await screen.findAllByText('Proctor added to the shift')).length).toBeGreaterThan(0);
    await ue.click(within(drawer).getByRole('button', { name: 'Remove' }));
    expect(live.onRemoveShift).toHaveBeenCalledWith('x1');
  });

  it('negative: Add shift from the header asks for the slot first; a viewer gets no Add or Remove', async () => {
    const live = planner();
    const { unmount } = wrap(<ProctorPlannerScreen live={live} />);
    await ue.click(screen.getByRole('button', { name: 'Add shift' }));
    const drawer = await screen.findByRole('dialog');
    await ue.click(within(drawer).getByRole('button', { name: 'Add to shift' }));
    expect(within(drawer).getByText('Choose the slot.')).toBeTruthy();
    expect(live.onAddShift).not.toHaveBeenCalled();
    unmount();
    wrap(<ProctorPlannerScreen live={planner({ onAddShift: undefined, onRemoveShift: undefined })} />);
    expect(screen.queryByRole('button', { name: 'Add shift' })).toBeNull();
    await ue.click(screen.getByRole('button', { name: /Staff Java L2 on Mon 9 Dec/ }));
    expect(within(await screen.findByRole('dialog')).queryByRole('button', { name: 'Remove' })).toBeNull();
  });

  it('empty and error states; the sample shows a week', () => {
    const { unmount } = wrap(<ProctorPlannerScreen live={planner({ slots: [] })} />);
    expect(screen.getByText('No slots this week.')).toBeTruthy();
    unmount();
    const r = wrap(<ProctorPlannerScreen live={planner({ state: 'error' })} />);
    expect(screen.getByText("We couldn't load the planner.")).toBeTruthy();
    r.unmount();
    wrap(<ProctorPlannerScreen />);
    expect(screen.getByText(/Missed start on Mon 28 Sept?, 2:00 pm/)).toBeTruthy();
  });
});

const plan = (o: Partial<LiveCapacityPlan> = {}): LiveCapacityPlan => ({
  state: 'ready',
  onRetry: () => undefined,
  drive: { id: 'g1', name: 'Campus TN 2030' },
  plan: { expected: 3600, perWave: 1200, gapMinutes: 90, firstWaveAt: '2030-12-20T09:00:00+05:30' },
  limits: { threshold: 1000, waveCapacity: 1500 },
  sessions: 0,
  staffing: { slots: 2, short: 0 },
  onSave: vi.fn().mockResolvedValue(undefined),
  onCreateSessions: vi.fn().mockResolvedValue(3),
  ...o,
});

describe('CapacityPlannerScreen (live)', () => {
  it('capacity problems: numbers in range, a wave no bigger than the drive, a start', () => {
    expect(capacityProblems({ expected: 3600, perWave: 1200, date: new Date(), time: '09:00' })).toEqual({});
    expect(capacityProblems({ expected: 100, perWave: 500, date: new Date(), time: '09:00' }).perWave).toBe('A wave cannot be bigger than the expected candidates.');
    expect(Object.keys(capacityProblems({ expected: null, perWave: null, date: null, time: null })).sort()).toEqual(['expected', 'first', 'perWave']);
  });

  it('works out the waves and the checklist; saving tells the person support has the waves above the threshold', async () => {
    const live = plan();
    wrap(<CapacityPlannerScreen live={live} />);
    expect(screen.getByText(/3,600 expected candidates in 3 staggered waves, 90 minutes apart/)).toBeTruthy();
    expect(screen.queryByText('A wave is over capacity')).toBeNull();
    expect(screen.queryByText(/approv/i)).toBeNull();
    await ue.click(screen.getByRole('button', { name: 'Save plan' }));
    expect(live.onSave).toHaveBeenCalledWith({ expected: 3600, perWave: 1200, gapMinutes: 90, firstWaveAt: '2030-12-20T09:00:00+05:30' });
    expect((await screen.findAllByText('Plan saved. YukthiX support has the waves.')).length).toBeGreaterThan(0);
    await ue.click(screen.getByRole('button', { name: 'Create sessions from waves' }));
    expect(live.onCreateSessions).toHaveBeenCalled();
    expect((await screen.findAllByText('3 sessions created')).length).toBeGreaterThan(0);
  });

  it('a wave over capacity is shown, never blocks Save', async () => {
    const live = plan({ plan: { expected: 3600, perWave: 1800, gapMinutes: 90, firstWaveAt: '2030-12-20T09:00:00+05:30' } });
    wrap(<CapacityPlannerScreen live={live} />);
    expect(screen.getByText('A wave is over capacity')).toBeTruthy();
    await ue.click(screen.getByRole('button', { name: 'Save plan' }));
    expect(live.onSave).toHaveBeenCalled();
  });

  it('negative: no plan yet: Save shows the field messages, Create sessions asks to save first; nothing is sent', async () => {
    const live = plan({ plan: null });
    wrap(<CapacityPlannerScreen live={live} />);
    await ue.click(screen.getByRole('button', { name: 'Save plan' }));
    expect(screen.getByText('Give a whole number from 1 to 1,00,000.')).toBeTruthy();
    expect(screen.getByText('Give the candidates per wave.')).toBeTruthy();
    expect(screen.getByText('Give the date and time the first wave starts.')).toBeTruthy();
    await ue.click(screen.getByRole('button', { name: 'Create sessions from waves' }));
    expect(screen.getByText('Save the plan first.')).toBeTruthy();
    expect(live.onSave).not.toHaveBeenCalled();
    expect(live.onCreateSessions).not.toHaveBeenCalled();
  });

  it('a viewer sees the plan without Save; another company\'s drive is not found', () => {
    const { unmount } = wrap(<CapacityPlannerScreen live={plan({ onSave: undefined, onCreateSessions: undefined })} />);
    expect(screen.queryByRole('button', { name: 'Save plan' })).toBeNull();
    unmount();
    wrap(<CapacityPlannerScreen live={plan({ state: 'not-found' })} />);
    expect(screen.getByText('This drive is not here.')).toBeTruthy();
  });
});
