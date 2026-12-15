import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { CaseListScreen, CaseWorkspaceScreen, EthicsDeskScreen, MyCasesScreen } from './cases';
import { ReportMisconductScreen } from './cases-live';
import { DRAFT_REPORTS, liveReportMisconduct, disciplinaryCase, ethicsCase, icReport, liveCaseList, liveEthics, liveMyCases, liveWorkspace, poshCase, reporterCase, respondentCase, showCauseCase } from './cases-live-samples';

// Answer 3328: these boxes are the rich text editor (jsdom cannot type into it); set its content as a paragraph.
const typeRich = async (el: HTMLElement, text: string) =>
  act(() => {
    (el as unknown as { editor: { commands: { setContent: (h: string, o: { emitUpdate: boolean }) => void } } }).editor.commands.setContent(`<p>${text}</p>`, { emitUpdate: true });
  });

// HLP-07 My cases, HLP-08 Cases and HLP-09 Ethics desk, live (the designed screens with records in the server's shapes).
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const show = (ui: React.ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

describe('HLP-07 My cases (live)', () => {
  // Batch F item 33 (answer 2573): a manager answers questions from their team.
  const asked = (over: Record<string, unknown> = {}) => ({
    rows: [
      { id: 'q1', number: 'IT-12', subject: 'Laptop home?', person: 'Arjun Kulkarni', category: 'Laptop policy', answered: false, done: false, createdAt: '2026-09-28T04:30:00Z' },
      { id: 'q2', number: 'IT-10', subject: 'Course budget?', person: 'Meera Nair', category: null, answered: true, done: true, createdAt: '2026-09-24T04:30:00Z' },
    ],
    openId: null as string | null,
    onOpen: vi.fn(),
    detail: null,
    onAnswer: vi.fn().mockResolvedValue(undefined),
    ...over,
  });
  it('questions from my team: answer pressed empty says why; then sends, or sends and marks solved, with a toast', async () => {
    const a = asked({ openId: 'q1', detail: { id: 'q1', number: 'IT-12', subject: 'Laptop home?', done: false, messages: [{ id: 'm1', fromMe: false, text: 'For the weekend.', html: '<p>For the <strong>weekend</strong>.</p>', at: '2026-09-28T04:30:00Z' }] } });
    show(<MyCasesScreen live={liveMyCases({ asked: a })} />);
    expect(screen.getByText('Questions from your team (1 open)')).toBeInTheDocument();
    const d = screen.getByRole('dialog');
    expect(within(d).getByText('weekend', { selector: 'strong' })).toBeInTheDocument(); // the question shows as formatted
    await ue.click(within(d).getByRole('button', { name: 'Answer and mark solved' }));
    expect(await within(d).findByText('Write your answer first.')).toBeInTheDocument();
    expect(a.onAnswer).not.toHaveBeenCalled();
    const answer = within(d).getByRole('textbox', { name: /Your answer/ });
    await typeRich(answer, 'x'.repeat(20001));
    await ue.click(within(d).getByRole('button', { name: 'Answer and mark solved' }));
    expect(await within(d).findByText('Keep your answer within 20,000 characters (now 20,001).')).toBeInTheDocument();
    expect(a.onAnswer).not.toHaveBeenCalled();
    await typeRich(answer, 'Yes, lock it in the <strong>boot</strong>.');
    await ue.click(within(d).getByRole('button', { name: 'Answer and mark solved' }));
    expect(a.onAnswer).toHaveBeenCalledWith('q1', '<p>Yes, lock it in the <strong>boot</strong>.</p>', true);
    expect((await screen.findAllByText('Answer sent and marked solved.')).length).toBeGreaterThan(0);
    expect(a.onOpen).toHaveBeenCalledWith(null);
  });

  it('negative: no questions, no card; a solved question is read only', () => {
    const { unmount } = show(<MyCasesScreen live={liveMyCases({ asked: asked({ rows: [] }) })} />);
    expect(screen.queryByText(/Questions from your team/)).toBeNull();
    unmount();
    show(<MyCasesScreen live={liveMyCases({ asked: asked({ openId: 'q2', detail: { id: 'q2', number: 'IT-10', subject: 'Course budget?', done: true, messages: [] } }) })} />);
    const d = screen.getByRole('dialog');
    expect(within(d).getByText(/Solved. If the person replies/)).toBeInTheDocument();
    expect(within(d).queryByRole('button', { name: 'Send answer' })).toBeNull();
  });

  it('lists my cases with my role and the next date; a row opens the case', async () => {
    const onOpen = vi.fn();
    show(<MyCasesScreen live={liveMyCases({ onOpen })} />);
    expect(screen.getByText('You are asked to reply by 4 Oct 2026.')).toBeInTheDocument();
    expect(screen.getByText('Committee decision, 12 Oct 2026')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Reply' }));
    expect(onOpen).toHaveBeenCalledWith('c2');
  });

  it('the reporter sees stage, dates and messages only; a message too early says why, then sends', async () => {
    const onSendMessage = vi.fn().mockResolvedValue(undefined);
    show(<MyCasesScreen live={liveMyCases({ openId: 'c1', detail: reporterCase(), onSendMessage })} />);
    const d = screen.getByRole('dialog');
    expect(within(d).getByText('Committee decision')).toBeInTheDocument();
    expect(within(d).getByText(/The inquiry itself stays with the case team/)).toBeInTheDocument();
    expect(within(d).queryByText(/Notice/)).not.toBeInTheDocument();
    await ue.click(within(d).getByRole('button', { name: 'Send message' }));
    expect(await within(d).findByText('Write the message first.')).toBeInTheDocument();
    await ue.type(within(d).getByRole('textbox', { name: /Message to the case team/ }), 'Any news?');
    await ue.click(within(d).getByRole('button', { name: 'Send message' }));
    expect(onSendMessage).toHaveBeenCalledWith('c1', 'Any news?');
    expect((await screen.findAllByText('Message sent')).length).toBeGreaterThan(0);
  });

  it('the respondent sees the notice, the reply date and its source; Send reply too early says why, then sends', async () => {
    const onReply = vi.fn().mockResolvedValue(undefined);
    show(<MyCasesScreen live={liveMyCases({ openId: 'c2', detail: respondentCase(), onReply })} />);
    expect(screen.getByText('4 Oct 2026 (POSH rules 2013, rule 7(4): 10 days)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Copy of the complaint.pdf/ })).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Send reply' }));
    expect((await screen.findAllByText('Write your reply first (at least a few words).')).length).toBeGreaterThan(0);
    expect(onReply).not.toHaveBeenCalled();
    await ue.type(screen.getByRole('textbox', { name: /Your reply/ }), 'I deny the remarks.');
    await ue.click(screen.getByRole('button', { name: 'Send reply' }));
    expect(onReply).toHaveBeenCalledWith('c2', { text: 'I deny the remarks.', fileIds: [] });
    expect((await screen.findAllByText('Reply sent')).length).toBeGreaterThan(0);
  });

  it('asking for more time needs a reason; asked once, the button goes', async () => {
    const onAskMoreTime = vi.fn().mockResolvedValue(undefined);
    const { unmount } = show(<MyCasesScreen live={liveMyCases({ openId: 'c2', detail: respondentCase(), onAskMoreTime })} />);
    await ue.click(screen.getByRole('button', { name: 'Ask for more time' }));
    const d = screen.getByRole('dialog', { name: 'Ask for more time to reply' });
    await ue.click(within(d).getByRole('button', { name: 'Ask for more time' }));
    expect(await within(d).findByText('Say why you need more time.')).toBeInTheDocument();
    await ue.type(within(d).getByRole('textbox'), 'Travelling until 5 Oct.');
    await ue.click(within(d).getByRole('button', { name: 'Ask for more time' }));
    expect(onAskMoreTime).toHaveBeenCalledWith('c2', 'Travelling until 5 Oct.');
    unmount();
    show(<MyCasesScreen live={liveMyCases({ openId: 'c2', detail: respondentCase({ notice: { ...respondentCase().notice, askedMoreTime: true } }) })} />);
    expect(screen.queryByRole('button', { name: 'Ask for more time' })).not.toBeInTheDocument();
  });

  it('no access while acting for someone else', () => {
    show(<MyCasesScreen live={liveMyCases({ state: 'no-access' })} />);
    expect(screen.getByText(/closed while you act for someone else/)).toBeInTheDocument();
  });
});

describe('HLP-08 Cases (live)', () => {
  it('the list shows anonymous and withheld reporters and overdue dates; a row opens the case', async () => {
    const onOpen = vi.fn();
    show(<CaseListScreen live={liveCaseList({ onOpen })} />);
    expect(screen.getByText('Anonymous')).toBeInTheDocument();
    expect(screen.getByText('Overdue')).toBeInTheDocument();
    await ue.click(screen.getByText('A manager: shift changed without notice'));
    expect(onOpen).toHaveBeenCalledWith('k4');
  });

  it('the second officer approves with the version', async () => {
    const onApprove = vi.fn().mockResolvedValue(undefined);
    show(<CaseWorkspaceScreen live={liveWorkspace({ onApprove, start: { tab: 'decision' } })} />);
    await ue.click(screen.getByRole('button', { name: 'Approve outcome' }));
    expect(onApprove).toHaveBeenCalledWith('k2', 7);
    expect((await screen.findAllByText('Outcome approved')).length).toBeGreaterThan(0);
  });

  it('the officer who proposed cannot approve', () => {
    const c = ethicsCase();
    show(<CaseWorkspaceScreen live={liveWorkspace({ detail: ethicsCase({ outcome: { ...c.outcome!, proposedByMe: true } }), start: { tab: 'decision' } })} />);
    expect(screen.getByText('You proposed this outcome, so another officer approves it.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve outcome' })).not.toBeInTheDocument();
  });

  it('propose: blocked before the reply (says why), too early (each field), then sent', async () => {
    const onPropose = vi.fn().mockResolvedValue(undefined);
    const c = ethicsCase();
    const none = { ...c.outcome!, status: 'none' as const };
    const { unmount } = show(<CaseWorkspaceScreen live={liveWorkspace({ onPropose, detail: ethicsCase({ outcome: none, canDecide: { ok: false, reason: 'Wait for the reply or 22 Sep 2026.' } }), start: { dialog: 'propose' } })} />);
    await ue.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Propose outcome' }));
    expect((await screen.findAllByText('Wait for the reply or 22 Sep 2026.')).length).toBeGreaterThan(1);
    expect(onPropose).not.toHaveBeenCalled();
    unmount();
    show(<CaseWorkspaceScreen live={liveWorkspace({ onPropose, detail: ethicsCase({ outcome: none }), start: { dialog: 'propose' } })} />);
    const d = screen.getByRole('dialog');
    await ue.click(within(d).getByRole('button', { name: 'Propose outcome' }));
    expect(await within(d).findByText('Choose the finding.')).toBeInTheDocument();
    await ue.click(within(d).getByRole('radio', { name: 'Not proved' }));
    await ue.type(within(d).getByRole('textbox', { name: /Action/ }), 'No action');
    await ue.type(within(d).getByRole('textbox', { name: /Reasons/ }), 'The register shows every gift was declared.');
    await ue.type(within(d).getByRole('textbox', { name: /What the reporter is told/ }), 'We looked into it.');
    await ue.click(within(d).getByRole('button', { name: 'Propose outcome' }));
    expect(onPropose).toHaveBeenCalledWith('k2', { finding: 'not-proved', action: 'No action', reasons: 'The register shows every gift was declared.', reporterSummary: 'We looked into it.', version: 7 });
  });

  it('IC report: the presiding officer can sign only with a majority', async () => {
    const onSign = vi.fn().mockResolvedValue(undefined);
    const { unmount } = show(<CaseWorkspaceScreen live={liveWorkspace({ onSign, detail: poshCase({ canDecide: { ok: true, reason: null }, icReport: icReport(1) }), start: { tab: 'decision' } })} />);
    expect(screen.getByText("Members' views · 1 of 3 agree")).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Sign the report' }));
    expect((await screen.findAllByText(/More than half of the members must agree before you sign. 1 of 3 agree now./)).length).toBeGreaterThan(0);
    expect(onSign).not.toHaveBeenCalled();
    unmount();
    show(<CaseWorkspaceScreen live={liveWorkspace({ onSign, detail: poshCase({ canDecide: { ok: true, reason: null }, icReport: icReport(2) }), start: { tab: 'decision' } })} />);
    await ue.click(screen.getByRole('button', { name: 'Sign the report' }));
    await ue.click(within(screen.getByRole('dialog', { name: 'Sign the Internal Committee report?' })).getByRole('button', { name: 'Sign the report' }));
    expect(onSign).toHaveBeenCalledWith('k3', 7);
  });

  it('IC report: "I don\'t agree" needs a note', async () => {
    const onVote = vi.fn().mockResolvedValue(undefined);
    show(<CaseWorkspaceScreen live={liveWorkspace({ onVote, detail: poshCase({ canDecide: { ok: true, reason: null }, icReport: icReport(0) }), start: { tab: 'decision' } })} />);
    await ue.click(screen.getByRole('button', { name: 'Record my view' }));
    expect((await screen.findAllByText('Choose whether you agree.')).length).toBeGreaterThan(0);
    await ue.click(screen.getByRole('radio', { name: "I don't agree" }));
    await ue.click(screen.getByRole('button', { name: 'Record my view' }));
    expect((await screen.findAllByText('Say why you don’t agree; it stays with the report.')).length).toBeGreaterThan(0);
    expect(onVote).not.toHaveBeenCalled();
  });

  it('delaying the notice needs a reason and a review date', async () => {
    const onDelayNotice = vi.fn();
    const c = ethicsCase();
    show(<CaseWorkspaceScreen live={liveWorkspace({ onDelayNotice, detail: ethicsCase({ notice: { ...c.notice!, status: 'not-sent', sentOn: null, replyBy: null, replies: [] } }), start: { tab: 'notice', dialog: 'delay' } })} />);
    const d = screen.getByRole('dialog', { name: 'Delay the notice' });
    await ue.click(within(d).getByRole('button', { name: 'Delay notice' }));
    expect(await within(d).findByText('Write why the notice waits. It goes on the case record.')).toBeInTheDocument();
    expect(onDelayNotice).not.toHaveBeenCalled();
  });

  it('send notice: choose the respondent and what is alleged; ticked papers are shared', async () => {
    const onSendNotice = vi.fn().mockResolvedValue(undefined);
    const c = ethicsCase();
    show(<CaseWorkspaceScreen live={liveWorkspace({ onSendNotice, detail: ethicsCase({ respondent: null, notice: { ...c.notice!, status: 'not-sent', sentOn: null, replyBy: null, replies: [] } }), start: { tab: 'notice', dialog: 'notice' } })} />);
    const d = screen.getByRole('dialog', { name: 'Send the notice and the papers' });
    await ue.click(within(d).getByRole('button', { name: 'Send notice' }));
    expect(await within(d).findByText('Choose who the notice goes to.')).toBeInTheDocument();
    expect(onSendNotice).not.toHaveBeenCalled();
    await ue.click(within(d).getByRole('combobox', { name: /Respondent/ }));
    await ue.click(await screen.findByRole('option', { name: /Ravi Shankar/ }));
    await ue.click(within(d).getByRole('checkbox', { name: /Vendor email 14 Aug.pdf/ }));
    await ue.click(within(d).getByRole('button', { name: 'Send notice' }));
    expect(onSendNotice).toHaveBeenCalledWith('k2', { allegations: c.report.summary, fileIds: ['e2'], respondentUserId: 'p-ravi' });
  });

  it('a delayed notice shows who delayed it and why', () => {
    const c = ethicsCase();
    show(<CaseWorkspaceScreen live={liveWorkspace({ detail: ethicsCase({ notice: { ...c.notice!, status: 'delayed', sentOn: null, replyBy: null, replies: [], delay: { reason: 'Safety of the reporter.', reviewOn: '2026-10-06', by: 'Rekha Iyengar', at: '2026-09-25' } } }), start: { tab: 'notice' } })} />);
    expect(screen.getByText(/Rekha Iyengar delayed the notice on 25 Sep 2026: “Safety of the reporter.” Look at it again by 6 Oct 2026./)).toBeInTheDocument();
  });

  it('interim relief is recorded as a case action that gives HR a task', async () => {
    const onRelief = vi.fn().mockResolvedValue({ taskRef: 'POSH-0007-R1' });
    show(<CaseWorkspaceScreen live={liveWorkspace({ onRelief, detail: poshCase(), start: { tab: 'relief', dialog: 'relief' } })} />);
    const d = screen.getByRole('dialog', { name: 'Record interim relief' });
    await ue.click(within(d).getByRole('button', { name: 'Record and give HR a task' }));
    expect(await within(d).findByText('Choose the relief.')).toBeInTheDocument();
    await ue.click(within(d).getByRole('radio', { name: 'Stop reporting' }));
    await ue.type(within(d).getByRole('textbox'), 'Report to Kavya N., as asked on 23 Sep.');
    await ue.click(within(d).getByRole('button', { name: 'Record and give HR a task' }));
    expect(await within(d).findByText('Choose who in HR carries it out.')).toBeInTheDocument();
    await ue.click(within(d).getByRole('combobox', { name: /Who in HR/ }));
    await ue.click(await screen.findByRole('option', { name: /Lakshmi Venkatesan/ }));
    await ue.click(within(d).getByRole('button', { name: 'Record and give HR a task' }));
    expect(onRelief).toHaveBeenCalledWith('k3', { action: 'reporting', note: 'Report to Kavya N., as asked on 23 Sep.', assigneeUserId: 'p-lakshmi' });
    expect((await screen.findAllByText('Interim relief recorded')).length).toBeGreaterThan(0);
  });

  it('a conflict of interest needs an override reason, then the second try sends it', async () => {
    const onAddMember = vi.fn().mockRejectedValueOnce(Object.assign(new Error('Ravi Shankar is in the respondent’s manager chain.'), { code: 'CASE_CONFLICT' })).mockResolvedValueOnce(undefined);
    show(<CaseWorkspaceScreen live={liveWorkspace({ onAddMember, start: { dialog: 'add' } })} />);
    const d = screen.getByRole('dialog', { name: 'Add a case member' });
    await ue.click(within(d).getByRole('button', { name: 'Add member' }));
    expect(await within(d).findByText('Choose the person.')).toBeInTheDocument();
    await ue.click(within(d).getByRole('combobox', { name: /Person/ }));
    await ue.click(await screen.findByRole('option', { name: /Ravi Shankar/ }));
    await ue.click(within(d).getByRole('button', { name: 'Add member' }));
    expect(await within(d).findByText('Conflict of interest')).toBeInTheDocument();
    await ue.click(within(d).getByRole('button', { name: 'Add with the override' }));
    expect(await within(d).findByText('Write why the override is needed.')).toBeInTheDocument();
    await ue.type(within(d).getByRole('textbox', { name: /override/ }), 'Only Tamil-speaking investigator at Hosur.');
    await ue.click(within(d).getByRole('button', { name: 'Add with the override' }));
    expect(onAddMember).toHaveBeenLastCalledWith('k2', { personId: 'p-ravi', role: 'investigator', overrideReason: 'Only Tamil-speaking investigator at Hosur.' });
  });

  it('answer 2597: a POSH case shows on whose behalf it was filed, why late, and that conciliation was asked; a plain one shows none', () => {
    const { unmount } = show(<CaseWorkspaceScreen live={liveWorkspace({ detail: poshCase({ report: { ...poshCase().report, onBehalf: { name: 'Meena Pillai', relation: 'Sister' }, lateReason: 'She was on medical leave.', conciliation: true } }) })} />);
    expect(screen.getByText('Meena Pillai (by her sister)')).toBeInTheDocument();
    expect(screen.getByText('She was on medical leave.')).toBeInTheDocument();
    expect(screen.getByText('She asks to try conciliation first')).toBeInTheDocument();
    unmount();
    show(<CaseWorkspaceScreen live={liveWorkspace({ detail: poshCase() })} />);
    expect(screen.queryByText('Filed on behalf of')).toBeNull();
    expect(screen.queryByText('She asks to try conciliation first')).toBeNull();
  });

  it('evidence shows the fingerprint, the virus check and the access log; a recused member is marked', () => {
    const { unmount } = show(<CaseWorkspaceScreen live={liveWorkspace({ start: { tab: 'evidence' } })} />);
    expect(screen.getAllByText(/^9f2c4a71e0b3/).length).toBeGreaterThan(0);
    expect(screen.getByText('Being checked for viruses')).toBeInTheDocument();
    expect(screen.getByText(/Read the report/)).toBeInTheDocument();
    unmount();
    show(<CaseWorkspaceScreen live={liveWorkspace({ detail: poshCase() })} />);
    expect(screen.getByText('Stepped aside 22 Sep 2026')).toBeInTheDocument();
    expect(screen.getByText(/Remarks of a sexual nature to me/)).toBeInTheDocument();
  });

  it('severity: the ethics officer picks Serious or Standard (one choice); others only read it', async () => {
    const onSetSeverity = vi.fn().mockResolvedValue(undefined);
    const { unmount } = show(<CaseWorkspaceScreen live={liveWorkspace({ onSetSeverity, detail: ethicsCase({ severity: 'standard' }) })} />);
    const group = screen.getByRole('radiogroup', { name: 'Severity' });
    expect(within(group).getByRole('radio', { name: 'Standard' })).toHaveAttribute('aria-checked', 'true');
    await ue.click(within(group).getByRole('radio', { name: 'Serious' }));
    expect(onSetSeverity).toHaveBeenCalledWith('k2', 'serious');
    expect((await screen.findAllByText('WB-0011 is now Serious')).length).toBeGreaterThan(0);
    unmount();
    const c = ethicsCase();
    show(<CaseWorkspaceScreen live={liveWorkspace({ detail: ethicsCase({ me: { ...c.me, canSetSeverity: false } }) })} />);
    expect(screen.queryByRole('radiogroup', { name: 'Severity' })).not.toBeInTheDocument();
    expect(screen.getByText('Set by the ethics officers.')).toBeInTheDocument();
  });

  it('not a member shows Not found; no key shows no access', () => {
    const { unmount } = show(<CaseWorkspaceScreen live={liveWorkspace({ state: 'not-found', detail: null })} />);
    expect(screen.getByText('Not found')).toBeInTheDocument();
    unmount();
    show(<CaseWorkspaceScreen live={liveWorkspace({ state: 'no-access', detail: null })} />);
    expect(screen.getByText("You don't have access to cases")).toBeInTheDocument();
  });
});

describe('HLP-09 Ethics desk (live)', () => {
  it('a report about a case officer sits with the chair and offers no routing; routing needs a reason', async () => {
    const onRoute = vi.fn().mockResolvedValue(undefined);
    show(<EthicsDeskScreen live={liveEthics({ onRoute })} />);
    expect(screen.getByText('About a case officer · with the chair')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Route to chair' })).toHaveLength(2);
    await ue.click(screen.getAllByRole('button', { name: 'Route to chair' })[0]!);
    const d = screen.getByRole('dialog');
    await ue.click(within(d).getByRole('button', { name: 'Route to chair' }));
    expect(await within(d).findByText('Write why the chair should see this report.')).toBeInTheDocument();
    await ue.type(within(d).getByRole('textbox'), 'A senior manager approved it.');
    await ue.click(within(d).getByRole('button', { name: 'Route to chair' }));
    expect(onRoute).toHaveBeenCalledWith('w1', 'A senior manager approved it.');
    expect((await screen.findAllByText('WB-0012 routed to the chair')).length).toBeGreaterThan(0);
  });

  it('no access without the ethics officer role', () => {
    show(<EthicsDeskScreen live={liveEthics({ state: 'no-access' })} />);
    expect(screen.getByText("You don't have access to the ethics desk")).toBeInTheDocument();
  });
});

describe('HLP-08 disciplinary show-cause cases (live, answer 34)', () => {
  it('HR opens a case: each field says what is missing, then the case opens', async () => {
    const onRaise = vi.fn().mockResolvedValue({ id: 'k9', ref: 'DSC-0032' });
    const onOpen = vi.fn();
    show(<CaseListScreen live={liveCaseList({ onOpen, raise: { people: [{ id: 'p-manoj', name: 'Manoj Kumar', email: 'manoj@kf.in' }], onRaise, drafts: [], onOpenDraft: async () => ({ id: 'k9' }), onDeclineDraft: async () => undefined } })} />);
    await ue.click(screen.getByRole('button', { name: 'Open a case' }));
    const d = screen.getByRole('dialog', { name: 'Open a disciplinary case' });
    await ue.click(within(d).getByRole('button', { name: 'Open the case' }));
    expect(await within(d).findByText('Choose the employee.')).toBeInTheDocument();
    expect(onRaise).not.toHaveBeenCalled();
    await ue.click(within(d).getByRole('combobox', { name: /Employee/ }));
    await ue.click(await screen.findByRole('option', { name: /Manoj Kumar/ }));
    await ue.type(within(d).getByRole('textbox', { name: /^Misconduct/ }), 'Absence without leave');
    await typeRich(within(d).getByRole('textbox', { name: /Facts relied on/ }), 'Absent five working days without leave.');
    await ue.click(within(d).getByRole('button', { name: 'Open the case' }));
    expect(onRaise).toHaveBeenCalledWith({ employeeUserId: 'p-manoj', misconduct: 'Absence without leave', facts: '<p>Absent five working days without leave.</p>' });
    expect(onOpen).toHaveBeenCalledWith('k9');
  });

  it('without the key there is no Open a case button', () => {
    show(<CaseListScreen live={liveCaseList()} />);
    expect(screen.queryByRole('button', { name: 'Open a case' })).not.toBeInTheDocument();
  });

  it('the case shows the misconduct and the standing orders clause; no messages tab; the decision is dropped, warning or inquiry', async () => {
    const onPropose = vi.fn().mockResolvedValue(undefined);
    show(<CaseWorkspaceScreen live={liveWorkspace({ onPropose, detail: disciplinaryCase(), start: { dialog: 'propose' } })} />);
    expect(screen.getByText('Standing orders (certified, v3 from 1 Apr 2026), clause 14(2)(c)')).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Messages/ })).not.toBeInTheDocument();
    const d = screen.getByRole('dialog');
    expect(within(d).queryByRole('radiogroup', { name: 'Finding' })).not.toBeInTheDocument();
    await ue.click(within(d).getByRole('button', { name: 'Propose outcome' }));
    expect(await within(d).findByText('Choose the decision.')).toBeInTheDocument();
    await ue.click(within(d).getByRole('radio', { name: 'Warning' }));
    await ue.type(within(d).getByRole('textbox', { name: /Action/ }), 'Written warning');
    await ue.type(within(d).getByRole('textbox', { name: /Reasons/ }), 'One day of absence is not explained by the hospital stay.');
    await ue.type(within(d).getByRole('textbox', { name: /What the employee is told/ }), 'A written warning.');
    await ue.click(within(d).getByRole('button', { name: 'Propose outcome' }));
    expect(onPropose).toHaveBeenCalledWith('k4', { decision: 'warning', action: 'Written warning', reasons: 'One day of absence is not explained by the hospital stay.', reporterSummary: 'A written warning.', version: 7 });
  });

  it('suspension is offered as an HR action on a disciplinary case only', async () => {
    const { unmount } = show(<CaseWorkspaceScreen live={liveWorkspace({ detail: disciplinaryCase(), start: { tab: 'relief', dialog: 'relief' } })} />);
    expect(within(screen.getByRole('dialog')).getByRole('radio', { name: 'Suspension' })).toBeInTheDocument();
    unmount();
    show(<CaseWorkspaceScreen live={liveWorkspace({ detail: poshCase(), start: { tab: 'relief', dialog: 'relief' } })} />);
    expect(within(screen.getByRole('dialog')).queryByRole('radio', { name: 'Suspension' })).not.toBeInTheDocument();
  });

  it('the employee sees the show-cause notice with the rule and the reply date', () => {
    show(<MyCasesScreen live={liveMyCases({ openId: 'c4', detail: showCauseCase() })} />);
    expect(screen.getByText('Standing orders (certified, v3 from 1 Apr 2026), clause 14(2)(c)')).toBeInTheDocument();
    expect(screen.getByText('30 Sep 2026 (Standing orders setting for the legal entity: 7 days to reply)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send reply' })).toBeInTheDocument();
  });
});

describe('HLP-08 answers 55 and 56 (live)', () => {
  it('a manager reports misconduct: each field says what is missing, then it is sent; their list shows only the status', async () => {
    const onFile = vi.fn().mockResolvedValue({ id: 'r3', ref: 'DSC-0035' });
    show(<ReportMisconductScreen live={liveReportMisconduct({ onFile })} />);
    expect(screen.getByText('Opened as a case')).toBeInTheDocument();
    expect(screen.getByText('Declined by HR')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Send to HR' }));
    expect((await screen.findAllByText('Choose who it is about.')).length).toBeGreaterThan(0);
    expect(onFile).not.toHaveBeenCalled();
    await ue.click(screen.getByRole('combobox', { name: /About/ }));
    await ue.click(await screen.findByRole('option', { name: /Manoj Kumar/ }));
    await ue.type(screen.getByRole('textbox', { name: /What happened, in short/ }), 'Rude to a customer');
    await typeRich(screen.getByRole('textbox', { name: /^Facts/ }), 'Shouted at a customer on 2 Nov.');
    await ue.click(screen.getByRole('button', { name: 'Send to HR' }));
    expect(onFile).toHaveBeenCalledWith({ employeeUserId: 'p-manoj', misconduct: 'Rude to a customer', facts: '<p>Shouted at a customer on 2 Nov.</p>' });
    expect((await screen.findAllByText('Sent to HR')).length).toBeGreaterThan(0);
  });

  it('HR declines a manager report only with a reason, or opens it as a case', async () => {
    const onDeclineDraft = vi.fn().mockResolvedValue(undefined);
    const onOpenDraft = vi.fn().mockResolvedValue({ id: 'r1' });
    const onOpen = vi.fn();
    show(<CaseListScreen live={liveCaseList({ onOpen, raise: { people: [], onRaise: vi.fn(), drafts: DRAFT_REPORTS, onOpenDraft, onDeclineDraft } })} />);
    expect(screen.getByText('Reports from managers · 2')).toBeInTheDocument();
    await ue.click(screen.getAllByRole('button', { name: 'Decline' })[0]!);
    const d = screen.getByRole('dialog');
    await ue.click(within(d).getByRole('button', { name: 'Decline' }));
    expect(await within(d).findByText('Say why the report does not become a case. The manager does not see it.')).toBeInTheDocument();
    await ue.type(within(d).getByRole('textbox'), 'A word with him is enough.');
    await ue.click(within(d).getByRole('button', { name: 'Decline' }));
    expect(onDeclineDraft).toHaveBeenCalledWith('r1', 'A word with him is enough.');
    await ue.click(screen.getAllByRole('button', { name: 'Open as a case' })[1]!);
    expect(onOpenDraft).toHaveBeenCalledWith('r2');
    expect(onOpen).toHaveBeenCalledWith('r1');
  });

  it('the warning letter waits for the company template, then issues through Letters', async () => {
    const onIssueLetter = vi.fn().mockResolvedValue(undefined);
    const base = disciplinaryCase();
    const outcome = { ...base.outcome!, status: 'approved' as const, decision: 'warning' as const, reporterSummary: 'A written warning.', approvedAt: '2026-10-02' };
    const { unmount } = show(<CaseWorkspaceScreen live={liveWorkspace({ onIssueLetter, detail: disciplinaryCase({ status: 'closed', outcome, letter: { id: null, status: 'waiting', referenceNo: null, renderError: null } }), start: { tab: 'decision' } })} />);
    await ue.click(screen.getByRole('button', { name: 'Issue the warning letter' }));
    expect(onIssueLetter).toHaveBeenCalledWith('k4');
    unmount();
    show(<CaseWorkspaceScreen live={liveWorkspace({ detail: disciplinaryCase({ status: 'closed', outcome, letter: { id: 'l1', status: 'issued', referenceNo: 'KF/WARN/2026/000003', renderError: null } }), start: { tab: 'decision' } })} />);
    expect(screen.getByText(/KF\/WARN\/2026\/000003 · Issued/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Issue the warning letter' })).not.toBeInTheDocument();
  });
});
