import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { YxI18nProvider, formatIndiaDateIn } from './index';
import { formatDateIndia } from '../lib/format';
import { MyRequestsPhone, MyRequestsScreen } from '../screens/platform-a/inbox';
import { MY_REQUESTS, type MyRequest } from '../screens/platform-a/platform-data';
import { MobileRequestsTabScreen } from '../screens/settings/mobile-me';

// 2951: the web passes the parts of "where it is" (status, date, step); the kit words them in the reader's language.
const rows: MyRequest[] = [
  { ...MY_REQUESTS[0], id: 'a', latestStep: 'web words (unused)', where: { state: 'approved', on: new Date(2026, 11, 3) } },
  { ...MY_REQUESTS[1], id: 'p', latestStep: 'web words (unused)', waitingOn: 'Suresh Pillai', where: { state: 'pending', step: { name: 'Finance review', index: 2, of: 3 } } },
  { ...MY_REQUESTS[5], id: 'r', latestStep: 'web words (unused)', where: { state: 'rejected' } },
];
const mine = [
  { id: 'm1', title: 'Earned leave', sub: 'web words (unused)', where: { state: 'pending' as const, waitingOn: 'Divya', on: new Date(2026, 11, 1) }, status: 'Pending', tone: 'info' as const, href: '#' },
  { id: 'm2', title: 'Internet bill', sub: 'web words (unused)', where: { state: 'approved' as const, on: new Date(2026, 11, 3) }, status: 'Approved', tone: 'success' as const, href: '#' },
  { id: 'm3', title: 'Old line', sub: 'Sent 2 Dec 2026', status: 'Pending', tone: 'info' as const, href: '#' },
];
const tab = () => <MobileRequestsTabScreen manager={false} live={{ mine, team: null, onNavigate: () => undefined }} />;

describe('2951: where a request is, in the reader\'s language', () => {
  it('desk, English: the kit words the parts', () => {
    render(<MyRequestsScreen rows={rows} />);
    expect(screen.getAllByText('Approved on 3 Dec 2026').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Finance review (step 2 of 3)').length).toBeGreaterThan(0);
    expect(screen.getAllByText('With Suresh Pillai').length).toBeGreaterThan(0);
    expect(screen.queryByText('web words (unused)')).toBeNull();
  });

  it('desk, Hindi: the same parts in Hindi; no English line left', () => {
    render(<YxI18nProvider locale="hi"><MyRequestsScreen rows={rows} /></YxI18nProvider>);
    expect(screen.getAllByText(/^3 .+ 2026 को मंज़ूर$/).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Finance review (चरण 3 में से 2)').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Suresh Pillai के पास').length).toBeGreaterThan(0);
    expect(screen.queryByText(/Approved on|step 2 of 3|With Suresh/)).toBeNull();
  });

  it('phone list, Hindi', () => {
    render(<YxI18nProvider locale="hi"><MyRequestsPhone rows={rows} /></YxI18nProvider>);
    expect(screen.getByText(/^3 .+ 2026 को मंज़ूर$/)).toBeInTheDocument();
    expect(screen.queryByText(/Approved on/)).toBeNull();
  });

  it('phone Requests tab: English, Hindi, and a row without parts keeps the web line', () => {
    const { unmount } = render(tab());
    expect(screen.getByText('With Divya since 1 Dec 2026')).toBeInTheDocument();
    expect(screen.getByText('Approved 3 Dec 2026')).toBeInTheDocument();
    expect(screen.getByText('Sent 2 Dec 2026')).toBeInTheDocument();
    unmount();
    render(<YxI18nProvider locale="hi">{tab()}</YxI18nProvider>);
    expect(screen.getByText(/^1 .+ 2026 से Divya के पास$/)).toBeInTheDocument();
    expect(screen.getByText(/^3 .+ 2026 को मंज़ूर$/)).toBeInTheDocument();
    expect(screen.queryByText(/With Divya since/)).toBeNull();
  });

  it('negative: rows without parts still show the web words', () => {
    render(<MyRequestsScreen rows={[{ ...MY_REQUESTS[1], id: 'x' }]} />);
    expect(screen.getAllByText(MY_REQUESTS[1].latestStep).length).toBeGreaterThan(0);
  });
});

describe("2951 follow-up: request dates are the India date, whatever the viewer's time zone", () => {
  it('19:00 UTC on 30 Nov is 1 Dec in India, in English and Hindi', () => {
    const at = new Date('2026-11-30T19:00:00Z');
    expect(formatDateIndia(at)).toBe('1 Dec 2026');
    expect(formatIndiaDateIn('en', at)).toBe('1 Dec 2026');
    expect(formatIndiaDateIn('hi', at)).toMatch(/^1 .+ 2026$/);
  });
  it('negative: 18:29 UTC is still the same India day (30 Nov)', () => {
    expect(formatDateIndia(new Date('2026-11-30T18:29:00Z'))).toBe('30 Nov 2026');
  });
});
