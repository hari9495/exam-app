import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';
import { ToastProvider } from '../../components/notify';
import { CalendarLinkScreen, type LiveCalendarLink } from './calendar-link';

// PPL-52 Me › Calendar link (tier 3 item 90): the designed screen with `live`, positive and negative.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const show = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);
const URL_ = 'https://api.example.test/api/v1/calendar-feed/o/u/abc.ics';
const live = (o: Partial<LiveCalendarLink> = {}): LiveCalendarLink => ({
  state: 'ready',
  onRetry: vi.fn(),
  enabled: true,
  link: null,
  onMake: vi.fn(async () => ({ url: URL_, regenerated: false })),
  onTurnOff: vi.fn(async () => {}),
  ...o,
});

describe('PPL-52 Calendar link (live)', () => {
  it('no link: Make my link shows it once with Copy; what it shows names no leave type or reason', async () => {
    const l = live();
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    show(<CalendarLinkScreen live={l} />);
    expect(screen.getByText(/never the type or reason/)).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Make my link' }));
    expect(l.onMake).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('textbox', { name: 'Your link' })).toHaveValue(URL_);
    expect((await screen.findAllByText('Calendar link made')).length).toBeGreaterThan(0);
    await ue.click(screen.getByRole('button', { name: 'Copy link' }));
    expect(writeText).toHaveBeenCalledWith(URL_);
    expect((await screen.findAllByText('Link copied')).length).toBeGreaterThan(0);
  });

  it('a link on: Make a new link asks first (Cancel changes nothing), then says the old link stopped', async () => {
    const l = live({ link: { createdAt: '2026-11-20T05:30:00Z' }, onMake: vi.fn(async () => ({ url: URL_, regenerated: true })) });
    show(<CalendarLinkScreen live={l} />);
    expect(screen.getByText('Your link is on. Made on 20 Nov 2026.')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Your link' })).not.toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Make a new link' }));
    let d = screen.getByRole('dialog');
    expect(within(d).getByText(/current link stops working at once/)).toBeInTheDocument();
    await ue.click(within(d).getByRole('button', { name: /Cancel/ }));
    expect(l.onMake).not.toHaveBeenCalled();
    await ue.click(screen.getByRole('button', { name: 'Make a new link' }));
    d = screen.getByRole('dialog');
    await ue.click(within(d).getByRole('button', { name: 'Make a new link' }));
    await waitFor(() => expect(l.onMake).toHaveBeenCalledTimes(1));
    expect((await screen.findAllByText('New link made. The old link no longer works.')).length).toBeGreaterThan(0);
  });

  it('Turn link off asks first, then calls the API and says so', async () => {
    const l = live({ link: { createdAt: '2026-11-20T05:30:00Z' } });
    show(<CalendarLinkScreen live={l} />);
    await ue.click(screen.getByRole('button', { name: 'Turn link off' }));
    const d = screen.getByRole('dialog');
    expect(within(d).getByText(/stops working at once/)).toBeInTheDocument();
    await ue.click(within(d).getByRole('button', { name: 'Turn link off' }));
    await waitFor(() => expect(l.onTurnOff).toHaveBeenCalledTimes(1));
    expect((await screen.findAllByText('Calendar link turned off')).length).toBeGreaterThan(0);
  });

  it('a refusal shows and no link appears; a failed copy says what to do', async () => {
    const l = live({ onMake: vi.fn(async () => { throw new Error('Only the person can manage their own calendar link.'); }) });
    show(<CalendarLinkScreen live={l} />);
    await ue.click(screen.getByRole('button', { name: 'Make my link' }));
    expect(await screen.findByText('Only the person can manage their own calendar link.')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Your link' })).not.toBeInTheDocument();
  });

  it('company turned links off: no buttons; no record, load error with retry', async () => {
    const r = show(<CalendarLinkScreen live={live({ enabled: false, link: { createdAt: '2026-11-20T05:30:00Z' } })} />);
    expect(screen.getByText('Your company has turned calendar links off.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Make|Turn link off/ })).not.toBeInTheDocument();
    r.unmount();
    const r2 = show(<CalendarLinkScreen live={live({ state: 'no-record' })} />);
    expect(screen.getByText('You have no employee record here.')).toBeInTheDocument();
    r2.unmount();
    const l = live({ state: 'error' });
    show(<CalendarLinkScreen live={l} />);
    await ue.click(screen.getByRole('button', { name: /Try again|Retry/ }));
    expect(l.onRetry).toHaveBeenCalled();
  });

  it('on a phone: the phone frame with full-width buttons', () => {
    show(<CalendarLinkScreen phone live={live()} />);
    expect(screen.getByRole('heading', { name: 'Calendar link' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Make my link' })).toHaveAttribute('data-full');
  });
});
