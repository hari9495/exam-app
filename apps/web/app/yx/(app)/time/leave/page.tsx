'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { LeaveHomePhone, LeaveHomeScreen } from '@yukthix/ui/time';
import { usePhone } from '../../../../../lib/yx-phone';
import { useMyLeaveLive } from '../../../../../lib/yx-my-leave';
import { useCopilotDraft } from '../../../../../lib/yx-copilot';

// Me › Leave: the TIM-17 design (Apply leave TIM-18, a request TIM-19 and optional holidays TIM-23 open from it): no permission key; the API reaches only the signed-in person's own leave.
function MyLeave() {
  // ?apply=1: the "Apply leave" action (Ctrl K, N L) opens the request sheet at once.
  const apply = useSearchParams()?.get('apply') === '1';
  const router = useRouter();
  const phone = usePhone();
  // Drop ?apply=1 once read, so asking again (N L) changes the address and opens the sheet again.
  useEffect(() => {
    if (apply) router.replace('/yx/time/leave', { scroll: false });
  }, [apply, router]);
  // Copilot Edit (?copilot=): Apply leave filled in from the card, or the request to withdraw opened.
  const card = useCopilotDraft<{ leaveTypeId: string; from: string; to: string; reason?: string; requestId?: string }>('leave.apply', 'leave.withdraw');
  const draft = card?.tool === 'leave.apply' ? card.payload : null;
  const live = useMyLeaveLive({ startApplying: apply || Boolean(draft), startDraft: draft, startOpen: card?.tool === 'leave.withdraw' ? (card.payload.requestId ?? null) : null, onOpenCard: () => router.push('/yx/time/leave/card') });
  // T2-H: on a phone, the designed phone layout (TIM-17 phone) with the same data and calls.
  return phone ? <LeaveHomePhone live={live} /> : <LeaveHomeScreen live={live} />;
}

export default function YxMyLeavePage() {
  return (
    <Suspense>
      <MyLeave />
    </Suspense>
  );
}
