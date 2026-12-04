import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TemplateGalleryScreen, WorkflowStudioScreen, WorkflowVersionsScreen } from './studio-screens';
import { LiveWorkflowsScreen, type LiveTemplates, type LiveWorkflowStudio, type LiveWorkflowVersions, type LiveWorkflows } from './workflows-live';
import { WF_RECORD, WF_RECORD_TYPES, WF_ROWS, WF_TEMPLATES } from './workflows-live-samples';

// Workflow runner part 1, live: the list, the gallery, the studio and the versions page.
const listOf = (over: Partial<LiveWorkflows> = {}): LiveWorkflows => ({ state: 'ready', onRetry: vi.fn(), rows: WF_ROWS, used: 2, limit: 100, recordTypes: WF_RECORD_TYPES, onOpen: vi.fn(), onCreate: vi.fn().mockResolvedValue({ id: 'w9' }), onTemplates: vi.fn(), ...over });
const studioOf = (over: Partial<LiveWorkflowStudio> = {}): LiveWorkflowStudio => ({ state: 'ready', onRetry: vi.fn(), data: WF_RECORD, onSave: vi.fn().mockResolvedValue({ version: 8, problems: [] }), onPublish: vi.fn().mockResolvedValue(undefined), onRetire: vi.fn().mockResolvedValue(undefined), onStatus: vi.fn().mockResolvedValue(undefined), onDryRun: vi.fn().mockResolvedValue({ checked: 0, records: [] }), onRunLog: vi.fn(), onVersions: vi.fn(), onBack: vi.fn(), ...over });
const galleryOf = (over: Partial<LiveTemplates> = {}): LiveTemplates => ({ state: 'ready', onRetry: vi.fn(), templates: WF_TEMPLATES, recordTypes: WF_RECORD_TYPES, onInstall: vi.fn().mockResolvedValue({ id: 'w9' }), onOpen: vi.fn(), onBack: vi.fn(), ...over });
const versionsOf = (over: Partial<LiveWorkflowVersions> = {}): LiveWorkflowVersions => ({ state: 'ready', onRetry: vi.fn(), data: WF_RECORD, versions: { 2: { definition: WF_RECORD.definition, layout: WF_RECORD.layout }, 1: { definition: WF_RECORD.definition, layout: WF_RECORD.layout } }, onRollback: vi.fn().mockResolvedValue(undefined), onStudio: vi.fn(), ...over });

describe('Workflows list (live)', () => {
  it('lists workflows; a new one needs a name, what it is about and its desk, then opens', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = listOf();
    render(<LiveWorkflowsScreen live={live} />);
    const table = screen.getByRole('table', { name: 'Workflows' });
    expect(within(table).getByText('Off · v2')).toBeInTheDocument();
    expect(within(table).getByText('Service Desk ticket · IT help')).toBeInTheDocument();
    await u.click(within(table).getByText('VIP requesters get priority 2'));
    expect(live.onOpen).toHaveBeenCalledWith('w2');
    await u.click(screen.getByRole('button', { name: 'New workflow' }));
    const dialog = screen.getByRole('dialog');
    await u.click(within(dialog).getByRole('button', { name: 'Add workflow' }));
    expect(within(dialog).getByText('Enter a name of at least 3 characters.')).toBeInTheDocument();
    expect(within(dialog).getByText('Choose what the workflow is about.')).toBeInTheDocument();
    expect(live.onCreate).not.toHaveBeenCalled();
    await u.type(within(dialog).getByRole('textbox', { name: /^Name/ }), 'Night shift tickets');
    await u.click(within(dialog).getByRole('combobox', { name: /About/ }));
    await u.click(screen.getByRole('option', { name: 'Service Desk ticket' }));
    await u.click(within(dialog).getByRole('button', { name: 'Add workflow' }));
    expect(within(dialog).getByText('Choose the desk it is for.')).toBeInTheDocument();
    await u.click(within(dialog).getByRole('combobox', { name: /Desk/ }));
    await u.click(screen.getByRole('option', { name: 'HR help' }));
    await u.click(within(dialog).getByRole('button', { name: 'Add workflow' }));
    await waitFor(() => expect(live.onCreate).toHaveBeenCalledWith({ name: 'Night shift tickets', recordType: 'desk.ticket', scopeId: 'd2' }));
    expect(live.onOpen).toHaveBeenCalledWith('w9');
  });

  it('negative: a refused add says why; at the limit New is off; no access hides it', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = listOf({ onCreate: vi.fn().mockRejectedValue(new Error('A workflow with this name exists. Pick another name.')), recordTypes: [{ key: 'x.thing', label: 'A thing', scopes: null }] });
    const r = render(<LiveWorkflowsScreen live={live} />);
    await u.click(screen.getByRole('button', { name: 'New workflow' }));
    const dialog = screen.getByRole('dialog');
    await u.type(within(dialog).getByRole('textbox', { name: /^Name/ }), 'Urgent tickets');
    await u.click(within(dialog).getByRole('combobox', { name: /About/ }));
    await u.click(screen.getByRole('option', { name: 'A thing' }));
    await u.click(within(dialog).getByRole('button', { name: 'Add workflow' }));
    expect(await within(dialog).findByText('A workflow with this name exists. Pick another name.')).toBeInTheDocument();
    expect(live.onCreate).toHaveBeenCalledWith({ name: 'Urgent tickets', recordType: 'x.thing', scopeId: null });
    r.unmount();
    const full = render(<LiveWorkflowsScreen live={listOf({ used: 100 })} />);
    expect(screen.getByRole('button', { name: 'New workflow' })).toBeDisabled();
    full.unmount();
    render(<LiveWorkflowsScreen live={listOf({ state: 'no-access' })} />);
    expect(screen.queryByRole('table')).toBeNull();
  });
});

describe('Template gallery (live, PLT-56)', () => {
  it('a template installs as a draft for the chosen desk and opens', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = galleryOf();
    render(<TemplateGalleryScreen live={live} />);
    await u.click(screen.getByRole('button', { name: 'Use this: VIP requesters get priority 2' }));
    const dialog = screen.getByRole('dialog');
    await u.click(within(dialog).getByRole('button', { name: 'Add as a draft' }));
    expect(within(dialog).getByText('Choose the desk it is for.')).toBeInTheDocument();
    expect(live.onInstall).not.toHaveBeenCalled();
    await u.click(within(dialog).getByRole('combobox', { name: /Desk/ }));
    await u.click(screen.getByRole('option', { name: 'IT help' }));
    await u.click(within(dialog).getByRole('button', { name: 'Add as a draft' }));
    await waitFor(() => expect(live.onInstall).toHaveBeenCalledWith('vip_priority', { scopeId: 'd1', name: 'VIP requesters get priority 2' }));
    expect(live.onOpen).toHaveBeenCalledWith('w9');
  });

  it('negative: a refused install says why; a load error offers retry', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = galleryOf({ onInstall: vi.fn().mockRejectedValue(new Error('A company keeps up to 100 workflows. Retire one first.')) });
    const r = render(<TemplateGalleryScreen live={live} />);
    await u.click(screen.getByRole('button', { name: 'Use this: VIP requesters get priority 2' }));
    const dialog = screen.getByRole('dialog');
    await u.click(within(dialog).getByRole('combobox', { name: /Desk/ }));
    await u.click(screen.getByRole('option', { name: 'IT help' }));
    await u.click(within(dialog).getByRole('button', { name: 'Add as a draft' }));
    expect(await within(dialog).findByText('A company keeps up to 100 workflows. Retire one first.')).toBeInTheDocument();
    expect(live.onOpen).not.toHaveBeenCalled();
    r.unmount();
    const err = galleryOf({ state: 'error' });
    render(<TemplateGalleryScreen live={err} />);
    await u.click(screen.getByRole('button', { name: /Try again|Retry/ }));
    expect(err.onRetry).toHaveBeenCalled();
  });
});

describe('Workflow studio (live, PLT-55)', () => {
  it('shows the draft on the canvas; a trigger change saves the definition; Publish freezes the next version with a note', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = studioOf();
    render(<WorkflowStudioScreen live={live} />);
    expect(screen.getByText(/unpublished changes: runs use v2 until you publish/)).toBeInTheDocument();
    expect(screen.getAllByText('Tell the leads').length).toBeGreaterThan(0);
    // Part 3: approval steps are on the canvas.
    expect(screen.getByRole('button', { name: 'Add approval step' })).not.toBeDisabled();
    await u.click(screen.getByRole('tab', { name: 'Trigger' }));
    await u.click(screen.getByRole('combobox', { name: /^Trigger/ }));
    await u.click(screen.getByRole('option', { name: 'An open ticket has no change for some hours' }));
    expect(screen.getByLabelText(/After \(hours\)/)).toHaveValue('24');
    await u.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(live.onSave).toHaveBeenCalled());
    const [input, version] = (live.onSave as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(version).toBe(7);
    expect(input.definition.trigger).toEqual({ type: 'idle', hours: 24 });
    expect(input.definition.steps.map((s: { id: string }) => s.id)).toEqual(['urgent', 'tell', 'wait']);
    expect(input.definition.steps[2]).toMatchObject({ kind: 'wait', for: { hours: 4 } });
    await u.click(screen.getByRole('tab', { name: 'Canvas' }));
    await u.click(screen.getByRole('button', { name: 'Publish' })); // the canvas's own Publish (only when the flow has no problems)
    const dialog = screen.getByRole('dialog');
    await u.type(within(dialog).getByRole('textbox', { name: /Change note/ }), 'Idle trigger');
    await u.click(within(dialog).getByRole('button', { name: 'Publish' }));
    await waitFor(() => expect(live.onPublish).toHaveBeenCalledWith(8, 'Idle trigger'));
  });

  it('negative: what stops Publish is listed; a refused publish says why; read-only steps and retired workflows cannot be edited', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = studioOf({ data: { ...WF_RECORD, problems: ['Choose what starts the workflow.', 'Step "tell": Choose who gets the message.'] }, onPublish: vi.fn().mockRejectedValue(new Error('Step "tell": Choose who gets the message.')) });
    const r = render(<WorkflowStudioScreen live={live} />);
    expect(screen.getByText(/2 things stop Publish: Choose what starts the workflow/)).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Publish' }));
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Publish' }));
    expect(await screen.findByText('That did not go through')).toBeInTheDocument();
    expect(live.onSave).not.toHaveBeenCalled(); // nothing changed: the saved draft is what Publish checks
    r.unmount();
    const approval = { ...WF_RECORD, definition: { ...WF_RECORD.definition, steps: [...WF_RECORD.definition.steps, { id: 'ev', kind: 'wait_for' as const, event: 'assigned', within: 4, next: null, timeout: null }] } };
    const ro = render(<WorkflowStudioScreen live={studioOf({ data: approval })} />);
    expect(screen.getByText(/shown read-only: it has steps the canvas does not edit yet/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save draft' })).toBeDisabled();
    ro.unmount();
    render(<WorkflowStudioScreen live={studioOf({ data: { ...WF_RECORD, status: 'retired' } })} />);
    expect(screen.queryByRole('button', { name: 'Save draft' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Publish/ })).toBeNull();
  });
});

describe('Workflow versions (live, PLT-58)', () => {
  it('lists versions, compares them and makes one the draft after a confirm', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = versionsOf();
    render(<WorkflowVersionsScreen live={live} />);
    const table = screen.getByRole('table', { name: 'Versions' });
    expect(within(table).getByText('Earlier')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Compare' })).not.toBeDisabled();
    await u.click(within(table).getAllByRole('button', { name: 'Use as draft' })[1]);
    expect(live.onRollback).not.toHaveBeenCalled();
    await u.click(within(screen.getAllByRole('dialog').at(-1)!).getByRole('button', { name: 'Use v1' }));
    await waitFor(() => expect(live.onRollback).toHaveBeenCalledWith(1, 7));
  });

  it('negative: a refused rollback says why; a retired workflow offers none; not found offers the way back', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = versionsOf({ onRollback: vi.fn().mockRejectedValue(new Error('Someone changed this workflow since you opened it. Open it again.')) });
    const r = render(<WorkflowVersionsScreen live={live} />);
    await u.click(within(screen.getByRole('table', { name: 'Versions' })).getAllByRole('button', { name: 'Use as draft' })[0]);
    await u.click(within(screen.getAllByRole('dialog').at(-1)!).getByRole('button', { name: 'Use v2' }));
    expect(await screen.findByText('Someone changed this workflow since you opened it. Open it again.')).toBeInTheDocument();
    r.unmount();
    const ret = render(<WorkflowVersionsScreen live={versionsOf({ data: { ...WF_RECORD, status: 'retired' } })} />);
    expect(screen.queryByRole('button', { name: 'Use as draft' })).toBeNull();
    ret.unmount();
    const nf = versionsOf({ state: 'not-found', data: null });
    render(<WorkflowVersionsScreen live={nf} />);
    await u.click(screen.getByRole('button', { name: 'Workflows' }));
    expect(nf.onStudio).toHaveBeenCalled();
  });
});

describe('Workflow studio: switch on, pause, switch off and dry run (runner part 2)', () => {
  it('switches a published workflow on; pauses and switches off after a confirm; the dry run lists each record', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = studioOf({ onDryRun: vi.fn().mockResolvedValue({ checked: 2, records: [{ record: 'IT-0042', steps: [{ id: 'urgent', title: 'Priority 1', kind: 'condition', outcome: 'Yes' }, { id: 'tell', title: 'Tell the leads', kind: 'action', outcome: 'Would notify' }] }, { record: null, steps: [] }] }) });
    const r = render(<WorkflowStudioScreen live={live} />);
    await u.click(screen.getByRole('button', { name: 'Switch on' }));
    await waitFor(() => expect(live.onStatus).toHaveBeenCalledWith('active', 7));
    await u.click(screen.getByRole('button', { name: 'Dry run' }));
    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).getByText('IT-0042')).toBeInTheDocument();
    expect(within(drawer).getByText('Would notify')).toBeInTheDocument();
    expect(within(drawer).getByText('A private record')).toBeInTheDocument();
    await u.click(within(drawer).getByRole('button', { name: 'Run log' }));
    expect(live.onRunLog).toHaveBeenCalled();
    r.unmount();
    const onLive = studioOf({ data: { ...WF_RECORD, status: 'active' } });
    render(<WorkflowStudioScreen live={onLive} />);
    expect(screen.queryByRole('button', { name: 'Retire' })).toBeNull();
    await u.click(screen.getByRole('button', { name: 'Pause' }));
    expect(onLive.onStatus).not.toHaveBeenCalled();
    await u.click(within(screen.getAllByRole('dialog').at(-1)!).getByRole('button', { name: 'Pause' }));
    await waitFor(() => expect(onLive.onStatus).toHaveBeenCalledWith('paused', 7));
    await u.click(screen.getByRole('button', { name: 'Switch off' }));
    await u.click(within(screen.getAllByRole('dialog').at(-1)!).getByRole('button', { name: 'Switch off' }));
    await waitFor(() => expect(onLive.onStatus).toHaveBeenCalledWith('off', 7));
  });

  it('negative: never published cannot be switched on; a refused switch and a refused dry run say why', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const r = render(<WorkflowStudioScreen live={studioOf({ data: { ...WF_RECORD, publishedVersion: null, versions: [] } })} />);
    expect(screen.getByRole('button', { name: 'Switch on' })).toBeDisabled();
    r.unmount();
    const live = studioOf({ onStatus: vi.fn().mockRejectedValue(new Error('Approval steps and waits for an event run in a later release: this workflow cannot be switched on yet.')), onDryRun: vi.fn().mockRejectedValue(new Error('Step "tell": Choose who gets the message.')) });
    render(<WorkflowStudioScreen live={live} />);
    await u.click(screen.getByRole('button', { name: 'Switch on' }));
    expect(await screen.findByText(/cannot be switched on yet/)).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Dry run' }));
    expect(await screen.findByText('Step "tell": Choose who gets the message.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('Workflow studio: approval steps (runner part 3)', () => {
  const withApproval = {
    ...WF_RECORD,
    approval: { policyKey: 'workflow.w1', starter: true, words: 'Reporting manager, then HR (the starter route)' },
    definition: {
      ...WF_RECORD.definition,
      steps: [
        WF_RECORD.definition.steps[0],
        { ...WF_RECORD.definition.steps[1], next: 'ok' },
        { id: 'ok', kind: 'approval' as const, title: 'Lead approves', expiresDays: 3, next: 'wait', rejected: null },
        WF_RECORD.definition.steps[2],
      ],
    },
  };
  it('an approval step follows the policy route, with Yes and No; saving keeps it; the policy opens from the studio', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = studioOf({ data: withApproval, onOpenPolicy: vi.fn() });
    render(<WorkflowStudioScreen live={live} />);
    expect(screen.queryByText(/shown read-only/)).toBeNull();
    expect(screen.getAllByText(/Reporting manager, then HR \(the starter route\) · expires after 3 days/).length).toBeGreaterThan(0);
    await u.click(screen.getByRole('tab', { name: 'Trigger' }));
    await u.click(screen.getByRole('combobox', { name: /^Trigger/ }));
    await u.click(screen.getByRole('option', { name: 'A ticket is raised' }));
    await u.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(live.onSave).toHaveBeenCalled());
    const def = (live.onSave as ReturnType<typeof vi.fn>).mock.calls[0][0].definition;
    expect(def.steps.find((s: { id: string }) => s.id === 'ok')).toEqual({ id: 'ok', kind: 'approval', title: 'Lead approves', expiresDays: 3, next: 'wait', rejected: null });
    await u.click(screen.getByRole('tab', { name: 'Error handling' }));
    await u.click(screen.getByRole('button', { name: 'Open approval policy' }));
    expect(live.onOpenPolicy).toHaveBeenCalled();
  });

  it('negative: without a policy link there is no button; a refused switch-on (nobody approves) shows why', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = studioOf({ data: withApproval, onStatus: vi.fn().mockRejectedValue(new Error('No one can approve the step "Reporting manager" for this request.')) });
    render(<WorkflowStudioScreen live={live} />);
    await u.click(screen.getByRole('tab', { name: 'Error handling' }));
    expect(screen.queryByRole('button', { name: 'Open approval policy' })).toBeNull();
    await u.click(screen.getByRole('button', { name: 'Switch on' }));
    expect(await screen.findByText(/No one can approve the step/)).toBeInTheDocument();
  });
});
