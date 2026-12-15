import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { OrgChart, buildOrgTree, canvasHeight, fitScale, settleHeight, type OrgPerson } from './orgchart';
import { KanbanBoard, moveCard, type KanbanColumn } from './kanban';
import { SetupChecklist, Stepper, checklistProgress, type ChecklistSection } from './stepper';
import { DocumentViewer, documentKind, esignSummary } from './document';

/* ---------- Org chart ---------- */

const PEOPLE: OrgPerson[] = [
  { id: 'ceo', name: 'Anita Rao', role: 'CEO', department: 'Leadership' },
  { id: 'cfo', name: 'Suresh Pillai', role: 'CFO', department: 'Finance', managerId: 'ceo' },
  { id: 'coo', name: 'Arjun Kulkarni', role: 'COO', department: 'Operations', managerId: 'ceo' },
  { id: 'fc', name: 'Lakshmi Venkatesan', role: 'Controller', department: 'Finance', managerId: 'cfo' },
  { id: 'acc', name: 'Meera Krishnan', role: 'Accountant', department: 'Finance', managerId: 'fc' },
  { id: 'vac', name: '', role: 'Senior Accountant', department: 'Finance', managerId: 'fc', vacant: true },
  { id: 'scm', name: 'Rahul Menon', role: 'Supply Chain', department: 'Finance', managerId: 'coo', dottedManagerId: 'cfo' },
];
const item = (name: RegExp) => screen.getByRole('treeitem', { name });

describe('OrgChart', () => {
  it('builds views: vacancies only in Position, departments group people, team size counts people', () => {
    const rep = buildOrgTree(PEOPLE, 'reporting');
    expect(rep).toHaveLength(1);
    expect(rep[0].size).toBe(5); // vacancy not counted
    const pos = buildOrgTree(PEOPLE, 'position');
    expect(JSON.stringify(pos)).toContain('Vacant · Senior Accountant');
    expect(JSON.stringify(rep)).not.toContain('Vacant');
    const dept = buildOrgTree(PEOPLE, 'department');
    expect(dept.map((d) => d.title)).toEqual(['Leadership', 'Finance', 'Operations']);
    // Rahul (Finance) reports to the COO (Operations), so he tops the Finance department alongside the CFO
    expect(dept[1].children.map((c) => c.title)).toEqual(['Suresh Pillai', 'Rahul Menon']);
  });

  it('T2-F item 86: Go to top jumps from me back to the top of the chart; an empty chart has no button', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<OrgChart people={PEOPLE} layout="tree" meId="acc" defaultSelected="acc" />);
    await user.click(screen.getByRole('button', { name: 'Go to top' }));
    expect(screen.getByText('Showing Anita Rao')).toBeInTheDocument();
    unmount();
    render(<OrgChart people={[]} layout="tree" />);
    expect(screen.queryByRole('button', { name: 'Go to top' })).toBeNull();
  });

  it('moves with arrow keys: down to first child, right to sibling, up to parent; Enter opens', async () => {
    const onOpen = vi.fn();
    const user = userEvent.setup();
    render(<OrgChart people={PEOPLE} layout="tree" onOpenPerson={onOpen} />);
    item(/^Anita Rao/).focus();
    await user.keyboard('{ArrowDown}');
    expect(item(/^Suresh Pillai/)).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(item(/^Arjun Kulkarni/)).toHaveFocus();
    await user.keyboard('{ArrowLeft}{ArrowDown}'); // Lakshmi is collapsed by default: Down expands and moves in
    expect(item(/^Lakshmi Venkatesan/)).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(item(/^Meera Krishnan/)).toHaveFocus();
    await user.keyboard('{ArrowUp}{ArrowUp}');
    expect(item(/^Suresh Pillai/)).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'cfo' }));
  });

  it('search jumps to a person: expands collapsed ancestors and highlights them', async () => {
    const user = userEvent.setup();
    render(<OrgChart people={PEOPLE} layout="tree" defaultExpanded={[]} />);
    expect(screen.queryByRole('treeitem', { name: /^Meera Krishnan/ })).toBeNull();
    await user.type(screen.getByRole('searchbox', { name: 'Find a person' }), 'meera');
    await user.click(within(screen.getByRole('list', { name: 'Matching people' })).getByRole('button', { name: /Meera Krishnan/ }));
    const meera = item(/^Meera Krishnan/);
    expect(meera).toHaveFocus();
    expect(meera).toHaveAttribute('aria-selected', 'true');
    for (const n of [/^Anita Rao/, /^Suresh Pillai/, /^Lakshmi Venkatesan/]) expect(item(n)).toHaveAttribute('aria-expanded', 'true');
  });

  it('list layout drills down and back', async () => {
    const user = userEvent.setup();
    render(<OrgChart people={PEOPLE} layout="list" rootLabel="Suryodaya Foods" />);
    await user.click(screen.getByRole('button', { name: /Anita Rao/ }));
    expect(screen.getByRole('heading', { name: 'Direct reports (2)' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Suresh Pillai/ }));
    expect(screen.getByRole('heading', { name: 'Direct reports (1)' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('heading', { name: 'Direct reports (2)' })).toBeInTheDocument();
  });
});

/* ---------- Kanban ---------- */

const COLS: KanbanColumn[] = [
  { id: 'applied', title: 'Applied', slaDays: 3, cards: [{ id: 'c1', name: 'Priya Sharma', facts: ['6 yrs', 'Pune'], daysInStage: 5 }] },
  { id: 'interview', title: 'Interview', cards: [] },
  { id: 'rejected', title: 'Rejected', requiresReason: true, cards: [] },
];
const col = (title: string) => screen.getByRole('region', { name: title });

describe('KanbanBoard', () => {
  it('moveCard reorders within a column and moves across', () => {
    const cols: KanbanColumn[] = [{ id: 'a', title: 'A', cards: ['1', '2', '3'].map((id) => ({ id, name: id, facts: ['x'], daysInStage: 0 })) }, { id: 'b', title: 'B', cards: [] }];
    expect(moveCard(cols, '1', 'a', 3)[0].cards.map((c) => c.id)).toEqual(['2', '3', '1']);
    expect(moveCard(cols, '2', 'b').map((c) => c.cards.length)).toEqual([2, 1]);
  });

  it('flags cards past the SLA in text, and moves via the "Move to" menu', async () => {
    const onMove = vi.fn();
    const user = userEvent.setup();
    render(<KanbanBoard aria-label="Hiring" defaultColumns={COLS} onMove={onMove} noun="candidate" />);
    expect(screen.getByText(/5 days in stage · over 3 days target/)).toBeInTheDocument();
    expect(within(col('Interview')).getByText('No candidates in this stage')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Move Priya Sharma' }));
    await user.click(screen.getByRole('menuitem', { name: 'Interview' }));
    expect(onMove).toHaveBeenCalledWith('c1', 'applied', 'interview', undefined);
    expect(within(col('Interview')).getByText('Priya Sharma')).toBeInTheDocument();
    expect(screen.getByText('Moved Priya Sharma to Interview')).toBeInTheDocument();
  });

  it('moving to Rejected requires a reason', async () => {
    const onMove = vi.fn();
    const user = userEvent.setup();
    render(<KanbanBoard aria-label="Hiring" defaultColumns={COLS} onMove={onMove} />);
    await user.click(screen.getByRole('button', { name: 'Move Priya Sharma' }));
    await user.click(screen.getByRole('menuitem', { name: 'Rejected' }));
    const dialog = await screen.findByRole('form', { name: 'Move Priya Sharma to Rejected?' });
    await user.click(within(dialog).getByRole('button', { name: 'Move to Rejected' }));
    expect(onMove).not.toHaveBeenCalled();
    expect(within(dialog).getByText(/Enter a reason/)).toBeInTheDocument();
    await user.type(within(dialog).getByRole('textbox', { name: /Reason/ }), 'Salary expectation too high');
    await user.click(within(dialog).getByRole('button', { name: 'Move to Rejected' }));
    expect(onMove).toHaveBeenCalledWith('c1', 'applied', 'rejected', 'Salary expectation too high');
    expect(within(col('Rejected')).getByText('Priya Sharma')).toBeInTheDocument();
  });

  it('collapses a column', async () => {
    const user = userEvent.setup();
    render(<KanbanBoard aria-label="Hiring" defaultColumns={COLS} />);
    await user.click(screen.getByRole('button', { name: 'Collapse Applied' }));
    expect(within(col('Applied')).queryByText('Priya Sharma')).toBeNull();
    expect(screen.getByRole('button', { name: 'Expand Applied' })).toHaveAttribute('aria-expanded', 'false');
  });
});

/* ---------- Stepper ---------- */

function Wizard(props: { onContinue?: (id: string) => boolean | void }) {
  return (
    <Stepper
      title="Add employee"
      finishLabel="Add employee"
      review={{}}
      onContinue={props.onContinue}
      steps={[
        { id: 'personal', title: 'Personal details', content: <label>Full name<input /></label>, summary: 'Meera Krishnan' },
        { id: 'bank', title: 'Bank details', content: <label>IFSC<input /></label>, summary: 'HDFC0001234' },
      ]}
    />
  );
}
const current = () => screen.getByRole('button', { current: 'step' });

describe('Stepper', () => {
  // Coordinator walk, 4 Nov 2026 (HLP-14): a review step titled "Check your answers" said it twice.
  it('a review titled "Check your answers" shows the words once; the default Review keeps its line', () => {
    const { unmount } = render(<Stepper title="Q" finishLabel="Go" review={{ title: 'Check your answers' }} steps={[{ id: 'a', title: 'A', content: 'A' }]} />);
    expect(screen.getAllByText('Check your answers')).toHaveLength(1);
    unmount();
    render(<Stepper title="Q" finishLabel="Go" review={{}} steps={[{ id: 'a', title: 'A', content: 'A' }]} />);
    expect(screen.getAllByText('Review').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Check your answers')).toHaveLength(1);
  });
  // Founder 24 Oct 2026: a visited step with work left says so ("Open · 4 of 6 signed off"), never "Done".
  it('an open step shows its note, not Done, after it was passed', () => {
    render(<Stepper title="Exit" finishLabel="Finish" steps={[{ id: 'a', title: 'Approval', content: 'A' }, { id: 'b', title: 'Clearance', status: 'open', statusNote: '4 of 6 signed off', content: 'B' }, { id: 'c', title: 'Interview', content: 'C' }]} defaultCurrent="c" />);
    expect(screen.getByText(/Open · 4 of 6 signed off/)).toBeInTheDocument();
  });
  // Founder 26 Oct 2026 (PPL-28 bulk issue): back on a step, the later one you only looked at is not Done.
  it('a step is Done only once passed, not because it was visited', async () => {
    const user = userEvent.setup();
    render(<Wizard />);
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(current()).toHaveTextContent('Bank details');
    expect(screen.getByRole('button', { name: /Personal details/ })).toHaveTextContent('Done');
    expect(screen.getByRole('button', { name: /^Review/ })).toHaveTextContent('Not started');
  });
  it('Back keeps typed data', async () => {
    const user = userEvent.setup();
    render(<Wizard />);
    await user.type(screen.getByRole('textbox', { name: 'Full name' }), 'Meera Krishnan');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(current()).toHaveTextContent('Bank details');
    expect(screen.getByRole('heading', { name: 'Bank details' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('textbox', { name: 'Full name' })).toHaveValue('Meera Krishnan');
  });

  it('stays when validation fails; review Edit links jump back', async () => {
    const user = userEvent.setup();
    let ok = false;
    render(<Wizard onContinue={() => ok} />);
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(current()).toHaveTextContent('Personal details');
    ok = true;
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(current()).toHaveTextContent('Review');
    expect(screen.getByRole('region', { name: 'Bank details' })).toHaveTextContent('HDFC0001234');
    await user.click(screen.getByRole('button', { name: 'Edit Personal details' }));
    expect(current()).toHaveTextContent('Personal details');
    // steps already visited stay reachable from the step list
    expect(screen.getByRole('button', { name: /Review/ })).toBeEnabled();
  });
  // No page scroll at 1278 x 635 (W-022c test builder): fill is opt-in, so every other wizard looks the same.
  it('fill marks the stepper and makes the open step a focusable scroll region; without it nothing changes', () => {
    const steps = [{ id: 'a', title: 'A', content: 'A body' }, { id: 'b', title: 'B', content: 'B body' }];
    const { container, unmount } = render(<Stepper fill title="Q" finishLabel="Go" steps={steps} />);
    expect(container.querySelector('.yx-stepper')).toHaveAttribute('data-fill');
    const open = (c: HTMLElement) => c.querySelector('.yx-stepper__panel:not([hidden])');
    expect(open(container)).toHaveAttribute('tabindex', '0');
    expect(open(container)).toHaveAttribute('role', 'region');
    unmount();
    const plain = render(<Stepper title="Q" finishLabel="Go" steps={steps} />);
    expect(plain.container.querySelector('.yx-stepper')).not.toHaveAttribute('data-fill');
    expect(open(plain.container)).not.toHaveAttribute('tabindex');
    plain.unmount();
    // The phone layout scrolls the page as usual, even when fill is asked for.
    const phone = render(<Stepper fill layout="mobile" title="Q" finishLabel="Go" steps={steps} />);
    expect(phone.container.querySelector('.yx-stepper')).not.toHaveAttribute('data-fill');
    expect(open(phone.container)).not.toHaveAttribute('tabindex');
  });
});

/* ---------- Setup checklist ---------- */

const SECTIONS: ChecklistSection[] = [
  {
    id: 'a',
    title: 'Company',
    tasks: [
      { id: '1', title: 'Add company details', status: 'done' },
      { id: '2', title: 'Upload your logo', status: 'todo', optional: true },
      { id: '3', title: 'Add work locations', status: 'in-progress' },
    ],
  },
  { id: 'b', title: 'People', tasks: [{ id: '4', title: 'Invite employees', status: 'blocked', blockedReason: 'Import employees first' }] },
];

describe('SetupChecklist', () => {
  it('counts required tasks only and collapses done tasks', async () => {
    expect(checklistProgress(SECTIONS)).toEqual({ done: 1, total: 3 });
    const onStart = vi.fn();
    const onSkip = vi.fn();
    const user = userEvent.setup();
    render(<SetupChecklist sections={SECTIONS} onStart={onStart} onSkip={onSkip} />);
    expect(screen.getByRole('meter', { name: 'Setup progress' })).toHaveAttribute('aria-valuenow', '1');
    expect(screen.getByRole('meter', { name: 'Setup progress' })).toHaveAttribute('aria-valuemax', '3');
    expect(screen.queryByText('Add company details')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Show done tasks (1)' }));
    expect(screen.getByText('Add company details')).toBeInTheDocument();
    expect(screen.getByText(/Blocked · Import employees first/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Continue Add work locations' }));
    expect(onStart).toHaveBeenCalledWith('3');
    await user.click(screen.getByRole('button', { name: 'Skip Upload your logo for now' }));
    expect(onSkip).toHaveBeenCalledWith('2');
  });
});

/* ---------- Document viewer ---------- */

describe('DocumentViewer', () => {
  it('detects type, summarises e-sign and switches versions', async () => {
    expect(documentKind('scan.JPG')).toBe('image');
    expect(documentKind('offer.pdf')).toBe('pdf');
    expect(documentKind('form.docx')).toBe('other');
    expect(esignSummary('signed', [{ name: 'A', status: 'signed', at: new Date(2026, 8, 28) }]).text).toBe('Signed on 28 Sep 2026');
    expect(esignSummary('waiting', [{ name: 'Meera Krishnan', status: 'waiting' }]).text).toBe('Waiting for Meera Krishnan');
    const user = userEvent.setup();
    const at = new Date(2026, 8, 28, 16, 5);
    render(
      <DocumentViewer
        fileName="letter.png"
        versions={[
          { id: 'v2', label: 'Version 2', url: 'data:image/png;base64,a', uploadedBy: 'Sana Nizami', uploadedAt: at, size: 2048 },
          { id: 'v1', label: 'Version 1', url: 'data:image/png;base64,b', uploadedBy: 'Imran Qureshi', uploadedAt: at, size: 1024 },
        ]}
      />,
    );
    expect(screen.getByRole('img', { name: 'letter.png, Version 2' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Version 1/ }));
    expect(screen.getByRole('img', { name: 'letter.png, Version 1' })).toBeInTheDocument();
    expect(screen.getByText('Imran Qureshi')).toBeInTheDocument();
  });

  it('shows the unsupported state with a download button', () => {
    render(<DocumentViewer fileName="form.docx" versions={[{ id: 'v', label: 'Version 1', url: '#', uploadedBy: 'Sana Nizami', uploadedAt: new Date(2026, 8, 28), size: 1 }]} />);
    expect(screen.getByText("We can't preview .docx files here.")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download' })).toBeInTheDocument();
  });
});

describe('org chart opening zoom (PPL-02)', () => {
  it('fits in whole tens of a per cent, never above 100 % nor below 60 %', () => {
    expect(fitScale(1000, 400, 800, 300)).toBe(1); // small tree: no zoom-in past 100 %
    // The canvas fills the room left both ways: shrinks when a notice pushes the page past the bottom, grows back after.
    expect(canvasHeight(400, 700, 635)).toBe(335);
    expect(canvasHeight(120, 400, 910)).toBe(630);
    expect(canvasHeight(300, 2000, 635)).toBe(120); // never below 120 px
    expect(canvasHeight(300, 100, 2000)).toBe(760); // nor above 760 px
    // A loop (scroll bar on, off, on) settles on the smaller height after 4 changes in a second instead of blinking.
    let times: number[] = [];
    const steps = [300, 280, 300, 280, 300, 280].map((next, i) => {
      const s = settleHeight(times, i * 100, i % 2 ? 300 : 280, next);
      times = s.times;
      return s.ok;
    });
    expect(steps).toEqual([true, true, true, true, false, true]);
    expect(settleHeight(times, 5000, 280, 300).ok).toBe(true); // a second later it may grow again
    expect(fitScale(900, 250, 1200, 330)).toBe(0.7); // first two levels into the visible canvas
    expect(fitScale(400, 100, 3000, 900)).toBe(0.6); // a very wide top level scrolls instead of shrinking past 60 %
  });
});
