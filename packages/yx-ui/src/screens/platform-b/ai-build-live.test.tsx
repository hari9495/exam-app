import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AiBuildPanelScreen } from './studio-screens';
import type { LiveAiBuild } from './ai-build-live';
import { LiveWorkflowsScreen } from './workflows-live';
import { WF_RECORD, WF_RECORD_TYPES } from './workflows-live-samples';

// Workflow runner part 5, live: PLT-62 the assistant drafts a workflow; a person reviews and publishes it.
const liveOf = (over: Partial<LiveAiBuild> = {}): LiveAiBuild => ({ state: 'ready', onRetry: vi.fn(), recordTypes: WF_RECORD_TYPES, onDraft: vi.fn().mockResolvedValue({ draft: WF_RECORD, explanation: 'It tells the leads.' }), onOpen: vi.fn(), onBack: vi.fn(), ...over });
const pick = async (u: ReturnType<typeof userEvent.setup>) => {
  await u.click(screen.getByRole('combobox', { name: /About/ }));
  await u.click(screen.getByRole('option', { name: 'Service Desk ticket' }));
  await u.click(screen.getByRole('combobox', { name: /Desk/ }));
  await u.click(screen.getByRole('option', { name: 'IT help' }));
};
const ask = async (u: ReturnType<typeof userEvent.setup>, text: string) => {
  const box = screen.getByRole('textbox');
  await u.clear(box);
  await u.type(box, `${text}{Enter}`);
};

describe('AI build (live, PLT-62)', () => {
  it('drafts from the words for the chosen desk, shows the draft read-only and opens it in the studio', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = liveOf();
    render(<AiBuildPanelScreen live={live} />);
    expect(screen.getByText('Describe the automation you need.')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Describe the workflow you need')).toBeInTheDocument();
    await pick(u);
    await ask(u, 'Tell the leads about urgent tickets.');
    await waitFor(() => expect(live.onDraft).toHaveBeenCalledWith({ recordType: 'desk.ticket', scopeId: 'd1', description: 'Tell the leads about urgent tickets.' }));
    expect(await screen.findByText(new RegExp(`I drafted "${WF_RECORD.name}"\\. It tells the leads\\. It is saved as a draft and nothing runs`))).toBeInTheDocument();
    expect(screen.getByText(/The assistant can't publish or switch it on/)).toBeInTheDocument();
    expect(screen.getByText('Draft by the assistant · not published')).toBeInTheDocument();
    // A preview only: the steps listed, no Publish or Test run beside it (a person publishes in the studio).
    expect(screen.getByRole('list', { name: /steps in order/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^(Publish|Test run)/ })).toBeNull();
    await u.click(screen.getByRole('button', { name: 'Review in the studio' }));
    expect(live.onOpen).toHaveBeenCalledWith(WF_RECORD.id);
  });

  it('negative: nothing chosen asks first; a refused draft says why in the assistant’s words; no access', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = liveOf({ onDraft: vi.fn().mockRejectedValue(new Error("The assistant's draft was refused: A workflow has up to 25 steps. Describe it again, or build it on the canvas.")) });
    const r = render(<AiBuildPanelScreen live={live} />);
    await ask(u, 'Tell the leads about urgent tickets.');
    expect(await screen.findByText(/Choose what the workflow is about first/)).toBeInTheDocument();
    expect(live.onDraft).not.toHaveBeenCalled();
    await pick(u);
    await ask(u, 'A very long workflow with thirty steps.');
    expect(await screen.findByText(/draft was refused: A workflow has up to 25 steps/)).toBeInTheDocument();
    expect(screen.queryByText('Draft by the assistant · not published')).toBeNull();
    r.unmount();
    render(<AiBuildPanelScreen live={liveOf({ state: 'no-access' })} />);
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('the list offers Draft with AI, off at the workflow limit', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const onDraftWithAi = vi.fn();
    const base = { state: 'ready' as const, onRetry: vi.fn(), rows: [], recordTypes: WF_RECORD_TYPES, onOpen: vi.fn(), onCreate: vi.fn(), onTemplates: vi.fn(), onDraftWithAi };
    const r = render(<LiveWorkflowsScreen live={{ ...base, used: 2, limit: 100 }} />);
    await u.click(screen.getByRole('button', { name: 'Draft with AI' }));
    expect(onDraftWithAi).toHaveBeenCalled();
    r.unmount();
    render(<LiveWorkflowsScreen live={{ ...base, used: 100, limit: 100 }} />);
    expect(screen.getByRole('button', { name: 'Draft with AI' })).toBeDisabled();
  });
});
