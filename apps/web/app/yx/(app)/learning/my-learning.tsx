'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useToast } from '@yukthix/ui';
import { MobileLearningScreen, MyLearningScreen, type LearningCourse, type LiveCertificate, type LiveEnrolment, type LiveExternal, type SessionOption } from '@yukthix/ui/frame';
import { apiFetch } from '../../../../lib/api-client';
import { useAuth } from '../../../../lib/auth-context';
import { loadState } from '../../../../lib/yx-org';
import { useLearning, useLearningFiles, useLearningWrite, useSaved } from '../../../../lib/yx-learning';
import { usePhone } from '../../../../lib/yx-phone';

type Me = { today: string; employee: boolean; enrolments: LiveEnrolment[]; certificates: LiveCertificate[]; catalogue: LearningCourse[]; external: LiveExternal[] };
const ROUTE = { mine: '/yx/learning', catalogue: '/yx/learning/catalogue', certificates: '/yx/learning/certificates' } as const;
/** The growth screens have no separate no-access state: the API's refusal shows as the error with retry. */
export const learnState = (s: ReturnType<typeof loadState>) => (s === 'no-access' ? 'error' : s);

// Learning › My learning and Catalogue (LRN-01): what is assigned with due dates, what to continue, the published
// catalogue to enrol in (or ask for), and certificates.
export function MyLearningPage({ tab }: { tab: 'mine' | 'catalogue' | 'certificates' }) {
  const router = useRouter();
  const { toast } = useToast();
  const me = useLearning<Me>('/me');
  const write = useLearningWrite();
  const files = useLearningFiles();
  const { accessToken } = useAuth();
  // A manager nominates their team from the catalogue.
  const team = useLearning<{ people: { employeeId: string; name: string; role: string }[]; canAssign?: boolean }>('/team');
  const phone = usePhone();
  const saved = useSaved('course');
  const params = useSearchParams();
  // T2-H: on a phone, My learning is the designed Me › Learning screen with the same data.
  if (phone && tab === 'mine')
    return (
      <MobileLearningScreen
        live={{
          state: learnState(loadState(me)),
          onRetry: () => void me.refetch(),
          data: me.data ?? null,
          onOpen: (id) => router.push(`/yx/learning/enrolments/${encodeURIComponent(id)}`),
          catalogueHref: ROUTE.catalogue,
          skillsHref: '/yx/learning/skills',
          onNavigate: (href) => router.push(href),
        }}
      />
    );
  return (
    <MyLearningScreen
      enrolments={[]}
      certificates={[]}
      catalogue={[]}
      recommendations={[]}
      live={{
        state: learnState(loadState(me)),
        onRetry: () => void me.refetch(),
        data: me.data ?? null,
        tab,
        onTab: (t) => router.push(ROUTE[t]),
        onOpen: (id) => router.push(`/yx/learning/enrolments/${encodeURIComponent(id)}`),
        onEnrol: async (course, opts) => {
          try {
            const out = await write<{ id: string; status: string }>('POST', `/courses/${encodeURIComponent(course.id)}/enrol`, opts);
            toast({ tone: 'success', title: out.status === 'Requested' ? `You asked to join ${course.title}` : `You are enrolled in ${course.title}`, ...(out.status === 'Requested' ? { description: 'It starts once it is approved.' } : {}) });
          } catch (e) {
            toast({ tone: 'error', title: e instanceof Error ? e.message : 'That did not work. Try again.' });
            throw e;
          }
        },
        initialQuery: params?.get('q') ?? undefined,
        isSaved: saved.isSaved,
        onSave: saved.onSave,
        onSessions: (courseId) => apiFetch(`/learning/courses/${encodeURIComponent(courseId)}/sessions`, {}, accessToken ?? undefined) as Promise<SessionOption[]>,
        team: (team.data?.people ?? []).map((p) => ({ value: p.employeeId, label: `${p.name}, ${p.role}` })),
        onNominate: async (course, sessionId, employeeIds) => {
          try {
            const out = await write<{ result: { name: string; result: string }[] }>('POST', `/sessions/${encodeURIComponent(sessionId)}/nominate`, { employeeIds });
            toast({ tone: 'success', title: `${out.result.length} ${out.result.length === 1 ? 'person' : 'people'} nominated for ${course.title}`, description: out.result.map((r) => `${r.name}: ${r.result}`).join(' · ') });
          } catch (e) {
            toast({ tone: 'error', title: e instanceof Error ? e.message : 'The nomination did not go. Try again.' });
            throw e;
          }
        },
        // Answer 3324 (1): a manager assigns a self-paced course to the team with a day to complete by.
        ...(team.data?.canAssign
          ? {
              today: new Date(),
              onAssign: async (course: { id: string; title: string }, employeeIds: string[], dueOn: string) => {
                try {
                  const out = await write<{ result: { name: string; result: string }[] }>('POST', `/courses/${encodeURIComponent(course.id)}/assign`, { employeeIds, dueOn });
                  toast({ tone: 'success', title: `${course.title} assigned`, description: out.result.map((r) => `${r.name}: ${r.result}`).join(' · ') });
                } catch (e) {
                  toast({ tone: 'error', title: e instanceof Error ? e.message : 'The course was not assigned. Try again.' });
                  throw e;
                }
              },
            }
          : {}),
        onDecline: async (id, reason) => {
          try {
            await write('POST', `/enrolments/${encodeURIComponent(id)}/decline`, { reason });
            toast({ tone: 'success', title: 'Nomination declined', description: 'Your manager sees your reason.' });
          } catch (e) {
            toast({ tone: 'error', title: e instanceof Error ? e.message : 'That did not work. Try again.' });
            throw e;
          }
        },
        onExternal: async (input) => {
          try {
            await write('POST', '/me/external', input);
            toast({ tone: 'success', title: `You asked for ${input.title}`, description: 'It goes to your manager, then L&D.' });
          } catch (e) {
            toast({ tone: 'error', title: e instanceof Error ? e.message : 'The request was not sent. Try again.' });
            throw e;
          }
        },
        onDownload: (id) => void files.download(`/certificates/${encodeURIComponent(id)}/pdf`, 'certificate.pdf').catch((e) => toast({ tone: 'error', title: e instanceof Error ? e.message : 'The certificate did not download.' })),
      }}
    />
  );
}
