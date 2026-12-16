import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { KbEditorScreen } from './helpdesk';
import { KB_DRAFT, liveKb, openKb } from './helpdesk-kb-live-samples';

// Answer 3310 (7): an AI-drafted summary the author checks before saving.
const ue = userEvent.setup({ pointerEventsCheck: 0 });

describe('AI summary in the article editor', () => {
  it('fills the summary from the AI, marks it to be checked; saving sends the checked text', async () => {
    const onAiSummary = vi.fn(async () => 'Reset your password from the sign-in page.');
    const onSaveDraft = vi.fn().mockResolvedValue({ version: 2 });
    render(<ToastProvider><KbEditorScreen live={openKb(KB_DRAFT, { onAiSummary, onSaveDraft })} /></ToastProvider>);
    await ue.click(screen.getByRole('button', { name: 'Draft summary with AI' }));
    expect(onAiSummary).toHaveBeenCalledWith('a2', expect.objectContaining({ title: 'Reset your laptop password' }));
    const box = screen.getByRole('textbox', { name: /^Summary/ });
    await waitFor(() => expect(box).toHaveValue('Reset your password from the sign-in page.'));
    expect(screen.getByText(/Drafted by AI from the answer below/)).toBeInTheDocument();
    await ue.type(box, ' Then sign in again.');
    expect(screen.queryByText(/Drafted by AI from the answer below/)).toBeNull();
    await ue.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(onSaveDraft).toHaveBeenCalledWith('a2', expect.objectContaining({ summary: 'Reset your password from the sign-in page. Then sign in again.' })));
  });

  it('negative: off for the company, no button; a refusal says why and keeps the summary', async () => {
    const { unmount } = render(<ToastProvider><KbEditorScreen live={openKb(KB_DRAFT)} /></ToastProvider>);
    expect(screen.queryByRole('button', { name: 'Draft summary with AI' })).toBeNull();
    unmount();
    const onAiSummary = vi.fn(async () => { throw new Error('Your company has no AI set up.'); });
    render(<ToastProvider><KbEditorScreen live={openKb(KB_DRAFT, { onAiSummary })} /></ToastProvider>);
    const before = (screen.getByRole('textbox', { name: /^Summary/ }) as HTMLInputElement).value;
    await ue.click(screen.getByRole('button', { name: 'Draft summary with AI' }));
    expect((await screen.findAllByText('Your company has no AI set up.'))[0]).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /^Summary/ })).toHaveValue(before);
  });

  it('the company switch shows in Settings and saves', async () => {
    const onChange = vi.fn(async () => undefined);
    render(<ToastProvider><KbEditorScreen live={liveKb({ start: { tab: 'settings' }, aiSummary: { value: false, onChange } })} /></ToastProvider>);
    await ue.click(screen.getByRole('switch', { name: /offer an AI-drafted summary/i }));
    expect(onChange).toHaveBeenCalledWith(true);
  });
});
