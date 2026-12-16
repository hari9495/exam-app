import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { FeedScreen } from './engage-feed';
import { GROUP_REQUESTS, GROUP_SPACES, liveFeedWithPosts } from './engage-live-samples';

// Answer 3319 (5): interest groups in the spaces directory.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const show = (ui: React.ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

describe('interest groups (answer 3319 (5))', () => {
  it('join and leave a group; my declined request shows the reason; ask for a group', async () => {
    const onJoin = vi.fn().mockResolvedValue(undefined);
    const onRequestGroup = vi.fn().mockResolvedValue(undefined);
    show(<FeedScreen live={liveFeedWithPosts({ directory: GROUP_SPACES, groups: { on: true, canDecide: false, requests: [GROUP_REQUESTS[1]] }, onJoin, onRequestGroup, blockedWords: ['idiot'], start: { tab: 'spaces' } })} />);
    await ue.click(within(screen.getByRole('row', { name: /Book club/ })).getByRole('button', { name: 'Join' }));
    expect(onJoin).toHaveBeenCalledWith('s-books', true);
    await ue.click(within(screen.getByRole('row', { name: /Weekend cricket/ })).getByRole('button', { name: 'Leave' }));
    expect(onJoin).toHaveBeenCalledWith('s-cricket', false);
    expect(screen.getByText(/declined: Betting is against the code of conduct/)).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Ask for a group' }));
    await ue.click(screen.getByRole('button', { name: 'Send to HR' }));
    expect(onRequestGroup).not.toHaveBeenCalled();
    expect(screen.getByText('Give the group a name (3 characters or more).')).toBeInTheDocument();
    await ue.type(screen.getByRole('textbox', { name: /Group name/ }), 'Chess club');
    await ue.click(screen.getByRole('button', { name: 'Send to HR' }));
    expect(onRequestGroup).toHaveBeenCalledWith({ name: 'Chess club' });
  });

  it('negative: groups off shows no Ask; HR declines only with a reason', async () => {
    const onDecideGroup = vi.fn().mockResolvedValue(undefined);
    const { unmount } = show(<FeedScreen live={liveFeedWithPosts({ directory: GROUP_SPACES, groups: { on: false, canDecide: false, requests: [] }, onRequestGroup: vi.fn(), start: { tab: 'spaces' } })} />);
    expect(screen.queryByRole('button', { name: 'Ask for a group' })).toBeNull();
    unmount();
    show(<FeedScreen live={liveFeedWithPosts({ directory: GROUP_SPACES, groups: { on: true, canDecide: true, requests: [GROUP_REQUESTS[0]] }, onDecideGroup, start: { tab: 'spaces' } })} />);
    await ue.click(screen.getByRole('button', { name: 'Decline' }));
    const dialog = await screen.findByRole('alertdialog').catch(() => screen.getByRole('dialog'));
    await ue.click(within(dialog).getByRole('button', { name: 'Decline' }));
    expect(onDecideGroup).not.toHaveBeenCalled();
    expect(await within(dialog).findByText('Give a reason, so the person knows why.')).toBeInTheDocument();
    await ue.type(within(dialog).getByRole('textbox'), 'We have a sports club already.');
    await ue.click(within(dialog).getByRole('button', { name: 'Decline' }));
    expect(onDecideGroup).toHaveBeenCalledWith('g1', 'decline', 'We have a sports club already.');
    await ue.click(screen.getByRole('button', { name: 'Approve' }));
    expect(onDecideGroup).toHaveBeenCalledWith('g1', 'approve');
  });
});
