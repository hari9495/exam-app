import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { PublicWebFormScreen, WebFormsScreen, embedSnippet, type WebFormEntryDetail, type WebFormRow, type WebFormTarget } from './web-forms-screens';

// Answer 3332 (2): Settings › Web forms (set-up and review) and the public form page.
const targets: WebFormTarget[] = [
  { kind: 'object', id: 'o1', label: 'Vendor enquiries', fields: [{ key: 'company', label: 'Company name', required: true }] },
  { kind: 'request_type', id: 't1', label: 'Alumni letter', fields: [{ key: 'purpose', label: 'Purpose', required: true }] },
];
const form: WebFormRow = { id: 'f1', name: 'Become a vendor', targetKind: 'object', targetId: 'o1', target: 'Vendor enquiries', fieldKeys: ['company'], consentText: 'I agree to be contacted.', privacyText: 'We keep this for 12 months.', endsOn: null, responseLimit: 50, responses: 3, path: '/yx/forms/o/t', active: true, version: 1 };
const entry = (over: Partial<WebFormEntryDetail> = {}): WebFormEntryDetail => ({ id: 'e1', form: 'Alumni letter form', targetKind: 'request_type', target: 'Alumni letter', status: 'to_review', receivedAt: '2026-12-15T09:30:00Z', consentAt: '2026-12-15T09:30:00Z', answers: [{ key: 'purpose', label: 'Purpose', value: 'Visa' }], files: [{ id: 'x1', name: 'proof.pdf', scan: 'pending' }], rejectReason: null, ...over });
const base = { on: true, targets, origin: 'https://app.example', entries: [] };

describe('Web forms (PLT-67)', () => {
  it('lists forms with responses against the limit; says when the company switch is off', () => {
    render(<WebFormsScreen {...base} on={false} forms={[form]} onSave={vi.fn()} />);
    expect(screen.getByText(/switched off for your company/)).toBeTruthy();
    expect(screen.getByText('3 of 50')).toBeTruthy();
  });

  it('adding needs a name, a target, consent and privacy text and an end (negative); nothing is saved', async () => {
    const onSave = vi.fn(async () => undefined);
    render(<WebFormsScreen {...base} forms={[]} onSave={onSave} />);
    await userEvent.click(screen.getByRole('button', { name: 'Add a form' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    for (const t of ['Name the form (2 to 80 characters).', 'Choose what an entry becomes.', 'Choose at least one field.', 'Set an end date or a response limit.']) expect(screen.getByText(t)).toBeTruthy();
    expect(screen.getByText(/Write what the person agrees to/)).toBeTruthy();
    expect(screen.getByText(/Write how you use and keep their data/)).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('a saved form shows its link and the embed code to copy', async () => {
    render(<WebFormsScreen {...base} forms={[form]} onSave={vi.fn()} />);
    await userEvent.click(screen.getByText('Become a vendor'));
    expect(screen.getByText('https://app.example/yx/forms/o/t')).toBeTruthy();
    expect(embedSnippet('https://app.example/yx/forms/o/t', 'A "quoted" form')).toBe('<iframe src="https://app.example/yx/forms/o/t" title="A &quot;quoted&quot; form" width="100%" height="720" style="border:0" loading="lazy"></iframe>');
  });

  it('review: a request entry needs the person first (negative); a file still being checked cannot be opened', async () => {
    const onAccept = vi.fn(async () => undefined);
    render(<WebFormsScreen {...base} forms={[]} entries={[{ id: 'e1', form: 'Alumni letter form', targetKind: 'request_type', status: 'to_review', receivedAt: '2026-12-15T09:30:00Z', summary: 'Purpose: Visa', files: 1 }]} onOpenEntry={async () => entry()} onAccept={onAccept} onReject={vi.fn()} onPickPerson={async () => []} />);
    await userEvent.click(screen.getByRole('tab', { name: 'To review' }));
    await userEvent.click(screen.getByText('Purpose: Visa'));
    await waitFor(() => expect(screen.getByText('Being checked for viruses')).toBeTruthy());
    expect(screen.queryByRole('button', { name: 'Open' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Accept' }));
    expect(screen.getAllByText('Choose the person this request is for.').length).toBeGreaterThan(0);
    expect(onAccept).not.toHaveBeenCalled();
  });

  it('review: an object entry is accepted with no person; a clean file opens', async () => {
    const onAccept = vi.fn(async () => undefined);
    const onOpenFile = vi.fn();
    render(<WebFormsScreen {...base} forms={[]} entries={[{ id: 'e1', form: 'Vendors', targetKind: 'object', status: 'to_review', receivedAt: '2026-12-15T09:30:00Z', summary: 'Company: Kaveri', files: 1 }]} onOpenEntry={async () => entry({ targetKind: 'object', files: [{ id: 'x1', name: 'brochure.pdf', scan: 'clean' }] })} onAccept={onAccept} onOpenFile={onOpenFile} />);
    await userEvent.click(screen.getByRole('tab', { name: 'To review' }));
    await userEvent.click(screen.getByText('Company: Kaveri'));
    await userEvent.click(await screen.findByRole('button', { name: 'Open' }));
    expect(onOpenFile).toHaveBeenCalledWith('e1', 'x1');
    await userEvent.click(screen.getByRole('button', { name: 'Accept' }));
    await waitFor(() => expect(onAccept).toHaveBeenCalledWith('e1', null));
  });
});

describe('the public form page', () => {
  const pub = { name: 'Become a vendor', fields: [{ key: 'company', type: 'text' as const, label: 'Company name', required: true }], consentText: 'I agree to be contacted.', privacyText: 'We keep this for 12 months.', maxFileMb: 2 };
  it('shows only the form\'s own words; sending needs the consent tick (negative)', async () => {
    const onSend = vi.fn(async () => undefined);
    render(<PublicWebFormScreen state="ready" form={pub} onSend={onSend} />);
    expect(screen.getByText('We keep this for 12 months.')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(screen.getByText('Tick the box to agree before sending.')).toBeTruthy();
    expect(onSend).not.toHaveBeenCalled();
  });
  it('sends the answers and the consent, then says only "Received."', async () => {
    const onSend = vi.fn(async () => undefined);
    render(<PublicWebFormScreen state="ready" form={pub} onSend={onSend} />);
    await userEvent.type(screen.getByRole('textbox', { name: /Company name/ }), 'Kaveri');
    await userEvent.click(screen.getByRole('checkbox', { name: 'I agree to be contacted.' }));
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(onSend).toHaveBeenCalledWith({ answers: { company: 'Kaveri' }, consent: true, files: {}, website: '' }));
    expect(screen.getByText('Received.')).toBeTruthy();
  });
  it('field errors from the server show on the form (negative); closed and unknown links say so plainly', async () => {
    const { unmount } = render(<PublicWebFormScreen state="ready" form={pub} onSend={async () => ({ errors: { company: 'Answer this question.' } })} />);
    await userEvent.click(screen.getByRole('checkbox', { name: 'I agree to be contacted.' }));
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(screen.getByText('Answer this question.')).toBeTruthy());
    unmount();
    const { unmount: u2 } = render(<PublicWebFormScreen state="closed" form={null} onSend={vi.fn()} />);
    expect(screen.getByText('This form is no longer taking responses.')).toBeTruthy();
    u2();
    render(<PublicWebFormScreen state="not-found" form={null} onSend={vi.fn()} />);
    expect(screen.getByText('No such form.')).toBeTruthy();
  });
  it('the honeypot: off screen (not display:none, so bots fill it), out of the accessibility tree and out of the Tab order', async () => {
    const { container } = render(<PublicWebFormScreen state="ready" form={pub} onSend={vi.fn()} />);
    const trap = container.querySelector('input[name="website"]') as HTMLInputElement;
    expect(trap).toBeTruthy();
    expect(trap.tabIndex).toBe(-1);
    expect(trap.getAttribute('autocomplete')).toBe('off');
    expect(trap.closest('[aria-hidden="true"]')?.className).toContain('yxp-webform__trap');
    // Screen readers: no textbox or label named "Website" in the tree.
    expect(screen.queryByRole('textbox', { name: /website/i })).toBeNull();
    expect(screen.getAllByRole('textbox').includes(trap)).toBe(false);
    // Keyboard: Tab through the whole form and never land on it.
    const seen: Element[] = [];
    for (let i = 0; i < 12; i++) {
      await userEvent.tab();
      seen.push(document.activeElement!);
    }
    expect(seen).not.toContain(trap);
    expect(seen).toContain(screen.getByRole('button', { name: 'Send' }));
    // The WCAG 2.1 AA scan (as the a11y guard runs it) finds nothing, including focusable content under aria-hidden.
    const result = await axe.run(container, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }, rules: { 'color-contrast': { enabled: false } } });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  });
});
