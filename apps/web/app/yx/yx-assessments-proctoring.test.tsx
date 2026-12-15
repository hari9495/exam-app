import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@yukthix/ui';
import { apiFetch } from '../../lib/api-client';
import { useAuth } from '../../lib/auth-context';
import { useYxPermissions } from '../../lib/yx-org';
import YxProctoringSettingsPage from './(app)/hiring/assessments/proctoring-settings/page';
import YxProctoringActivityPage from './(app)/hiring/assessments/proctoring-activity/page';
import YxIdReviewPage from './(app)/hiring/assessments/id-review/page';
import YxSlotCalendarPage from './(app)/hiring/assessments/slots/page';
import YxTestCentresPage from './(app)/hiring/assessments/centres/page';
import YxProctorPlannerPage from './(app)/hiring/assessments/proctor-planner/page';
import YxDriveCapacityPage from './(app)/hiring/assessments/drives/[id]/capacity/page';
import InvigilatorPortalPage from '../invigilate/[org]/page';
import { useParams } from 'next/navigation';

jest.mock('next/navigation', () => ({ useRouter: jest.fn(), usePathname: jest.fn(), useSearchParams: jest.fn(), useParams: jest.fn() }));
jest.mock('../../lib/api-client', () => ({ apiFetch: jest.fn(), apiFetchBlob: jest.fn(), API_BASE: '' }));
jest.mock('../../lib/auth-context', () => ({ useAuth: jest.fn() }));
jest.mock('../../lib/yx-org', () => ({ ...jest.requireActual('../../lib/yx-org'), useYxPermissions: jest.fn() }));

// Proctoring part 2 (PRC-12, PRC-15; answers 3189-3203): the proctoring settings page on GET/PUT /org/settings and the
// proctoring activity page on the company audit log's Proctoring area.
const api = apiFetch as jest.Mock;
const REGISTRY = {
  'asmt.proctor_mode': { label: 'Tests: default proctoring mode', values: ['open', 'ai', 'record'], labels: { open: 'Open', ai: 'AI-only', record: 'Record & review' }, default: 'ai' },
  'asmt.retention': { label: 'Keep recordings, clips and face data for (days)', values: ['30', '60', '90'], default: '30' },
};
const BOARD = [{ id: 'sl1', test: 'Campus aptitude 2026', startsAt: '2026-12-10T03:30:00.000Z', endsAt: '2026-12-10T05:00:00.000Z', seats: 40, booked: 1, candidates: [{ bookingId: 'b1', name: 'Asha Rao', ref: '3F2A9C1E', seat: 'C-11', status: 'present', idCheck: 'seen', started: true }] }];
const wrap = (ui: React.ReactElement) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ToastProvider>{ui}</ToastProvider>
    </QueryClientProvider>,
  );

beforeEach(() => {
  api.mockReset();
  (useAuth as jest.Mock).mockReturnValue({ accessToken: 'tok', impersonating: false, actingSuperAdmin: false });
  api.mockImplementation(async (path: string) => {
    if (path === '/org/settings') return { registry: REGISTRY, overrides: [{ key: 'asmt.retention', scopeType: 'tenant', value: '90' }, { key: 'asmt.proctor_mode', scopeType: 'location', value: 'open' }] };
    if (path === '/asmt/id-reviews') return [{ id: 'r1', candidate: 'Asha Rao', test: 'Java L2', reason: 'Asked for a manual identity check', since: '2026-12-09T05:30:00.000Z', status: 'pending', proposal: null }];
    if (path.startsWith('/asmt/slots?from=')) return { from: path.slice(-10), tests: [{ id: 'e1', title: 'Campus aptitude 2026' }], slots: [{ id: 's1', examId: 'e1', test: 'Campus aptitude 2026', place: null, startsAt: `${path.slice(-10)}T03:30:00.000Z`, endsAt: `${path.slice(-10)}T05:00:00.000Z`, seats: 36, booked: 30 }] };
    if (path === '/asmt/centres') return { centres: [{ id: 'c1', name: 'Pune Hall', address: 'FC Road, Pune', rooms: 2, seats: 40, networkNotes: null, invigilators: [{ id: 'i1', name: 'Ravi Kumar', email: 'ravi@x.in' }] }] };
    if (path.startsWith('/asmt/centres/c1/board?day=')) return { centre: { id: 'c1' }, day: path.slice(-10), slots: BOARD };
    if (path.startsWith('/asmt/proctor-planner?from=')) return { from: path.slice(-10), ratio: 12, proctors: [{ id: 'u1', name: 'Divya Menon' }, { id: 'u2', name: 'Karthik Rao' }], slots: [{ id: 's1', examId: 'e1', test: 'Java L2', startsAt: `${path.slice(-10)}T03:30:00.000Z`, endsAt: '2099-01-01T05:00:00.000Z', seats: 40, booked: 30, centre: null, needsProctors: true, need: 3, shifts: [{ id: 'x1', userId: 'u1', name: 'Divya Menon' }], missedStart: false }] };
    if (path === '/asmt/drives/g1/capacity') return { drive: { id: 'g1', name: 'Campus TN' }, plan: { expected: 3600, perWave: 1200, gapMinutes: 90, firstWaveAt: '2030-12-20T03:30:00.000Z' }, limits: { threshold: 1000, waveCapacity: 1500 }, sessions: 0, staffing: { slots: 0, short: 0 } };
    if (path === '/asmt/drives/g1/capacity/sessions') return { created: 3 };
    if (path === '/public/invigilator-portal/acme/verify') return { token: 'ptok', expiresAt: '2030-01-01T00:00:00.000Z' };
    if (path === '/public/invigilator-portal/acme/me') return { company: 'Acme', you: 'Ravi Kumar', centre: { name: 'Pune Hall', address: 'FC Road' }, day: '2026-12-10', slots: BOARD.map((b) => ({ ...b, endsAt: '2099-01-01T00:00:00.000Z' })) };
    if (path.startsWith('/payroll/audit?area=proctoring')) return { entries: [{ id: 'e1', at: '2026-12-09T05:30:00.000Z', action: 'asmt.evidence.viewed', sentence: 'Priya viewed the evidence of an attempt', entityType: 'attempt', entityId: 'a1', actor: 'Priya Sharma', actorRole: null, details: null }], next: null };
    return {};
  });
});

describe('Proctoring settings page', () => {
  it('shows the company value (a place value does not count) and saves a change with PUT /org/settings', async () => {
    (useYxPermissions as jest.Mock).mockReturnValue(new Set(['assessments.settings.manage']));
    wrap(<YxProctoringSettingsPage />);
    expect(await screen.findByRole('radio', { name: /AI-only/ })).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(screen.getByRole('radio', { name: /Record & review/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Save settings' }));
    await waitFor(() => expect(api).toHaveBeenCalledWith('/org/settings', { method: 'PUT', body: JSON.stringify({ key: 'asmt.proctor_mode', value: 'record', scopeType: 'tenant' }) }, 'tok'));
    expect(api.mock.calls.filter(([, init]) => init?.method === 'PUT')).toHaveLength(1);
  });

  it('negative: no settings key, or acting for someone, means view only', async () => {
    (useYxPermissions as jest.Mock).mockReturnValue(new Set(['asmt.test.manage']));
    const { unmount } = wrap(<YxProctoringSettingsPage />);
    await screen.findByText('View only');
    expect(screen.queryByRole('button', { name: 'Save settings' })).toBeNull();
    unmount();
    (useYxPermissions as jest.Mock).mockReturnValue(new Set(['assessments.settings.manage']));
    (useAuth as jest.Mock).mockReturnValue({ accessToken: 'tok', impersonating: true, actingSuperAdmin: false });
    wrap(<YxProctoringSettingsPage />);
    await screen.findByText('View only');
  });
});

describe('Proctoring activity page', () => {
  it("reads the audit log's Proctoring area and offers the export with audit.export", async () => {
    (useYxPermissions as jest.Mock).mockReturnValue(new Set(['audit.view', 'audit.export']));
    wrap(<YxProctoringActivityPage />);
    const table = await screen.findByRole('table', { name: 'Proctoring actions' });
    expect(await within(table).findByText('Priya viewed the evidence of an attempt')).toBeTruthy();
    expect(api).toHaveBeenCalledWith('/payroll/audit?area=proctoring', {}, 'tok');
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeTruthy();
  });

  it('negative: without audit.export there is no export', async () => {
    (useYxPermissions as jest.Mock).mockReturnValue(new Set(['audit.view']));
    wrap(<YxProctoringActivityPage />);
    await screen.findByRole('table', { name: 'Proctoring actions' });
    expect(screen.queryByRole('button', { name: 'Export CSV' })).toBeNull();
  });

  it('negative: a 403 on either page says who grants access, not that loading failed', async () => {
    (useYxPermissions as jest.Mock).mockReturnValue(new Set());
    api.mockRejectedValue(Object.assign(new Error('Forbidden'), { status: 403 }));
    const a = wrap(<YxProctoringActivityPage />);
    expect(await screen.findByText(/your System Admin/)).toBeTruthy();
    a.unmount();
    wrap(<YxProctoringSettingsPage />);
    expect(await screen.findByText(/your System Admin/)).toBeTruthy();
    expect(screen.queryByText("We couldn't load the proctoring settings.")).toBeNull();
  });
});

describe('ID review page (part 3)', () => {
  it('a proctor clears a check with a reason through the queue route', async () => {
    (useYxPermissions as jest.Mock).mockReturnValue(new Set(['asmt.proctor']));
    wrap(<YxIdReviewPage />);
    const box = await screen.findByRole('region', { name: 'ID check for Asha Rao' });
    await userEvent.type(within(box).getByRole('textbox'), 'Matched the admit card on video');
    await userEvent.click(within(box).getByRole('button', { name: 'Clear identity' }));
    await waitFor(() => expect(api).toHaveBeenCalledWith('/asmt/id-reviews/r1/clear', { method: 'POST', body: JSON.stringify({ reason: 'Matched the admit card on video' }) }, 'tok'));
  });

  it('negative: a short reason is named under the field and nothing is sent (buttons are never disabled)', async () => {
    (useYxPermissions as jest.Mock).mockReturnValue(new Set(['asmt.proctor']));
    wrap(<YxIdReviewPage />);
    const box = await screen.findByRole('region', { name: 'ID check for Asha Rao' });
    await userEvent.type(within(box).getByRole('textbox'), 'ok');
    await userEvent.click(within(box).getByRole('button', { name: 'Clear identity' }));
    expect(await within(box).findByText('Write at least 10 characters.')).toBeInTheDocument();
    expect(api).not.toHaveBeenCalledWith('/asmt/id-reviews/r1/clear', expect.anything(), 'tok');
  });

  it('negative: without the proctor key, or acting for someone, nothing can be decided', async () => {
    (useYxPermissions as jest.Mock).mockReturnValue(new Set(['asmt.results.view']));
    const { unmount } = wrap(<YxIdReviewPage />);
    await screen.findByRole('region', { name: 'ID check for Asha Rao' });
    expect(screen.queryByRole('button', { name: 'Clear identity' })).toBeNull();
    unmount();
    (useYxPermissions as jest.Mock).mockReturnValue(new Set(['asmt.proctor']));
    (useAuth as jest.Mock).mockReturnValue({ accessToken: 'tok', impersonating: false, actingSuperAdmin: true });
    wrap(<YxIdReviewPage />);
    await screen.findByRole('region', { name: 'ID check for Asha Rao' });
    expect(screen.queryByRole('button', { name: 'Propose refusal' })).toBeNull();
  });
});

describe('Slot calendar page (part 4)', () => {
  it("reads the week from the slot route, moves a week on, and changes a slot's seats with POST", async () => {
    (useYxPermissions as jest.Mock).mockReturnValue(new Set(['asmt.test.manage']));
    wrap(<YxSlotCalendarPage />);
    await screen.findByRole('button', { name: /9:00 am.*Online.*30 \/ 36 booked/ });
    const first = api.mock.calls.find(([p]) => String(p).startsWith('/asmt/slots?from='))![0] as string;
    expect(new Date(`${first.slice(-10)}T00:00:00Z`).getUTCDay()).toBe(1);
    // Next week's Monday is always ahead, so its slot can still change.
    await userEvent.click(screen.getByRole('button', { name: 'Next week' }));
    await waitFor(() => expect(api.mock.calls.filter(([p]) => String(p).startsWith('/asmt/slots?from=')).length).toBeGreaterThan(1));
    await userEvent.click(await screen.findByRole('button', { name: /9:00 am.*Online.*30 \/ 36 booked/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Change capacity' }));
    const dlg = screen.getByRole('dialog', { name: 'Change capacity' });
    const field = within(dlg).getByRole('textbox');
    await userEvent.clear(field);
    await userEvent.type(field, '40');
    await userEvent.click(within(dlg).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api).toHaveBeenCalledWith('/asmt/slots/s1/seats', expect.objectContaining({ method: 'POST', body: JSON.stringify({ seats: 40 }) }), 'tok'));
  });

  it('negative: acting for someone is view only; a 403 says who grants access', async () => {
    (useYxPermissions as jest.Mock).mockReturnValue(new Set(['asmt.test.manage']));
    (useAuth as jest.Mock).mockReturnValue({ accessToken: 'tok', impersonating: true, actingSuperAdmin: false });
    const a = wrap(<YxSlotCalendarPage />);
    await screen.findByRole('button', { name: /9:00 am/ });
    expect(screen.queryByRole('button', { name: 'Add slot' })).toBeNull();
    a.unmount();
    api.mockRejectedValue(Object.assign(new Error('Forbidden'), { status: 403 }));
    wrap(<YxSlotCalendarPage />);
    expect(await screen.findByText(/your System Admin/)).toBeTruthy();
  });
});

describe('Test centres page (part 5)', () => {
  it("reads the centres and the first centre's board for today, and adds an invigilator with POST", async () => {
    (useYxPermissions as jest.Mock).mockReturnValue(new Set(['asmt.test.manage']));
    wrap(<YxTestCentresPage />);
    expect(await screen.findByText('1 of 1')).toBeTruthy();
    expect(api.mock.calls.some(([p]) => /^\/asmt\/centres\/c1\/board\?day=\d{4}-\d{2}-\d{2}$/.test(p))).toBe(true);
    await userEvent.click(screen.getByRole('tab', { name: 'Centres (1)' }));
    await userEvent.click(screen.getByText('FC Road, Pune'));
    const dlg = screen.getByRole('dialog', { name: 'Pune Hall' });
    const boxes = within(dlg).getAllByRole('textbox');
    await userEvent.type(boxes[boxes.length - 2]!, 'Lata');
    await userEvent.type(boxes[boxes.length - 1]!, 'lata@x.in');
    await userEvent.click(within(dlg).getByRole('button', { name: 'Add invigilator' }));
    await waitFor(() => expect(api).toHaveBeenCalledWith('/asmt/centres/c1/invigilators', { method: 'POST', body: JSON.stringify({ name: 'Lata', email: 'lata@x.in' }) }, 'tok'));
  });

  it('negative: acting for someone is view only; a 403 says who grants access', async () => {
    (useYxPermissions as jest.Mock).mockReturnValue(new Set(['asmt.test.manage']));
    (useAuth as jest.Mock).mockReturnValue({ accessToken: 'tok', impersonating: true, actingSuperAdmin: false });
    const { unmount } = wrap(<YxTestCentresPage />);
    await screen.findByText('1 of 1');
    expect(screen.queryByRole('button', { name: 'Add centre' })).toBeNull();
    unmount();
    api.mockImplementation(async () => {
      throw Object.assign(new Error('Forbidden'), { status: 403 });
    });
    wrap(<YxTestCentresPage />);
    expect(await screen.findByText(/System Admin/)).toBeTruthy();
  });
});

describe('Proctor planner page (part 6)', () => {
  it('reads the week and puts a proctor on shift with POST', async () => {
    (useYxPermissions as jest.Mock).mockReturnValue(new Set(['asmt.test.manage']));
    wrap(<YxProctorPlannerPage />);
    expect(await screen.findByText('Short by 2')).toBeTruthy();
    expect(api.mock.calls.some(([p]) => /^\/asmt\/proctor-planner\?from=\d{4}-\d{2}-\d{2}$/.test(p))).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: /^Staff Java L2/ }));
    const dlg = await screen.findByRole('dialog');
    await userEvent.click(within(dlg).getByRole('combobox'));
    await userEvent.click(await screen.findByRole('option', { name: 'Karthik Rao' }));
    await userEvent.click(within(dlg).getByRole('button', { name: 'Add to shift' }));
    await waitFor(() => expect(api).toHaveBeenCalledWith('/asmt/proctor-planner/shifts', { method: 'POST', body: JSON.stringify({ slotId: 's1', userId: 'u2' }) }, 'tok'));
  });

  it('negative: a proctor may look but not add; a 403 says who grants access', async () => {
    (useYxPermissions as jest.Mock).mockReturnValue(new Set(['asmt.proctor']));
    const { unmount } = wrap(<YxProctorPlannerPage />);
    await screen.findByText('Short by 2');
    expect(screen.queryByRole('button', { name: 'Add shift' })).toBeNull();
    unmount();
    api.mockImplementation(async () => {
      throw Object.assign(new Error('Forbidden'), { status: 403 });
    });
    wrap(<YxProctorPlannerPage />);
    expect(await screen.findByText(/System Admin/)).toBeTruthy();
  });
});

describe('Drive capacity plan page (part 6)', () => {
  it('saves the plan with PUT and creates sessions from the waves', async () => {
    (useParams as jest.Mock).mockReturnValue({ id: 'g1' });
    (useYxPermissions as jest.Mock).mockReturnValue(new Set(['asmt.test.manage']));
    wrap(<YxDriveCapacityPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Save plan' }));
    await waitFor(() => expect(api).toHaveBeenCalledWith('/asmt/drives/g1/capacity', { method: 'PUT', body: JSON.stringify({ expected: 3600, perWave: 1200, gapMinutes: 90, firstWaveAt: '2030-12-20T09:00:00+05:30' }) }, 'tok'));
    await userEvent.click(screen.getByRole('button', { name: 'Create sessions from waves' }));
    expect((await screen.findAllByText('3 sessions created')).length).toBeGreaterThan(0);
  });

  it("negative: another company's drive (404) is not found; acting for someone has no Save", async () => {
    (useParams as jest.Mock).mockReturnValue({ id: 'g1' });
    (useYxPermissions as jest.Mock).mockReturnValue(new Set(['asmt.test.manage']));
    (useAuth as jest.Mock).mockReturnValue({ accessToken: 'tok', impersonating: true, actingSuperAdmin: false });
    const { unmount } = wrap(<YxDriveCapacityPage />);
    await screen.findByText(/3,600 expected candidates/);
    expect(screen.queryByRole('button', { name: 'Save plan' })).toBeNull();
    unmount();
    api.mockImplementation(async () => {
      throw Object.assign(new Error('Not found'), { status: 404 });
    });
    wrap(<YxDriveCapacityPage />);
    expect(await screen.findByText('This drive is not here.')).toBeTruthy();
  });
});

describe('Invigilator portal page (part 5)', () => {
  const signIn = async () => {
    (useParams as jest.Mock).mockReturnValue({ org: 'acme' });
    wrap(<InvigilatorPortalPage />);
    await userEvent.type(screen.getByPlaceholderText('name@example.com'), 'ravi@x.in');
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }));
    await screen.findByRole('button', { name: 'Verify and continue' });
    await userEvent.type(screen.getAllByRole('textbox')[0]!, '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Verify and continue' }));
  };

  it("the sign-in names the company by its display name from the public lookup by slug", async () => {
    const base = api.getMockImplementation()!;
    api.mockImplementation(async (path: string, ...rest: unknown[]) => (path === '/organizations/by-slug/acme/branding' ? { name: 'Acme Foods Pvt Ltd', logoUrl: null } : base(path, ...rest)));
    (useParams as jest.Mock).mockReturnValue({ org: 'acme' });
    wrap(<InvigilatorPortalPage />);
    expect((await screen.findAllByText('Acme Foods Pvt Ltd')).length).toBeGreaterThan(0);
    expect(screen.queryByText('acme')).toBeNull();
  });

  it('negative: an unknown company keeps the address name and the sign-in still works', async () => {
    const base = api.getMockImplementation()!;
    api.mockImplementation(async (path: string, ...rest: unknown[]) => {
      if (path === '/organizations/by-slug/acme/branding') throw Object.assign(new Error('Not found'), { status: 404 });
      return base(path, ...rest);
    });
    (useParams as jest.Mock).mockReturnValue({ org: 'acme' });
    wrap(<InvigilatorPortalPage />);
    await waitFor(() => expect(api).toHaveBeenCalledWith('/organizations/by-slug/acme/branding'));
    expect((await screen.findAllByText('acme')).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Send code' })).toBeTruthy();
  });

  it('signs in by code, then marks attendance with the portal session header', async () => {
    await signIn();
    expect(api).toHaveBeenCalledWith('/public/invigilator-portal/acme/code', { method: 'POST', body: JSON.stringify({ email: 'ravi@x.in' }) });
    const list = await screen.findByRole('list', { name: /Candidates/ });
    await userEvent.click(within(within(list).getByRole('group', { name: 'Attendance for Asha Rao' })).getByRole('button', { name: 'Late' }));
    await waitFor(() => expect(api).toHaveBeenCalledWith('/public/invigilator-portal/acme/bookings/b1/mark', { method: 'POST', body: JSON.stringify({ status: 'late' }), headers: { 'X-Invigilator-Portal': 'ptok' } }));
  });

  it('negative: a 401 part-way ends the session and asks to sign in again', async () => {
    await signIn();
    await screen.findByRole('list', { name: /Candidates/ });
    api.mockImplementation(async () => {
      throw Object.assign(new Error('Sign in again.'), { status: 401 });
    });
    const list = screen.getByRole('list', { name: /Candidates/ });
    await userEvent.click(within(within(list).getByRole('group', { name: 'Attendance for Asha Rao' })).getByRole('button', { name: 'Absent' }));
    expect(await screen.findByText('Your session has ended.')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Sign in again' }));
    expect(await screen.findByRole('button', { name: 'Send code' })).toBeTruthy();
  });
});
