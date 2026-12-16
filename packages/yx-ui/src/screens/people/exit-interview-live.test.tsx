import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ExitInterview, ExitInterviewPhone, type LiveExitInterview } from './exits';
import type { FormDef } from './live/types';

// Answer 3328: these boxes are the rich text editor (jsdom cannot type into it); set its content directly.
const setRich = async (el: HTMLElement, html: string) =>
  act(() => {
    (el as unknown as { editor: { commands: { setContent: (h: string, o: { emitUpdate: boolean }) => void } } }).editor.commands.setContent(html, { emitUpdate: true });
  });

// PPL-21 live: the leaver answers the designed exit interview from the API's form; HR reads the answers on the
// designed HR page and keeps notes.

const ue = userEvent.setup({ pointerEventsCheck: 0 });
const FORM: FormDef = {
  sections: [{ id: 'why', fields: [{ key: 'would_return', type: 'choice', label: 'Would you work here again?', required: true, options: [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }] }, { key: 'change', type: 'textarea', label: 'What should we change?' }] }],
  rules: [],
};

describe('Me › Exit interview (PPL-21)', () => {
  it('3308 (3): the company introduction shows above the questions and its thank-you once answered', () => {
    const live = (status: 'sent' | 'submitted'): Extract<LiveExitInterview, { kind: 'mine' }> => ({ kind: 'mine', state: 'ready', onRetry: vi.fn(), data: { form: FORM, intro: 'Tell us honestly, it stays with HR.', thanks: 'Thank you, really.', formVersion: 2, status, lastDay: '2026-10-31' }, onSubmit: vi.fn(async () => ({})) });
    const { unmount } = render(<ExitInterview live={live('sent')} />);
    expect(screen.getByText('Tell us honestly, it stays with HR.')).toBeTruthy();
    unmount();
    render(<ExitInterview live={live('submitted')} />);
    expect(screen.getByText('Thank you, really.')).toBeTruthy();
  });
  const mine = (over: Partial<Extract<LiveExitInterview, { kind: 'mine' }>> = {}) => {
    const live: Extract<LiveExitInterview, { kind: 'mine' }> = { kind: 'mine', state: 'ready', onRetry: vi.fn(), data: { form: FORM, status: 'sent', lastDay: '2026-10-31' }, onSubmit: vi.fn(async () => ({})), ...over };
    render(<ExitInterview live={live} />);
    return live;
  };

  it('Send explains a missing answer, then sends the answers', async () => {
    const live = mine();
    await ue.click(screen.getByRole('button', { name: 'Send answers' }));
    expect(screen.getByText('Answer this question.')).toBeInTheDocument();
    expect(live.onSubmit).not.toHaveBeenCalled();
    await ue.click(screen.getByRole('combobox', { name: 'Would you work here again?' }));
    await ue.click(screen.getByRole('option', { name: 'Yes' }));
    await ue.click(screen.getByRole('button', { name: 'Send answers' }));
    expect(live.onSubmit).toHaveBeenCalledWith({ would_return: 'yes' });
  });

  it("the server's refusal shows on the form", async () => {
    mine({ onSubmit: vi.fn(async () => Promise.reject(Object.assign(new Error('The interview is closed.'), { body: { fieldErrors: {} } }))) });
    await ue.click(screen.getByRole('combobox', { name: 'Would you work here again?' }));
    await ue.click(screen.getByRole('option', { name: 'No' }));
    await ue.click(screen.getByRole('button', { name: 'Send answers' }));
    expect(await screen.findByText('The interview is closed.')).toBeInTheDocument();
  });

  it('answered, or none to answer: says so, no form', () => {
    const { unmount } = render(<ExitInterview live={{ kind: 'mine', state: 'ready', onRetry: vi.fn(), data: { form: FORM, status: 'submitted', lastDay: null }, onSubmit: vi.fn() }} />);
    expect(screen.getByText('Your answers are in. Thank you.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Send answers' })).toBeNull();
    unmount();
    mine({ data: { form: FORM, status: null, lastDay: null } });
    expect(screen.getByText('You have no exit interview to answer.')).toBeInTheDocument();
  });
});

describe('HR › Exit interview (PPL-21)', () => {
  const hr = (over: Partial<Extract<LiveExitInterview, { kind: 'hr' }>> = {}) => {
    const live: Extract<LiveExitInterview, { kind: 'hr' }> = { kind: 'hr', state: 'ready', onRetry: vi.fn(), name: 'Ravi Kumar', data: { form: FORM, status: 'submitted', submittedAt: '2026-10-20T10:00:00Z', answers: { would_return: 'no' }, hrNotes: 'Met him.' }, onNotes: vi.fn(async () => ({})), onBack: vi.fn(), ...over };
    render(<ExitInterview live={live} />);
    return live;
  };

  it('shows the answers in words and saves the notes', async () => {
    const live = hr();
    expect(screen.getByText('Exit interview · Ravi Kumar')).toBeInTheDocument();
    expect(screen.getByText('Answered 20 Oct 2026 · confidential')).toBeInTheDocument();
    expect(screen.getByText('No')).toBeInTheDocument();
    expect(screen.getByText('Not answered')).toBeInTheDocument();
    const notes = screen.getByRole('textbox', { name: /Notes/ });
    expect(notes).toHaveTextContent('Met him.'); // notes saved before as plain text still show
    await setRich(notes, '<p>Met him. <strong>Rehire.</strong></p>');
    await ue.click(screen.getByRole('button', { name: 'Save notes' }));
    expect(live.onNotes).toHaveBeenCalledWith('<p>Met him. <strong>Rehire.</strong></p>');
    await ue.click(screen.getByRole('button', { name: 'Back to the exit' }));
    expect(live.onBack).toHaveBeenCalled();
  });

  it('without the confidential key: no answers', () => {
    hr({ state: 'no-access', data: null });
    expect(screen.queryByRole('button', { name: 'Save notes' })).toBeNull();
    expect(screen.getByText(/confidential exit key/)).toBeInTheDocument();
  });
});

// T2-H (answer 2741): the leaver's interview in the phone layout, the same form and call.
describe('Me › Exit interview phone (PPL-21 phone)', () => {
  it('Send explains a missing answer and sends nothing; answered, it says so', async () => {
    const live: Extract<LiveExitInterview, { kind: 'mine' }> = { kind: 'mine', state: 'ready', onRetry: vi.fn(), data: { form: FORM, status: 'sent', lastDay: '2026-10-31' }, onSubmit: vi.fn(async () => ({})) };
    const { unmount } = render(<ExitInterviewPhone live={live} />);
    await ue.click(screen.getByRole('button', { name: 'Send answers' }));
    expect(screen.getByText('Answer this question.')).toBeInTheDocument();
    expect(live.onSubmit).not.toHaveBeenCalled();
    unmount();
    render(<ExitInterviewPhone live={{ ...live, data: { form: FORM, status: 'submitted', lastDay: null } }} />);
    expect(screen.getByText('Your answers are in. Thank you.')).toBeInTheDocument();
  });
});
