import type { ReactElement } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { LiveCourseBuilderScreen, LiveCoursePlayerScreen, type LiveBuilder, type LivePlayer } from './learn-live';

// Answer 3310 (14): a help article or policy as a course item.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const wrap = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);
const course = { id: 'c1', title: 'Fire drill', type: 'Self-paced' as const, source: 'Kaveri Foods', duration: '15 min', skills: [], cost: 0, certificate: true };
const LIBRARY = { articles: [{ id: 'a1', title: 'KB-12 · How to use the fire exit' }], policies: [{ id: 'p1', title: 'Fire safety policy' }] };
const builder = (o: Partial<LiveBuilder> = {}): LiveBuilder => ({
  state: 'ready',
  onRetry: vi.fn(),
  data: { course: { ...course, status: 'draft', version: 1, description: null, durationMinutes: 15, certificateMonths: 12 }, items: [] },
  onSave: vi.fn(async () => undefined),
  onStatus: vi.fn(async () => undefined),
  onAddItem: vi.fn(async () => undefined),
  onItem: vi.fn(async () => undefined),
  onRemove: vi.fn(async () => undefined),
  onBack: vi.fn(),
  ...o,
});

describe('help article or policy as a course item', () => {
  it('adds a help article (the title fills from it) and a policy', async () => {
    const live = builder({ library: LIBRARY });
    wrap(<LiveCourseBuilderScreen live={live} />);
    await ue.click(screen.getByRole('button', { name: 'Add help article or policy' }));
    let dialog = await screen.findByRole('dialog', { name: 'Add a help article or policy' });
    await ue.click(within(dialog).getByRole('combobox'));
    await ue.click(screen.getByRole('option', { name: 'KB-12 · How to use the fire exit' }));
    expect(within(dialog).getByRole('textbox', { name: /Title/ })).toHaveValue('How to use the fire exit');
    await ue.click(within(dialog).getByRole('button', { name: 'Add item' }));
    expect(live.onAddItem).toHaveBeenCalledWith({ title: 'How to use the fire exit', kind: 'article', minutes: 10, required: true, refId: 'a1' });
    await ue.click(screen.getByRole('button', { name: 'Add help article or policy' }));
    dialog = await screen.findByRole('dialog', { name: 'Add a help article or policy' });
    await ue.click(within(dialog).getByRole('radio', { name: 'Policy' }));
    await ue.click(within(dialog).getByRole('combobox'));
    await ue.click(screen.getByRole('option', { name: 'Fire safety policy' }));
    await ue.click(within(dialog).getByRole('button', { name: 'Add item' }));
    expect(live.onAddItem).toHaveBeenLastCalledWith({ title: 'Fire safety policy', kind: 'policy', minutes: 10, required: true, refId: 'p1' });
  });

  it('negative: nothing chosen says so and sends nothing; without the library there is no button', async () => {
    const live = builder({ library: LIBRARY });
    const { unmount } = wrap(<LiveCourseBuilderScreen live={live} />);
    await ue.click(screen.getByRole('button', { name: 'Add help article or policy' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add a help article or policy' });
    await ue.click(within(dialog).getByRole('button', { name: 'Add item' }));
    expect(live.onAddItem).not.toHaveBeenCalled();
    expect(within(dialog).getByText('Choose the help article.')).toBeInTheDocument();
    expect(within(dialog).getByText('Give the item a title.')).toBeInTheDocument();
    unmount();
    wrap(<LiveCourseBuilderScreen live={builder()} />);
    expect(screen.queryByRole('button', { name: 'Add help article or policy' })).toBeNull();
  });

  it('the player opens an article item like a link', async () => {
    const onOpenItem = vi.fn();
    const live: LivePlayer = {
      state: 'ready',
      onRetry: vi.fn(),
      onOpenItem,
      onDone: vi.fn(async () => undefined),
      onDownload: vi.fn(),
      data: { enrolment: { id: 'e1', status: 'In progress', due: null }, course, items: [{ id: 'i1', title: 'Fire exits', kind: 'Article', minutes: 5, required: true, done: false, url: '/yx/desk/help?article=12' }], certificate: null },
    };
    wrap(<LiveCoursePlayerScreen live={live} />);
    await ue.click(screen.getByRole('button', { name: 'Open' }));
    expect(onOpenItem).toHaveBeenCalledWith(expect.objectContaining({ id: 'i1', kind: 'Article' }));
  });

  it('negative: a removed article says so in the player (Open is off) and the builder warns L&D', async () => {
    const live: LivePlayer = {
      state: 'ready',
      onRetry: vi.fn(),
      onOpenItem: vi.fn(),
      onDone: vi.fn(async () => undefined),
      onDownload: vi.fn(),
      data: { enrolment: { id: 'e1', status: 'In progress', due: null }, course, items: [{ id: 'i1', title: 'Fire exits', kind: 'Article', minutes: 5, required: true, done: false, removed: true, url: null }], certificate: null },
    };
    const { unmount } = wrap(<LiveCoursePlayerScreen live={live} />);
    expect(screen.getByText('This item was removed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open' })).toBeDisabled();
    unmount();
    wrap(<LiveCourseBuilderScreen live={builder({ data: { course: { ...course, status: 'published', version: 2, description: null, durationMinutes: 15, certificateMonths: 12 }, items: [{ id: 'i1', title: 'Fire exits', kind: 'Article', minutes: 5, required: true, url: '/yx/desk/help?article=12', file: null, removed: true }] } })} />);
    expect(screen.getByText('Article no longer published: replace or remove')).toBeInTheDocument();
  });
});
