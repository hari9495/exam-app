import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MobileTeamMemberScreen, type LiveMobileTeamMember, type TeamMemberSummary } from './mobile-home';

// 2995: a manager's summary of one report on a phone (live).
const MEMBER: TeamMemberSummary = {
  today: '2026-10-12',
  person: { id: 'e1', name: 'Sana Nizami', role: 'Quality Inspector', team: 'Quality', location: 'Chennai office', manager: 'Karthik S', direct: false },
  todayState: { state: 'late', firstIn: '2026-10-12T04:35:00Z', lateMinutes: 35 },
  month: { present: 8, late: 2, missing: 1, absent: 0, leave: 1 },
  balances: [{ name: 'Casual leave', available: 4 }, { name: 'Earned leave', available: 11.5 }],
  requests: [{ id: 'r1', kind: 'leave', title: 'Earned leave', from: '2026-10-20', to: '2026-10-22', days: 3 }, { id: 'r2', kind: 'regularise', title: 'regularise', from: '2026-10-09', to: '2026-10-09', days: null }],
};
const liveOf = (over: Partial<LiveMobileTeamMember> = {}): LiveMobileTeamMember => ({ state: 'ready', onRetry: vi.fn(), data: MEMBER, ...over });

describe('2995 Team member (phone, live)', () => {
  it('role and team, today, balances, this month and open requests', () => {
    render(<MobileTeamMemberScreen live={liveOf()} />);
    expect(screen.getByText('Quality Inspector · Quality · Chennai office')).toBeInTheDocument();
    expect(screen.getByText('Reports to Karthik S')).toBeInTheDocument();
    expect(screen.getByText('Late 35 min')).toBeInTheDocument();
    expect(screen.getByText('Checked in 10:05 am')).toBeInTheDocument();
    expect(screen.getByText('Casual leave 4 · Earned leave 11.5')).toBeInTheDocument();
    expect(screen.getByText('8 present · 2 late · 1 missing punch · 1 on leave')).toBeInTheDocument();
    const open = screen.getByRole('list', { name: 'Open requests' });
    expect(within(open).getByText('Earned leave')).toBeInTheDocument();
    expect(within(open).getByText('20 Oct 2026 to 22 Oct 2026')).toBeInTheDocument();
    expect(within(open).getByText('Attendance fix')).toBeInTheDocument();
  });

  it('negative: never pay or personal words; read only; not in my team; a failure', () => {
    const { unmount } = render(<MobileTeamMemberScreen live={liveOf()} />);
    expect(document.body.textContent).not.toMatch(/₹|salary of|bank account|aadhaar|PAN|address|medical/i);
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    unmount();
    const r = render(<MobileTeamMemberScreen live={liveOf({ state: 'not-found', data: null })} />);
    expect(screen.getByText('This person is not in your team.')).toBeInTheDocument();
    r.unmount();
    render(<MobileTeamMemberScreen live={liveOf({ state: 'error', data: null })} />);
    expect(screen.getByText("We couldn't load this person.")).toBeInTheDocument();
  });
});

describe('3017 Send a nudge (phone team member)', () => {
  const notIn = { ...MEMBER, todayState: { state: 'not_in', firstIn: null, lateMinutes: null } };
  it('not in yet: Send a nudge reminds them, says so in a toast and turns to Reminded', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const onNudge = vi.fn(async () => undefined);
    render(<MobileTeamMemberScreen live={liveOf({ data: notIn, onNudge })} />);
    await u.click(screen.getByRole('button', { name: 'Send a nudge' }));
    expect(onNudge).toHaveBeenCalledTimes(1);
    expect((await screen.findAllByText('Sana Nizami was reminded to check in')).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Reminded' })).toBeInTheDocument();
  });

  it("negative: already in (or late, on leave): no nudge; a refused nudge shows the server's reason", async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const { unmount } = render(<MobileTeamMemberScreen live={liveOf({ onNudge: vi.fn() })} />);
    expect(screen.queryByRole('button', { name: 'Send a nudge' })).toBeNull();
    unmount();
    const onNudge = vi.fn(async () => Promise.reject(Object.assign(new Error('Sana has already checked in today.'), { status: 409 })));
    render(<MobileTeamMemberScreen live={liveOf({ data: notIn, onNudge })} />);
    await u.click(screen.getByRole('button', { name: 'Send a nudge' }));
    expect(await screen.findByText('Sana has already checked in today.')).toBeInTheDocument();
    expect(screen.getByText('Sana was not reminded')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Send a nudge' })).toBeInTheDocument());
  });

  it('negative: without the call (not their manager reaches no page) there is no button', () => {
    render(<MobileTeamMemberScreen live={liveOf({ data: notIn })} />);
    expect(screen.queryByRole('button', { name: 'Send a nudge' })).toBeNull();
  });
});
