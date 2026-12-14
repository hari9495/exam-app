import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ToastProvider } from '@yukthix/ui';
import { apiFetch } from '../../lib/api-client';
import { useAuth } from '../../lib/auth-context';
import YxSurveyBuilderPage from './(app)/engage/surveys/new/page';
import YxSurveyEditPage from './(app)/engage/surveys/[id]/edit/page';

jest.mock('next/navigation', () => ({ useRouter: jest.fn(), usePathname: jest.fn(), useSearchParams: jest.fn(), useParams: jest.fn() }));
jest.mock('../../lib/api-client', () => ({ apiFetch: jest.fn(), apiFetchBlob: jest.fn(), API_BASE: 'http://api.test' }));
jest.mock('../../lib/auth-context', () => ({ useAuth: jest.fn() }));

// ENG-04 survey builder walk (coordinator 10 Dec 2026): the starters arrive with the options, the audience is counted,
// a manager without the company key sees no access; new and edit are one page. Positive and negative.
const wrap = (ui: React.ReactElement) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ToastProvider>{ui}</ToastProvider>
    </QueryClientProvider>,
  );
const api = apiFetch as jest.Mock;
const push = jest.fn();
const STARTERS = [
  { id: 'enps', text: 'How likely are you to recommend this company as a place to work?', kind: 'enps', theme: 'eNPS' },
  { id: 'clarity', text: 'I know what is expected of me at work.', kind: 'rating', theme: 'Clarity' },
];
const OPTIONS = { starters: { pulse: STARTERS, enps: STARTERS.slice(0, 1), engagement: STARTERS, onboarding: STARTERS, exit: STARTERS }, minGroup: 6, locations: [{ id: 'loc-1', name: 'Hosur plant' }], departments: [], groups: [] };
const serve = (routes: Record<string, unknown>) =>
  api.mockImplementation(async (path: string, init?: RequestInit) => {
    if (path.startsWith('/rbac/me/permissions')) return [];
    const key = `${init?.method ?? 'GET'} ${path.split('?')[0]}`;
    if (!(key in routes)) throw Object.assign(new Error(`unexpected ${key}`), { status: 404 });
    const r = routes[key];
    if (r instanceof Error) throw r;
    return typeof r === 'function' ? (r as (b: unknown) => unknown)(init?.body ? JSON.parse(String(init.body)) : undefined) : r;
  });

beforeEach(() => {
  api.mockReset();
  push.mockReset();
  (useRouter as jest.Mock).mockReturnValue({ push, replace: jest.fn() });
  (usePathname as jest.Mock).mockReturnValue('/yx/engage/surveys/new');
  (useSearchParams as jest.Mock).mockReturnValue(new URLSearchParams(''));
  (useParams as jest.Mock).mockReturnValue({});
  (useAuth as jest.Mock).mockReturnValue({ accessToken: 'tok', role: 'admin', actingSuperAdmin: false, isLoading: false, logout: jest.fn() });
});

describe('Engage › New survey (ENG-04)', () => {
  it('a new survey starts with the starter questions once the options arrive, and counts the audience', async () => {
    serve({ 'GET /engage/surveys/options': OPTIONS, 'POST /engage/surveys/reach': { count: 248 } });
    wrap(<YxSurveyBuilderPage />);
    expect(await screen.findByText('2 questions across 2 themes; may repeat every month')).toBeInTheDocument();
    expect(screen.getAllByText('2 questions')[0]).toHaveClass('yx-stepper__desc');
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('248 people today')).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith('/engage/surveys/reach', { method: 'POST', body: JSON.stringify({ locationIds: [], departmentIds: [], groupIds: [] }) }, 'tok');
  });

  it('negative: without the company survey key (a manager) the page says no access, not an endless loading', async () => {
    serve({ 'GET /engage/surveys/options': Object.assign(new Error('Forbidden'), { status: 403 }) });
    wrap(<YxSurveyBuilderPage />);
    expect(await screen.findByText(/access to company surveys/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
  });

  it('negative: a failed load offers Retry, which loads again', async () => {
    let n = 0;
    serve({ 'GET /engage/surveys/options': () => (n++ === 0 ? Promise.reject(Object.assign(new Error('down'), { status: 500 })) : OPTIONS), 'POST /engage/surveys/reach': { count: 3 } });
    wrap(<YxSurveyBuilderPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('radiogroup', { name: 'Template' })).toBeInTheDocument();
  });

  it('a draft opens on the edit address in the same builder and saves with PUT', async () => {
    (useParams as jest.Mock).mockReturnValue({ id: 's9' });
    const draft = { id: 's9', name: 'Pulse, December', type: 'pulse', anonymous: true, minGroup: 5, questions: STARTERS, locationIds: [], departmentIds: [], groupIds: [], opensOn: '2026-12-10', closesOn: '2026-12-20', remind: true, repeat: 'none', autoInvite: false, autoAfterDays: 30, status: 'draft' };
    serve({ 'GET /engage/surveys/options': OPTIONS, 'GET /engage/surveys/s9': draft, 'POST /engage/surveys/reach': { count: 3 }, 'PUT /engage/surveys/s9': { id: 's9' } });
    wrap(<YxSurveyEditPage />);
    expect(await screen.findByRole('heading', { name: 'Survey draft · Pulse, December' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save and exit' }));
    await waitFor(() => expect(api).toHaveBeenCalledWith('/engage/surveys/s9', expect.objectContaining({ method: 'PUT' }), 'tok'));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/yx/engage/surveys'));
  });
});
