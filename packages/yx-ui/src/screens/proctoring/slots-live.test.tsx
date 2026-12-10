import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { SlotCalendarScreen } from './delivery';
import { CandidatePortalHomeScreen } from './candidate';
import { livePortal } from './delivery-live-samples';
import { newSlotProblem, slotDay, slotTime, weekDays, type LiveSlot, type LiveSlotCalendar } from './slots-live';
import { changeRule, type LiveBooking } from './delivery-live';

// Proctoring part 4 (answer 3197, PRC-08, PRC-21): the slot calendar and the candidate's booking, live.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const wrap = (ui: React.ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);
const MSG = 'The hall is closed for repairs that day.';

const SLOTS: LiveSlot[] = [
  { id: 's1', examId: 'e1', test: 'Campus aptitude 2026', place: null, startsAt: '2030-12-09T03:30:00.000Z', endsAt: '2030-12-09T05:00:00.000Z', seats: 36, booked: 36 },
  { id: 's2', examId: 'e1', test: 'Campus aptitude 2026', place: 'Chennai college hall', startsAt: '2030-12-10T05:30:00.000Z', endsAt: '2030-12-10T07:00:00.000Z', seats: 120, booked: 12 },
  { id: 's3', examId: 'e2', test: 'Java L2', place: null, startsAt: '2030-12-11T08:30:00.000Z', endsAt: '2030-12-11T10:00:00.000Z', seats: 10, booked: 0 },
];
const cal = (o: Partial<LiveSlotCalendar> = {}): LiveSlotCalendar => ({
  state: 'ready',
  onRetry: () => undefined,
  from: '2030-12-09',
  tests: [
    { id: 'e1', title: 'Campus aptitude 2026' },
    { id: 'e2', title: 'Java L2' },
  ],
  slots: SLOTS,
  onWeek: vi.fn(),
  onAdd: vi.fn().mockResolvedValue(undefined),
  onSeats: vi.fn().mockResolvedValue(undefined),
  onMove: vi.fn().mockResolvedValue(undefined),
  onCancel: vi.fn().mockResolvedValue(undefined),
  ...o,
});

describe('PRC-08 slot calendar (live, part 4)', () => {
  it('shows the week in India time, a slot by day with how full it is, and its details', async () => {
    const l = cal();
    wrap(<SlotCalendarScreen live={l} />);
    expect(screen.getByText(/Week of Mon 9 Dec/)).toBeInTheDocument();
    const days = screen.getByRole('group', { name: 'Slots by day' });
    const tile = within(days).getByRole('button', { name: /11:00 am.*Chennai college hall/ });
    expect(within(days).getByRole('button', { name: /9:00 am.*Online.*36 \/ 36 booked.*Full/ })).toBeInTheDocument();
    await ue.click(tile);
    const box = screen.getByRole('region', { name: 'Slot details' });
    expect(within(box).getByText('11:00 am to 12:30 pm')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Next week' }));
    expect(l.onWeek).toHaveBeenCalledWith(1);
  });

  it('changes the seats; negative: never below the booked count', async () => {
    const l = cal();
    wrap(<SlotCalendarScreen live={l} />);
    await ue.click(screen.getByRole('button', { name: /11:00 am.*Chennai/ }));
    await ue.click(screen.getByRole('button', { name: 'Change capacity' }));
    const dlg = screen.getByRole('dialog', { name: 'Change capacity' });
    const field = within(dlg).getByRole('textbox');
    await ue.clear(field);
    await ue.type(field, '5');
    await ue.click(within(dlg).getByRole('button', { name: 'Save' }));
    // One message on the field, Save stays enabled, nothing is sent.
    expect(within(dlg).getByText('12 seats are already booked, so the slot needs at least 12.')).toBeInTheDocument();
    expect(within(dlg).queryByText('12 are booked, so not fewer than that.')).toBeNull();
    expect(within(dlg).getByRole('button', { name: 'Save' })).toBeEnabled();
    expect(l.onSeats).not.toHaveBeenCalled();
    await ue.clear(field);
    await ue.type(field, '150');
    await ue.click(within(dlg).getByRole('button', { name: 'Save' }));
    expect(l.onSeats).toHaveBeenCalledWith('s2', 150);
    expect(await screen.findAllByText('Capacity changed')).not.toHaveLength(0);
  });

  it('negative: an ended slot shows why it cannot change, with no actions', async () => {
    const l = cal({ from: '2020-12-07', slots: [{ ...SLOTS[1]!, id: 'old', startsAt: '2020-12-08T05:30:00.000Z', endsAt: '2020-12-08T07:00:00.000Z' }] });
    wrap(<SlotCalendarScreen live={l} />);
    await ue.click(screen.getByRole('button', { name: /^11:00 am.*Chennai/ }));
    expect(screen.getByText('This slot has ended, so it cannot change.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Change capacity' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancel slot' })).toBeNull();
  });

  it('moves the bookings to a slot of the same test with room, with a message; negative: no message, no move', async () => {
    const l = cal({ slots: [...SLOTS, { ...SLOTS[1]!, id: 's4', startsAt: '2030-12-12T05:30:00.000Z', endsAt: '2030-12-12T07:00:00.000Z', booked: 0 }] });
    wrap(<SlotCalendarScreen live={l} />);
    await ue.click(screen.getByRole('button', { name: /^11:00 am.*Chennai.*12 \/ 120/ }));
    await ue.click(screen.getByRole('button', { name: 'Move bookings' }));
    const dlg = screen.getByRole('dialog', { name: 'Move bookings' });
    await ue.click(within(dlg).getByRole('combobox'));
    // Only the other Campus slot with 12 free seats is offered (not the full one, not the other test's).
    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(1);
    await ue.click(options[0]!);
    await ue.click(within(dlg).getByRole('button', { name: 'Move bookings' }));
    expect(within(dlg).getByText('Write at least 10 characters.')).toBeInTheDocument();
    expect(l.onMove).not.toHaveBeenCalled();
    await ue.type(within(dlg).getByRole('textbox'), MSG);
    await ue.click(within(dlg).getByRole('button', { name: 'Move bookings' }));
    expect(l.onMove).toHaveBeenCalledWith('s2', 's4', MSG);
  });

  it('cancels a slot with a message; negative: a short message cannot cancel, and a failure says why', async () => {
    const l = cal({ onCancel: vi.fn().mockRejectedValueOnce(new Error('This slot has ended.')).mockResolvedValue(undefined) });
    wrap(<SlotCalendarScreen live={l} />);
    await ue.click(screen.getByRole('button', { name: /11:00 am.*Chennai/ }));
    await ue.click(screen.getByRole('button', { name: 'Cancel slot' }));
    const dlg = screen.getByRole('dialog', { name: 'Cancel this slot?' });
    expect(within(dlg).getByText(/12 booked candidates lose this slot/)).toBeInTheDocument();
    await ue.type(within(dlg).getByRole('textbox'), 'short');
    await ue.click(within(dlg).getByRole('button', { name: 'Cancel slot' }));
    expect(within(dlg).getByText('Write at least 10 characters.')).toBeInTheDocument();
    expect(l.onCancel).not.toHaveBeenCalled();
    await ue.type(within(dlg).getByRole('textbox'), ' notice: the hall is closed');
    await ue.click(within(dlg).getByRole('button', { name: 'Cancel slot' }));
    expect(await within(screen.getByRole('dialog', { name: 'Cancel this slot?' })).findByText('This slot has ended.')).toBeInTheDocument();
    await ue.click(within(dlg).getByRole('button', { name: 'Cancel slot' }));
    expect(l.onCancel).toHaveBeenLastCalledWith('s2', 'short notice: the hall is closed');
  });

  it('negative: view only without the change handlers; no access says who grants it; an empty week says so', () => {
    const { unmount } = wrap(<SlotCalendarScreen live={cal({ onAdd: undefined, onSeats: undefined, onMove: undefined, onCancel: undefined })} />);
    expect(screen.queryByRole('button', { name: 'Add slot' })).toBeNull();
    unmount();
    const r = wrap(<SlotCalendarScreen live={cal({ state: 'no-access' })} />);
    expect(screen.getByText(/your System Admin/)).toBeInTheDocument();
    r.unmount();
    wrap(<SlotCalendarScreen live={cal({ slots: [] })} />);
    expect(screen.getByText('No slots this week.')).toBeInTheDocument();
  });

  it('helpers: India days and times, weekend columns only with slots, and what a new slot still needs', () => {
    expect(slotDay('2030-12-09T20:00:00.000Z')).toBe('2030-12-10');
    expect(slotTime('2030-12-09T08:30:00.000Z')).toBe('2:00 pm');
    expect(weekDays('2030-12-09', SLOTS)).toHaveLength(5);
    expect(weekDays('2030-12-09', [{ ...SLOTS[0]!, startsAt: '2030-12-14T04:30:00.000Z' }])).toEqual(['2030-12-09', '2030-12-10', '2030-12-11', '2030-12-12', '2030-12-13', '2030-12-14']);
    const ok = { examId: 'e1', date: new Date(2030, 11, 9), start: '09:00', end: '10:30', online: true, place: '', seats: 30 };
    expect(newSlotProblem(ok)).toBeNull();
    expect(newSlotProblem({ ...ok, examId: null })).toBe('Choose the test.');
    expect(newSlotProblem({ ...ok, end: '09:00' })).toBe('The slot ends after it starts.');
    expect(newSlotProblem({ ...ok, online: false })).toBe('Name the place, or choose Online.');
    expect(newSlotProblem({ ...ok, seats: 0 })).toBe('Give the number of seats.');
  });
});

const booking = (o: Partial<LiveBooking> = {}): LiveBooking => ({
  booked: null,
  slots: [
    { id: 'a', startsAt: '2030-10-01T03:30:00.000Z', endsAt: '2030-10-01T05:00:00.000Z', place: null, left: 0 },
    { id: 'b', startsAt: '2030-10-01T08:30:00.000Z', endsAt: '2030-10-01T10:00:00.000Z', place: null, left: 8 },
  ],
  changesLeft: 2,
  maxChanges: 2,
  cutoffHours: 24,
  onBook: vi.fn().mockResolvedValue(undefined),
  ...o,
});

describe('PRC-21 booking a slot (live, part 4)', () => {
  it('books a free slot; a full one cannot be chosen; there is no Start before a booking', async () => {
    const b = booking();
    wrap(<CandidatePortalHomeScreen live={livePortal({ booking: b })} />);
    const card = screen.getByRole('region', { name: /Book a slot/ });
    expect(within(card).getByRole('radio', { description: 'Online · Full' })).toBeDisabled();
    expect(within(card).getByText('You can change your slot up to 2 times, until 24 hours before it starts.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start the test' })).toBeNull();
    // The test's own card waits until there is a booking: nothing on it to act on yet.
    expect(screen.queryByRole('region', { name: 'Java Backend Developer · L2' })).toBeNull();
    await ue.click(within(card).getByRole('button', { name: 'Book this slot' }));
    expect(within(card).getByText('Choose a slot first.')).toBeInTheDocument();
    expect(b.onBook).not.toHaveBeenCalled();
    await ue.click(within(card).getByRole('radio', { description: 'Online · 8 places left' }));
    await ue.click(within(card).getByRole('button', { name: 'Book this slot' }));
    expect(b.onBook).toHaveBeenCalledWith('b');
  });

  it('booked: shows when, holds Start until the slot, and changes the slot within the rule', async () => {
    const b = booking({ booked: { slotId: 'b', startsAt: '2030-10-01T08:30:00.000Z', endsAt: '2030-10-01T10:00:00.000Z', place: null } });
    wrap(<CandidatePortalHomeScreen live={livePortal({ booking: b })} />);
    expect(screen.getByText(/You can start the test from/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start the test' })).toBeNull();
    await ue.click(screen.getByRole('button', { name: 'Change slot' }));
    expect(screen.getByText('You have 2 changes left.')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Choose a new slot' }));
    expect(screen.getByRole('region', { name: /Change your slot/ })).toBeInTheDocument();
  });

  it('negative: no changes left is refused with the reason; a slot that has started shows Start', async () => {
    const b = booking({ changesLeft: 0, booked: { slotId: 'b', startsAt: '2030-10-01T08:30:00.000Z', endsAt: '2030-10-01T10:00:00.000Z', place: null } });
    const { unmount } = wrap(<CandidatePortalHomeScreen live={livePortal({ booking: b })} />);
    // No dead button: the reason shows where Change slot would be.
    expect(screen.getByText('You have already rescheduled 2 times, the most this test allows.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Change slot' })).toBeNull();
    unmount();
    wrap(<CandidatePortalHomeScreen live={livePortal({ booking: booking({ booked: { slotId: 'b', startsAt: '2020-10-01T08:30:00.000Z', endsAt: '2040-10-01T10:00:00.000Z', place: null } }) })} />);
    expect(screen.getByRole('button', { name: 'Start the test' })).toBeInTheDocument();
    expect(changeRule({ maxChanges: 0, cutoffHours: 24 })).toBe('Once booked, the slot cannot be changed.');
  });
});
