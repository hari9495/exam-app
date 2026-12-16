import { useState, type ReactElement } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import type { Course } from './learn-me';
import { CourseDetailsFields, LiveCoursePlayerScreen, NEW_COURSE, type CourseDetails, type LivePlayer } from './learn-live';

// Answers 3310 (11), (12), (15), (16): items in order, shown in the catalogue, rate a finished course, the signatory.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const wrap = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);
const course: Course = { id: 'c1', title: 'Fire drill', type: 'Self-paced', source: 'Kaveri Foods', duration: '15 min', skills: [], cost: 0, certificate: true };

function Fields({ onChange, showErrors }: { onChange: (v: CourseDetails) => void; showErrors?: boolean }) {
  const [v, setV] = useState<CourseDetails>(NEW_COURSE);
  return <CourseDetailsFields value={v} onChange={(x) => (setV(x), onChange(x))} showErrors={showErrors} />;
}

const player = (o: Partial<NonNullable<LivePlayer['data']>> = {}, extra: Partial<LivePlayer> = {}): LivePlayer => ({
  state: 'ready',
  onRetry: vi.fn(),
  onOpenItem: vi.fn(),
  onDone: vi.fn(async () => undefined),
  onDownload: vi.fn(),
  data: {
    enrolment: { id: 'e1', status: 'In progress', due: null },
    course,
    items: [
      { id: 'i1', title: 'First', kind: 'Link', minutes: 5, required: true, done: false, url: 'https://example.test/1' },
      { id: 'i2', title: 'Second', kind: 'Link', minutes: 5, required: true, done: false, locked: true, url: null },
    ],
    certificate: null,
    ...o,
  },
  ...extra,
});

describe('course options', () => {
  it('a new course shows in the catalogue and is not in order; the switches and the signatory change it', async () => {
    const onChange = vi.fn();
    render(<Fields onChange={onChange} />);
    expect(screen.getByRole('switch', { name: /Show in the catalogue/ })).toBeChecked();
    expect(screen.getByRole('switch', { name: /Items in order/ })).not.toBeChecked();
    await ue.click(screen.getByRole('switch', { name: /Show in the catalogue/ }));
    await ue.click(screen.getByRole('switch', { name: /Items in order/ }));
    await ue.type(screen.getByRole('textbox', { name: /Signed by/ }), 'Meera Iyer');
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ inCatalogue: false, itemsInOrder: true, signatoryName: 'Meera Iyer' }));
  });

  it('negative: a title with no name says to name the person first', async () => {
    render(<Fields onChange={() => {}} showErrors />);
    await ue.type(screen.getByRole('textbox', { name: /Their title/ }), 'Head of L&D');
    await ue.tab(); // errors show once the person leaves the field
    expect(screen.getByText('Name the person who signs first.')).toBeInTheDocument();
  });

  it('negative: a locked item says why and offers no Mark as done', async () => {
    wrap(<LiveCoursePlayerScreen live={player()} />);
    await ue.click(screen.getByRole('link', { name: '2. Second' }));
    expect(screen.getByText('Finish the items before this one')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark as done' })).toBeNull();
  });

  it('a finished course offers Rate this course while the company asks for ratings, and not otherwise', async () => {
    const onRate = vi.fn();
    const done = { enrolment: { id: 'e1', status: 'Completed' as const, due: null }, items: [{ id: 'i1', title: 'First', kind: 'Link' as const, minutes: 5, required: true, done: true, url: null }] };
    const { unmount } = wrap(<LiveCoursePlayerScreen live={player({ ...done, canRate: true }, { onRate })} />);
    await ue.click(screen.getByRole('button', { name: 'Rate this course' }));
    expect(onRate).toHaveBeenCalled();
    unmount();
    wrap(<LiveCoursePlayerScreen live={player({ ...done, canRate: false }, { onRate })} />);
    expect(screen.queryByRole('button', { name: 'Rate this course' })).toBeNull();
  });
});
