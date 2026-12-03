import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PoliciesPageScreen } from './governance';
import { policyPoints, type PolicyPointsInput } from './policy-points-live';

// 3044 (PLT-31): the Time & Leave policies page, live.
const base: PolicyPointsInput = {
  registry: {
    'leave.year_start_month': { label: 'Leave year starts in', values: ['1', '4'], default: '1' },
    'roster.max_daily_hours': { label: 'Most hours in a day', values: ['8', '9', '10'], default: '9', scopes: ['tenant', 'location'], dated: true },
    'roster.max_weekly_hours': { label: 'Most hours in a week', values: ['48', '54'], default: '48' },
  },
  overrides: [
    { key: 'leave.year_start_month', scopeType: 'tenant', scopeId: 't', validFrom: null, value: '4' },
    { key: 'roster.max_daily_hours', scopeType: 'location', scopeId: 'l1', validFrom: '2026-01-01', value: '10' },
    { key: 'roster.max_daily_hours', scopeType: 'tenant', scopeId: 't', validFrom: '2026-01-01', value: '8' },
    { key: 'roster.max_daily_hours', scopeType: 'tenant', scopeId: 't', validFrom: '2027-04-01', value: '9' },
  ],
  placeNames: { 'location:l1': 'Hosur plant (location)' },
  history: [
    { key: 'roster.max_daily_hours', by: 'Farhan Sheikh', at: '2026-11-20T05:00:00Z' },
    { key: 'leave.year_start_month', by: 'Lakshmi Venkatesan', at: '2026-04-02T05:00:00Z' },
    { key: 'roster.max_daily_hours', by: 'Someone earlier', at: '2026-01-02T05:00:00Z' },
  ],
  pending: [{ key: 'roster.max_weekly_hours' }],
  pages: [
    { id: '3.3', title: 'Shifts & patterns', href: '/yx/settings/time/shifts-and-patterns' },
    { id: '3.9', title: 'Leave year', href: '/yx/settings/time/leave-year' },
  ],
  today: '2026-12-01',
};

describe('policyPoints (PLT-31)', () => {
  it('the value in force today in words, where it differs, starter or customised, the last change and what waits', () => {
    const rows = policyPoints(base);
    const daily = rows.find((r) => r.id === 'roster.max_daily_hours')!;
    expect(daily).toMatchObject({ rule: '8 · different in 1 place', scopes: ['Whole company', 'Hosur plant (location)'], origin: 'Customised', by: 'Farhan Sheikh', scheduled: '2027-04-01', href: '/yx/settings/time/shifts-and-patterns', page: 'Shifts & patterns' });
    expect(rows.find((r) => r.id === 'leave.year_start_month')).toMatchObject({ rule: 'April', origin: 'Customised', by: 'Lakshmi Venkatesan' });
    expect(rows.find((r) => r.id === 'roster.max_weekly_hours')).toMatchObject({ rule: '48', origin: 'Starter', changed: null, by: 'YukthiX starter', pending: true });
  });

  it('negative: only the pages the viewer may open, keys the registry does not know are left out, a point is listed once', () => {
    const onlyLeave = policyPoints({ ...base, pages: [base.pages[1]!] });
    expect(onlyLeave.map((r) => r.id)).toEqual(['leave.year_start_month']);
    expect(policyPoints({ ...base, registry: {} })).toEqual([]);
    expect(policyPoints({ ...base, pages: [...base.pages, base.pages[0]!] }).filter((r) => r.id === 'roster.max_daily_hours')).toHaveLength(1);
    // A place no longer in use still counts, by a neutral name.
    expect(policyPoints({ ...base, placeNames: {} }).find((r) => r.id === 'roster.max_daily_hours')!.scopes).toContain('A place no longer in use');
  });
});

describe('PLT-31 Policies page (live)', () => {
  it('lists the points; a row opens its settings page; Lookup tables opens', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const onOpen = vi.fn();
    const onLookupTables = vi.fn();
    render(<PoliciesPageScreen live={{ state: 'ready', onRetry: vi.fn(), rows: policyPoints(base), onOpen, onLookupTables }} />);
    expect(screen.getByText('3 policy points · 2 customised · 1 waiting for a second person')).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Policy points' });
    expect(within(table).getByText(/changes on 1 Apr 2027/)).toBeInTheDocument();
    expect(within(table).getByText(/Not changed since set-up · waiting for a second person/)).toBeInTheDocument();
    await u.click(within(table).getByText('Leave year starts in'));
    expect(onOpen).toHaveBeenCalledWith('/yx/settings/time/leave-year');
    await u.click(screen.getByRole('button', { name: 'Lookup tables' }));
    expect(onLookupTables).toHaveBeenCalled();
  });

  it('negative: no access hides the list; none to show says why', () => {
    const r = render(<PoliciesPageScreen live={{ state: 'no-access', onRetry: vi.fn(), rows: [], onOpen: vi.fn() }} />);
    expect(screen.queryByRole('table', { name: 'Policy points' })).toBeNull();
    r.unmount();
    render(<PoliciesPageScreen live={{ state: 'ready', onRetry: vi.fn(), rows: [], onOpen: vi.fn() }} />);
    expect(screen.getByText('No policy points you can see.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Lookup tables' })).toBeNull();
  });
});
