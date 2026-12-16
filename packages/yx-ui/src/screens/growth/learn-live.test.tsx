import type { ReactElement } from 'react';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import type { Course } from './learn-me';
import { LiveAssignmentRulesScreen, LiveComplianceScreen, LiveCourseBuilderScreen, LiveCoursePlayerScreen, LiveMyLearningScreen, TeamLearningScreen, fromConditions, cleanSkills, planProblem, CourseDetailsFields, NEW_COURSE, type LiveBuilder, type LiveRules } from './learn-live';

// Learning core, wired: My learning (LRN-01), the player (LRN-02), the builder (LRN-03), rules (LRN-07), compliance
// (LRN-08) and the manager's team.

const ue = userEvent.setup({ pointerEventsCheck: 0 });
const wrap = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);
const course = (o: Partial<Course> = {}): Course => ({ id: 'c1', title: 'Fire safety and evacuation', type: 'Self-paced', source: 'Kaveri Foods', duration: '45 min', skills: ['Fire safety'], cost: 0, mandatory: true, certificate: true, ...o });

describe('My learning (LRN-01)', () => {
  it('assigned with status words and due dates; the catalogue enrols, or asks when approval is needed', async () => {
    const onEnrol = vi.fn(async () => undefined);
    const onOpen = vi.fn();
    const base = {
      state: 'ready' as const,
      onRetry: vi.fn(),
      onTab: vi.fn(),
      onOpen,
      onEnrol,
      onDownload: vi.fn(),
      data: {
        today: '2026-10-21',
        employee: true,
        enrolments: [{ id: 'e1', course: course(), status: 'Overdue' as const, source: 'Assigned by rule', due: '2026-10-20', progress: 50 }],
        certificates: [],
        catalogue: [course(), course({ id: 'c2', title: 'Lean six sigma', mandatory: false, approval: true, source: 'Provider', provider: 'Kaizen Institute', cost: 24000 })],
      },
    };
    const { unmount } = wrap(<LiveMyLearningScreen live={{ ...base, tab: 'mine' }} />);
    expect(screen.getByText('Overdue')).toBeInTheDocument();
    expect(screen.getByText(/Assigned by rule · due 20 Oct 2026/)).toBeInTheDocument();
    await ue.click(screen.getByRole('link', { name: 'Fire safety and evacuation' }));
    expect(onOpen).toHaveBeenCalledWith('e1');
    unmount();
    wrap(<LiveMyLearningScreen live={{ ...base, tab: 'catalogue' }} />);
    const lean = screen.getByRole('article', { name: 'Lean six sigma' });
    expect(within(lean).getByText(/₹24,000 · needs approval/)).toBeInTheDocument();
    await ue.click(within(lean).getByRole('button', { name: 'Request' }));
    const sheet = await screen.findByRole('dialog', { name: 'Enrol in Lean six sigma' });
    expect(within(sheet).getByText('Goes to your manager, then L&D for approval.')).toBeInTheDocument();
    await ue.click(within(sheet).getByRole('button', { name: 'Send request' }));
    await waitFor(() => expect(onEnrol).toHaveBeenCalledWith(expect.objectContaining({ id: 'c2' }), { acceptBond: false }));
    // Already enrolled: no second Enrol.
    expect(within(screen.getByRole('article', { name: 'Fire safety and evacuation' })).queryByRole('button')).toBeNull();
  });
});

describe('Asking for a course (LRN-06)', () => {
  it('above the bond threshold the bond is accepted before the request goes', async () => {
    const onEnrol = vi.fn(async () => undefined);
    wrap(<LiveMyLearningScreen live={{ state: 'ready', onRetry: vi.fn(), onTab: vi.fn(), onOpen: vi.fn(), onDownload: vi.fn(), onEnrol, tab: 'catalogue', data: { today: '2026-10-21', employee: true, enrolments: [], certificates: [], catalogue: [course({ id: 'c9', title: 'Certified quality auditor', cost: 32000, approval: true })] } }} />);
    await ue.click(screen.getByRole('button', { name: 'Request' }));
    const sheet = await screen.findByRole('dialog', { name: 'Enrol in Certified quality auditor' });
    expect(within(sheet).getByRole('button', { name: 'Send request' })).toBeDisabled();
    await ue.click(within(sheet).getByRole('checkbox', { name: 'I accept the training bond terms' }));
    await ue.click(within(sheet).getByRole('button', { name: 'Send request' }));
    await waitFor(() => expect(onEnrol).toHaveBeenCalledWith(expect.objectContaining({ id: 'c9' }), { acceptBond: true }));
  });
});

describe('External training (LRN-06)', () => {
  it('asks with provider, fees and reason; the bond above the threshold; listed with its status', async () => {
    const onExternal = vi.fn(async () => undefined);
    wrap(<LiveMyLearningScreen live={{ state: 'ready', onRetry: vi.fn(), onTab: vi.fn(), onOpen: vi.fn(), onDownload: vi.fn(), onEnrol: vi.fn(), onExternal, tab: 'mine', data: { today: '2026-10-21', employee: true, enrolments: [], certificates: [], catalogue: [], external: [{ id: 'x1', title: 'Six Sigma Green Belt', provider: 'QAI', cost: 18000, status: 'Requested', requested: '2026-10-20' }] } }} />);
    expect(screen.getByText(/External · QAI · ₹18,000 · asked 20 Oct 2026/)).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Request external training' }));
    const sheet = await screen.findByRole('dialog', { name: 'Request external training' });
    await ue.click(within(sheet).getByRole('button', { name: 'Send request' }));
    expect(within(sheet).getByText('Name the course or certification.')).toBeInTheDocument();
    await ue.type(within(sheet).getByRole('textbox', { name: /Course or certification/ }), 'Certified Quality Auditor preparation');
    await ue.type(within(sheet).getByRole('textbox', { name: /Provider/ }), 'Deccan Quality Institute');
    await ue.type(within(sheet).getByRole('textbox', { name: /Cost/ }), '32000');
    await ue.type(within(sheet).getByRole('textbox', { name: /Why this helps/ }), 'Supplier audits are 40% of my goals.');
    expect(within(sheet).getByRole('button', { name: 'Send request' })).toBeDisabled();
    await ue.click(within(sheet).getByRole('checkbox', { name: 'I accept the training bond terms' }));
    await ue.click(within(sheet).getByRole('button', { name: 'Send request' }));
    await waitFor(() => expect(onExternal).toHaveBeenCalledWith({ title: 'Certified Quality Auditor preparation', provider: 'Deccan Quality Institute', cost: 32000, reason: 'Supplier audits are 40% of my goals.', acceptBond: true }));
  });
});

describe('Course player (LRN-02)', () => {
  const data = (o: { completed?: boolean } = {}) => ({
    enrolment: { id: 'e1', status: (o.completed ? 'Completed' : 'In progress') as 'Completed' | 'In progress', due: '2026-11-20' },
    course: course(),
    items: [
      { id: 'i1', title: 'Fire safety handbook', kind: 'PDF' as const, minutes: 20, required: false, done: true, url: null },
      { id: 'i2', title: 'Evacuation map', kind: 'Link' as const, minutes: 5, required: true, done: Boolean(o.completed), url: 'https://example.test' },
    ],
    certificate: o.completed ? { id: 'cert1', issued: '2026-10-21', expires: '2027-10-21' } : null,
  });

  it('opens the next item not done, marks it done; the completion shows the certificate to download', async () => {
    const onDone = vi.fn(async () => undefined);
    const onDownload = vi.fn();
    const { unmount } = wrap(<LiveCoursePlayerScreen live={{ state: 'ready', onRetry: vi.fn(), data: data(), onOpenItem: vi.fn(), onDone, onDownload }} />);
    expect(screen.getByText('0 of 1 required items · 0%')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Link: Evacuation map' })).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Mark as done' }));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ id: 'i2' })));
    unmount();
    wrap(<LiveCoursePlayerScreen live={{ state: 'ready', onRetry: vi.fn(), data: data({ completed: true }), onOpenItem: vi.fn(), onDone, onDownload }} />);
    expect(screen.getByText('You completed Fire safety and evacuation')).toBeInTheDocument();
    expect(screen.getByText(/valid until 21 Oct 2027/)).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Download certificate' }));
    expect(onDownload).toHaveBeenCalledWith('cert1');
  });
});

describe('Course builder (LRN-03)', () => {
  it('publishing needs a required item; an item is made required in place', async () => {
    const live: LiveBuilder = {
      state: 'ready',
      onRetry: vi.fn(),
      data: { course: { ...course(), status: 'draft', version: 1, description: null, durationMinutes: 45, certificateMonths: 12 }, items: [{ id: 'i1', title: 'Fire safety handbook', kind: 'PDF', minutes: 20, required: false, url: null, file: 'handbook.pdf' }] },
      onSave: vi.fn(async () => undefined),
      onStatus: vi.fn(async () => undefined),
      onAddItem: vi.fn(async () => undefined),
      onItem: vi.fn(async () => undefined),
      onRemove: vi.fn(async () => undefined),
      onBack: vi.fn(),
    };
    wrap(<LiveCourseBuilderScreen live={live} />);
    expect(screen.getByRole('button', { name: 'Publish course' })).toBeDisabled();
    expect(screen.getByText('Mark at least one item as required')).toBeInTheDocument();
    await ue.click(screen.getByRole('checkbox', { name: 'Required' }));
    expect(live.onItem).toHaveBeenCalledWith(expect.objectContaining({ id: 'i1' }), { required: true });
  });
});

describe('Answer 3328: the course description is formatted text', () => {
  const builder = (description: string | null, onSave = vi.fn(async () => undefined)): LiveBuilder => ({
    state: 'ready',
    onRetry: vi.fn(),
    data: { course: { ...course(), status: 'draft', version: 1, description, durationMinutes: 45, certificateMonths: 12 }, items: [] },
    onSave,
    onStatus: vi.fn(async () => undefined),
    onAddItem: vi.fn(async () => undefined),
    onItem: vi.fn(async () => undefined),
    onRemove: vi.fn(async () => undefined),
    onBack: vi.fn(),
  });
  const setRich = (el: HTMLElement, html: string) =>
    act(() => {
      (el as unknown as { editor: { commands: { setContent: (h: string, o: { emitUpdate: boolean }) => void } } }).editor.commands.setContent(html, { emitUpdate: true });
    });

  it('shows the saved formatting, saves the HTML, and has no @mention or picture buttons', async () => {
    const onSave = vi.fn(async () => undefined);
    wrap(<LiveCourseBuilderScreen live={builder('<p><strong>Who:</strong> everyone on the floor</p>', onSave)} />);
    await ue.click(screen.getByRole('tab', { name: 'Settings' }));
    const box = await screen.findByRole('textbox', { name: /What it covers/ });
    expect(box.querySelector('strong')).toHaveTextContent('Who:');
    expect(screen.queryByRole('button', { name: 'Mention someone' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Picture|Image/ })).toBeNull();
    setRich(box, '<ul><li><p>Exits</p></li></ul>');
    await ue.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ description: expect.stringContaining('<ul><li><p>Exits</p></li></ul>') }));
  });

  it('over 2,000 characters of words is refused before saving; tags do not count', async () => {
    const onSave = vi.fn(async () => undefined);
    wrap(<LiveCourseBuilderScreen live={builder(null, onSave)} />);
    await ue.click(screen.getByRole('tab', { name: 'Settings' }));
    const box = await screen.findByRole('textbox', { name: /What it covers/ });
    setRich(box, `<p>${'a'.repeat(2001)}</p>`);
    expect(await screen.findByText('Keep the description to 2,000 characters.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    setRich(box, `<p>${'<strong>ladder</strong> '.repeat(250)}</p>`);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled());
  });
});

describe('Answer 2672: level gained per course skill', () => {
  it('cleanSkills keeps the first of each name with its level; blanks dropped; missing levels are 2', () => {
    expect(cleanSkills({ ...NEW_COURSE, skills: [' Welding', '', 'welding', 'Rigging'], skillLevels: [4, 1, 5] })).toEqual({ skills: ['Welding', 'Rigging'], skillLevels: [4, 2] });
  });

  it('the Skills tab sets the level each skill gives; Save sends the levels', async () => {
    const onSave = vi.fn(async () => undefined);
    const live: LiveBuilder = {
      state: 'ready',
      onRetry: vi.fn(),
      data: { course: { ...course(), skills: ['Fire safety', 'First aid'], skillLevels: [3, 2], status: 'draft', version: 1, description: null, durationMinutes: 45, certificateMonths: 12 }, items: [] },
      onSave,
      onStatus: vi.fn(async () => undefined),
      onAddItem: vi.fn(async () => undefined),
      onItem: vi.fn(async () => undefined),
      onRemove: vi.fn(async () => undefined),
      onBack: vi.fn(),
    };
    wrap(<LiveCourseBuilderScreen live={live} />);
    await ue.click(screen.getByRole('tab', { name: 'Skills' }));
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull();
    await ue.click(screen.getByRole('combobox', { name: 'Level gained for First aid' }));
    await ue.click(await screen.findByRole('option', { name: 'Level 5' }));
    await ue.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ skills: ['Fire safety', 'First aid'], skillLevels: [3, 5] }));
  });
});

describe('Answer 2672: levels stay with their skills when the names are edited', () => {
  it('removing, reordering and retyping skill names keeps each level on its skill; a new skill starts at 2', async () => {
    const onSave = vi.fn(async () => undefined);
    const live: LiveBuilder = {
      state: 'ready',
      onRetry: vi.fn(),
      data: { course: { ...course(), skills: ['Fire safety', 'First aid'], skillLevels: [3, 5], status: 'draft', version: 1, description: null, durationMinutes: 45, certificateMonths: 12 }, items: [] },
      onSave,
      onStatus: vi.fn(async () => undefined),
      onAddItem: vi.fn(async () => undefined),
      onItem: vi.fn(async () => undefined),
      onRemove: vi.fn(async () => undefined),
      onBack: vi.fn(),
    };
    wrap(<LiveCourseBuilderScreen live={live} />);
    await ue.click(screen.getByRole('tab', { name: 'Skills' }));
    const names = screen.getByRole('textbox', { name: /Skills it builds/ });
    // Retyped from scratch in a new order, through partial names, with a new skill in front.
    await ue.clear(names);
    await ue.type(names, 'Rigging, First aid, Fire safety');
    expect(screen.getByRole('combobox', { name: 'Level gained for First aid' })).toHaveTextContent('Level 5');
    expect(screen.getByRole('combobox', { name: 'Level gained for Fire safety' })).toHaveTextContent('Level 3');
    expect(screen.getByRole('combobox', { name: 'Level gained for Rigging' })).toHaveTextContent('Level 2');
    await ue.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({ skills: ['Rigging', 'First aid', 'Fire safety'], skillLevels: [2, 5, 3] }));
  });
});

describe('Assignment rules (LRN-07)', () => {
  it('only "all of these" and "is one of" are kept', () => {
    const rule = (join: 'and' | 'or') => ({ trigger: null, actions: [], conditions: { id: 'g', join, items: [{ id: 'a', field: 'location', operator: 'one_of' as const, value: ['hsr'] }, { id: 'b', field: 'designation', operator: 'contains' as const, value: 'operator' }] } });
    expect(fromConditions(rule('and'))).toEqual({ ok: true, value: { legalEntityIds: [], locationIds: ['hsr'], departmentIds: [], designation: 'operator' } });
    expect(fromConditions(rule('or'))).toMatchObject({ ok: false });
  });

  it('a new rule needs a name; the preview says who matches; saving sends the rule', async () => {
    const onSave = vi.fn(async () => undefined);
    const onPreview = vi.fn(async () => ({ matches: 4, toEnrol: 3 }));
    const live: LiveRules = { state: 'ready', onRetry: vi.fn(), rules: [], courses: [{ value: 'c1', label: 'Fire safety and evacuation' }], entities: [], locations: [{ value: 'hsr', label: 'Hosur plant' }], departments: [], onPreview, onSave };
    wrap(<LiveAssignmentRulesScreen live={live} />);
    await ue.click(screen.getAllByRole('button', { name: 'Add rule' })[0]);
    const drawer = await screen.findByRole('dialog', { name: 'New assignment rule' });
    await ue.click(within(drawer).getByRole('button', { name: 'Save rule' }));
    expect(within(drawer).getByText('Give the rule a name.')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
    await ue.type(within(drawer).getByRole('textbox', { name: /Rule name/ }), 'Fire safety for everyone');
    await ue.click(within(drawer).getByRole('combobox', { name: /Course/ }));
    await ue.click(screen.getByRole('option', { name: 'Fire safety and evacuation' }));
    await waitFor(() => expect(within(drawer).getByText(/4 people match today; 3 don’t have a valid completion and will be enrolled when you save/)).toBeInTheDocument());
    await ue.click(within(drawer).getByRole('button', { name: 'Save rule' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ name: 'Fire safety for everyone', courseId: 'c1', planId: null, dueDays: 30, repeatMonths: 12, active: true, legalEntityIds: [], locationIds: [], departmentIds: [], designation: null }, null));
  });
});

describe('Answer 3300 (11): learning plans and course categories', () => {
  const C = [{ value: 'c1', label: 'Plant walk' }, { value: 'c2', label: 'Machine guarding' }];
  const PLAN = { id: 'p1', name: 'Plant starter', active: true, version: 1, steps: [{ courseId: 'c1', dueDays: 7, course: 'Plant walk' }, { courseId: 'c2', dueDays: 21, course: 'Machine guarding' }], rules: 0 };
  const live = (o: Partial<LiveRules> = {}): LiveRules => ({ state: 'ready', onRetry: vi.fn(), rules: [], courses: C, entities: [], locations: [], departments: [], onPreview: vi.fn(async () => ({ matches: 2, toEnrol: 2 })), onSave: vi.fn(async () => undefined), plans: [PLAN], onSavePlan: vi.fn(async () => undefined), ...o });

  it('a plan is in order: no empty steps, no repeats, no step due before the one above', () => {
    expect(planProblem([])).toMatch(/at least one/);
    expect(planProblem([{ courseId: 'c1', dueDays: null }])).toMatch(/every step/);
    expect(planProblem([{ courseId: 'c1', dueDays: 7 }, { courseId: 'c1', dueDays: 9 }])).toMatch(/once/);
    expect(planProblem([{ courseId: 'c1', dueDays: 21 }, { courseId: 'c2', dueDays: 7 }])).toMatch(/on or after/);
    expect(planProblem([{ courseId: 'c1', dueDays: 7 }, { courseId: 'c2', dueDays: 7 }])).toBeNull();
  });

  it('a new plan: a wrong order is not saved; in order, it is', async () => {
    const l = live();
    wrap(<LiveAssignmentRulesScreen live={l} />);
    await ue.click(screen.getByRole('button', { name: 'Learning plans' }));
    let d = await screen.findByRole('dialog', { name: 'Learning plans' });
    expect(within(d).getByText(/Plant walk \(day 7\) → Machine guarding \(day 21\)/)).toBeInTheDocument();
    await ue.click(within(d).getByRole('button', { name: 'New plan' }));
    d = await screen.findByRole('dialog', { name: 'New learning plan' });
    await ue.type(within(d).getByRole('textbox', { name: /Plan name/ }), 'Week one');
    const step = (i: number) => within(within(d).getAllByRole('listitem')[i]!);
    await ue.click(step(0).getByRole('combobox'));
    await ue.click(screen.getByRole('option', { name: 'Machine guarding' }));
    await ue.click(within(d).getByRole('button', { name: 'Add a course' }));
    await ue.click(step(1).getByRole('combobox'));
    await ue.click(screen.getByRole('option', { name: 'Plant walk' }));
    await ue.clear(step(1).getByRole('textbox'));
    await ue.type(step(1).getByRole('textbox'), '3');
    await ue.click(within(d).getByRole('button', { name: 'Save plan' }));
    expect(within(d).getByText('Each step is due on or after the step before it.')).toBeInTheDocument();
    expect(l.onSavePlan).not.toHaveBeenCalled();
    await ue.click(within(d).getByRole('button', { name: 'Move step 2 up' }));
    await ue.clear(step(1).getByRole('textbox'));
    await ue.type(step(1).getByRole('textbox'), '10');
    await ue.click(within(d).getByRole('button', { name: 'Save plan' }));
    await waitFor(() => expect(l.onSavePlan).toHaveBeenCalledWith({ name: 'Week one', steps: [{ courseId: 'c1', dueDays: 3 }, { courseId: 'c2', dueDays: 10 }], active: true }, null));
  });

  it('a rule assigns a plan instead of a course (no due days or repeat of its own); without plans the choice is not shown', async () => {
    const l = live();
    const { unmount } = wrap(<LiveAssignmentRulesScreen live={l} />);
    await ue.click(screen.getAllByRole('button', { name: 'Add rule' })[0]);
    const d = await screen.findByRole('dialog', { name: 'New assignment rule' });
    await ue.type(within(d).getByRole('textbox', { name: /Rule name/ }), 'Starters');
    await ue.click(within(d).getByRole('radio', { name: 'A learning plan' }));
    expect(within(d).queryByRole('radiogroup', { name: 'Repeat' })).toBeNull();
    await ue.click(within(d).getByRole('button', { name: 'Save rule' }));
    expect(within(d).getByText('Choose the plan.')).toBeInTheDocument();
    await ue.click(within(d).getByRole('combobox', { name: 'Learning plan' }));
    await ue.click(screen.getByRole('option', { name: 'Plant starter' }));
    await ue.click(within(d).getByRole('button', { name: 'Save rule' }));
    await waitFor(() => expect(l.onSave).toHaveBeenCalledWith(expect.objectContaining({ name: 'Starters', courseId: null, planId: 'p1', repeatMonths: 0 }), null));
    unmount();
    wrap(<LiveAssignmentRulesScreen live={live({ plans: [], onSavePlan: undefined })} />);
    expect(screen.queryByRole('button', { name: 'Learning plans' })).toBeNull();
    await ue.click(screen.getAllByRole('button', { name: 'Add rule' })[0]);
    expect(within(await screen.findByRole('dialog', { name: 'New assignment rule' })).queryByRole('radio', { name: 'A learning plan' })).toBeNull();
  });

  it("the course form offers the company's categories; none listed, no field", async () => {
    const onChange = vi.fn();
    const { unmount } = render(<CourseDetailsFields value={NEW_COURSE} onChange={onChange} categories={['Safety', 'Plant skills']} />);
    await ue.click(screen.getByRole('combobox', { name: 'Category' }));
    await ue.click(screen.getByRole('option', { name: 'Plant skills' }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ category: 'Plant skills' }));
    unmount();
    render(<CourseDetailsFields value={NEW_COURSE} onChange={onChange} />);
    expect(screen.queryByRole('combobox', { name: 'Category' })).toBeNull();
  });
});

describe('Compliance and the team (LRN-08)', () => {
  it('Remind overdue only when someone is overdue; every figure drills', () => {
    const live = { state: 'ready' as const, onRetry: vi.fn(), entities: [], entity: 'all', onEntity: vi.fn(), onExport: vi.fn(), onRemind: vi.fn(async () => undefined), data: { today: '2026-10-21', courses: ['Fire safety'], rows: [{ dept: 'Quality', done: [5], assigned: [6], size: 6 }], overdue: [], expiring: 2, rules: 1 } };
    wrap(<LiveComplianceScreen live={live} />);
    expect(screen.getByRole('button', { name: 'Remind overdue' })).toBeDisabled();
    expect(screen.getByText('No one is overdue')).toBeInTheDocument();
  });

  it('the team in words per course', () => {
    render(<TeamLearningScreen data={{ courses: ['Fire safety'], people: [{ employeeId: 'p1', name: 'Arjun', role: 'Line Operator', cells: ['Overdue'] }], overdue: [{ id: 'o1', name: 'Arjun', course: 'Fire safety', due: '2026-10-11' }] }} />);
    expect(screen.getByRole('row', { name: /Arjun/ })).toHaveTextContent('Overdue');
    expect(screen.getByText('Arjun: Fire safety (due 11 Oct 2026)')).toBeInTheDocument();
  });
});
