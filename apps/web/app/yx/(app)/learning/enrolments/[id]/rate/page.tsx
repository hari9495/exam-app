'use client';

import { useParams, useRouter } from 'next/navigation';
import { TrainingFeedbackScreen, type LivePlayer } from '@yukthix/ui/frame';
import { loadState } from '../../../../../../../lib/yx-org';
import { useLearning, useLearningWrite } from '../../../../../../../lib/yx-learning';
import { learnState } from '../../../my-learning';

// Learning › rate a finished course (answer 3310 (15)): once, while the company asks for course ratings.
export default function YxRateCoursePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const enc = encodeURIComponent(id);
  const player = useLearning<NonNullable<LivePlayer['data']>>(`/enrolments/${enc}`);
  const write = useLearningWrite();
  const d = player.data;
  return (
    <TrainingFeedbackScreen
      live={{
        mode: 'course-rating',
        state: learnState(loadState(player)),
        onRetry: () => void player.refetch(),
        course: d?.canRate ? { enrolmentId: id, title: d.course.title } : null,
        onRateCourse: (enrolmentId, v) => write('POST', `/enrolments/${encodeURIComponent(enrolmentId)}/rating`, v),
        onDone: () => router.push(`/yx/learning/enrolments/${enc}`),
      }}
    />
  );
}
