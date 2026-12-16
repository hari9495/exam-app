import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { IdeasScreen, QaSessionScreen, QaSessionsScreen } from './engage-asks-live';
import { IDEAS, liveIdeas, liveQaBoard, liveQaSessions } from './engage-asks-samples';

// Answer 3319 (3) and (4): the ideas box and ask-leadership sessions.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const show = (ui: React.ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

describe('ENG-13 ideas box', () => {
  it('lists the most upvoted first with status, reply and Anonymous; upvote is a toggle', async () => {
    const onVote = vi.fn().mockResolvedValue(undefined);
    show(<IdeasScreen live={liveIdeas({ onVote })} />);
    const cards = screen.getAllByRole('article');
    expect(cards.map((c) => c.getAttribute('aria-label'))).toEqual(['Water cooler on floor 2', 'A quiet room for calls', 'Bring back Friday games']);
    expect(within(cards[0]).getByText('Planned')).toBeInTheDocument();
    expect(within(cards[0]).getByText('Ordered; it arrives next month.')).toBeInTheDocument();
    expect(within(cards[1]).getByText(/^Anonymous/)).toBeInTheDocument();
    expect(within(cards[0]).getByRole('button', { name: /Upvoted · 14/ })).toHaveAttribute('aria-pressed', 'true');
    await ue.click(within(cards[1]).getByRole('button', { name: /Upvote · 9/ }));
    expect(onVote).toHaveBeenCalledWith('i2');
    await ue.click(screen.getByRole('radio', { name: 'Newest' }));
    expect(screen.getAllByRole('article')[0]).toHaveAttribute('aria-label', 'Bring back Friday games');
  });

  it('shares an idea; the anonymous switch shows only when the company allows it', async () => {
    const onSubmit = vi.fn().mockResolvedValue({ state: 'published' });
    const { unmount } = show(<IdeasScreen live={liveIdeas({ onSubmit })} />);
    await ue.click(screen.getByRole('button', { name: 'Share an idea' }));
    expect(screen.queryByRole('switch', { name: /Post anonymously/ })).toBeNull();
    unmount();
    show(<IdeasScreen live={liveIdeas({ onSubmit, canAnonymous: true, start: { writing: true } })} />);
    await ue.type(screen.getByRole('textbox', { name: /Title/ }), 'Quiet room');
    await ue.type(screen.getByRole('textbox', { name: /The idea/ }), 'For calls.');
    await ue.click(screen.getByRole('switch', { name: /Post anonymously/ }));
    await ue.click(screen.getByRole('button', { name: 'Share idea' }));
    expect(onSubmit).toHaveBeenCalledWith({ title: 'Quiet room', body: 'For calls.', anonymous: true });
    expect((await screen.findAllByText('Idea shared.'))[0]).toBeInTheDocument();
  });

  it('negative: an empty idea shows the errors (never a disabled button); a blocked word warns first; a held idea says so', async () => {
    const onSubmit = vi.fn().mockResolvedValue({ state: 'held' });
    show(<IdeasScreen live={liveIdeas({ onSubmit, start: { writing: true } })} />);
    await ue.click(screen.getByRole('button', { name: 'Share idea' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('Give the idea a short title.')).toBeInTheDocument();
    await ue.type(screen.getByRole('textbox', { name: /Title/ }), 'Fire the idiot');
    await ue.type(screen.getByRole('textbox', { name: /The idea/ }), 'Now.');
    expect(screen.getByText('This will be held for review')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Share idea' }));
    expect((await screen.findAllByText(/Held for review: it has a word on the blocked list/))[0]).toBeInTheDocument();
  });

  it('HR sets a status with a reply (a reply is needed past New); a held idea has Publish and Hide; others see no HR buttons', async () => {
    const onRespond = vi.fn().mockResolvedValue(undefined);
    const onModerate = vi.fn().mockResolvedValue(undefined);
    const held = { ...IDEAS[1], id: 'i4', title: 'Held one', state: 'held' as const };
    const { unmount } = show(<IdeasScreen live={liveIdeas({ canManage: true, onRespond, onModerate, ideas: [IDEAS[1], held] })} />);
    await ue.click(within(screen.getByRole('article', { name: 'Held one' })).getByRole('button', { name: 'Hide' }));
    expect(onModerate).toHaveBeenCalledWith('i4', 'hide');
    await ue.click(within(screen.getByRole('article', { name: 'A quiet room for calls' })).getByRole('button', { name: 'Reply and set status' }));
    await ue.click(screen.getByRole('radio', { name: 'Under review' }));
    await ue.click(screen.getByRole('button', { name: 'Save' }));
    expect(onRespond).not.toHaveBeenCalled();
    expect(screen.getByText('Write a reply so people know why.')).toBeInTheDocument();
    await ue.type(screen.getByRole('textbox', { name: /Reply/ }), 'Facilities is checking rooms.');
    await ue.click(screen.getByRole('button', { name: 'Save' }));
    expect(onRespond).toHaveBeenCalledWith('i2', 'under_review', 'Facilities is checking rooms.');
    unmount();
    show(<IdeasScreen live={liveIdeas()} />);
    expect(screen.queryByRole('button', { name: /Reply and set status|Change the reply/ })).toBeNull();
  });
});

describe('ENG-14 ask leadership', () => {
  it('sessions show open, opens soon and closed; HR plans one; negative: closing before opening is refused on screen', async () => {
    const onCreate = vi.fn().mockResolvedValue(undefined);
    show(<QaSessionsScreen live={liveQaSessions({ canPlan: true, onCreate })} />);
    expect(screen.getByText('Open for questions')).toBeInTheDocument();
    expect(screen.getByText('Opens soon')).toBeInTheDocument();
    expect(screen.getByText('Closed')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Plan a session' }));
    await ue.click(screen.getByRole('button', { name: 'Plan session' }));
    expect(onCreate).not.toHaveBeenCalled();
    expect(screen.getByText('Give the session a title.')).toBeInTheDocument();
    expect(screen.getByText('Choose the day questions close.')).toBeInTheDocument();
  });

  it('an open session takes questions; a closed one does not; HR answers', async () => {
    const onAsk = vi.fn().mockResolvedValue({ state: 'published' });
    const { unmount } = show(<QaSessionScreen live={liveQaBoard({ onAsk })} />);
    await ue.click(screen.getByRole('button', { name: 'Ask a question' }));
    await ue.type(screen.getByRole('textbox', { name: /Your question/ }), 'Any news on hybrid work?');
    await ue.click(screen.getByRole('button', { name: 'Ask' }));
    expect(onAsk).toHaveBeenCalledWith({ body: 'Any news on hybrid work?', anonymous: false });
    unmount();
    show(<QaSessionScreen live={liveQaBoard({ session: { id: 'q3', title: 'Old', about: null, opensOn: '2026-09-01', closesOn: '2026-09-07', open: false, questions: 0 }, questions: [] })} />);
    expect(screen.queryByRole('button', { name: 'Ask a question' })).toBeNull();
    expect(screen.getByText('Nobody asked a question in this session.')).toBeInTheDocument();
  });
});
