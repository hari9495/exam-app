'use client';

import { useParams, useRouter } from 'next/navigation';
import { RequestSheetPhone, RequestSheetScreen, type CustomRequestForm } from '@yukthix/ui/frame';
import { rulesState } from '../../../../../../../lib/yx-rules-admin';
import { useCustomRequest, useCustomRequestCalls } from '../../../../../../../lib/yx-custom-requests';
import { usePhone } from '../../../../../../../lib/yx-phone';

// My requests › New › a company request type (platform tools group 1 part 2): the published form in the PLT-05 request
// sheet (a drawer on the desk, a bottom sheet on the phone). The answers go with the version shown; the server checks them.
export default function YxNewCustomRequestPage() {
  const id = String(useParams()?.id ?? '');
  const router = useRouter();
  const phone = usePhone();
  const q = useCustomRequest<CustomRequestForm>(id ? `/types/${encodeURIComponent(id)}` : null);
  const calls = useCustomRequestCalls();
  const st = rulesState(q);
  const live = {
    state: st === 'no-access' ? ('not-found' as const) : st,
    onRetry: () => void q.refetch(),
    data: q.data ?? null,
    onPick: calls.pick,
    onUpload: calls.upload,
    onSubmit: (input: { answers: Record<string, unknown>; personId: string | null; version: number }) => calls.submit({ typeId: id, ...input }),
    onReload: () => void q.refetch(),
    onClose: () => router.push('/yx/me/requests'),
  };
  if (phone === null) return null;
  return phone ? <RequestSheetPhone live={live} /> : <RequestSheetScreen request={live} />;
}
