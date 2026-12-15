import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@yukthix/ui';
import { usePathname, useSearchParams } from 'next/navigation';
import { apiFetch } from '../../lib/api-client';
import { useAuth } from '../../lib/auth-context';
import { DeskHelp } from './(app)/desk-help';
import { TourHost } from '../../lib/yx-tours';

jest.mock('next/navigation', () => ({ useRouter: jest.fn(), usePathname: jest.fn(), useSearchParams: jest.fn(), useParams: jest.fn() }));
jest.mock('../../lib/api-client', () => ({ apiFetch: jest.fn() }));
jest.mock('../../lib/auth-context', () => ({ useAuth: jest.fn() }));

// Help and onboarding H-1 (answers 941, 942): the one Help drawer asks for the help articles of the page it opens on.
const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ToastProvider>{ui}</ToastProvider></QueryClientProvider>);
const api = apiFetch as jest.Mock;
const DESK = { id: 'd1', name: 'HR desk', key: 'HR', attachmentTypes: ['pdf'], attachmentMaxMb: 10, types: [], categories: [] };
const asked: string[] = [];
const NONE = { show: true, unread: 0, entries: [] };
const TOURS_OFF = { show: false, stopped: false, tours: [] };
const serve = (page: unknown, news: unknown = NONE, tours: unknown = TOURS_OFF) =>
  api.mockImplementation(async (path: string) => {
    asked.push(path);
    if (path === '/help/tours') return tours;
    if (path.startsWith('/desk/my/kb/page')) return page;
    if (path === '/help/whats-new') return news;
    if (path === '/desk/my/desks') return [DESK];
    if (path === '/desk/my/tickets' || path === '/desk/my/banners') return [];
    throw new Error(`unexpected ${path}`);
  });

const langs = (list: string[]) => Object.defineProperty(navigator, 'languages', { value: list, configurable: true });
beforeEach(() => {
  api.mockReset();
  langs(['en-IN', 'en']);
  asked.length = 0;
  (useAuth as jest.Mock).mockReturnValue({ accessToken: 't' });
});

describe('Help drawer (live, H-1)', () => {
  it('asks for the page without its record id, and opens on This page with its articles', async () => {
    (usePathname as jest.Mock).mockReturnValue('/yx/time/leave/6f1c2a9e-0b7d-4d2a-9a77-3d1f0c1b2e44');
    serve({ on: true, articles: [{ id: 'k1', number: 41, title: 'How leave is counted', summary: null }] });
    wrap(<DeskHelp open onOpenChange={() => {}} />);
    expect(await screen.findByRole('link', { name: 'How leave is counted' })).toHaveAttribute('href', '/yx/desk/help?article=41');
    expect(asked).toContain('/desk/my/kb/page?route=%2Fyx%2Ftime%2Fleave');
    expect(screen.getByRole('tab', { name: 'This page', selected: true })).toBeInTheDocument();
  });

  it('a YukthiX article opens on the public help centre, marked From YukthiX (C-8, answer 1057)', async () => {
    (usePathname as jest.Mock).mockReturnValue('/yx/time/leave');
    serve({ on: true, articles: [{ id: 'k9', number: 7, title: 'Apply for leave', summary: null, source: 'yukthix', href: '/yx/help/yukthix/yukthix-help/apply-for-leave' }] });
    wrap(<DeskHelp open onOpenChange={() => {}} />);
    expect(await screen.findByRole('link', { name: /Apply for leave/ })).toHaveAttribute('href', '/yx/help/yukthix/yukthix-help/apply-for-leave');
    expect(screen.getByText('From YukthiX')).toBeInTheDocument();
  });

  it('negative: page help turned off by the company hides This page; the drawer opens on Ask', async () => {
    (usePathname as jest.Mock).mockReturnValue('/yx/time/leave');
    serve({ on: false, articles: [] });
    wrap(<DeskHelp open onOpenChange={() => {}} />);
    await waitFor(() => expect(asked.some((p) => p.startsWith('/desk/my/kb/page'))).toBe(true));
    await screen.findByRole('textbox', { name: /Subject/ });
    expect(await screen.findByRole('tab', { name: 'Ask', selected: true })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'This page' })).toBeNull();
  });

  it("answer 964: asks for the articles in the person's language (the browser's first one offered)", async () => {
    (usePathname as jest.Mock).mockReturnValue('/yx/time/leave');
    langs(['ta-IN', 'en']);
    serve({ on: true, articles: [{ id: 'k9', number: 77, title: 'விடுப்பு எப்படி கணக்கிடப்படுகிறது', summary: null }] });
    wrap(<DeskHelp open onOpenChange={() => {}} />);
    expect(await screen.findByRole('link', { name: 'விடுப்பு எப்படி கணக்கிடப்படுகிறது' })).toHaveAttribute('href', '/yx/desk/help?article=77');
    expect(asked).toContain('/desk/my/kb/page?route=%2Fyx%2Ftime%2Fleave&lang=ta');
  });

  it("negative 964: English or a language the help centre does not offer asks without lang", async () => {
    (usePathname as jest.Mock).mockReturnValue('/yx/time/leave');
    langs(['fr-FR', 'de']);
    serve({ on: true, articles: [] });
    wrap(<DeskHelp open onOpenChange={() => {}} />);
    await waitFor(() => expect(asked).toContain('/desk/my/kb/page?route=%2Fyx%2Ftime%2Fleave'));
  });

  it("H-4 merge: What's new is a tab, shown when there are entries", async () => {
    (usePathname as jest.Mock).mockReturnValue('/yx/home');
    serve({ on: true, articles: [] }, { show: true, unread: 1, entries: [{ id: 'n1', date: '2026-11-10', product: 'YukthiX HR', title: 'Comp-off expiry on the balance card', body: 'Shown on web and mobile.', unread: true }] });
    wrap(<DeskHelp open onOpenChange={() => {}} />);
    expect(await screen.findByRole('tab', { name: "What's new" })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Tours' })).toBeNull();
  });

  it("negative: no What's new tab with no entries, or with What's new turned off", async () => {
    (usePathname as jest.Mock).mockReturnValue('/yx/home');
    serve({ on: true, articles: [] }, { show: false, unread: 0, entries: [] });
    wrap(<DeskHelp open onOpenChange={() => {}} />);
    await waitFor(() => expect(asked).toContain('/help/whats-new'));
    await screen.findByRole('tab', { name: 'Ask' });
    expect(screen.queryByRole('tab', { name: "What's new" })).toBeNull();
  });

  it('answer 944 (H-5): the Tours tab lists the person\'s tours; starting one closes Help and shows the tour', async () => {
    (usePathname as jest.Mock).mockReturnValue('/yx/time/leave');
    serve({ on: true, articles: [] }, NONE, { show: true, stopped: false, tours: [{ id: 'employee', version: 1, page: '/yx/home', status: 'completed', step: 2 }] });
    const onOpenChange = jest.fn();
    wrap(
      <TourHost pathname="/yx/time/leave">
        <DeskHelp open onOpenChange={onOpenChange} />
      </TourHost>,
    );
    // The drawer remounts once the desks load (it is keyed on them); click Tours after that.
    await waitFor(() => expect(asked).toContain('/desk/my/desks'));
    await screen.findByRole('textbox', { name: /Subject/ });
    await userEvent.setup({ pointerEventsCheck: 0 }).click(await screen.findByRole('tab', { name: 'Tours' }));
    await userEvent.setup({ pointerEventsCheck: 0 }).click(await screen.findByRole('button', { name: 'Replay tour' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(await screen.findByRole('heading', { name: 'Clock in from Home' })).toBeInTheDocument();
  });

  it('negative 944: no Tours tab while the company has tours off', async () => {
    (usePathname as jest.Mock).mockReturnValue('/yx/time/leave');
    serve({ on: true, articles: [] });
    wrap(
      <TourHost pathname="/yx/time/leave">
        <DeskHelp open onOpenChange={() => {}} />
      </TourHost>,
    );
    await waitFor(() => expect(asked).toContain('/help/tours'));
    await screen.findByRole('tab', { name: 'Ask' });
    expect(screen.queryByRole('tab', { name: 'Tours' })).toBeNull();
  });
});

// Ask YukthiX, one bot (founder 8 Dec 2026): the floating window on desk widths, opened from the launcher or the drawer's
// tab; under 768px the tab holds the chat. Never for YukthiX staff (403) or while acting for someone.
describe('Ask YukthiX in the Help drawer and the floating window', () => {
  const ON = { on: true, mode: 'full', reason: null, provider: { host: 'api.anthropic.com', region: 'US' }, keepDays: 30, limits: { hour: 30, day: 150 }, remaining: { hour: 30, day: 150 }, conversation: null };
  const serveAsk = (copilot: unknown) => {
    serve({ on: false, articles: [] });
    const base = api.getMockImplementation()!;
    api.mockImplementation(async (path: string, ...rest: unknown[]) => {
      if (path === '/copilot') {
        asked.push(path);
        if (copilot instanceof Error) throw copilot;
        return copilot;
      }
      return base(path, ...rest);
    });
  };
  const phoneWidth = (on: boolean) => Object.defineProperty(window, 'matchMedia', { configurable: true, value: (q: string) => ({ matches: on, media: q, addEventListener: () => {}, removeEventListener: () => {} }) });
  beforeEach(() => (usePathname as jest.Mock).mockReturnValue('/yx/home'));
  afterEach(() => phoneWidth(false));

  it('desk width: the launcher shows; the tab opens the window and closes Help (one chat, not two)', async () => {
    phoneWidth(false);
    serveAsk(ON);
    const onOpenChange = jest.fn();
    wrap(<DeskHelp open onOpenChange={onOpenChange} />);
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    await user.click(await screen.findByRole('tab', { name: 'Ask YukthiX' }));
    expect(screen.queryByPlaceholderText(/Ask how to do something/)).toBeNull();
    // The launcher is on the page (hidden from the accessibility tree while the Help drawer is open over it).
    expect(document.querySelector('.yx-chat-launcher')).not.toBeNull();
    await user.click(await screen.findByRole('button', { name: 'Open Ask YukthiX' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(await screen.findByRole('dialog', { name: 'Ask YukthiX' })).toBeInTheDocument();
  });

  it('under 768px: no launcher; the tab holds the chat itself', async () => {
    phoneWidth(true);
    serveAsk(ON);
    wrap(<DeskHelp open onOpenChange={() => {}} />);
    await userEvent.setup({ pointerEventsCheck: 0 }).click(await screen.findByRole('tab', { name: 'Ask YukthiX' }));
    expect(await screen.findByPlaceholderText(/Ask how to do something/)).toBeInTheDocument();
    expect(document.querySelector('.yx-chat-launcher')).toBeNull();
  });

  it('negative: YukthiX staff (the API answers 403): no launcher and no tab', async () => {
    phoneWidth(false);
    serveAsk(Object.assign(new Error('Ask YukthiX is for people in a customer company.'), { status: 403 }));
    wrap(<DeskHelp open onOpenChange={() => {}} />);
    await waitFor(() => expect(asked).toContain('/copilot'));
    await screen.findByRole('tab', { name: 'Ask' });
    expect(screen.queryByRole('tab', { name: 'Ask YukthiX' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open Ask YukthiX' })).toBeNull();
    expect(document.querySelector('.yx-chat-launcher')).toBeNull();
  });

  it('negative: while acting for someone it is not even asked for: no launcher, no tab', async () => {
    phoneWidth(false);
    (useAuth as jest.Mock).mockReturnValue({ accessToken: 't', impersonating: true, actingSuperAdmin: false });
    serveAsk(ON);
    wrap(<DeskHelp open onOpenChange={() => {}} />);
    await screen.findByRole('tab', { name: 'Ask' });
    await waitFor(() => expect(asked).toContain('/desk/my/desks'));
    expect(asked).not.toContain('/copilot');
    expect(screen.queryByRole('tab', { name: 'Ask YukthiX' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open Ask YukthiX' })).toBeNull();
    expect(document.querySelector('.yx-chat-launcher')).toBeNull();
  });

  it('negative: off for the person (no help answers, company AI off): no launcher and no tab', async () => {
    phoneWidth(false);
    serveAsk({ ...ON, on: false, mode: 'help', reason: 'Off.' });
    wrap(<DeskHelp open onOpenChange={() => {}} />);
    await waitFor(() => expect(asked).toContain('/copilot'));
    await screen.findByRole('tab', { name: 'Ask' });
    expect(screen.queryByRole('tab', { name: 'Ask YukthiX' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open Ask YukthiX' })).toBeNull();
    expect(document.querySelector('.yx-chat-launcher')).toBeNull();
  });
  // Copilot part 3 (PLT-47 phone and chat): the phone's chat is the Mobile channel; a chat app's card link (?ask=1)
  // opens Ask YukthiX on its card, where the person confirms in their own session.
  describe('part 3: the phone card and the chat link', () => {
    const CARD = { id: 'p1', tool: 'leave.apply', title: 'Apply casual leave for Arjun Mehta', changes: [{ field: 'Dates', value: 'Thu 8 Oct 2026 (1 day)' }], dataUsed: ['Your leave balance'], status: 'proposed', expiresAt: '2099-01-01T00:00:00.000Z', ref: null, reason: null };
    const WITH_CARD = { ...ON, conversation: { id: 'c1', turns: 1, messages: [{ id: 'm1', role: 'user', text: 'Leave on 8 Oct', outcome: null, dataUsed: [] }, { id: 'm2', role: 'assistant', text: 'Check it.', outcome: 'answered', dataUsed: [], proposals: [CARD], help: null }] } };
    const fromChat = (on: boolean) => (useSearchParams as jest.Mock).mockReturnValue(new URLSearchParams(on ? 'ask=1' : ''));
    const posts: { path: string; body: unknown }[] = [];
    const servePhone = () => {
      serveAsk(WITH_CARD);
      const base = api.getMockImplementation()!;
      api.mockImplementation(async (path: string, init?: { method?: string; body?: string }, ...rest: unknown[]) => {
        if (init?.method === 'POST') {
          posts.push({ path, body: init.body ? JSON.parse(init.body) : null });
          if (path === '/copilot/proposals/p1/confirm') return { ...CARD, status: 'confirmed', ref: 'Leave 2026-10-08', message: 'Leave request sent for approval.' };
          if (path === '/copilot/proposals/p1/cancel') return { ...CARD, status: 'cancelled' };
          if (path === '/copilot/ask') return { remaining: ON.remaining, conversation: WITH_CARD.conversation };
        }
        return base(path, init, ...rest);
      });
    };
    beforeEach(() => {
      posts.length = 0;
      fromChat(false);
    });
    afterEach(() => (useSearchParams as jest.Mock).mockReset());

    it('phone: the card confirms like the web (as the person, through the API) and shows what was done', async () => {
      phoneWidth(true);
      servePhone();
      wrap(<DeskHelp open onOpenChange={() => {}} />);
      const user = userEvent.setup({ pointerEventsCheck: 0 });
      await user.click(await screen.findByRole('tab', { name: 'Ask YukthiX' }));
      await user.click(await screen.findByRole('button', { name: 'Confirm' }));
      expect(posts.map((p) => p.path)).toEqual(['/copilot/proposals/p1/confirm']);
      expect((await screen.findAllByText('Leave request sent for approval.')).length).toBeGreaterThan(0);
    });

    it('phone, negative: Cancel closes the card and nothing is submitted; a question from the phone is the Mobile channel', async () => {
      phoneWidth(true);
      servePhone();
      wrap(<DeskHelp open onOpenChange={() => {}} />);
      const user = userEvent.setup({ pointerEventsCheck: 0 });
      await user.click(await screen.findByRole('tab', { name: 'Ask YukthiX' }));
      await user.click(await screen.findByRole('button', { name: 'Cancel' }));
      expect(await screen.findByText(/Nothing was submitted/)).toBeInTheDocument();
      expect(posts.map((p) => p.path)).toEqual(['/copilot/proposals/p1/cancel']);
      await user.type(screen.getByPlaceholderText(/Ask how to do something/), 'How many days do I have?');
      await user.keyboard('{Enter}');
      await waitFor(() => expect(posts.find((p) => p.path === '/copilot/ask')?.body).toMatchObject({ question: 'How many days do I have?', channel: 'phone' }));
    });

    it('chat link (?ask=1): on a phone the Help drawer opens on Ask YukthiX with the card', async () => {
      phoneWidth(true);
      fromChat(true);
      servePhone();
      const onOpenChange = jest.fn();
      const { rerender } = wrap(<DeskHelp open={false} onOpenChange={onOpenChange} />);
      await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(true));
      rerender(<QueryClientProvider client={new QueryClient()}><ToastProvider><DeskHelp open onOpenChange={onOpenChange} /></ToastProvider></QueryClientProvider>);
      expect(await screen.findByRole('button', { name: 'Confirm' })).toBeInTheDocument();
    });

    it('chat link at desk width: the floating window opens; negative: without the link nothing opens by itself', async () => {
      phoneWidth(false);
      fromChat(true);
      servePhone();
      wrap(<DeskHelp open={false} onOpenChange={() => {}} />);
      expect(await screen.findByRole('dialog', { name: 'Ask YukthiX' })).toBeInTheDocument();
      cleanup();
      fromChat(false);
      const onOpenChange = jest.fn();
      wrap(<DeskHelp open={false} onOpenChange={onOpenChange} />);
      await waitFor(() => expect(asked).toContain('/copilot'));
      expect(screen.queryByRole('dialog', { name: 'Ask YukthiX' })).toBeNull();
      expect(onOpenChange).not.toHaveBeenCalled();
    });
  });
});
