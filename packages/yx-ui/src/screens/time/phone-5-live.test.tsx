import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';
import { ToastProvider } from '../../components/notify';
import { StandbyPhone } from './roster';
import { FieldVisitPhone } from './field';
import type { MyStandbyData } from './standby-live';
import type { LiveFieldDay, MyFieldDay, MyFieldVisit } from './field-day-live';

// Phone batch 5: 2992 my standby (read-only) and 2991 my field day, the designed phone screens with `live`; positive and negative.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const show = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

describe('2992 StandbyPhone (live, read-only)', () => {
  const data = (o: Partial<MyStandbyData> = {}): MyStandbyData => ({
    today: '2026-12-02',
    minimumHours: 2,
    slots: [{ id: 's1', startsAt: '2026-12-03T12:30:00Z', endsAt: '2026-12-04T00:30:00Z', started: false }],
    callOuts: [{ id: 'c1', startedAt: '2026-12-01T20:30:00Z', endedAt: '2026-12-01T21:00:00Z', workedMinutes: 30, paidMinutes: 120, minimumApplied: true, reason: 'Compressor trip', next: { on: '2026-12-02', shiftId: 'g', name: 'General', start: '09:30', end: '18:00', startsAt: '2026-12-02T04:00:00Z' }, restMinutes: 420, minRestMinutes: 660, short: true }],
    ...o,
  });

  it('my next slot, my last call-out (paid the minimum) and the short rest before my next shift; no Start button', () => {
    show(<StandbyPhone live={{ state: 'ready', data: data() }} />);
    expect(screen.getByRole('heading', { name: 'Standby' })).toBeInTheDocument();
    expect(screen.getByText('Planned')).toBeInTheDocument();
    expect(screen.getByText(/Compressor trip · paid 2 h \(minimum\)/)).toBeInTheDocument();
    expect(screen.getByText('Rest 7 h')).toBeInTheDocument();
    expect(screen.getByText(/the rule is 11 h/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /call-out/i })).not.toBeInTheDocument();
    expect(screen.getByText(/paid at least 2 h per call-out/)).toBeInTheDocument();
  });

  it('nothing planned and no call-outs say so; no record and errors are plain', async () => {
    const r = show(<StandbyPhone live={{ state: 'ready', data: data({ slots: [], callOuts: [] }) }} />);
    expect(screen.getByText('No standby is planned for you.')).toBeInTheDocument();
    expect(screen.getByText('No call-outs in the last 30 days.')).toBeInTheDocument();
    expect(screen.queryByText(/Rest before your next shift/)).not.toBeInTheDocument();
    r.unmount();
    const r2 = show(<StandbyPhone live={{ state: 'no-record', data: null }} />);
    expect(screen.getByText('You have no employee record here.')).toBeInTheDocument();
    r2.unmount();
    const onRetry = vi.fn();
    show(<StandbyPhone live={{ state: 'error', data: null, onRetry }} />);
    await ue.click(screen.getByRole('button', { name: /Try again|Retry/ }));
    expect(onRetry).toHaveBeenCalled();
  });
});

describe('2991 FieldVisitPhone (live)', () => {
  const visit = (o: Partial<MyFieldVisit>): MyFieldVisit => ({ id: 'v1', place: 'Sri Ganesh Stores, Adyar', plannedMinute: 600, planned: true, status: 'upcoming', checkInAt: null, checkOutAt: null, inside: null, distanceM: null, outcome: null, note: null, ...o });
  const DAY: MyFieldDay = { today: '2026-12-02', notice: { version: '2026-10', purpose: 'Attendance and customer visits.', collected: 'Your location every 5 minutes.', retention: 'Deleted after 90 days.', withdraw: 'Withdraw any time.' }, consent: null, withdrawnAt: null, tracking: true, visits: [visit({}), visit({ id: 'v2', place: 'Lakshmi Traders, Velachery', plannedMinute: 690 })] };
  const PIN = { lat: 13.0067, lng: 80.2571, accuracyM: 15 };
  const live = (o: Partial<LiveFieldDay> = {}, d: Partial<MyFieldDay> = {}): LiveFieldDay => ({
    state: 'ready',
    onRetry: vi.fn(),
    data: { ...DAY, ...d },
    getLocation: vi.fn(async () => ({ pin: PIN })),
    onConsent: vi.fn(async () => ({})),
    onWithdraw: vi.fn(async () => ({})),
    onCheckIn: vi.fn(async () => ({})),
    onCheckOut: vi.fn(async () => ({})),
    onUnplanned: vi.fn(async () => ({})),
    ...o,
  });

  it('the beat plan; consent with the notice; check in sends my location', async () => {
    const l = live();
    show(<FieldVisitPhone live={l} />);
    expect(screen.getByRole('heading', { name: 'Beat plan' })).toBeInTheDocument();
    expect(screen.getByText('0 of 2 visits done')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Turn tracking on' }));
    expect(screen.getByText(/Your location every 5 minutes/)).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'I agree, turn on tracking' }));
    await waitFor(() => expect(l.onConsent).toHaveBeenCalledWith('2026-10'));
    await ue.click(screen.getAllByRole('button', { name: 'Check in' })[0]);
    await ue.click(screen.getByRole('button', { name: 'Check in here' }));
    await waitFor(() => expect(l.onCheckIn).toHaveBeenCalledWith('v1', PIN));
  });

  it('check out needs an outcome; then it sends the outcome and notes', async () => {
    const l = live({}, { visits: [visit({ status: 'on_site', checkInAt: '2026-12-02T04:30:00Z', inside: false, distanceM: 480 })] });
    show(<FieldVisitPhone live={l} />);
    await ue.click(screen.getByRole('button', { name: 'Return to visit' }));
    expect(screen.getByText('Outside site · 480 m')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Check out of visit' }));
    expect(screen.getByText('Choose how the visit went.')).toBeInTheDocument();
    expect(l.onCheckOut).not.toHaveBeenCalled();
    await ue.click(screen.getByRole('combobox', { name: /Outcome/ }));
    await ue.click(screen.getByRole('option', { name: 'Order taken' }));
    await ue.type(screen.getByRole('textbox', { name: /Notes/ }), 'Two cases');
    await ue.click(screen.getByRole('button', { name: 'Check out of visit' }));
    await waitFor(() => expect(l.onCheckOut).toHaveBeenCalledWith('v1', { outcome: 'Order taken', note: 'Two cases' }));
  });

  it('no location: the plain reason, nothing sent; an open visit blocks another; the unplanned visit needs the shop', async () => {
    const l = live({ getLocation: vi.fn(async () => ({ pin: null, problem: 'Location is turned off for YukthiX in this browser.' })) });
    const r = show(<FieldVisitPhone live={l} />);
    await ue.click(screen.getAllByRole('button', { name: 'Check in' })[0]);
    await ue.click(screen.getByRole('button', { name: 'Check in here' }));
    expect(await screen.findByText('Location is turned off for YukthiX in this browser.')).toBeInTheDocument();
    expect(l.onCheckIn).not.toHaveBeenCalled();
    r.unmount();
    const l2 = live({}, { visits: [visit({ status: 'on_site', checkInAt: '2026-12-02T04:30:00Z' }), visit({ id: 'v2', place: 'Lakshmi Traders, Velachery' })] });
    const r2 = show(<FieldVisitPhone live={l2} />);
    expect(screen.queryByRole('button', { name: 'Check in' })).not.toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Add unplanned visit' }));
    expect(screen.getByText('Check out of Sri Ganesh Stores first.')).toBeInTheDocument();
    r2.unmount();
    const l3 = live({}, { visits: [] });
    show(<FieldVisitPhone live={l3} />);
    expect(screen.getByText('No visits planned for today.')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Add unplanned visit' }));
    await ue.click(screen.getByRole('button', { name: 'Check in here' }));
    expect(screen.getByText('Type the shop name.')).toBeInTheDocument();
    expect(l3.onUnplanned).not.toHaveBeenCalled();
    await ue.type(screen.getByRole('textbox', { name: /Shop name/ }), 'New Mart');
    await ue.click(screen.getByRole('button', { name: 'Check in here' }));
    await waitFor(() => expect(l3.onUnplanned).toHaveBeenCalledWith(expect.objectContaining({ ...PIN, place: 'New Mart', clientRef: expect.any(String) })));
  });

  it('consent given: withdraw asks first; tracking off for the company shows no tracking banner', async () => {
    const l = live({}, { consent: { noticeVersion: '2026-10', givenAt: '2026-11-01T04:00:00Z', current: true } });
    const r = show(<FieldVisitPhone live={l} />);
    await ue.click(screen.getByRole('button', { name: 'Withdraw consent' }));
    await ue.click(screen.getByRole('button', { name: 'Keep it' }));
    expect(l.onWithdraw).not.toHaveBeenCalled();
    r.unmount();
    show(<FieldVisitPhone live={live({}, { tracking: false })} />);
    expect(screen.queryByText(/Tracking is off|Location tracking is on/)).not.toBeInTheDocument();
  });
});
