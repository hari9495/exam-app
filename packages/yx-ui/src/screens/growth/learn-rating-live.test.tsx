import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { TrainingFeedbackScreen } from './learn-me';
import { liveFeedback } from './learn-feedback-samples';

// Answers 3310 (15) and 3324 (3): a learner rates a finished course; a manager rates how a report uses one.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const show = (ui: React.ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);
const course = { enrolmentId: 'e9', title: 'Fire drill' };
const ratings = [
  { enrolmentId: 'e1', person: 'Arjun Nair', course: 'Fire drill', completedOn: '2026-11-01' },
  { enrolmentId: 'e2', person: 'Imran Khan', course: 'Forklift refresher', completedOn: '2026-11-02' },
];

describe('course ratings (live)', () => {
  it('the learner must choose a rating; then it is sent once and the page moves on', async () => {
    const onRateCourse = vi.fn().mockResolvedValue({ rated: true });
    const onDone = vi.fn();
    show(<TrainingFeedbackScreen live={liveFeedback({ mode: 'course-rating', course, onRateCourse, onDone })} />);
    expect(screen.getByRole('heading', { name: 'Rate Fire drill' })).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Send rating' }));
    expect(screen.getByText('Choose a rating.')).toBeInTheDocument();
    expect(onRateCourse).not.toHaveBeenCalled();
    await ue.click(within(screen.getByRole('radiogroup', { name: 'Course' })).getByRole('radio', { name: /Very good/ }));
    await ue.type(screen.getByRole('textbox', { name: /What would you change/ }), 'More examples');
    await ue.click(screen.getByRole('button', { name: 'Send rating' }));
    expect(onRateCourse).toHaveBeenCalledWith('e9', { overall: 4, comment: 'More examples' });
    expect(onDone).toHaveBeenCalled();
  });

  it('negative: nothing to rate shows an empty state; a refusal stays on the page', async () => {
    const { unmount } = show(<TrainingFeedbackScreen live={liveFeedback({ mode: 'course-rating', course: null })} />);
    expect(screen.getByText('Nothing to rate')).toBeInTheDocument();
    unmount();
    const onRateCourse = vi.fn().mockRejectedValue(new Error('You rated this course already.'));
    show(<TrainingFeedbackScreen live={liveFeedback({ mode: 'course-rating', course, onRateCourse })} />);
    await ue.click(within(screen.getByRole('radiogroup', { name: 'Course' })).getByRole('radio', { name: /Good/ }));
    await ue.click(screen.getByRole('button', { name: 'Send rating' }));
    expect(await screen.findByText('You rated this course already.')).toBeInTheDocument();
  });

  it('the manager picks the person, rates 1-5 with a note', async () => {
    const onRateAsManager = vi.fn().mockResolvedValue({ rated: true });
    show(<TrainingFeedbackScreen live={liveFeedback({ mode: 'manager-rating', ratings, onRateAsManager })} />);
    expect(screen.getByText('2 to rate')).toBeInTheDocument();
    await ue.click(within(screen.getByRole('radiogroup', { name: 'Use of the course' })).getByRole('radio', { name: /Excellent/ }));
    await ue.type(screen.getByRole('textbox', { name: /Note/ }), 'Leads the drills now');
    await ue.click(screen.getByRole('button', { name: 'Send rating' }));
    expect(onRateAsManager).toHaveBeenCalledWith('e1', { score: 5, note: 'Leads the drills now' });
  });

  it('negative: no ratings due shows an empty state; no rating chosen sends nothing', async () => {
    const { unmount } = show(<TrainingFeedbackScreen live={liveFeedback({ mode: 'manager-rating', ratings: [] })} />);
    expect(screen.getByText('No ratings due')).toBeInTheDocument();
    unmount();
    const onRateAsManager = vi.fn();
    show(<TrainingFeedbackScreen live={liveFeedback({ mode: 'manager-rating', ratings, onRateAsManager })} />);
    await ue.click(screen.getByRole('button', { name: 'Send rating' }));
    expect(screen.getByText('Choose a rating.')).toBeInTheDocument();
    expect(onRateAsManager).not.toHaveBeenCalled();
  });
});
