import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { HelpDrawer, MyTicketScreen } from './help';
import { eventText } from './ticket';
import { fillCanned, minutesText } from './desk-kit';
import { CAL_ITEMS, CANNED, COMPLIANCE, CONTEXT, DESK, DETAIL, MY_ROWS, MY_TICKET, RAISE_DESKS, ROWS, SLA_SETUP, TEMPLATES, TICKET, TIMELINE, WORK } from './data';
import { ResolveDialog, TicketWorkRail, type TicketWorkProps } from './work';
import { MyCalendarScreen } from './calendar';
import { SlaTab } from './setup-sla';
import { DeskSetupScreen } from './setup';
import { BannersTab, EmailTab, PortalTab, type EmailSetupProps } from './setup-channels';
import { CustomersScreen } from './customers';
import { PortalScreen, type PortalScreenProps } from './portal';
import { RAISE_FIELDS } from './ticket-fields-sample';
import { ACCOUNT, ACCOUNT_ROWS, BANNERS, BOUNCES, CS_DESK, INBOUND, MAILBOXES, MY_BANNERS, PORTALS, PORTAL_HOME, PORTAL_ROWS, PORTAL_TICKET, PRODUCTS, SENDING_DOMAINS } from './data';

const ue = userEvent.setup({ pointerEventsCheck: 0 });
const ok = () => vi.fn().mockResolvedValue(undefined);

// Answer 3328: these boxes are the rich text editor (jsdom cannot type into it); set its content directly.
const setRich = async (el: HTMLElement, html: string) => {
  await waitFor(() => expect((el as unknown as { editor?: unknown }).editor).toBeTruthy());
  await act(() => {
    (el as unknown as { editor: { commands: { setContent: (h: string, o: { emitUpdate: boolean }) => void } } }).editor.commands.setContent(html, { emitUpdate: true });
  });
};

describe('Service Desk helpers', () => {
  it('fills saved-reply variables and never lets a name become markup', () => {
    expect(fillCanned('<p>Hi {{requester.first_name}}, {{ ticket.number }} · {{agent.name}}</p>', { firstName: '<img src=x onerror=1>', number: 'IT-1', agent: 'Suresh' })).toBe('<p>Hi &lt;img src=x onerror=1&gt;, IT-1 · Suresh</p>');
    expect(minutesText(85)).toBe('1 h 25 min');
    expect(minutesText(45)).toBe('45 min');
    expect(eventText({ id: 'e', kind: 'priority_changed', from: '3', to: '1', reason: null, by: 'x', at: '' })).toBe('Priority changed: P3 → P1');
    expect(eventText({ id: 'e', kind: 'assigned', from: null, to: 'Farah', reason: null, by: 'x', at: '' })).toBe('Assigned to Farah');
  });
});

describe('HLP-01 my ticket', () => {
  it('the requester view has no notes and lists the files', () => {
    render(<MyTicketScreen state="ready" ticket={MY_TICKET} onBack={() => {}} onReply={ok()} onUpload={vi.fn()} onOpenFile={ok()} onAddWatcher={ok()} />);
    expect(screen.queryByText(/Same router model/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /vpn-log.txt/ })).toBeInTheDocument();
  });
});

describe('batch 2 panels (SD-1.09 … SD-1.17)', () => {
  const work = (over: Partial<TicketWorkProps> = {}): TicketWorkProps => ({
    ticket: TICKET,
    detail: DETAIL,
    work: WORK,
    desks: [DESK],
    meId: 'u-suresh',
    onFindTicket: vi.fn().mockResolvedValue([]),
    onOpenTicket: vi.fn(),
    onLink: ok(),
    onUnlink: ok(),
    onMerge: ok(),
    onSplit: vi.fn().mockResolvedValue({ id: 'n' }),
    onSetParent: ok(),
    onSetTracker: ok(),
    onStartSide: ok(),
    onSideMessage: ok(),
    onCloseSide: ok(),
    onAddTask: ok(),
    onUpdateTask: ok(),
    onBreachReason: ok(),
    onExclude: ok(),
    onRemind: ok(),
    onSnooze: ok(),
    onDoneReminder: ok(),
    onUnmask: vi.fn().mockResolvedValue('ABCPE1234F'),
    ...over,
  });

  it('shows each response target with its stretches in words, and asks why a missed one was missed', async () => {
    const onBreachReason = ok();
    render(<TicketWorkRail {...work({ onBreachReason })} />);
    expect(screen.getByText('Missed')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Resolution timeline' })).toHaveTextContent(/Paused \(Waiting on requester\)/);
    await ue.type(screen.getByRole('textbox', { name: 'Why Resolution was missed' }), 'Vendor was slow');
    await ue.click(screen.getByRole('button', { name: 'Save reason' }));
    expect(onBreachReason).toHaveBeenCalledWith('x2', 'Vendor was slow');
  });

  it('task state is a single choice (Segment), not chips; adding a task sends what was chosen', async () => {
    const onUpdateTask = ok();
    const onAddTask = ok();
    render(<TicketWorkRail {...work({ onUpdateTask, onAddTask })} />);
    const group = screen.getByRole('radiogroup', { name: 'State of Check the VPN client version' });
    await ue.click(within(group).getByRole('radio', { name: 'Done' }));
    expect(onUpdateTask).toHaveBeenCalledWith(WORK.tasks[0], { state: 'done' });
    await ue.type(screen.getByRole('textbox', { name: 'New task' }), 'Replace the cable');
    await ue.click(screen.getByRole('button', { name: 'Add task' }));
    expect(onAddTask).toHaveBeenCalledWith({ title: 'Replace the cable' });
  });

  it('shows a masked value only on request', async () => {
    render(<TicketWorkRail {...work()} />);
    expect(screen.getByText('[PAN ••234F]')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Show (recorded)' }));
    expect(await screen.findByText('ABCPE1234F')).toBeInTheDocument();
  });

  it('resolve needs a code and note when the desk asks', async () => {
    const onResolve = ok();
    render(<ResolveDialog open onOpenChange={() => {}} ticket={TICKET} codes={TEMPLATES.resolutionCodes} required linked={0} onResolve={onResolve} />);
    await ue.click(screen.getByRole('button', { name: 'Resolve' }));
    expect(onResolve).not.toHaveBeenCalled();
    expect(screen.getByText('Choose the resolution code.')).toBeInTheDocument();
    expect(screen.getByText('Say what fixed it.')).toBeInTheDocument();
    await ue.click(screen.getByRole('combobox', { name: /Resolution code/ }));
    await ue.click(await screen.findByRole('option', { name: 'Fixed' }));
    await ue.type(screen.getByRole('textbox', { name: /What fixed it/ }), 'Updated the client');
    await ue.click(screen.getByRole('button', { name: 'Resolve' }));
    expect(onResolve).toHaveBeenCalledWith({ resolutionCode: 'fixed', resolutionNote: 'Updated the client' });
  });

  it('resolving a tracker: the message to linked tickets keeps its formatting; over 20,000 characters is refused', async () => {
    const onResolve = ok();
    render(<ResolveDialog open onOpenChange={() => {}} ticket={{ ...TICKET, tracker: true }} codes={TEMPLATES.resolutionCodes} required={false} linked={2} onResolve={onResolve} />);
    const box = screen.getByRole('textbox', { name: /Message to the 2 linked tickets/ });
    await setRich(box, `<p>${'x'.repeat(20001)}</p>`);
    await ue.click(screen.getByRole('button', { name: 'Resolve' }));
    expect(onResolve).not.toHaveBeenCalled();
    expect(screen.getByText('Keep the message to 20,000 characters.')).toBeInTheDocument();
    await setRich(box, '<p>Fixed: <strong>restart</strong> the app.</p>');
    await ue.click(screen.getByRole('button', { name: 'Resolve' }));
    await waitFor(() => expect(onResolve).toHaveBeenCalledWith({ linkedReplyHtml: '<p>Fixed: <strong>restart</strong> the app.</p>' }));
  });

  it('my calendar lists what is coming and makes the private iCal link once', async () => {
    const onNewFeed = vi.fn().mockResolvedValue('https://api.example.test/desk/calendar-feed/o/u/secret.ics');
    render(<MyCalendarScreen state="ready" items={CAL_ITEMS} tasks={WORK.tasks} feed={null} onOpenTicket={() => {}} onNewFeed={onNewFeed} onRevokeFeed={ok()} />);
    expect(screen.getByRole('button', { name: /Resolve by: IT-1043/ })).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Make my link' }));
    expect(await screen.findByDisplayValue(/secret\.ics/)).toBeInTheDocument();
  });

  it('the SLA tab: Save targets with a bad percent says why', async () => {
    const onSaveTargets = ok();
    render(<SlaTab detail={{ ...DETAIL, canSetUp: true }} calendars={[]} setup={SLA_SETUP} compliance={COMPLIANCE} month="2026-10" onMonth={() => {}} onCreatePolicy={ok()} onAddVersion={ok()} onUpdatePolicy={ok()} onSaveTargets={onSaveTargets} />);
    await ue.click(screen.getByRole('button', { name: 'Add a target' }));
    await ue.clear(screen.getAllByLabelText('Target percent').at(-1)!);
    await ue.click(screen.getByRole('button', { name: 'Save targets' }));
    expect((await screen.findAllByText('Give each target a percent from 1 to 100.'))[0]).toBeInTheDocument();
    expect(onSaveTargets).not.toHaveBeenCalled();
  });

  it('the SLA tab shows targets by priority and the month at risk', () => {
    render(<SlaTab detail={DETAIL} calendars={[]} setup={SLA_SETUP} compliance={COMPLIANCE} month="2026-10" onMonth={() => {}} onCreatePolicy={ok()} onAddVersion={ok()} onUpdatePolicy={ok()} onSaveTargets={ok()} />);
    expect(screen.getByText(/Resolution: P1 4 h · P2 8 h/)).toBeInTheDocument();
    expect(screen.getByText('At risk')).toBeInTheDocument();
  });
});

describe('batch 3 (SD-1.18 … SD-1.23, SD-1.28)', () => {
  const email = (over: Partial<EmailSetupProps> = {}): EmailSetupProps => ({
    state: 'ready',
    mailboxes: MAILBOXES,
    domains: SENDING_DOMAINS,
    bounces: BOUNCES,
    inbound: INBOUND,
    verdict: 'held',
    onVerdict: vi.fn(),
    onCreateMailbox: vi.fn().mockResolvedValue({ ...MAILBOXES[0], webhookUrl: 'https://api.example.test/desk/inbound/email/o/tok', signingSecret: 'whsec_123' }),
    onUpdateMailbox: ok(),
    onRotate: vi.fn().mockResolvedValue({ webhookUrl: 'https://api.example.test/desk/inbound/email/o/new', signingSecret: 'whsec_new' }),
    onLoadRules: vi.fn().mockResolvedValue([]),
    onSaveRule: ok(),
    onDeleteRule: ok(),
    onOpenOriginal: vi.fn().mockResolvedValue({ id: 'in1', from: 'ceo@kaveri-foods.example', fromName: 'Ananya Rao', to: 'it-help@kaveri.test', subject: 'Urgent: wire the payment today', verdict: 'held', reason: null, flags: [], receivedAt: '2026-10-08T04:10:00Z', text: 'Please wire 5 lakh today.', files: [] }),
    onRelease: ok(),
    onAddDomain: ok(),
    onCheckDomain: ok(),
    onClearBounce: ok(),
    ...over,
  });

  it('email: held mail explains the checks in words, shows the original as plain text and lets it through', async () => {
    const onRelease = ok();
    const onVerdict = vi.fn();
    render(<EmailTab {...email({ onRelease, onVerdict })} detail={DETAIL} />);
    expect(screen.getByText(/Sender proven: no · Signed by their domain: no/)).toBeInTheDocument();
    expect(screen.getByText('Name looks like a known sender')).toBeInTheDocument();
    await ue.click(within(screen.getByRole('radiogroup', { name: 'Which mail' })).getByRole('radio', { name: 'Automatic (loop)' }));
    expect(onVerdict).toHaveBeenCalledWith('loop');
    await ue.click(screen.getAllByRole('button', { name: 'Show original' })[0]);
    expect(await screen.findByText('Please wire 5 lakh today.')).toBeInTheDocument();
    await ue.click(screen.getAllByRole('button', { name: 'Close' })[0]);
    await ue.click(screen.getByRole('button', { name: 'Let it through' }));
    expect(onRelease).toHaveBeenCalledWith('in1');
    expect(screen.getAllByRole('button', { name: 'Show original' })).toHaveLength(2);
    expect(screen.getByRole('textbox', { name: 'Record 2 name' })).toHaveValue('yx1._domainkey.kaveri.test');
    expect(screen.getByRole('button', { name: 'Copy record 2 value' })).toBeInTheDocument();
    expect(screen.getByText(/Until all checks pass, desk email goes from YukthiX’s address/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove old.vendor@example.com from list' })).toBeInTheDocument();
  });

  it('email: a new forward mailbox shows its webhook address and secret once', async () => {
    const base = email();
    render(<EmailTab {...base} detail={DETAIL} />);
    await ue.click(screen.getByRole('button', { name: 'Add a mailbox' }));
    await ue.type(screen.getByRole('textbox', { name: /Email address/ }), 'help@kaveri.test');
    await ue.click(screen.getByRole('button', { name: 'Add mailbox' }));
    await waitFor(() => expect(base.onCreateMailbox).toHaveBeenCalledWith(expect.objectContaining({ address: 'help@kaveri.test', kind: 'forward', autoAck: true })));
    expect(await screen.findByText('Copy now, shown once')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Signing secret' })).toHaveValue('whsec_123');
    expect(screen.getByRole('button', { name: 'Copy webhook address' })).toBeInTheDocument();
  });

  it('email: IMAP needs its sign-in details before the mailbox can be added', async () => {
    render(<EmailTab {...email()} detail={DETAIL} />);
    await ue.click(screen.getByRole('button', { name: 'Add a mailbox' }));
    await ue.click(screen.getByRole('combobox', { name: /How mail reaches us/ }));
    await ue.click(await screen.findByRole('option', { name: 'Your mail server (IMAP)' }));
    await ue.type(screen.getByRole('textbox', { name: /Email address/ }), 'help@kaveri.test');
    expect(screen.getByRole('textbox', { name: /Server name/ })).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Add mailbox' }));
    expect(await screen.findByText('Give the server name.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /Server name/ })).toHaveFocus();
  });

  it('banners: severity and audience are single choices; me-too count and linked ticket are shown', async () => {
    const onSave = ok();
    render(<BannersTab state="ready" banners={BANNERS} openTickets={[{ id: 't9', number: 'IT-1031', subject: 'VPN slow' }]} onSave={onSave} onEnd={ok()} />);
    expect(screen.getByText(/12 people said me too · linked to IT-1031/)).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Post a banner' }));
    expect(within(screen.getByRole('radiogroup', { name: 'How serious' })).getAllByRole('radio')).toHaveLength(3);
    await ue.type(screen.getByRole('textbox', { name: /What people see/ }), 'Email is slow');
    await ue.click(within(screen.getByRole('radiogroup', { name: 'Who sees it' })).getByRole('radio', { name: 'Customers' }));
    await ue.click(screen.getByRole('button', { name: 'Post banner' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(null, expect.objectContaining({ text: 'Email is slow', severity: 'warning', audience: 'customers' })));
  });

  it('portal set-up: who can sign in is a Segment and the address is a link', async () => {
    render(<PortalTab state="ready" portals={PORTALS} desks={[DESK, CS_DESK]} onSave={ok()} />);
    expect(screen.getByRole('link', { name: PORTALS[0].address })).toHaveAttribute('href', PORTALS[0].address);
    await ue.click(screen.getByRole('button', { name: 'Edit Kaveri customer help' }));
    const g = screen.getByRole('radiogroup', { name: 'Who can sign in' });
    expect(within(g).getByRole('radio', { name: 'People from these email domains' })).toBeChecked();
  });

  it('settings (1643): the reasons to pick after a rating, one a line, are saved with the desk settings (blank lines dropped)', async () => {
    const onUpdateDesk = ok();
    render(<ToastProvider><DeskSetupScreen state="ready" initialTab="requesters" desks={[DESK]} canCreate={false} selectedId="d-it" onSelect={() => {}} detail={{ ...DETAIL, canSetUp: true, desk: { ...DETAIL.desk, ratingReasons: ['Slow'] } }} canned={[]} calendars={[]} canCalendars={false} onCreateDesk={ok()} onUpdateDesk={onUpdateDesk} onSearchUsers={async () => []} onSeatCost={vi.fn()} onAddMember={ok()} onEndMember={ok()} onSaveGroup={ok()} onSaveCategory={ok()} onSaveType={ok()} onSaveStatus={ok()} onSaveMatrix={ok()} onSaveCanned={ok()} onSaveScenario={ok()} onAddHoliday={ok()} onSetHours={ok()} /></ToastProvider>);
    const box = screen.getByLabelText(/Reasons to pick after a rating/);
    expect(box).toHaveValue('Slow');
    await ue.type(box, '{Enter}{Enter}  Great help  ');
    await ue.click(screen.getByRole('button', { name: 'Save settings' }));
    await waitFor(() => expect(onUpdateDesk).toHaveBeenCalledWith(expect.objectContaining({ ratingReasons: ['Slow', 'Great help'] })));
  });

  it('settings (1646): the message while closed is saved only when changed; unchanged it is not sent', async () => {
    const onUpdateDesk = ok();
    render(<ToastProvider><DeskSetupScreen state="ready" initialTab="requesters" desks={[DESK]} canCreate={false} selectedId="d-it" onSelect={() => {}} detail={{ ...DETAIL, canSetUp: true, desk: { ...DETAIL.desk, closedMessage: 'Closed. Back {opens}.' } }} canned={[]} calendars={[]} canCalendars={false} onCreateDesk={ok()} onUpdateDesk={onUpdateDesk} onSearchUsers={async () => []} onSeatCost={vi.fn()} onAddMember={ok()} onEndMember={ok()} onSaveGroup={ok()} onSaveCategory={ok()} onSaveType={ok()} onSaveStatus={ok()} onSaveMatrix={ok()} onSaveCanned={ok()} onSaveScenario={ok()} onAddHoliday={ok()} onSetHours={ok()} /></ToastProvider>);
    const box = screen.getByRole('textbox', { name: /Message while closed/ });
    expect(box).toHaveValue('Closed. Back {opens}.');
    await ue.click(screen.getByRole('button', { name: 'Save settings' }));
    await waitFor(() => expect(onUpdateDesk).toHaveBeenCalledTimes(1));
    expect(onUpdateDesk.mock.calls[0][0]).not.toHaveProperty('closedMessage');
    await ue.clear(box);
    await ue.type(box, 'Shut till {{opens}');
    await ue.click(screen.getByRole('button', { name: 'Save settings' }));
    await waitFor(() => expect(onUpdateDesk).toHaveBeenLastCalledWith(expect.objectContaining({ closedMessage: 'Shut till {opens}' })));
  });

  it('1804: desk settings are two tabs; Tickets saves only ticket settings, Requesters only requester settings', async () => {
    const onUpdateDesk = ok();
    render(<ToastProvider><DeskSetupScreen state="ready" initialTab="settings" desks={[DESK]} canCreate={false} selectedId="d-it" onSelect={() => {}} detail={{ ...DETAIL, canSetUp: true }} canned={[]} calendars={[]} canCalendars={false} onCreateDesk={ok()} onUpdateDesk={onUpdateDesk} onSearchUsers={async () => []} onSeatCost={vi.fn()} onAddMember={ok()} onEndMember={ok()} onSaveGroup={ok()} onSaveCategory={ok()} onSaveType={ok()} onSaveStatus={ok()} onSaveMatrix={ok()} onSaveCanned={ok()} onSaveScenario={ok()} onAddHoliday={ok()} onSetHours={ok()} /></ToastProvider>);
    expect(screen.getByRole('tab', { name: 'Tickets' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByLabelText(/Days a requester may reopen/)).toBeNull();
    await ue.click(screen.getByRole('button', { name: 'Save settings' }));
    await waitFor(() => expect(onUpdateDesk).toHaveBeenCalledTimes(1));
    expect(Object.keys(onUpdateDesk.mock.calls[0][0])).toEqual(expect.arrayContaining(['name', 'atRiskPercent', 'calendarId']));
    expect(onUpdateDesk.mock.calls[0][0]).not.toHaveProperty('ratingReasons');
    await ue.click(screen.getByRole('tab', { name: 'Requesters' }));
    expect(screen.queryByLabelText(/Desk name/)).toBeNull();
    await ue.click(screen.getByRole('button', { name: 'Save settings' }));
    await waitFor(() => expect(onUpdateDesk).toHaveBeenCalledTimes(2));
    expect(Object.keys(onUpdateDesk.mock.calls[1][0]).sort()).toEqual(['autoCloseDays', 'chaseEnabled', 'chaseMax', 'chaseSolveDays', 'ratingReasons', 'reopenWindowDays', 'requesterCanReopen']);
  });

  // Batch F item 33 (answer 2573): who answers a category; a sensitive one is always the desk.
  it('categories: "Who answers" is a single choice; a sensitive category is always the desk', async () => {
    const onSaveCategory = ok();
    render(<ToastProvider><DeskSetupScreen state="ready" initialTab="categories" desks={[DESK]} canCreate={false} selectedId="d-it" onSelect={() => {}} detail={{ ...DETAIL, canSetUp: true }} canned={[]} calendars={[]} canCalendars={false} onCreateDesk={ok()} onUpdateDesk={ok()} onSearchUsers={async () => []} onSeatCost={vi.fn()} onAddMember={ok()} onEndMember={ok()} onSaveGroup={ok()} onSaveCategory={onSaveCategory} onSaveType={ok()} onSaveStatus={ok()} onSaveMatrix={ok()} onSaveCanned={ok()} onSaveScenario={ok()} onAddHoliday={ok()} onSetHours={ok()} /></ToastProvider>);
    await ue.type(screen.getByRole('textbox', { name: /^Name/ }), 'Laptop policy');
    await ue.click(screen.getByRole('radio', { name: 'The requester’s manager' }));
    await ue.click(screen.getByRole('button', { name: 'Add category' }));
    await waitFor(() => expect(onSaveCategory).toHaveBeenCalledWith(null, expect.objectContaining({ name: 'Laptop policy', answeredBy: 'manager', sensitive: false })));
    await ue.type(screen.getByRole('textbox', { name: /^Name/ }), 'Grievance');
    await ue.click(screen.getByRole('radio', { name: 'The requester’s manager' }));
    await ue.click(screen.getByRole('checkbox', { name: /Sensitive/ }));
    expect(screen.getByText('A sensitive category is always answered by the desk.')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Add category' }));
    await waitFor(() => expect(onSaveCategory).toHaveBeenLastCalledWith(null, expect.objectContaining({ name: 'Grievance', answeredBy: 'desk', sensitive: true })));
  });

  // T2-G 44 (answer 2745): a category answered by the named owner of its module; the module is needed.
  it("categories: answered by the module's owner needs the module and says who answers", async () => {
    const onSaveCategory = ok();
    render(<ToastProvider><DeskSetupScreen state="ready" initialTab="categories" desks={[DESK]} canCreate={false} selectedId="d-it" onSelect={() => {}} detail={{ ...DETAIL, canSetUp: true }} canned={[]} calendars={[]} canCalendars={false} onCreateDesk={ok()} onUpdateDesk={ok()} onSearchUsers={async () => []} onSeatCost={vi.fn()} onAddMember={ok()} onEndMember={ok()} onSaveGroup={ok()} onSaveCategory={onSaveCategory} onSaveType={ok()} onSaveStatus={ok()} onSaveMatrix={ok()} onSaveCanned={ok()} onSaveScenario={ok()} onAddHoliday={ok()} onSetHours={ok()} modules={[{ id: 'pay', label: 'Payroll', owner: 'Suresh Pillai' }, { id: 'time', label: 'Time & Leave', owner: null }]} /></ToastProvider>);
    await ue.type(screen.getByRole('textbox', { name: /^Name/ }), 'Payslip questions');
    await ue.click(screen.getByRole('radio', { name: 'The module’s owner' }));
    await ue.click(screen.getByRole('button', { name: 'Add category' }));
    expect(await screen.findByText('Choose the module.')).toBeInTheDocument();
    expect(onSaveCategory).not.toHaveBeenCalled();
    await ue.click(screen.getByRole('combobox', { name: /Module/ }));
    await ue.click(await screen.findByRole('option', { name: 'Payroll' }));
    expect(screen.getByText('Suresh Pillai answers. With no owner named, the desk answers.')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Add category' }));
    await waitFor(() => expect(onSaveCategory).toHaveBeenCalledWith(null, expect.objectContaining({ name: 'Payslip questions', answeredBy: 'owner', module: 'pay', sensitive: false })));
  });

  // Batch F GLPI 4 (answer 2571): the requester chase on the Requesters tab.
  it('settings: the requester chase saves its numbers; too few solve days is a field error and nothing is saved; off saves only the switch', async () => {
    const onUpdateDesk = ok();
    render(<ToastProvider><DeskSetupScreen state="ready" initialTab="settings" desks={[DESK]} canCreate={false} selectedId="d-it" onSelect={() => {}} detail={{ ...DETAIL, canSetUp: true }} canned={[]} calendars={[]} canCalendars={false} onCreateDesk={ok()} onUpdateDesk={onUpdateDesk} onSearchUsers={async () => []} onSeatCost={vi.fn()} onAddMember={ok()} onEndMember={ok()} onSaveGroup={ok()} onSaveCategory={ok()} onSaveType={ok()} onSaveStatus={ok()} onSaveMatrix={ok()} onSaveCanned={ok()} onSaveScenario={ok()} onAddHoliday={ok()} onSetHours={ok()} /></ToastProvider>);
    await ue.click(screen.getByRole('tab', { name: 'Requesters' }));
    const days = screen.getByLabelText(/Solve after/);
    await ue.clear(days);
    await ue.type(days, '2');
    await ue.click(screen.getByRole('button', { name: 'Save settings' }));
    expect(await screen.findByText('Solve after more business days than the number of reminders.')).toBeInTheDocument();
    expect(onUpdateDesk).not.toHaveBeenCalled();
    await ue.clear(days);
    await ue.type(days, '7');
    await ue.click(screen.getByRole('button', { name: 'Save settings' }));
    await waitFor(() => expect(onUpdateDesk).toHaveBeenCalledWith(expect.objectContaining({ chaseEnabled: true, chaseMax: 3, chaseSolveDays: 7 })));
    await ue.click(screen.getByLabelText(/Remind requesters/));
    expect(screen.queryByLabelText(/Solve after/)).toBeNull();
    await ue.click(screen.getByRole('button', { name: 'Save settings' }));
    await waitFor(() => expect(onUpdateDesk).toHaveBeenCalledTimes(2));
    expect(onUpdateDesk.mock.calls[1][0]).toMatchObject({ chaseEnabled: false });
    expect(onUpdateDesk.mock.calls[1][0]).not.toHaveProperty('chaseMax');
  });

  it('settings: the at-risk point of a desk is a Segment of 50 to 90 %, saved with the other settings and a toast', async () => {
    const onUpdateDesk = ok();
    render(<ToastProvider><DeskSetupScreen state="ready" initialTab="settings" desks={[DESK]} canCreate={false} selectedId="d-it" onSelect={() => {}} detail={{ ...DETAIL, canSetUp: true }} canned={[]} calendars={[]} canCalendars={false} onCreateDesk={ok()} onUpdateDesk={onUpdateDesk} onSearchUsers={async () => []} onSeatCost={vi.fn()} onAddMember={ok()} onEndMember={ok()} onSaveGroup={ok()} onSaveCategory={ok()} onSaveType={ok()} onSaveStatus={ok()} onSaveMatrix={ok()} onSaveCanned={ok()} onSaveScenario={ok()} onAddHoliday={ok()} onSetHours={ok()} /></ToastProvider>);
    const g = screen.getByRole('radiogroup', { name: 'At risk from' });
    expect(within(g).getAllByRole('radio').map((r) => r.textContent)).toEqual(['50 %', '60 %', '70 %', '80 %', '90 %']);
    expect(within(g).getByRole('radio', { name: '80 %' })).toBeChecked();
    await ue.click(within(g).getByRole('radio', { name: '50 %' }));
    await ue.click(screen.getByRole('button', { name: 'Save settings' }));
    await waitFor(() => expect(onUpdateDesk).toHaveBeenCalledWith(expect.objectContaining({ atRiskPercent: 50 })));
    expect((await screen.findAllByText('Desk settings saved.')).length).toBeGreaterThan(0);
  });

  it('settings: without set-up rights the at-risk point shows but does not change', async () => {
    const onUpdateDesk = ok();
    render(<ToastProvider><DeskSetupScreen state="ready" initialTab="settings" desks={[DESK]} canCreate={false} selectedId="d-it" onSelect={() => {}} detail={{ ...DETAIL, desk: { ...DETAIL.desk, atRiskPercent: 60 }, canSetUp: false }} canned={[]} calendars={[]} canCalendars={false} onCreateDesk={ok()} onUpdateDesk={onUpdateDesk} onSearchUsers={async () => []} onSeatCost={vi.fn()} onAddMember={ok()} onEndMember={ok()} onSaveGroup={ok()} onSaveCategory={ok()} onSaveType={ok()} onSaveStatus={ok()} onSaveMatrix={ok()} onSaveCanned={ok()} onSaveScenario={ok()} onAddHoliday={ok()} onSetHours={ok()} /></ToastProvider>);
    const g = screen.getByRole('radiogroup', { name: 'At risk from' });
    await ue.click(within(g).getByRole('radio', { name: '90 %' }));
    expect(within(g).getByRole('radio', { name: '60 %' })).toBeChecked();
    expect(screen.queryByRole('button', { name: 'Save settings' })).not.toBeInTheDocument();
    expect(onUpdateDesk).not.toHaveBeenCalled();
  });

  it('calendar: the half-day choice is “Working half”, Morning or Afternoon', async () => {
    const onSetHalfDay = ok();
    const cal = { id: 'cal-1', name: 'Office hours', timeZone: 'Asia/Kolkata', version: 1, hours: [], holidays: [] };
    render(<DeskSetupScreen state="ready" desks={[DESK]} canCreate={false} selectedId="d-it" onSelect={() => {}} detail={DETAIL} canned={[]} calendars={[cal]} canCalendars onCreateDesk={ok()} onUpdateDesk={ok()} onSearchUsers={async () => []} onSeatCost={vi.fn()} onAddMember={ok()} onEndMember={ok()} onSaveGroup={ok()} onSaveCategory={ok()} onSaveType={ok()} onSaveStatus={ok()} onSaveMatrix={ok()} onSaveCanned={ok()} onSaveScenario={ok()} onAddHoliday={ok()} onSetHours={ok()} onSetHalfDay={onSetHalfDay} />);
    await ue.click(screen.getByRole('tab', { name: 'Calendars' }));
    await ue.click(within(screen.getByRole('radiogroup', { name: 'Working half' })).getByRole('radio', { name: 'Afternoon' }));
    expect(onSetHalfDay).toHaveBeenCalledWith(cal, 'second');
  });

  it('calendar: Add holiday pressed too early asks for the date and the name', async () => {
    const onAddHoliday = ok();
    const cal = { id: 'cal-1', name: 'Office hours', timeZone: 'Asia/Kolkata', version: 1, hours: [], holidays: [] };
    render(<DeskSetupScreen state="ready" desks={[DESK]} canCreate={false} selectedId="d-it" onSelect={() => {}} detail={DETAIL} canned={[]} calendars={[cal]} canCalendars onCreateDesk={ok()} onUpdateDesk={ok()} onSearchUsers={async () => []} onSeatCost={vi.fn()} onAddMember={ok()} onEndMember={ok()} onSaveGroup={ok()} onSaveCategory={ok()} onSaveType={ok()} onSaveStatus={ok()} onSaveMatrix={ok()} onSaveCanned={ok()} onSaveScenario={ok()} onAddHoliday={onAddHoliday} onSetHours={ok()} />);
    await ue.click(screen.getByRole('tab', { name: 'Calendars' }));
    await ue.click(screen.getByRole('button', { name: 'Add holiday' }));
    expect(screen.getByText('Choose the date.')).toBeInTheDocument();
    expect(screen.getByText('Name the holiday.')).toBeInTheDocument();
    expect(onAddHoliday).not.toHaveBeenCalled();
  });

  it('help drawer: Raise ticket pressed too early says what is missing', async () => {
    const onRaise = vi.fn();
    render(<HelpDrawer open onOpenChange={() => {}} desks={[RAISE_DESKS[0]]} tickets={MY_ROWS} banners={[]} onMeToo={ok()} onRaise={onRaise} ticketHref={(id) => `/yx/desk/help/${id}`} />);
    await ue.click(screen.getByRole('button', { name: 'Raise ticket' }));
    expect(onRaise).not.toHaveBeenCalled();
    expect(await screen.findByText('Write a subject.')).toBeInTheDocument();
    expect(screen.getByText('Add the details.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /Subject/ })).toHaveFocus();
  });

  it('customers: Add company pressed with no name says so', async () => {
    const onCreateAccount = ok();
    render(<CustomersScreen state="ready" canManage accounts={ACCOUNT_ROWS} search="" onSearch={() => {}} selectedId={null} onSelect={() => {}} account={null} products={PRODUCTS} desks={[CS_DESK]} onCreateAccount={onCreateAccount} onUpdateAccount={ok()} onAddContact={ok()} onUpdateContact={ok()} onAddPlan={ok()} onEndPlan={ok()} onSaveProduct={ok()} onSearchUsers={async () => []} onLoadAgentAccounts={async () => []} onSetAgentAccounts={ok()} />);
    await ue.click(screen.getByRole('button', { name: /New company/ }));
    await ue.click(await screen.findByRole('button', { name: 'Add company' }));
    expect(onCreateAccount).not.toHaveBeenCalled();
    expect(await screen.findByText('Enter the company name.')).toBeInTheDocument();
  });

  it('help drawer: raises from any page and links my open tickets', async () => {

    const onRaise = vi.fn().mockResolvedValue({ id: 'n', number: 'IT-1010' });
    render(<HelpDrawer open onOpenChange={() => {}} desks={[RAISE_DESKS[0]]} tickets={MY_ROWS} banners={[]} onMeToo={ok()} onRaise={onRaise} ticketHref={(id) => `/yx/desk/help/${id}`} />);
    expect(screen.getByRole('link', { name: 'VPN keeps disconnecting from home' })).toHaveAttribute('href', '/yx/desk/help/t1');
    await ue.type(screen.getByRole('textbox', { name: /Subject/ }), 'Payslip page is blank');
    const details = screen.getByRole('textbox', { name: /Details/ });
    // Over 20,000 characters of words is refused before anything is sent; formatting goes as HTML.
    await setRich(details, `<p>${'a'.repeat(20001)}</p>`);
    await ue.click(screen.getByRole('button', { name: 'Raise ticket' }));
    expect((await screen.findAllByText('Keep the details within 20,000 characters (now 20,001).')).length).toBeGreaterThan(0);
    expect(onRaise).not.toHaveBeenCalled();
    await setRich(details, '<p>Since <strong>this morning</strong></p>');
    await ue.click(screen.getByRole('button', { name: 'Raise ticket' }));
    await waitFor(() => expect(onRaise).toHaveBeenCalledWith(expect.objectContaining({ deskId: 'd-it', subject: 'Payslip page is blank', description: '<p>Since <strong>this morning</strong></p>' })));
    expect((await screen.findAllByText(/Your ticket number is IT-1010/))[0]).toBeInTheDocument();
  });

  it('1842: help drawer: the desk fields everyone sees are asked and sent; another kind of ticket hides them', async () => {
    const onRaise = vi.fn().mockResolvedValue({ id: 'n', number: 'IT-1011' });
    const desk = { ...RAISE_DESKS[0], fields: RAISE_FIELDS, types: [{ id: 'ty1', name: 'Incident' }, { id: 'ty2', name: 'Request' }] };
    render(<HelpDrawer open onOpenChange={() => {}} desks={[desk]} tickets={MY_ROWS} banners={[]} onMeToo={ok()} onRaise={onRaise} ticketHref={(id) => `/yx/desk/help/${id}`} />);
    await ue.click(screen.getByRole('combobox', { name: /Office/ }));
    await ue.click(await screen.findByRole('option', { name: 'Bengaluru' }));
    await ue.type(screen.getByRole('textbox', { name: /Subject/ }), 'Printer jam');
    await setRich(screen.getByRole('textbox', { name: /Details/ }), '<p>Floor 2</p>');
    await ue.click(screen.getByRole('button', { name: 'Raise ticket' }));
    await waitFor(() => expect(onRaise).toHaveBeenCalledWith(expect.objectContaining({ fields: { office: 'blr' } })));
    await ue.click(screen.getByRole('combobox', { name: /Kind of ticket/ }));
    await ue.click(await screen.findByRole('option', { name: 'Request' }));
    expect(screen.queryByRole('combobox', { name: /Office/ })).toBeNull();
  });

  it('1842: portal: the team fields are asked on the signed-in raise form; a refused field shows by the field', async () => {
    const onRaise = vi.fn().mockRejectedValueOnce(Object.assign(new Error('Check the fields.'), { errors: { office: 'Choose one of the options offered.' } })).mockResolvedValue({ id: 'pt9', number: 'CS-1009' });
    const home = { ...PORTAL_HOME, desks: [{ ...PORTAL_HOME.desks[0], fields: RAISE_FIELDS }] };
    render(<PortalScreen {...portal({ home, me: { name: 'Kiran Shetty', email: 'kiran@sunrise.example', account: null, seesAccountTickets: false }, onRaise })} />);
    await ue.click(screen.getByRole('button', { name: 'Raise a ticket' }));
    await ue.click(await screen.findByRole('combobox', { name: /Office/ }));
    await ue.click(await screen.findByRole('option', { name: 'Chennai' }));
    await ue.type(screen.getByRole('textbox', { name: /Subject/ }), 'Late order');
    await setRich(screen.getByRole('textbox', { name: /Details/ }), `<p>${'x'.repeat(20001)}</p>`);
    await ue.click(screen.getByRole('button', { name: 'Send' }));
    expect(onRaise).not.toHaveBeenCalled(); // answer 3328: the words over 20,000 are refused before sending
    expect(screen.getAllByText('Keep the details to 20,000 characters.').length).toBeGreaterThan(0);
    await setRich(screen.getByRole('textbox', { name: /Details/ }), '<p>Order <strong>88</strong></p>');
    await ue.click(screen.getByRole('button', { name: 'Send' }));
    expect(onRaise).toHaveBeenLastCalledWith(expect.objectContaining({ description: '<p>Order <strong>88</strong></p>' }));
    expect((await screen.findAllByText('Choose one of the options offered.')).length).toBeGreaterThan(0);
    await ue.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(onRaise).toHaveBeenLastCalledWith(expect.objectContaining({ deskId: 'd-cs', fields: { office: 'che' } })));
  });

  it('customers: people, plans and the company’s ticket sharing', async () => {
    const onUpdateContact = ok();
    const onAddPlan = ok();
    render(<CustomersScreen state="ready" canManage accounts={ACCOUNT_ROWS} search="" onSearch={() => {}} selectedId="ac1" onSelect={() => {}} account={ACCOUNT} products={PRODUCTS} desks={[CS_DESK]} onCreateAccount={ok()} onUpdateAccount={ok()} onAddContact={ok()} onUpdateContact={onUpdateContact} onAddPlan={onAddPlan} onEndPlan={ok()} onSaveProduct={ok()} onSearchUsers={async () => []} onLoadAgentAccounts={async () => []} onSetAgentAccounts={ok()} />);
    expect(screen.getByText(/Gold support \(gold\) · from the parent company/)).toBeInTheDocument();
    await ue.click(screen.getByRole('checkbox', { name: "Leela Das can see all the company's tickets" }));
    expect(onUpdateContact).toHaveBeenCalledWith('co2', { seesAccountTickets: true });
    await ue.type(screen.getByRole('textbox', { name: /Plan name/ }), 'Silver');
    await ue.type(screen.getByRole('textbox', { name: /Tier/ }), 'silver');
    await ue.click(screen.getByRole('radio', { name: 'Hold new tickets' }));
    await ue.click(screen.getByRole('button', { name: 'Add plan' }));
    expect(onAddPlan).toHaveBeenCalledWith(expect.objectContaining({ plan: 'Silver', tier: 'silver', whenUsedUp: 'hold' }));
    expect(screen.getByRole('button', { name: 'End plan Gold support' })).toBeInTheDocument();
  });

  const portal = (over: Partial<PortalScreenProps> = {}): PortalScreenProps => ({
    state: 'ready',
    home: PORTAL_HOME,
    me: null,
    tickets: [],
    ticket: null,
    timeZone: 'Asia/Kolkata',
    onSendCode: ok(),
    onVerify: ok(),
    onAsk: ok(),
    onMeToo: ok(),
    onRaise: vi.fn().mockResolvedValue({ id: 'pt9', number: 'CS-1009' }),
    onOpenTicket: vi.fn(),
    onBack: () => {},
    onReply: ok(),
    onSignOut: ok(),
    ...over,
  });

  it('portal: email, then a 6-digit code; anyone can ask without an account', async () => {
    const onSendCode = ok();
    const onVerify = ok();
    const onAsk = ok();
    render(<PortalScreen {...portal({ onSendCode, onVerify, onAsk })} />);
    expect(screen.getByText('Help for Kaveri Foods partners')).toBeInTheDocument();
    await ue.type(screen.getAllByRole('textbox', { name: /Your email/ })[0], 'Kiran@sunrise.example');
    await ue.click(screen.getByRole('button', { name: 'Send me a code' }));
    expect(onSendCode).toHaveBeenCalledWith('kiran@sunrise.example');
    expect(await screen.findByText('If this email can use the help page, a 6-digit code is on its way.')).toBeInTheDocument();
    await ue.type(screen.getByRole('textbox', { name: /6-digit code/ }), '12a3456');
    await ue.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(onVerify).toHaveBeenCalledWith('kiran@sunrise.example', '123456');
    await ue.click(screen.getByRole('button', { name: 'Ask without an account' }));
    await ue.type(screen.getByRole('textbox', { name: /Your name/ }), 'Ravi');
    await ue.type(screen.getAllByRole('textbox', { name: /Your email/ })[0], 'ravi@shop.example');
    await ue.type(screen.getByRole('textbox', { name: /Subject/ }), 'Late order');
    await setRich(screen.getByRole('textbox', { name: /Details/ }), 'Order 88 is late');
    await ue.click(screen.getByRole('button', { name: 'Send request' }));
    expect(onAsk).toHaveBeenCalledWith({ deskId: 'd-cs', subject: 'Late order', description: '<p>Order 88 is late</p>', name: 'Ravi', email: 'ravi@shop.example' });
    expect(await screen.findByText('Check your email and open the link to send your request.')).toBeInTheDocument();
  });

  it('portal: signed in, my tickets show who raised the company’s others; a ticket shows the conversation and resolve-by', async () => {
    const onOpenTicket = vi.fn();
    const { unmount } = render(<PortalScreen {...portal({ me: { name: 'Kiran Shetty', email: 'kiran@sunrise.example', account: 'Sunrise Retail', seesAccountTickets: true }, tickets: PORTAL_ROWS, onOpenTicket, notice: 'Ticket CS-1004 is open.' })} />);
    expect(screen.getByText('Ticket CS-1004 is open.')).toBeInTheDocument();
    expect(screen.getByText(/raised by Leela Das/)).toBeInTheDocument();
    expect(within(screen.getByRole('radiogroup', { name: 'Which tickets' })).getByRole('radio', { name: 'Open' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Me too' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Order 4471 not delivered' }));
    expect(onOpenTicket).toHaveBeenCalledWith('pt1');
    unmount();
    const onReply = ok();
    render(<PortalScreen {...portal({ me: { name: 'Kiran Shetty', email: 'kiran@sunrise.example', account: null, seesAccountTickets: false }, ticket: PORTAL_TICKET, ticketState: 'ready', onReply })} />);
    expect(screen.getByText('Suresh Pillai · Support team')).toBeInTheDocument();
    expect(screen.getByText(/We aim to resolve it by 9 Oct 2026, 6:00 pm \(Asia\/Kolkata\)/)).toBeInTheDocument();
    await ue.type(screen.getByRole('textbox', { name: 'Your reply' }), 'Thanks');
    await ue.click(screen.getByRole('button', { name: 'Send reply' }));
    expect(onReply).toHaveBeenCalledWith('Thanks');
  });

  it('portal: buttons are never greyed out; pressed too early they say what is missing and send nothing', async () => {
    const onSendCode = ok();
    const onAsk = ok();
    render(<PortalScreen {...portal({ onSendCode, onAsk })} />);
    await ue.click(screen.getByRole('button', { name: 'Send me a code' }));
    expect(screen.getByText('Enter your email, like name@company.com.')).toBeInTheDocument();
    expect(screen.getAllByRole('textbox', { name: /Your email/ })[0]).toHaveFocus();
    expect(onSendCode).not.toHaveBeenCalled();
    await ue.click(screen.getByRole('button', { name: 'Ask without an account' }));
    await ue.type(screen.getByRole('textbox', { name: /Your name/ }), 'Ravi');
    await ue.click(screen.getByRole('button', { name: 'Send request' }));
    expect(screen.getByText('Write a subject.')).toBeInTheDocument();
    expect(onAsk).not.toHaveBeenCalled();
  });

  it('portal: an unknown address says so', () => {
    render(<PortalScreen {...portal({ state: 'not-found', home: null })} />);
    expect(screen.getByText('No such help page')).toBeInTheDocument();
  });
});
