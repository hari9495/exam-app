import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { KbEditorScreen } from './helpdesk';
import { KB_SPACES, liveKb } from './helpdesk-kb-live-samples';

// Answer 3310 (2): a space asked to go public waits for a second space manager.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const asked = (byMe: boolean) => [{ ...KB_SPACES[0], publicRequested: true, publicRequestedByMe: byMe }, KB_SPACES[1]];

describe('public help spaces: second approver', () => {
  it('another manager approves or declines, with a toast', async () => {
    const onPublicDecision = vi.fn(async () => undefined);
    render(<ToastProvider><KbEditorScreen live={liveKb({ spaces: asked(false), onPublicDecision })} /></ToastProvider>);
    expect(screen.getByText('Asked to go public')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Approve' }));
    expect(onPublicDecision).toHaveBeenCalledWith('sp1', true);
    expect((await screen.findAllByText('IT help is now on the public help centre.'))[0]).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Decline' }));
    expect(onPublicDecision).toHaveBeenLastCalledWith('sp1', false);
  });

  it('negative: the one who asked cannot approve, only withdraw; a refused decision says why', async () => {
    const onPublicDecision = vi.fn(async () => { throw new Error('A second person approves: someone else must decide.'); });
    render(<ToastProvider><KbEditorScreen live={liveKb({ spaces: asked(true), onPublicDecision })} /></ToastProvider>);
    expect(screen.getByText('Waiting for a second approver')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    await ue.click(screen.getByRole('button', { name: 'Withdraw' }));
    expect((await screen.findAllByText('A second person approves: someone else must decide.'))[0]).toBeInTheDocument();
  });

  it('the company switch shows in Settings and saves', async () => {
    const onChange = vi.fn(async () => undefined);
    render(<ToastProvider><KbEditorScreen live={liveKb({ start: { tab: 'settings' }, publicApproval: { value: false, onChange } })} /></ToastProvider>);
    await ue.click(screen.getByRole('switch', { name: /second approver before a space goes public/i }));
    expect(onChange).toHaveBeenCalledWith(true);
  });
});
