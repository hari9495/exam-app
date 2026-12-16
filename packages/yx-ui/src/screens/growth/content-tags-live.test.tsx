import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { TagsEditor, TagsScreen } from './content-tags-live';

// Answer 3310 (8): shared tags.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const show = (ui: React.ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

describe('shared tags', () => {
  it('a writer adds a new tag and one in use, removes one, and saves', async () => {
    const onSave = vi.fn(async () => undefined);
    show(<TagsEditor tags={{ value: ['Travel'], suggestions: ['Fire safety', 'Travel'], onSave }} />);
    await ue.type(screen.getByRole('textbox', { name: /^Tags/ }), 'Induction{Enter}');
    await ue.click(screen.getByRole('button', { name: 'Fire safety' }));
    await ue.click(screen.getByRole('button', { name: 'Remove Travel' }));
    await ue.click(screen.getByRole('button', { name: 'Save tags' }));
    expect(onSave).toHaveBeenCalledWith(['Induction', 'Fire safety']);
    expect((await screen.findAllByText('Tags saved.'))[0]).toBeInTheDocument();
  });

  it('negative: a duplicate in another case, an empty tag, too many; readers see tags without editing', async () => {
    const { unmount } = show(<TagsEditor tags={{ value: ['Travel'], suggestions: [], onSave: vi.fn() }} />);
    await ue.type(screen.getByRole('textbox', { name: /^Tags/ }), 'travel');
    await ue.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByText('That tag is already on it.')).toBeInTheDocument();
    await ue.clear(screen.getByRole('textbox', { name: /^Tags/ }));
    await ue.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByText('Type a tag first.')).toBeInTheDocument();
    unmount();
    const { unmount: u2 } = show(<TagsEditor tags={{ value: Array.from({ length: 10 }, (_, i) => `t${i}`), suggestions: [], onSave: vi.fn() }} />);
    await ue.type(screen.getByRole('textbox', { name: /^Tags/ }), 'one more');
    await ue.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByText('Up to 10 tags on one item.')).toBeInTheDocument();
    u2();
    show(<TagsEditor tags={{ value: ['Travel'], suggestions: [] }} />);
    expect(screen.getByText('Travel')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save tags' })).toBeNull();
  });

  it('the Tags page lists what is under a tag and opens an item; no tags says who adds them', async () => {
    const onOpen = vi.fn();
    const item = { kind: 'course' as const, id: 'c1', title: 'Fire safety basics', href: '/x' };
    const { unmount } = show(<TagsScreen live={{ state: 'ready', tags: [{ id: 't1', name: 'Fire safety', items: 1 }], tagId: 't1', onTag: vi.fn(), items: [item], onOpen }} />);
    await ue.click(screen.getByText('Fire safety basics'));
    expect(onOpen).toHaveBeenCalledWith(item);
    unmount();
    show(<TagsScreen live={{ state: 'ready', tags: [], tagId: null, onTag: vi.fn(), items: null, onOpen }} />);
    expect(screen.getByText('No tags yet')).toBeInTheDocument();
  });
});
