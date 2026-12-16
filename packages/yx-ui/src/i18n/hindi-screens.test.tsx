import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { YxI18nProvider } from './index';
import { TermsProvider } from '../lib/terms';
import { RoleHomeScreen } from '../screens/platform-a/shell-home';
import { ApprovalsInboxPhone, ApprovalsInboxScreen, MyRequestsPhone, MyRequestsScreen } from '../screens/platform-a/inbox';
import { MobileRequestsTabScreen } from '../screens/settings/mobile-me';
import { MobileHomeScreen } from '../screens/settings/mobile-home';
import { APPROVALS, MY_REQUESTS, SENT_BY_ME } from '../screens/platform-a/platform-data';
import { PayslipViewerScreen } from '../screens/pay/employee-pay';
import { DETAIL, MY_PAYSLIPS, PREVIOUS } from '../screens/pay/live/fixtures-5j';
import { HelpCentreScreen } from '../screens/ops/helpdesk';
import { liveHelp } from '../screens/ops/helpdesk-live-samples';
import { NotificationCentre } from '../components/notify';
import { MobileTabBar, ProfileMenu, TopBar } from '../components/shell';
import { AccessibilityMenu } from '../components/accessibility';

// T2-G 84b (answer 2743): the self-service pages in Hindi for a Hindi reader; English without the provider (English
// readers, and every page not yet in Hindi). Positive and negative per page.
const hi = (ui: ReactElement) => render(<YxI18nProvider locale="hi">{ui}</YxI18nProvider>);

describe('Home', () => {
  const live = { firstName: 'Arjun', company: 'Kaveri Foods', today: new Date(2026, 8, 29, 9, 0), approvalsHref: '/yx/approvals', off: [], tasks: [] } as never;
  it('a Hindi reader: greeting, cards, empty texts and the action list in Hindi', () => {
    hi(<RoleHomeScreen persona="employee" data={{ actions: [] }} live={live} />);
    expect(screen.getByRole('heading', { name: 'सुप्रभात, Arjun' })).toBeInTheDocument();
    expect(screen.getByText('इस हफ़्ते कौन छुट्टी पर है')).toBeInTheDocument();
    expect(screen.getByText('इस हफ़्ते आपकी टीम में कोई छुट्टी पर नहीं है।')).toBeInTheDocument();
    expect(screen.getAllByText('अभी आपके लिए कोई काम नहीं है।').length).toBeGreaterThan(0);
  });
  it('3306 (11): the goals card takes the company word (KRA) in Hindi and English; YukthiX words otherwise', () => {
    const goalsLive = { ...(live as object), goals: [] } as never;
    const kra = { goal: { one: 'KRA', many: 'KRAs' } };
    const { unmount } = render(<TermsProvider terms={kra}><YxI18nProvider locale="hi"><RoleHomeScreen persona="employee" data={{ actions: [] }} live={goalsLive} /></YxI18nProvider></TermsProvider>);
    expect(screen.getByText('KRAs और 1:1 बैठकें')).toBeInTheDocument();
    unmount();
    const again = hi(<RoleHomeScreen persona="employee" data={{ actions: [] }} live={goalsLive} />);
    expect(screen.getByText('लक्ष्य और 1:1 बैठकें')).toBeInTheDocument();
    again.unmount();
    render(<TermsProvider terms={kra}><RoleHomeScreen persona="employee" data={{ actions: [] }} live={goalsLive} /></TermsProvider>);
    expect(screen.getByText('KRAs and 1:1s')).toBeInTheDocument();
  });
  it('negative: English without the provider', () => {
    render(<RoleHomeScreen persona="employee" data={{ actions: [] }} live={live} />);
    expect(screen.getByRole('heading', { name: 'Good morning, Arjun' })).toBeInTheDocument();
    expect(screen.getByText("Who's off this week")).toBeInTheDocument();
    expect(screen.getByText('Nothing needs your action.')).toBeInTheDocument();
  });
});

describe('Approvals', () => {
  it('a Hindi reader: title, tabs and column headers in Hindi', () => {
    hi(<ApprovalsInboxScreen waiting={APPROVALS} sent={SENT_BY_ME} history={[]} />);
    expect(screen.getByRole('heading', { name: 'अनुमोदन', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /मेरे लिए रुके/ })).toBeInTheDocument();
    expect(screen.getAllByRole('columnheader', { name: /अनुरोध करने वाले/ }).length).toBeGreaterThan(0);
  });
  it('negative: English without the provider', () => {
    render(<ApprovalsInboxScreen waiting={APPROVALS} sent={SENT_BY_ME} history={[]} />);
    expect(screen.getByRole('heading', { name: 'Approvals', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Waiting for me/ })).toBeInTheDocument();
  });
});

describe('My payslips', () => {
  const live = { state: 'ready' as const, payslips: MY_PAYSLIPS, onOpen: async (id: string) => (id === 's0' ? PREVIOUS : DETAIL), onPdf: vi.fn(), onQuery: vi.fn() };
  it('a Hindi reader: buttons and cards in Hindi; amounts stay in Indian figures', async () => {
    hi(<PayslipViewerScreen live={live} />);
    expect(screen.getByRole('button', { name: /सवाल पूछें/ })).toBeInTheDocument();
    expect(await screen.findByText('साल में अब तक')).toBeInTheDocument();
    expect(screen.getAllByText(/₹/).length).toBeGreaterThan(0);
  });
  it('negative: English without the provider', async () => {
    render(<PayslipViewerScreen live={live} />);
    expect(screen.getByRole('button', { name: /Raise a query/ })).toBeInTheDocument();
    expect(await screen.findByText('Year to date')).toBeInTheDocument();
  });
});

describe('Help centre (my tickets)', () => {
  it('a Hindi reader: title, cards and the ticket lines in Hindi', () => {
    hi(<HelpCentreScreen live={liveHelp()} />);
    expect(screen.getByRole('heading', { name: 'सहायता केंद्र', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'मेरे टिकट' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /टिकट दर्ज करें/ }).length).toBeGreaterThan(0);
  });
  it('negative: English without the provider', () => {
    render(<HelpCentreScreen live={liveHelp()} />);
    expect(screen.getByRole('heading', { name: 'Help centre', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'My tickets' })).toBeInTheDocument();
  });
});

describe('The bell', () => {
  const items = [{ id: 'n1', actor: { name: 'Divya' }, text: 'Leave approved', at: new Date(), read: false }];
  it('a Hindi reader: the bell and its panel in Hindi', async () => {
    hi(<NotificationCentre items={items} onMarkAllRead={() => undefined} />);
    await userEvent.setup({ pointerEventsCheck: 0 }).click(screen.getByRole('button', { name: 'सूचनाएँ, 1 बिना पढ़ी' }));
    expect(screen.getByRole('button', { name: 'सब पढ़ी हुई मानें' })).toBeInTheDocument();
    expect(screen.getByText('आज')).toBeInTheDocument();
  });
  it('negative: English without the provider', () => {
    render(<NotificationCentre items={items} onMarkAllRead={() => undefined} />);
    expect(screen.getByRole('button', { name: 'Notifications, 1 unread' })).toBeInTheDocument();
  });
});

// 2911: the dialogs and drawers opened from those pages, and older day labels in the bell.
describe('Raise a ticket', () => {
  it('a Hindi reader: the drawer, its fields and its errors in Hindi; nothing is sent while required fields are empty', async () => {
    const live = liveHelp({ onRaise: vi.fn() });
    hi(<HelpCentreScreen live={live} />);
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    await u.click(screen.getAllByRole('button', { name: 'टिकट दर्ज करें' })[0]!);
    const drawer = await screen.findByRole('dialog', { name: 'टिकट दर्ज करें' });
    expect(within(drawer).getByText('यह किस बारे में है?')).toBeInTheDocument();
    await u.click(within(drawer).getByRole('button', { name: 'टिकट दर्ज करें' }));
    expect(within(drawer).getAllByText('विषय लिखें।').length).toBeGreaterThan(0);
    expect(live.onRaise).not.toHaveBeenCalled();
  });
  it('negative: English without the provider', async () => {
    render(<HelpCentreScreen live={liveHelp()} />);
    await userEvent.setup({ pointerEventsCheck: 0 }).click(screen.getAllByRole('button', { name: 'Raise a ticket' })[0]!);
    expect(await screen.findByRole('dialog', { name: 'Raise a ticket' })).toBeInTheDocument();
  });
});

describe('Payslip query and Why is my pay different', () => {
  const live = { state: 'ready' as const, payslips: MY_PAYSLIPS, onOpen: async (id: string) => (id === 's0' ? PREVIOUS : DETAIL), onPdf: vi.fn(), onQuery: vi.fn() };
  it('a Hindi reader: the query drawer and the difference drawer in Hindi; a short question is not sent', async () => {
    hi(<PayslipViewerScreen live={live} />);
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    await u.click(screen.getByRole('button', { name: /सवाल पूछें/ }));
    const drawer = await screen.findByRole('dialog', { name: 'इस वेतन पर्ची पर सवाल पूछें' });
    await u.click(within(drawer).getByRole('button', { name: 'सवाल भेजें' }));
    expect(within(drawer).getAllByText(/अपना सवाल लिखें/).length).toBeGreaterThan(0);
    expect(live.onQuery).not.toHaveBeenCalled();
    await u.click(within(drawer).getByRole('button', { name: 'रद्द करें' }));
    await u.click(await screen.findByRole('button', { name: /मेरा वेतन अलग क्यों है/ }));
    expect(await screen.findByText('अंतर')).toBeInTheDocument();
  });
  it('negative: English without the provider', async () => {
    render(<PayslipViewerScreen live={live} />);
    await userEvent.setup({ pointerEventsCheck: 0 }).click(screen.getByRole('button', { name: /Raise a query/ }));
    expect(await screen.findByRole('dialog', { name: 'Raise a query on this payslip' })).toBeInTheDocument();
  });
});

describe('Bell day labels', () => {
  const old = [{ id: 'n2', actor: { name: 'Divya' }, text: 'Leave approved', at: new Date(2026, 8, 3, 10), read: true }];
  it('a Hindi reader: an older day has Hindi month names', async () => {
    hi(<NotificationCentre items={old} onMarkAllRead={() => undefined} now={new Date(2026, 8, 20)} />);
    await userEvent.setup({ pointerEventsCheck: 0 }).click(screen.getByRole('button', { name: 'सूचनाएँ' }));
    expect(screen.getByRole('heading', { name: /^3 .+ 2026$/ })).not.toHaveTextContent('Sep');
  });
  it('negative: English readers see 3 Sep 2026', async () => {
    render(<NotificationCentre items={old} onMarkAllRead={() => undefined} now={new Date(2026, 8, 20)} />);
    await userEvent.setup({ pointerEventsCheck: 0 }).click(screen.getByRole('button', { name: 'Notifications' }));
    expect(screen.getByRole('heading', { name: '3 Sep 2026' })).toBeInTheDocument();
  });
});

// 2911: the phone screens reuse the same Hindi words.
describe('Phone: Approvals, My requests and Home', () => {
  it('ApprovalsInboxPhone in Hindi; English without the provider', () => {
    const { unmount } = hi(<ApprovalsInboxPhone waiting={APPROVALS} />);
    expect(screen.getByRole('heading', { name: 'अनुमोदन', level: 1 })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /मंज़ूर करें|देखें|जानकारी/ }).length).toBeGreaterThan(0);
    unmount();
    render(<ApprovalsInboxPhone waiting={APPROVALS} />);
    expect(screen.getByRole('heading', { name: 'Approvals', level: 1 })).toBeInTheDocument();
  });
  it('MyRequestsPhone in Hindi; English without the provider', () => {
    const live = { state: 'ready' as const, newHref: '/yx/requests/new', onNavigate: vi.fn() };
    const { unmount } = hi(<MyRequestsPhone rows={MY_REQUESTS} live={live} />);
    expect(screen.getByRole('heading', { name: 'मेरे अनुरोध', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'नया अनुरोध' })).toBeInTheDocument();
    unmount();
    render(<MyRequestsPhone rows={[]} live={live} />);
    expect(screen.getByText("You haven't raised any requests yet.")).toBeInTheDocument();
  });
  it('MobileHomeScreen in Hindi; English without the provider', () => {
    const live = { firstName: 'Arjun', todos: [], quickActions: [{ label: 'छुट्टी के लिए आवेदन करें', href: '/yx/time/leave', kind: 'leave' as const }], onNavigate: vi.fn() } as never;
    const { unmount } = hi(<MobileHomeScreen live={live} />);
    expect(screen.getByText('अभी करने को कुछ नहीं।')).toBeInTheDocument();
    expect(screen.getByText('झटपट काम')).toBeInTheDocument();
    unmount();
    render(<MobileHomeScreen live={live} />);
    expect(screen.getByText('Nothing to do right now.')).toBeInTheDocument();
  });
});

// T2-G 2913: the resolved-ticket rating card.
describe('Rating card', () => {
  it('a Hindi reader: the resolved ticket card in Hindi', () => {
    hi(<HelpCentreScreen live={liveHelp()} />);
    expect(screen.getByText(/^हल हुआ: Laptop battery drains fast/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'रेटिंग भेजें' })).toBeInTheDocument();
  });
  it('negative: English without the provider', () => {
    render(<HelpCentreScreen live={liveHelp()} />);
    expect(screen.getByText('Resolved: Laptop battery drains fast')).toBeInTheDocument();
  });
});

// T2-G 2914: My requests status words (desk, phone and the phone's Requests tab).
describe('My requests status words', () => {
  it('a Hindi reader: the known statuses in Hindi on the desk and phone lists; English without the provider', async () => {
    const { unmount } = hi(<MyRequestsScreen rows={MY_REQUESTS} live={{ onRetry: vi.fn() }} />);
    expect(screen.getAllByText('इंतज़ार में').length).toBeGreaterThan(0);
    unmount();
    const phone = hi(<MyRequestsPhone rows={MY_REQUESTS} live={{ state: 'ready', onNavigate: vi.fn() }} />);
    expect(screen.getAllByText('मंज़ूर').length).toBeGreaterThan(0);
    expect(screen.getAllByText('बदलाव के लिए लौटाया').length).toBeGreaterThan(0);
    phone.unmount();
    render(<MyRequestsPhone rows={MY_REQUESTS} live={{ state: 'ready', onNavigate: vi.fn() }} />);
    expect(screen.getAllByText('Approved').length).toBeGreaterThan(0);
  });
  it('negative: a status the kit does not know stays as sent', () => {
    hi(<MobileRequestsTabScreen live={{ mine: [{ id: 'm1', title: 'Laptop', sub: 'Sent 2 Dec', href: '/x', tone: 'neutral', status: 'On hold by IT' }, { id: 'm2', title: 'Leave', sub: 'Sent 1 Dec', href: '/y', tone: 'success', status: 'Approved' }], team: null, onNavigate: vi.fn() } as never} />);
    expect(screen.getByText('On hold by IT')).toBeInTheDocument();
    expect(screen.getByText('मंज़ूर')).toBeInTheDocument();
  });
});

// T2-G 2915: the phone shell's tabs and the top bar.
describe('Phone shell', () => {
  it('a Hindi reader: the bottom tabs and the top bar in Hindi', () => {
    hi(<><MobileTabBar activeId="home" badges={{ requests: 2 }} /><TopBar onSearch={vi.fn()} onHelp={vi.fn()} /></>);
    const tabs = screen.getByRole('navigation', { name: 'मुख्य' });
    for (const w of ['होम', 'समय', 'अनुरोध', 'वेतन', 'मैं']) expect(within(tabs).getByText(w)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'लोग, अनुरोध, काम खोजें' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'सहायता' })).toBeInTheDocument();
  });
  it('negative: English without the provider; a tab the kit does not know keeps its label', () => {
    render(<><MobileTabBar items={[{ id: 'home', label: 'Home', icon: () => null }, { id: 'jobs', label: 'Jobs', icon: () => null }] as never} activeId="home" /><TopBar onSearch={vi.fn()} /></>);
    expect(screen.getByText('Home')).toBeInTheDocument();
    expect(screen.getByText('Jobs')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Search people, requests, actions' })).toBeInTheDocument();
  });
});

// 2950: the top bar's account menu and accessibility menu.
describe('Account and accessibility menus', () => {
  it('a Hindi reader: both menus in Hindi', () => {
    const menu = hi(<ProfileMenu name="Lakshmi V" email="lakshmi@x.test" theme="system" density="comfortable" defaultOpen />);
    expect(screen.getByText('मेरी प्रोफ़ाइल')).toBeInTheDocument();
    expect(screen.getByText('साइन आउट करें')).toBeInTheDocument();
    menu.unmount();
    hi(<AccessibilityMenu defaultOpen />);
    expect(screen.getByRole('heading', { name: 'सुगमता' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /बड़े अक्षर/ })).toBeInTheDocument();
  });
  it('negative: English without the provider', () => {
    const menu = render(<ProfileMenu name="Lakshmi V" defaultOpen />);
    expect(screen.getByText('Sign out')).toBeInTheDocument();
    menu.unmount();
    render(<AccessibilityMenu defaultOpen />);
    expect(screen.getByRole('heading', { name: 'Accessibility' })).toBeInTheDocument();
  });
});
