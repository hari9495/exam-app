import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import type { FormDef } from '../../lib/forms';
import { ExitInterviewFormDrawer, exitInterviewFormPage, type ExitInterviewForms } from './exit-interview-form-live';

// Answer 3308 (3): Settings 2.7 › Exit interview form: the versions as a list; the drawer publishes the next version.
const FORM: FormDef = { sections: [{ id: 'why', columns: 1, fields: [{ key: 'would_return', type: 'choice', label: 'Would you work here again?', required: true, options: [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }] }] }], rules: [] };
const DATA: ExitInterviewForms = {
  current: { version: 2, form: FORM, intro: 'Tell us honestly.', thanks: 'Thanks a lot.' },
  versions: [
    { version: 2, publishedAt: '2026-12-01T10:00:00Z', by: 'Asha HR', questions: 1 },
    { version: 1, publishedAt: null, by: null, questions: 5 },
  ],
};

describe('Exit interview form (3308 (3))', () => {
  it('2.7 lists each version, the one in use marked, the starter as YukthiX starter', () => {
    const p = exitInterviewFormPage({ id: '2.7', title: 'Exit', sections: [{ title: 'Notice and resignation', settings: [] }] } as never, DATA, true);
    const list = p.sections[0]!.settings[0]!;
    expect(list).toMatchObject({ key: 'exit.interview.form', kind: 'list', addLabel: 'Edit form', readOnlyList: false });
    expect(list.rows).toEqual([['Version 2 (in use)', '1', expect.any(String), 'Asha HR'], ['Version 1', '5', 'YukthiX starter', '—']]);
  });
  it('negative: an empty introduction stops the publish with the reason', async () => {
    const onPublish = vi.fn(async () => undefined);
    render(<ToastProvider><ExitInterviewFormDrawer data={DATA} onClose={() => undefined} onPublish={onPublish} /></ToastProvider>);
    fireEvent.change(screen.getByLabelText(/Introduction/), { target: { value: ' ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publish version 3' }));
    expect(await screen.findByText('Write a short introduction for the leaver.')).toBeTruthy();
    expect(onPublish).not.toHaveBeenCalled();
  });
  it('positive: publishes the form, texts and the version it was based on', async () => {
    const onPublish = vi.fn(async (_x: unknown) => undefined);
    const onClose = vi.fn();
    render(<ToastProvider><ExitInterviewFormDrawer data={DATA} onClose={onClose} onPublish={onPublish} /></ToastProvider>);
    fireEvent.change(screen.getByLabelText(/Thank-you text/), { target: { value: 'Thank you, really.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publish version 3' }));
    await waitFor(() => expect(onPublish).toHaveBeenCalledWith({ form: FORM, intro: 'Tell us honestly.', thanks: 'Thank you, really.', basedOn: 2 }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });
});
