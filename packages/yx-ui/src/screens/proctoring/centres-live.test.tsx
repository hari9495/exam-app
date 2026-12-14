import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { InvigilatorAppScreen, SlotCalendarScreen, TestCentresScreen } from './delivery';
import { centreProblem, checkedIn, deskBadge, type BoardSlot, type LiveTestCentres } from './centres-live';
import { currentSlot, findCandidates, type LiveInvigilatorPortal } from './invigilator-live';
import { newSlotProblem } from './slots-live';

// Proctoring part 5 (answers 3192, 3196, 3198; C5, PRC-30): test centres and the invigilator portal, live.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const wrap = (ui: React.ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

const SLOTS: BoardSlot[] = [
  {
    id: 'sl1',
    test: 'Campus aptitude 2026',
    startsAt: '2030-12-10T03:30:00.000Z',
    endsAt: '2030-12-10T05:00:00.000Z',
    seats: 40,
    booked: 3,
    candidates: [
      { bookingId: 'b1', name: 'Asha Rao', ref: '3F2A9C1E', seat: 'C-11', status: 'present', idCheck: 'seen', started: true },
      { bookingId: 'b2', name: 'Vikram Shah', ref: '77AB01CD', seat: null, status: null, idCheck: null, started: false },
      { bookingId: 'b3', name: 'Meena Iyer', ref: '90FF12AA', seat: 'C-13', status: 'late', idCheck: 'refused', started: false },
    ],
  },
];
const centres = (o: Partial<LiveTestCentres> = {}): LiveTestCentres => ({
  state: 'ready',
  onRetry: () => undefined,
  centres: [{ id: 'c1', name: 'Pune Hall', address: 'FC Road, Pune', rooms: 2, seats: 40, networkNotes: null, invigilators: [{ id: 'i1', name: 'Ravi Kumar', email: 'ravi@x.in' }] }],
  centreId: 'c1',
  onCentre: vi.fn(),
  day: '2030-12-10',
  onDay: vi.fn(),
  board: { state: 'ready', slots: SLOTS },
  onDownload: vi.fn().mockResolvedValue(undefined),
  onAdd: vi.fn().mockResolvedValue(undefined),
  onEdit: vi.fn().mockResolvedValue(undefined),
  onArchive: vi.fn().mockResolvedValue(undefined),
  onAddInvigilator: vi.fn().mockResolvedValue(undefined),
  onRemoveInvigilator: vi.fn().mockResolvedValue(undefined),
  ...o,
});
const portal = (o: Partial<LiveInvigilatorPortal> = {}): LiveInvigilatorPortal => ({
  state: 'ready',
  onRetry: () => undefined,
  data: { company: 'Acme', you: 'Ravi Kumar', centre: { name: 'Pune Hall', address: 'FC Road' }, day: '2030-12-10', slots: SLOTS },
  onMark: vi.fn().mockResolvedValue(undefined),
  onIdCheck: vi.fn().mockResolvedValue(undefined),
  onIncident: vi.fn().mockResolvedValue(undefined),
  onSignOut: vi.fn(),
  ...o,
});

describe('centre rules', () => {
  it('desk badges, the checked-in count (refused never counts), and the centre form', () => {
    expect(deskBadge({ status: 'present', idCheck: 'refused' }).label).toBe('Not admitted');
    expect(deskBadge({ status: null, idCheck: null }).label).toBe('Not here yet');
    expect(checkedIn(SLOTS)).toEqual({ inRoom: 1, booked: 3 });
    expect(centreProblem({ name: 'A', address: 'B', rooms: 1, seats: 10 })).toBeNull();
    expect(centreProblem({ name: ' ', address: 'B', rooms: 1, seats: 10 })).toBe('Give the centre a name.');
    expect(centreProblem({ name: 'A', address: 'B', rooms: 1, seats: 0 })).toBe('Seats are a whole number from 1 to 5,000.');
  });

  it('a slot at a centre needs the centre and fits its seats', () => {
    const ok = { examId: 'e1', date: new Date(), start: '09:00', end: '10:30', online: false, place: '', seats: 30, atCentre: true, centre: { seats: 40 } };
    expect(newSlotProblem(ok)).toBeNull();
    expect(newSlotProblem({ ...ok, centre: null })).toBe('Choose the centre.');
    expect(newSlotProblem({ ...ok, seats: 41 })).toBe('This centre has 40 seats, so a slot there has at most 40.');
  });

  it('search by name or reference; the slot shown first is the one not yet over', () => {
    expect(findCandidates(SLOTS[0]!.candidates, 'vik').map((c) => c.name)).toEqual(['Vikram Shah']);
    expect(findCandidates(SLOTS[0]!.candidates, '3f2a').map((c) => c.name)).toEqual(['Asha Rao']);
    const later = { ...SLOTS[0]!, id: 'sl2', startsAt: '2030-12-10T08:00:00.000Z', endsAt: '2030-12-10T09:30:00.000Z' };
    expect(currentSlot([SLOTS[0]!, later], Date.parse('2030-12-10T06:00:00Z'))?.id).toBe('sl2');
    expect(currentSlot([SLOTS[0]!, later], Date.parse('2030-12-11T06:00:00Z'))?.id).toBe('sl2');
  });
});

describe('C5 test centres (live, part 5)', () => {
  it('the board: checked in N of M, each seat with its badge, the day and the seat plan download; no sync tiles', async () => {
    const l = centres();
    wrap(<TestCentresScreen live={l} />);
    expect(screen.getByText('1 of 3')).toBeInTheDocument();
    const seats = screen.getByRole('list', { name: /Seats, 9:00 am/ });
    expect(within(seats).getByText('Asha Rao · 3F2A9C1E')).toBeInTheDocument();
    expect(within(seats).getByText('No seat')).toBeInTheDocument();
    expect(within(seats).getByText('Not admitted')).toBeInTheDocument();
    expect(screen.queryByText(/Clock drift|Sync|Package/)).toBeNull();
    await ue.click(screen.getByRole('button', { name: 'Next day' }));
    expect(l.onDay).toHaveBeenCalledWith(1);
    await ue.click(screen.getByRole('button', { name: 'Download seat plan' }));
    expect(l.onDownload).toHaveBeenCalled();
  });

  it('adds a centre; negative: the Add button stays enabled and says what is missing', async () => {
    const l = centres();
    wrap(<TestCentresScreen live={l} />);
    await ue.click(screen.getByRole('button', { name: 'Add centre' }));
    const dlg = screen.getByRole('dialog', { name: 'Add centre' });
    await ue.click(within(dlg).getByRole('button', { name: 'Add centre' }));
    expect(within(dlg).getByText('Give the centre a name.')).toBeInTheDocument();
    expect(l.onAdd).not.toHaveBeenCalled();
    const [name, address] = [within(dlg).getAllByRole('textbox')[0]!, within(dlg).getAllByRole('textbox')[1]!];
    await ue.type(name, 'Hosur Hall');
    await ue.type(address, 'SIPCOT, Hosur');
    await ue.click(within(dlg).getByRole('button', { name: 'Add centre' }));
    expect(l.onAdd).toHaveBeenCalledWith({ name: 'Hosur Hall', address: 'SIPCOT, Hosur', rooms: 1, seats: 40, networkNotes: null });
  });

  it('manages the invigilator list by email; negative: a bad email; removing asks first', async () => {
    const l = centres();
    wrap(<TestCentresScreen live={l} />);
    await ue.click(screen.getByRole('tab', { name: 'Centres (1)' }));
    await ue.click(screen.getByText('FC Road, Pune'));
    const dlg = screen.getByRole('dialog', { name: 'Pune Hall' });
    expect(within(dlg).getByText('ravi@x.in')).toBeInTheDocument();
    const boxes = within(dlg).getAllByRole('textbox');
    const [personName, personEmail] = [boxes[boxes.length - 2]!, boxes[boxes.length - 1]!];
    await ue.type(personName, 'Lata');
    await ue.type(personEmail, 'lata-at-x');
    await ue.click(within(dlg).getByRole('button', { name: 'Add invigilator' }));
    expect(within(dlg).getByText('Give a valid email.')).toBeInTheDocument();
    expect(l.onAddInvigilator).not.toHaveBeenCalled();
    await ue.clear(personEmail);
    await ue.type(personEmail, 'lata@x.in');
    await ue.click(within(dlg).getByRole('button', { name: 'Add invigilator' }));
    expect(l.onAddInvigilator).toHaveBeenCalledWith('c1', { name: 'Lata', email: 'lata@x.in' });
    await ue.click(within(dlg).getByRole('button', { name: 'Remove' }));
    await ue.click(within(screen.getByRole('dialog', { name: 'Remove Ravi Kumar?' })).getByRole('button', { name: 'Remove' }));
    expect(l.onRemoveInvigilator).toHaveBeenCalledWith('c1', 'i1');
  });

  it('negative: looking only (acting for someone) shows no Add or change; no access says who grants it', () => {
    const { unmount } = wrap(<TestCentresScreen live={centres({ onAdd: undefined, onEdit: undefined, onArchive: undefined, onAddInvigilator: undefined, onRemoveInvigilator: undefined })} />);
    expect(screen.queryByRole('button', { name: 'Add centre' })).toBeNull();
    unmount();
    wrap(<TestCentresScreen live={centres({ state: 'no-access' })} />);
    expect(screen.getByText(/System Admin/)).toBeInTheDocument();
  });

  it('the slot calendar offers "At a centre" when the company has centres', async () => {
    wrap(<SlotCalendarScreen live={{ state: 'ready', onRetry: () => undefined, from: '2030-12-09', tests: [{ id: 'e1', title: 'T' }], centres: [{ id: 'c1', name: 'Pune Hall', seats: 40 }], slots: [], onWeek: vi.fn(), onAdd: vi.fn() }} />);
    await ue.click(screen.getAllByRole('button', { name: 'Add slot' })[0]!);
    await ue.click(screen.getByRole('radio', { name: 'At a centre' }));
    expect(screen.getByText('Centre')).toBeInTheDocument();
  });
});

describe('PRC-30 invigilator portal (live, part 5)', () => {
  it('roll call marks attendance; search by name or reference; no photo, no email, no QR', async () => {
    const l = portal();
    wrap(<InvigilatorAppScreen live={l} />);
    const list = screen.getByRole('list', { name: /Candidates, 9:00 am slot/ });
    await ue.click(within(within(list).getByRole('group', { name: 'Attendance for Vikram Shah' })).getByRole('button', { name: 'Present' }));
    expect(l.onMark).toHaveBeenCalledWith('b2', { status: 'present' });
    await ue.type(screen.getByRole('textbox', { name: 'Search by name or booking reference' }), '90ff');
    expect(within(screen.getByRole('list', { name: /Candidates/ })).getAllByRole('listitem')).toHaveLength(1);
    expect(screen.queryByText(/@|QR|Scan/)).toBeNull();
    expect(within(screen.getByRole('list', { name: /Candidates/ })).queryByRole('img')).toBeNull();
  });

  it('the ID check: seen records at once; negative: admitting or refusing needs a reason', async () => {
    const l = portal();
    wrap(<InvigilatorAppScreen live={l} />);
    const row = within(screen.getByRole('list', { name: /Candidates/ })).getAllByRole('listitem')[1]!;
    await ue.click(within(row).getByRole('button', { name: 'Check photo ID' }));
    await ue.click(screen.getByRole('button', { name: 'Admit with reason' }));
    expect(screen.getByText('Write the reason, at least 10 characters.')).toBeInTheDocument();
    expect(l.onIdCheck).not.toHaveBeenCalled();
    await ue.type(screen.getByRole('textbox', { name: 'Seat' }), 'C-12');
    await ue.click(screen.getByRole('button', { name: 'ID seen, matches' }));
    expect(l.onMark).toHaveBeenCalledWith('b2', { seat: 'C-12' });
    expect(l.onIdCheck).toHaveBeenCalledWith('b2', 'seen', undefined);
  });

  it('an incident: negative: type and note needed; then saved for the reviewer', async () => {
    const l = portal();
    wrap(<InvigilatorAppScreen live={l} />);
    const row = within(screen.getByRole('list', { name: /Candidates/ })).getAllByRole('listitem')[0]!;
    await ue.click(within(row).getByRole('button', { name: 'Report incident' }));
    await ue.click(screen.getByRole('button', { name: 'Save to incident log' }));
    expect(screen.getByText('Choose what happened.')).toBeInTheDocument();
    expect(screen.getByText('Write what you saw, at least 10 characters.')).toBeInTheDocument();
    expect(l.onIncident).not.toHaveBeenCalled();
    await ue.click(screen.getByRole('combobox'));
    await ue.click(screen.getByRole('option', { name: 'Phone or device' }));
    await ue.type(screen.getByRole('textbox', { name: /What you saw/ }), 'Phone under the desk at 10:05.');
    await ue.click(screen.getByRole('button', { name: 'Save to incident log' }));
    expect(l.onIncident).toHaveBeenCalledWith('b1', { type: 'device', note: 'Phone under the desk at 10:05.', seat: 'C-11' });
  });

  it('negative: an ended session asks to sign in again', async () => {
    const l = portal({ state: 'ended', data: null });
    wrap(<InvigilatorAppScreen live={l} />);
    await ue.click(screen.getByRole('button', { name: 'Sign in again' }));
    expect(l.onSignOut).toHaveBeenCalled();
  });
});
