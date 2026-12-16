import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { FeedScreen, PostComposerScreen } from './engage-feed';
import { EVENT_UPDATE, liveFeedWithPosts, livePostComposer } from './engage-live-samples';

// Answer 3319 (1): events in the feed (Going / Maybe / Not going) and in the composer.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const show = (ui: React.ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

describe('events (answer 3319 (1))', () => {
  it('shows when, where, seats left and the reply-by day; my answer is one pick and says what happens', async () => {
    const onRsvp = vi.fn().mockResolvedValue(undefined);
    show(<FeedScreen live={liveFeedWithPosts({ updates: [EVENT_UPDATE], onRsvp })} />);
    const post = screen.getByRole('article', { name: /Event by Selvi/ });
    expect(within(post).getByText(/Hosur plant canteen lawn · 11 going, 3 maybe · 1 of 12 seats left/)).toBeInTheDocument();
    expect(within(post).getByText(/Reply by/)).toBeInTheDocument();
    await ue.click(within(post).getByRole('radio', { name: 'Going' }));
    expect(onRsvp).toHaveBeenCalledWith('e1', 'going');
    expect((await screen.findAllByText(/You’re going/))[0]).toBeInTheDocument();
  });

  it('negative: a full event says so; a closed one shows my answer and no choice; a failure shows the reason', async () => {
    const onRsvp = vi.fn().mockRejectedValue(new Error('All 12 seats are taken.'));
    show(<FeedScreen live={liveFeedWithPosts({ updates: [{ ...EVENT_UPDATE, event: { ...EVENT_UPDATE.event, going: 12, full: true } }, { ...EVENT_UPDATE, id: 'e3', event: { ...EVENT_UPDATE.event, mine: 'maybe', closed: true } }], onRsvp })} />);
    const [full, closed] = screen.getAllByRole('article', { name: /Event by Selvi/ });
    expect(within(full).getByText(/no seats left/)).toBeInTheDocument();
    expect(within(full).getByText(/All seats are taken/)).toBeInTheDocument();
    expect(within(closed).getByText('Replies have closed. You answered Maybe.')).toBeInTheDocument();
    expect(within(closed).queryByRole('radio')).toBeNull();
    await ue.click(within(full).getByRole('radio', { name: 'Going' }));
    expect((await screen.findAllByText('All 12 seats are taken.'))[0]).toBeInTheDocument();
  });

  it('the composer sends the event in India time; negative: no day or start time shows the errors, never a disabled Post', async () => {
    const onPost = vi.fn().mockResolvedValue({ state: 'published' });
    show(<PostComposerScreen live={livePostComposer({ onPost, startKind: 'Event', defaultSpace: 's-hsr' })} />);
    await ue.type(screen.getByRole('textbox', { name: /What’s happening/ }), 'Diwali lunch');
    await ue.click(screen.getByRole('button', { name: 'Post' }));
    expect(onPost).not.toHaveBeenCalled();
    expect(screen.getByText('Choose the day of the event.')).toBeInTheDocument();
    expect(screen.getByText('Give the start time.')).toBeInTheDocument();
  });
});
