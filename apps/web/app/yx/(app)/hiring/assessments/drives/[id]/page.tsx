'use client';

import { useParams, useRouter } from 'next/navigation';
import { CampusKitScreen, type InstitutionImportResult, type LiveCampusSettings, type LiveCollegeRow, type LiveDriveRow, type LiveDriveSession, type LiveInstitution, type LiveRegistrant, type LiveSessionRoster } from '@yukthix/ui/assessments';
import { apiFetch } from '../../../../../../../lib/api-client';
import { useAuth } from '../../../../../../../lib/auth-context';
import { useApi, useApiWrite } from '../../../../../../../lib/yx-hiring';
import { BANK_BASE, loadState, type ExamListPage } from '../../../../../../../lib/yx-assessments';

interface CampusView {
  drive: { id: string; name: string; status: LiveDriveRow['status']; orgSlug: string; tests: string[] };
  settings: LiveCampusSettings | null;
  registrants: LiveRegistrant[];
  report: LiveCollegeRow[];
}

// Assessments AS-3 part 2 › a drive's campus kit (PRC-29, answer 2014): the registration form and eligibility, the
// registrants with duplicate merge, the company's institutions with their coordinators, and the college-wise report.
// No admit cards. People who invite candidates (the API checks every call).
// W-022a: and the drive's tests and sessions (the endpoints the older /v2 drive pages used), so a new drive is not a
// dead end: add a test, list it on the public walk-in page, open its live board and results, create sessions.
export default function YxDriveCampusPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const view = useApi<CampusView>(`/asmt/drives/${id}/campus`);
  const institutions = useApi<LiveInstitution[]>('/asmt/institutions');
  const eligible = useApi<{ id: string; title: string; walkInGroupId: string | null; walkInListed: boolean }[]>('/walk-in-groups/eligible-exams');
  const published = useApi<ExamListPage>('/exams?status=published&pageSize=100');
  const sessions = useApi<LiveDriveSession[]>(`/walk-in-groups/${id}/drives`);
  const write = useApiWrite();
  const { accessToken } = useAuth();
  const mine = (eligible.data ?? []).filter((e) => e.walkInGroupId === id);
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  const d = view.data;
  return (
    <CampusKitScreen
      live={{
        state: loadState({ isLoading: view.isLoading || institutions.isLoading, isError: view.isError || institutions.isError }),
        onRetry: () => {
          void view.refetch();
          void institutions.refetch();
        },
        drive: d?.drive ?? { id, name: 'Drive', status: 'Planning', tests: [] },
        registrationUrl: d ? `${origin}/walk-in/${d.drive.orgSlug}?group=${d.drive.id}` : '',
        settings: d?.settings ?? null,
        registrants: d?.registrants ?? [],
        report: d?.report ?? [],
        institutions: institutions.data ?? [],
        onSaveSettings: async (settings) => {
          await write('PUT', `/asmt/drives/${id}/campus`, { settings });
        },
        onSaveInstitution: async (instId, body) => {
          await write(instId ? 'PUT' : 'POST', instId ? `/asmt/institutions/${instId}` : '/asmt/institutions', body);
        },
        // Answer 2241: check (commit false) then add the good rows.
        onImportInstitutions: (csv, commit) => write<InstitutionImportResult>('POST', '/asmt/institutions/import', { csv, commit }),
        onSendCoordinatorLink: async (institutionId) => (await write<{ sentTo: string }>('POST', `/asmt/drives/${id}/coordinator-link`, { institutionId })).sentTo,
        onMerge: async (regId, intoId) => {
          await write('POST', `/asmt/registrants/${regId}/merge`, { intoId });
        },
        onNotDuplicate: async (regId) => {
          await write('POST', `/asmt/registrants/${regId}/not-duplicate`);
        },
        // Answer 2242: candidate records are merged in Hire, from the kept candidate's record.
        onOpenCandidate: (candidateId) => router.push(`/yx/hiring/candidates/${encodeURIComponent(candidateId)}`),
        onCopyLink: (url) => navigator.clipboard.writeText(url),
        onCapacityPlan: () => router.push(`/yx/hiring/assessments/drives/${id}/capacity`),
        plan: {
          tests: mine.map((e) => ({ id: e.id, title: e.title, listed: e.walkInListed })),
          addable: (published.data?.data ?? [])
            .filter((e) => !mine.some((m) => m.id === e.id))
            .map((e) => ({ id: e.id, title: e.title, inOtherDrive: Boolean(eligible.data?.find((x) => x.id === e.id)?.walkInGroupId) })),
          sessions: sessions.data ?? [],
          onAddTest: async (testId) => {
            // A drive's tests are open for walk-in registration; then the drive takes it (one drive per test).
            await write('PATCH', `/exams/${testId}/walk-in`, { walkInEnabled: true });
            await write('PUT', `/walk-in-groups/${id}/exams`, { examIds: [...mine.map((m) => m.id), testId] });
          },
          onListTest: async (testId, listed) => {
            await write('PATCH', `/exams/${testId}/walk-in-listed`, { walkInListed: listed });
          },
          onOpenLive: (testId) => router.push(`${BANK_BASE}/tests/${encodeURIComponent(testId)}/live`),
          onOpenResults: (testId) => router.push(`${BANK_BASE}/results?test=${encodeURIComponent(testId)}`),
          onCreateSession: async (s) => {
            await write('POST', `/walk-in-groups/${id}/drives`, { name: s.name, startsAt: s.startsAt.toISOString(), endsAt: s.endsAt.toISOString() });
          },
          onSessionRoster: (sessionId) => apiFetch(`/drives/${encodeURIComponent(sessionId)}/live`, {}, accessToken ?? undefined) as Promise<LiveSessionRoster>,
        },
      }}
    />
  );
}
