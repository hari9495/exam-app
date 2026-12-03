import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RequestSheetPhone, RequestSheetScreen } from './inbox';
import { ToastProvider } from '../../components/notify';
import { LiveCustomRequestRecordView, type LiveCustomRequest } from './custom-request-live';
import { LIVE_CUSTOM_FORM, LIVE_CUSTOM_RECORD, LIVE_CUSTOM_RECORD_EFFECTS } from './request-types-live-samples';

// Platform tools group 1 part 2: raising a company request type, live.
const requestOf = (over: Partial<LiveCustomRequest> = {}): LiveCustomRequest => ({
  state: 'ready',
  onRetry: vi.fn(),
  data: LIVE_CUSTOM_FORM,
  onPick: vi.fn().mockResolvedValue([{ id: 'p1', label: 'Divya Raman', detail: null }]),
  onUpload: vi.fn().mockResolvedValue({ id: 'f1', name: 'shoes.jpg' }),
  onSubmit: vi.fn().mockResolvedValue(undefined),
  onReload: vi.fn(),
  onClose: vi.fn(),
  ...over,
});

const fill = async (u: ReturnType<typeof userEvent.setup>, scope: HTMLElement) => {
  await u.click(within(scope).getByRole('combobox', { name: /Item/ }));
  await u.click(await screen.findByRole('option', { name: 'Safety shoes' }));
  await u.type(within(scope).getByRole('textbox', { name: /Quantity/ }), '2');
};

describe('PLT-05 picker with company requests', () => {
  it('lists them under Company requests; picking one opens its form', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const onPick = vi.fn();
    render(<RequestSheetScreen live={{ open: true, onOpenChange: vi.fn(), types: [], onPick, custom: [{ id: 't1', name: 'Uniform request', description: 'Uniforms', href: '/yx/me/requests/new/t1' }] }} />);
    const group = screen.getByRole('group', { name: 'Company requests' });
    await u.click(within(group).getByRole('button', { name: /Uniform request/ }));
    expect(onPick).toHaveBeenCalledWith('/yx/me/requests/new/t1');
  });
});

describe('PLT-05 request sheet: a company request type (live)', () => {
  it('desk: fills the form, uploads a file and sends with the version shown', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = requestOf();
    render(<RequestSheetScreen request={live} />);
    const dialog = screen.getByRole('dialog');
    await fill(u, dialog);
    await u.upload(dialog.querySelector('input[type=file]') as HTMLInputElement, new File(['x'], 'shoes.jpg', { type: 'image/jpeg' }));
    await waitFor(() => expect(live.onUpload).toHaveBeenCalled());
    await u.click(within(dialog).getByRole('button', { name: 'Send request' }));
    await waitFor(() => expect(live.onSubmit).toHaveBeenCalledWith({ answers: expect.objectContaining({ item: 'shoes', quantity: 2 }), personId: null, version: 2 }));
    expect(live.onClose).toHaveBeenCalled();
  });

  it('negative: required answers stop it; for someone else needs the person; server errors show by question; a changed form asks to open again', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = requestOf({ onSubmit: vi.fn().mockRejectedValueOnce(Object.assign(new Error('Some answers need a fix.'), { code: 'ANSWERS', body: { errors: { quantity: 'Enter a number from 1 to 10.' } } })).mockRejectedValueOnce(Object.assign(new Error('changed'), { code: 'FORM_CHANGED' })) });
    render(<RequestSheetScreen request={live} />);
    const dialog = screen.getByRole('dialog');
    await u.click(within(dialog).getByRole('button', { name: 'Send request' }));
    expect(live.onSubmit).not.toHaveBeenCalled();
    expect(within(dialog).getAllByText('Answer this question.').length).toBeGreaterThan(0);
    await fill(u, dialog);
    await u.click(within(dialog).getByRole('radio', { name: 'For someone else' }));
    await u.click(within(dialog).getByRole('button', { name: 'Send request' }));
    expect(await within(dialog).findByText('Choose who this request is for.')).toBeInTheDocument();
    await u.click(within(dialog).getByRole('radio', { name: 'For me' }));
    await u.click(within(dialog).getByRole('button', { name: 'Send request' }));
    expect(await within(dialog).findByText('Enter a number from 1 to 10.')).toBeInTheDocument();
    await u.click(within(dialog).getByRole('button', { name: 'Send request' }));
    expect(await within(dialog).findByText('This form changed')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Send request' })).toBeDisabled();
    await u.click(within(dialog).getByRole('button', { name: 'Open it again' }));
    expect(live.onReload).toHaveBeenCalled();
    expect(live.onClose).not.toHaveBeenCalled();
  });

  it('phone: the same form in a bottom sheet; not open shows why', () => {
    const r = render(<RequestSheetPhone live={requestOf()} />);
    expect(screen.getByRole('dialog')).toHaveTextContent('Uniform request');
    expect(screen.getByRole('button', { name: 'Send request' })).toBeInTheDocument();
    r.unmount();
    render(<RequestSheetPhone live={requestOf({ state: 'not-found', data: null })} />);
    expect(screen.getByText('This request is not open now.')).toBeInTheDocument();
  });
});

describe('A company request record (live)', () => {
  it('shows the answers the reader may see; Sensitive ones are left out with a note; a clean file opens', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const onOpenFile = vi.fn();
    render(<LiveCustomRequestRecordView live={{ state: 'ready', onRetry: vi.fn(), data: LIVE_CUSTOM_RECORD, onOpenFile, onBack: vi.fn() }} />);
    expect(screen.getByText('Safety shoes')).toBeInTheDocument();
    expect(screen.queryByText('Medical reason')).toBeNull();
    expect(screen.getByText(/Some answers are personal/)).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'shoes.jpg' }));
    expect(onOpenFile).toHaveBeenCalledWith('f1');
  });

  it('part 3: what the approval did; a failed effect shows why and, where safe, Retry', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const onRetryEffect = vi.fn().mockResolvedValue({ status: 'done' });
    render(<LiveCustomRequestRecordView live={{ state: 'ready', onRetry: vi.fn(), data: LIVE_CUSTOM_RECORD_EFFECTS, onOpenFile: vi.fn(), onBack: vi.fn(), onRetryEffect }} />);
    expect(screen.getByText('Status: approved, but an effect failed')).toBeInTheDocument();
    expect(screen.getByText(/Desk request FAC-0042 raised/)).toBeInTheDocument();
    expect(screen.getByText(/uniform_allow is not an active earning/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Retry' })).toHaveLength(1);
    await u.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(onRetryEffect).toHaveBeenCalledWith('e2'));
  });

  it('negative: no Retry without the callback or for an effect not safe to repeat; a failed retry says so', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const r = render(<LiveCustomRequestRecordView live={{ state: 'ready', onRetry: vi.fn(), data: LIVE_CUSTOM_RECORD_EFFECTS, onOpenFile: vi.fn(), onBack: vi.fn() }} />);
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
    r.unmount();
    const notSafe = { ...LIVE_CUSTOM_RECORD_EFFECTS, effects: LIVE_CUSTOM_RECORD_EFFECTS.effects!.map((e) => ({ ...e, retry: false })) };
    const r2 = render(<LiveCustomRequestRecordView live={{ state: 'ready', onRetry: vi.fn(), data: notSafe, onOpenFile: vi.fn(), onBack: vi.fn(), onRetryEffect: vi.fn() }} />);
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
    r2.unmount();
    const onRetryEffect = vi.fn().mockRejectedValue(new Error('Only a failed effect can be retried. Reload the request.'));
    render(
      <ToastProvider>
        <LiveCustomRequestRecordView live={{ state: 'ready', onRetry: vi.fn(), data: LIVE_CUSTOM_RECORD_EFFECTS, onOpenFile: vi.fn(), onBack: vi.fn(), onRetryEffect }} />
      </ToastProvider>,
    );
    await u.click(screen.getByRole('button', { name: 'Retry' }));
    expect((await screen.findAllByText('Only a failed effect can be retried. Reload the request.')).length).toBeGreaterThan(0);
  });

  it('negative: not yours shows not found', () => {
    render(<LiveCustomRequestRecordView live={{ state: 'not-found', onRetry: vi.fn(), data: null, onOpenFile: vi.fn(), onBack: vi.fn() }} />);
    expect(screen.getByText('This request does not exist, or it is not yours to see.')).toBeInTheDocument();
  });
});
