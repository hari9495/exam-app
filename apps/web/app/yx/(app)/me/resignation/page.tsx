'use client';

import { Suspense } from 'react';
import { useToast } from '@yukthix/ui';
import { MobileMyExitScreen, ResignationSheet, ResignationPhone, type LiveMobileMyExit, type LiveResignation, type MyExitSummary } from '@yukthix/ui/frame';
import { useRouter, useSearchParams } from 'next/navigation';
import { usePhone } from '../../../../../lib/yx-phone';
import type { MyResignation, MyVrsScheme } from '@yukthix/ui/lifecycle';
import { loadState } from '../../../../../lib/yx-org';
import { useLife, useLifeWrite } from '../../../../../lib/yx-lifecycle';

// Me › Resign (PPL-18; design §10.2): the designed sheet with my notice from the company policy, my resignation and its withdrawal.
function YxResignation() {
  const { toast } = useToast();
  const data = useLife<MyResignation>('/lifecycle/me/resignation');
  const write = useLifeWrite();
  const vrs = useLife<{ schemes: MyVrsScheme[] }>('/lifecycle/me/vrs');
  const phone = usePhone();
  const router = useRouter();
  // 2994: on a phone, once there is an exit, My exit (read only); ?view=resignation shows the resignation itself.
  const view = useSearchParams()?.get('view');
  // 3015: on a desk too, once there is a resignation: its clearance and assets to return, read only.
  const exit = useLife<MyExitSummary>(phone === null ? null : (phone && view !== 'resignation') || (!phone && data.data?.current) ? '/lifecycle/me/exit' : null);
  const live: LiveResignation = {
    state: loadState(data),
    onRetry: () => void data.refetch(),
    data: data.data ?? null,
    onResign: async (x) => {
      await write('POST', '/lifecycle/me/resignation', { reasonCode: x.reasonCode, reasonText: x.reasonText, ...(x.requestedLwd ? { requestedLwd: x.requestedLwd } : {}) });
      toast({ tone: 'success', title: 'Resignation sent to your manager' });
    },
    onWithdraw: async (reason) => {
      const r = await write<{ result: 'withdrawn' | 'requested' }>('POST', '/lifecycle/me/resignation/withdraw', { reason });
      toast({ tone: 'success', title: r.result === 'withdrawn' ? 'Resignation withdrawn' : 'Withdrawal sent to your manager and HR' });
    },
    interviewHref: '/yx/me/exit-interview',
    exitSteps: !phone && exit.data?.exit ? { clearance: exit.data.exit.clearance, assets: exit.data.exit.assets } : null,
    vrs: vrs.data?.schemes.length
      ? {
          schemes: vrs.data.schemes,
          onApply: async (s, x) => {
            await write('POST', '/lifecycle/me/vrs', { schemeId: s.id, requestedLwd: x.requestedLwd, ...(x.reasonText ? { reasonText: x.reasonText } : {}) });
            toast({ tone: 'success', title: `Application for ${s.name} sent to HR` });
          },
        }
      : undefined,
  };
  // T2-H: on a phone, the designed phone screen with the same data and calls.
  if (phone && view !== 'resignation' && exit.data?.exit) {
    const exitLive: LiveMobileMyExit = {
      state: 'ready',
      onRetry: () => void exit.refetch(),
      data: exit.data,
      resignationHref: '/yx/me/resignation?view=resignation',
      interviewHref: '/yx/me/exit-interview',
      onNavigate: (href) => router.push(href),
    };
    return <MobileMyExitScreen live={exitLive} />;
  }
  return phone ? <ResignationPhone today={new Date()} live={live} /> : <ResignationSheet live={live} />;
}

export default function YxResignationPage() {
  return (
    <Suspense>
      <YxResignation />
    </Suspense>
  );
}
