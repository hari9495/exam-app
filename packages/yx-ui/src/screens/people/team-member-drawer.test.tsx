import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TeamMemberDrawer, type LiveTeamMemberDrawer } from './team-member-drawer';
import type { TeamMemberSummary } from '../settings/mobile-home';

// 3016: My team › a member in a side drawer (desk).
const MEMBER: TeamMemberSummary = {
  today: '2026-09-29',
  person: { id: 'e1', name: 'Imran Qureshi', role: 'Machine Operator', team: 'Production', location: 'Hosur plant', manager: 'Karthik S', direct: false },
  todayState: { state: 'late', firstIn: '2026-09-29T04:05:00Z', lateMinutes: 35 },
  month: { present: 18, late: 2, missing: 1, absent: 0, leave: 1 },
  balances: [{ name: 'Casual leave', available: 4 }],
  requests: [{ id: 'r1', kind: 'leave', title: 'Casual leave', from: '2026-09-30', to: '2026-10-01', days: 2 }, { id: 'r2', kind: 'regularise', title: 'regularise', from: '2026-09-26', to: '2026-09-26', days: null }],
};
const liveOf = (over: Partial<LiveTeamMemberDrawer> = {}): LiveTeamMemberDrawer => ({ id: 'e1', state: 'ready', data: MEMBER, onRetry: vi.fn(), onClose: vi.fn(), onOpenRecord: vi.fn(), ...over });

describe('3016 TeamMemberDrawer', () => {
  it('role, today, this month, balances and open requests; the full record opens', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = liveOf();
    render(<TeamMemberDrawer live={live} />);
    const d = await screen.findByRole('dialog');
    expect(within(d).getByText('Machine Operator · Production · Hosur plant')).toBeInTheDocument();
    expect(within(d).getByText('Late 35 min')).toBeInTheDocument();
    expect(within(d).getByText('Karthik S')).toBeInTheDocument();
    expect(within(d).getByText('18 present · 2 late · 1 missing punch · 1 on leave')).toBeInTheDocument();
    expect(within(d).getByText('Casual leave 4')).toBeInTheDocument();
    const open = within(d).getByRole('table', { name: 'Open requests' });
    expect(within(open).getByText('Attendance fix')).toBeInTheDocument();
    await u.click(within(d).getByRole('button', { name: 'Open full record' }));
    expect(live.onOpenRecord).toHaveBeenCalledWith('e1');
  });

  it('negative: not in my team; no pay or personal words; closed when no one is chosen', async () => {
    const { unmount } = render(<TeamMemberDrawer live={liveOf({ state: 'not-found', data: null })} />);
    expect(await screen.findByText('This person is not in your team.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open full record' })).toBeNull();
    unmount();
    const r = render(<TeamMemberDrawer live={liveOf()} />);
    const d = await screen.findByRole('dialog');
    expect(d.textContent).not.toMatch(/₹|bank account|aadhaar|address|medical|date of birth/i);
    r.unmount();
    render(<TeamMemberDrawer live={liveOf({ id: null })} />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
