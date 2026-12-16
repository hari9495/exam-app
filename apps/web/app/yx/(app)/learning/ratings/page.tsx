'use client';

import { TrainingFeedbackScreen, type LiveFeedback } from '@yukthix/ui/frame';
import { loadState } from '../../../../../lib/yx-org';
import { useLearning, useLearningWrite } from '../../../../../lib/yx-learning';
import { learnState } from '../my-learning';

// Learning › ratings (answer 3324 (3)): some days after someone in the manager's team finishes a course (company
// settings learning.manager_rating and learning.manager_rating_days), the manager rates how they use it, once.
export default function YxManagerRatingsPage() {
  const ratings = useLearning<NonNullable<LiveFeedback['ratings']>>('/ratings');
  const write = useLearningWrite();
  return (
    <TrainingFeedbackScreen
      live={{
        mode: 'manager-rating',
        state: learnState(loadState(ratings)),
        onRetry: () => void ratings.refetch(),
        ratings: ratings.data ?? [],
        onRateAsManager: (enrolmentId, v) => write('POST', `/ratings/${encodeURIComponent(enrolmentId)}`, v),
        onDone: () => void ratings.refetch(),
      }}
    />
  );
}
