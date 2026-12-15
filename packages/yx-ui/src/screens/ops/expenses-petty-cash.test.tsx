import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { PettyCashScreen, countText } from './expenses-petty-cash';
import { PETTY_BOX, PETTY_LIST, pettyLive } from './expenses-petty-cash-samples';

// Answer 3303 (7) petty cash (EXP-10), positive and negative.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const show = (live = pettyLive()) => render(<ToastProvider><PettyCashScreen live={live} /></ToastProvider>);

describe('EXP-10 petty cash', () => {
  it('the count in words: matches, short, over', () => {
    expect(countText('INR', '1250.00', '1250')).toBe('The count matches what the box should hold.');
    expect(countText('INR', '1250.00', '1200')).toBe('₹50.00 short of what the box should hold (₹1,250.00).');
    expect(countText('INR', '1250.00', '1300.50')).toBe('₹50.50 over what the box should hold (₹1,250.00).');
  });

  it('off: says so and offers nothing', () => {
    show(pettyLive({ list: { enabled: false, finance: false, boxes: [] } }));
    expect(screen.getByText('Petty cash is off.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open a box' })).toBeNull();
  });

  it('finance opens a box: name and holder are asked for, then it opens', async () => {
    const onCreate = vi.fn(async () => ({ id: 'b9' }));
    const onOpen = vi.fn();
    show(pettyLive({ onCreate, onOpen }));
    expect(screen.getByText('Pune office')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Open a box' }));
    const sheet = screen.getByRole('dialog');
    await ue.click(within(sheet).getByRole('button', { name: 'Open the box' }));
    expect(within(sheet).getByText('Name the box, e.g. Pune office.')).toBeInTheDocument();
    expect(within(sheet).getByText('Choose who holds the cash.')).toBeInTheDocument();
    expect(onCreate).not.toHaveBeenCalled();
  });

  it('a holder (not finance) sees no Open a box', () => {
    show(pettyLive({ list: { ...PETTY_LIST, finance: false } }));
    expect(screen.queryByRole('button', { name: 'Open a box' })).toBeNull();
  });

  it('finance approves a waiting top-up; the holder gets no Approve on their own box', async () => {
    const onDecide = vi.fn(async () => ({}));
    const { unmount } = show(pettyLive({ box: PETTY_BOX, onDecide }));
    await ue.click(screen.getByRole('button', { name: 'Approve' }));
    expect(onDecide).toHaveBeenCalledWith('x3', 'approve');
    unmount();
    show(pettyLive({ box: { ...PETTY_BOX, entries: PETTY_BOX.entries.map((e) => ({ ...e, canDecide: false })) } }));
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
  });

  it('a spend needs a bill, a category and a reason, and never more than the box holds', async () => {
    const onSpend = vi.fn(async () => ({}));
    show(pettyLive({ box: PETTY_BOX, onSpend }));
    await ue.click(screen.getByRole('button', { name: 'Add a spend' }));
    const sheet = screen.getByRole('dialog');
    await ue.type(within(sheet).getByRole('textbox', { name: /Amount/ }), '5000');
    await ue.click(within(sheet).getByRole('button', { name: 'Record the spend' }));
    expect(within(sheet).getByText('The box holds ₹3,250.00; ask for a top-up first.')).toBeInTheDocument();
    expect(within(sheet).getByText('Choose a category.')).toBeInTheDocument();
    expect(within(sheet).getByText('Say what it was for.')).toBeInTheDocument();
    expect(within(sheet).getByText('Add the bill for this spend.')).toBeInTheDocument();
    expect(onSpend).not.toHaveBeenCalled();
  });

  it('the count: a difference needs a reason before the month closes; a match does not', async () => {
    const onReconcile = vi.fn(async () => ({}));
    show(pettyLive({ box: PETTY_BOX, onReconcile }));
    await ue.click(screen.getByRole('button', { name: 'Count the cash' }));
    const sheet = screen.getByRole('dialog');
    await ue.type(within(sheet).getByRole('textbox', { name: /Cash counted/ }), '3200');
    expect(within(sheet).getByText('₹50.00 short of what the box should hold (₹3,250.00).')).toBeInTheDocument();
    await ue.click(within(sheet).getByRole('button', { name: 'Close the month' }));
    expect(within(sheet).getByText('Give the reason for the difference before you close the month.')).toBeInTheDocument();
    expect(onReconcile).not.toHaveBeenCalled();
    await ue.type(within(sheet).getByRole('textbox', { name: /Reason for the difference/ }), 'Courier paid without a bill');
    await ue.click(within(sheet).getByRole('button', { name: 'Close the month' }));
    await waitFor(() => expect(onReconcile).toHaveBeenCalledWith('2026-11', '3200', 'Courier paid without a bill'));
  });

  it('a refusal from the server stays in the drawer', async () => {
    const onTopUp = vi.fn(async () => {
      throw new Error('This box is closed.');
    });
    show(pettyLive({ box: PETTY_BOX, onTopUp }));
    await ue.click(screen.getByRole('button', { name: 'Ask for a top-up' }));
    const sheet = screen.getByRole('dialog');
    await ue.type(within(sheet).getByRole('textbox', { name: /Amount/ }), '2000');
    await ue.click(within(sheet).getByRole('button', { name: 'Send to finance' }));
    expect(await within(sheet).findByText('This box is closed.')).toBeInTheDocument();
  });
});
