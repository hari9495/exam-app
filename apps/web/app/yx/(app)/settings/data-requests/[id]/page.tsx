'use client';

import { useParams, useRouter } from 'next/navigation';
import { useToast } from '@yukthix/ui';
import { DsarScreen, type LiveDsarRecord } from '@yukthix/ui/frame';
import { useAuth } from '../../../../../../lib/auth-context';
import { decodeJwtPayload } from '../../../../../../lib/jwt';
import { payState, usePayDownload } from '../../../../../../lib/yx-pay';
import { usePrivacy, usePrivacyWrite } from '../../../../../../lib/yx-privacy';
import { todayIst } from '../../../../../../lib/yx-org';

// DSAR parts 1-3 (PLT-27): one data request, its checklist by module and activity; every step is recorded in the audit log.
// Part 3: the second person runs the erasure; someone with no sign-in confirms with a code to the contact on record (3208).
// Part 4: a nominee's or representative's request is confirmed by a second person; a grievance is answered in words; a
// candidate's request opens their Hire record (answer 3173).
export default function YxDataRequestPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { accessToken } = useAuth();
  const id = String(useParams()?.id ?? '');
  const rec = usePrivacy<LiveDsarRecord>(`/data-requests/${encodeURIComponent(id)}`);
  const write = usePrivacyWrite();
  const download = usePayDownload();
  const r = rec.data;
  const step = (path: string, body: object, title: string) => async () => {
    await write(`/data-requests/${encodeURIComponent(id)}${path}`, { version: r!.version, ...body });
    toast({ tone: 'success', title });
  };
  const me = accessToken ? String(decodeJwtPayload(accessToken)?.sub ?? '') : '';
  return (
    <DsarScreen
      view="record"
      rows={[]}
      live={{
        state: payState(rec),
        onRetry: () => void rec.refetch(),
        enabled: true,
        today: todayIst(),
        rows: [],
        onOpen: () => undefined,
        record: r ?? null,
        onBack: () => router.push('/yx/settings/data-requests'),
        // The second person who only decides (no handle key) sees the record and Refuse / Run erasure, nothing else.
        ...(r?.canWork !== false && {
          onTake: step('/assign', { userId: me }, 'Assigned to you'),
          onIdentity: step('/identity', {}, r?.onBehalf ? 'Documents checked; a second person confirms them' : 'Identity verified; the clock has started'),
          onItem: (itemId, state, keptReason, corrected) => step(`/items/${encodeURIComponent(itemId)}`, { state, ...(keptReason ? { keptReason } : {}), ...(corrected ? { corrected } : {}) }, state === 'done' ? 'Marked done' : 'Marked blocked')(),
          onDownloadAnswer: async (format) => {
            await download(`/privacy/data-requests/${encodeURIComponent(id)}/answer?format=${format}`, `${r!.ref}.${format}`);
            toast({ tone: 'success', title: 'Answer downloaded', description: 'Hand it to the person; the download is in the activity.' });
          },
          onExtend: (reason) => step('/extend', { reason }, 'Due date extended')(),
          onReady: (reply) => step('/ready', reply ? { reply } : {}, 'Answer ready; the person has been told')(),
          onClose: step('/close', {}, 'Request closed'),
          onSendCode: async (to) => {
            const { sentTo } = await write<{ sentTo: string }>(`/data-requests/${encodeURIComponent(id)}/code`, { to, version: r!.version });
            toast({ tone: 'success', title: `Code sent to ${sentTo}` });
            return sentTo;
          },
          onCheckCode: (code) => step('/code/check', { code }, r?.onBehalf ? 'Code checked; a second person confirms the documents' : 'Identity verified; the clock has started')(),
        }),
        onRefuse: (reason) => step('/refuse', { reason }, 'Request refused')(),
        onSecondCheck: step('/identity/second', {}, 'Confirmed by two people; the clock has started'),
        hireHref: (candidateId) => `/yx/hiring/candidates/${encodeURIComponent(candidateId)}`,
        onErase: step('/erase', {}, 'Erasure done; the log shows what was erased and kept'),
      }}
    />
  );
}
