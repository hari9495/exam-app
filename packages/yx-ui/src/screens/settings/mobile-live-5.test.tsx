import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';
import { ToastProvider } from '../../components/notify';
import { MobileHomeScreen, MobileTodosScreen, type LiveMobileTodos } from './mobile-home';
import { MobileGrowthScreen } from './mobile-me';

// Phone batch 5: 2993 the Growth hub and 2996 the full to-do list (the Segment, never chips); positive and negative.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const show = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

describe('2993 Growth hub', () => {
  it('each row opens its page; the improvement plan shows only when given', async () => {
    const onNavigate = vi.fn();
    show(<MobileGrowthScreen live={{ rows: [{ id: 'goals', title: 'Goals', href: '/yx/performance/goals' }, { id: 'pip', title: 'Improvement plan', sub: '1 Dec 2026 to 30 Jan 2027 with Divya', href: '/yx/performance/pips/p1' }, { id: 'one-on-ones', title: '1:1s', href: '/yx/performance/one-on-ones' }], onNavigate }} />);
    await ue.click(screen.getByRole('button', { name: /Improvement plan/ }));
    expect(onNavigate).toHaveBeenCalledWith('/yx/performance/pips/p1');
    await ue.click(screen.getByRole('button', { name: /1:1s/ }));
    expect(onNavigate).toHaveBeenCalledWith('/yx/performance/one-on-ones');
  });

  it('no rows: says so; loading shows a skeleton, no rows', () => {
    const r = show(<MobileGrowthScreen live={{ rows: [], onNavigate: vi.fn() }} />);
    expect(screen.getByText('Nothing here yet.')).toBeInTheDocument();
    r.unmount();
    show(<MobileGrowthScreen live={{ rows: [{ id: 'goals', title: 'Goals', href: '/g' }], state: 'loading', onNavigate: vi.fn() }} />);
    expect(screen.queryByRole('button', { name: /Goals/ })).not.toBeInTheDocument();
  });
});

describe('2996 To-dos', () => {
  const todos: LiveMobileTodos['todos'] = [
    { id: 'a', title: 'Leave · Arjun', sub: 'Casual leave', href: '/yx/approvals', kind: 'approval', due: 'Due today', dueToday: true },
    { id: 'b', title: 'Policy acknowledgement · POSH', href: '/yx/desk/policies', kind: 'policy' },
    { id: 'c', title: 'Self-review', href: '/yx/performance/reviews/r1', kind: 'task' },
  ];

  it('the Segment offers only the kinds there are, one at a time; a row opens its page', async () => {
    const onNavigate = vi.fn();
    show(<MobileTodosScreen live={{ todos, onNavigate }} />);
    const seg = screen.getByRole('radiogroup', { name: 'Show' });
    expect(within(seg).getAllByRole('radio').map((r) => r.textContent)).toEqual(['All', 'Approvals', 'Policies', 'My tasks']);
    await ue.click(within(seg).getByRole('radio', { name: 'Policies' }));
    expect(screen.getByRole('button', { name: /POSH/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Leave · Arjun/ })).not.toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: /POSH/ }));
    expect(onNavigate).toHaveBeenCalledWith('/yx/desk/policies');
  });

  it('nothing to do says so with no Segment; the design uses the Segment too (no chips)', () => {
    const r = show(<MobileTodosScreen live={{ todos: [], onNavigate: vi.fn() }} />);
    expect(screen.getByText('Nothing to do right now.')).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    r.unmount();
    show(<MobileTodosScreen />);
    expect(screen.getByRole('radiogroup', { name: 'Show' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { pressed: true })).not.toBeInTheDocument();
  });

  it('Home shows five and See all (n) when the full list page is given', async () => {
    const onNavigate = vi.fn();
    const many = Array.from({ length: 7 }, (_, i) => ({ id: `t${i}`, title: `Task ${i + 1}`, href: `/t${i}` }));
    show(<MobileHomeScreen live={{ firstName: 'Arjun', todos: many, todosHref: '/yx/home/todos', quickActions: [], onNavigate }} />);
    expect(screen.getByRole('button', { name: /Task 5/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Task 6/ })).not.toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'See all (7)' }));
    expect(onNavigate).toHaveBeenCalledWith('/yx/home/todos');
  });
});
