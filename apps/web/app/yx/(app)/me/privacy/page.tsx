'use client';

import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { formatDate, useToast } from '@yukthix/ui';
import { MobilePrivacyScreen, MyDataScreen, MyDataRequestsPhone, WhoAccessedPhone, type LiveMyDataRequests, type PrivacyNominee } from '@yukthix/ui/frame';
import type { AccessLog } from '@yukthix/ui/access';
import { usePeople, usePeopleWrite } from '../../../../../lib/yx-people';
import { usePayDownload } from '../../../../../lib/yx-pay';
import { usePhone } from '../../../../../lib/yx-phone';

// Me › Privacy (PPL-33; P02 §7, YX-SEC-09): what the company holds about me by class, my data as a file, and who
// looked at my pay, identity, bank details and Confidential documents. "Request a correction" goes to HR as a profile
// request (a fresh second factor, decided by someone else); "Nominate someone" names who acts for me on my data.
function Privacy() {
  const { toast } = useToast();
  const router = useRouter();
  const phone = usePhone();
  const view = useSearchParams()?.get('view');
  const log = usePeople<AccessLog>('/me/access-log');
  const me = usePeople<{ employeeId: string }>('/me');
  const nominee = usePeople<{ nominee: PrivacyNominee | null }>('/me/privacy-nominee');
  const write = usePeopleWrite();
  // DSAR part 1: my own data requests (answer 3164: off until the System Admin switches them on).
  const requests = usePeople<Pick<LiveMyDataRequests, 'enabled' | 'officerContact' | 'requests'>>('/me/data-requests');
  const download = usePayDownload();
  const id = me.data?.employeeId;
  const state = log.isError ? ((log.error as { status?: number } | null)?.status === 404 ? 'no-record' : 'error') : log.data ? 'ready' : 'loading';
  const onDownload = (format: 'pdf' | 'json') => download(`/people/me/data?format=${format}`, `my-data.${format}`);
  const requestsLive: LiveMyDataRequests | undefined = requests.data
    ? {
        ...requests.data,
        onAsk: async (input) => {
          const made = await write<{ ref: string }>('POST', '/me/data-requests', input);
          toast({ tone: 'success', title: `Request ${made.ref} sent`, description: 'You see its progress here, and get a message when the answer is ready.' });
        },
        onConfirm: async (rid) => {
          await write('POST', `/me/data-requests/${encodeURIComponent(rid)}/confirm`);
          toast({ tone: 'success', title: 'Thanks, your request has started' });
        },
        onAnswer: (rid, format) => download(`/people/me/data-requests/${encodeURIComponent(rid)}/answer?format=${format}`, `my-data-request.${format}`),
      }
    : undefined;
  // T2-H: on a phone, the designed Privacy and "Who accessed my data" screens with the same calls.
  if (phone && view === 'requests') return <MyDataRequestsPhone live={requestsLive} />;
  if (phone && view === 'access') return <WhoAccessedPhone live={{ state, onRetry: () => void log.refetch(), log: log.data ?? null, onDownload }} />;
  if (phone)
    return (
      <MobilePrivacyScreen
        live={{
          state,
          onRetry: () => void log.refetch(),
          recent: (log.data?.entries ?? []).slice(0, 3).map((e) => ({ id: e.id, title: `${e.who}${e.role ? ` · ${e.role}` : ''}`, sub: `Viewed ${e.what.toLowerCase()} · ${formatDate(new Date(e.at))}` })),
          onDownload: () => onDownload('pdf'),
          allHref: '/yx/me/privacy?view=access',
          ...(requests.data ? { requests: { open: requests.data.requests.filter((r) => r.status !== 'closed').length, href: '/yx/me/privacy?view=requests' } } : {}),
          onNavigate: (href) => router.push(href),
        }}
      />
    );
  return (
    <MyDataScreen
      live={{
        // 404: the sign-in has no employee record (an admin-only account); say so instead of "check your connection".
        state: log.isError ? ((log.error as { status?: number } | null)?.status === 404 ? 'no-record' : 'error') : log.data ? 'ready' : 'loading',
        onRetry: () => void log.refetch(),
        log: log.data ?? null,
        onDownload: (format) => download(`/people/me/data?format=${format}`, `my-data.${format}`),
        ...(id
          ? {
              onCorrect: async (value) => {
                await write('POST', `/employees/${encodeURIComponent(id)}/profile-requests`, { kind: 'correction', value });
                toast({ tone: 'success', title: 'Correction sent to HR', description: 'You see the answer in Change requests.' });
              },
            }
          : {}),
        ...(requestsLive ? { requests: requestsLive } : {}),
        nominee: nominee.data?.nominee ?? null,
        ...(nominee.data
          ? {
              onNominate: async (input) => {
                await write('PUT', '/me/privacy-nominee', input);
                await nominee.refetch();
                toast({ tone: 'success', title: `${input.name} is your nominee` });
              },
              onRemoveNominee: async () => {
                await write('POST', '/me/privacy-nominee/remove');
                await nominee.refetch();
                toast({ tone: 'success', title: 'Nominee removed' });
              },
            }
          : {}),
      }}
    />
  );
}

export default function YxPrivacyPage() {
  return (
    <Suspense>
      <Privacy />
    </Suspense>
  );
}
