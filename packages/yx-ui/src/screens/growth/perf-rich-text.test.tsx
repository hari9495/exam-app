import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { richTextLength, richTextPlain } from '../../components/editor';
import { GoalCheckInSheet } from './perf-goals';
import { GoalFormDrawer } from './perf-goals-live';
import { PipRecordScreen, QuickFeedbackScreen } from './perf-people';
import { GOALS } from './perf-data';
import { PEOPLE, PIP, RECEIVED } from './perf-data-2';

// Answer 3331, performance: goal details and check-in notes are rich text with @mentions and files (the goal's own);
// reviews, PIPs, feedback and 1:1 notes take formatting only. Positive and negative.
const wrap = (ui: React.ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);
const typeRich = (el: HTMLElement, html: string) =>
  act(() => {
    (el as unknown as { editor: { commands: { setContent: (h: string, o: { emitUpdate: boolean }) => void } } }).editor.commands.setContent(html, { emitUpdate: true });
  });
const COLLEAGUES = [{ id: '0b6f5c1e-2d3a-4b5c-8d9e-0f1a2b3c4d5e', name: 'Arjun Mehta', email: 'arjun@demo.test' }];
const TEXT = { people: COLLEAGUES, upload: vi.fn(), fileUrl: (p: string) => p };

describe('goal check-in note (rich)', () => {
  const goal = GOALS.find((x) => x.id === 'p3')!;

  it('saves the formatted note as HTML, with @mention and pictures offered', async () => {
    const onSave = vi.fn(async () => undefined);
    wrap(<GoalCheckInSheet goal={goal} open onOpenChange={() => {}} onSave={onSave} text={TEXT} />);
    expect(screen.getByRole('button', { name: 'Mention someone' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add picture' })).toBeInTheDocument();
    typeRich(screen.getByRole('textbox', { name: /What happened since/ }), '<p><strong>Two</strong> sessions held</p>');
    fireEvent.click(screen.getByRole('button', { name: /Save check-in/ }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.any(Object), expect.any(String), '<p><strong>Two</strong> sessions held</p>', undefined));
  });

  it('refuses a note over 1,000 characters; sends an emptied note as nothing; no @mention without colleagues', async () => {
    const onSave = vi.fn(async () => undefined);
    wrap(<GoalCheckInSheet goal={goal} open onOpenChange={() => {}} onSave={onSave} />);
    expect(screen.queryByRole('button', { name: 'Mention someone' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add picture' })).toBeNull();
    typeRich(screen.getByRole('textbox', { name: /What happened since/ }), `<p><em>${'a'.repeat(1001)}</em></p>`);
    fireEvent.click(screen.getByRole('button', { name: /Save check-in/ }));
    expect(await screen.findByText('Keep the note to 1,000 characters.')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
    typeRich(screen.getByRole('textbox', { name: /What happened since/ }), '<p> </p>');
    fireEvent.click(screen.getByRole('button', { name: /Save check-in/ }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.any(Object), expect.any(String), '', undefined));
  });
});

describe('goal details (rich)', () => {
  const props = { goal: null, periodId: 'p1', ownerTypes: ['company' as const], departments: [], alignOptions: [], onClose: () => {} };

  it('sends the details as HTML, with @mention offered', async () => {
    const onSave = vi.fn(async () => undefined);
    wrap(<GoalFormDrawer {...props} text={TEXT} onSave={onSave} />);
    fireEvent.change(screen.getByRole('textbox', { name: /^Goal/ }), { target: { value: 'Grow revenue' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Target (KPI)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove key result 1' }));
    expect(screen.getByRole('button', { name: 'Mention someone' })).toBeInTheDocument();
    typeRich(screen.getByRole('textbox', { name: /^Details/ }), '<ul><li><p>Chennai first</p></li></ul>');
    fireEvent.click(screen.getByRole('button', { name: 'Save goal' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ title: 'Grow revenue', description: expect.stringContaining('<ul><li><p>Chennai first</p></li></ul>') })));
  });

  it('refuses details over 1,000 characters', async () => {
    const onSave = vi.fn(async () => undefined);
    wrap(<GoalFormDrawer {...props} onSave={onSave} />);
    fireEvent.change(screen.getByRole('textbox', { name: /^Goal/ }), { target: { value: 'Grow revenue' } });
    typeRich(screen.getByRole('textbox', { name: /^Details/ }), `<p>${'b'.repeat(1001)}</p>`);
    fireEvent.click(screen.getByRole('button', { name: 'Save goal' }));
    expect((await screen.findAllByText('Keep the details to 1,000 characters.')).length).toBeGreaterThan(0);
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe('formatting-only texts: feedback, PIP', () => {
  it('shows saved feedback formatted and older plain feedback as text', () => {
    const { container } = wrap(<QuickFeedbackScreen me="Divya Raghunathan" people={PEOPLE} goals={[]} received={[{ ...RECEIVED[0]!, text: '<p><strong>Thanks</strong> for the audit</p>' }, ...RECEIVED.slice(1)]} given={[]} />);
    expect(container.querySelector('.yx-editor strong')?.textContent).toBe('Thanks');
    expect(screen.queryByText('<p>', { exact: false })).toBeNull();
    expect(screen.getByText(RECEIVED[1]!.text!)).toBeInTheDocument();
  });

  it('the plan shows what good looks like and the support as written', () => {
    wrap(<PipRecordScreen persona="mgr" pip={{ ...PIP, expectations: '<p>Close <strong>90%</strong> of tickets</p>', supportText: '<ul><li><p>Weekly coaching</p></li></ul>' }} tab="plan" />);
    expect(screen.getByRole('textbox', { name: 'What good looks like' })).toHaveTextContent('Close 90% of tickets');
    expect(screen.getByRole('textbox', { name: 'Support offered' })).toHaveTextContent('Weekly coaching');
  });

  it('a plan without them keeps the support list (older plans)', () => {
    wrap(<PipRecordScreen persona="mgr" pip={PIP} tab="plan" />);
    expect(screen.queryByRole('textbox', { name: 'What good looks like' })).toBeNull();
    expect(screen.getByText(PIP.support[0]!)).toBeInTheDocument();
  });
});

describe('rich text helpers', () => {
  it('count and show the words, not the tags', () => {
    expect(richTextLength('<p><strong>ab</strong> &amp; c</p>')).toBe(6);
    expect(richTextPlain('<p>One</p><p>Two &lt;3</p>')).toBe('One\nTwo <3');
    expect(richTextPlain('a < b stays')).toBe('a < b stays');
    expect(richTextLength('  ')).toBe(0);
  });
});
