'use client';

import { StandbyPhone, type MyStandbyData } from '@yukthix/ui/time';
import { timeState, useTime } from '../../../../../lib/yx-time';

// My time › My standby (TIM-38 phone, founder answer 2992): my next standby slots, my call-outs of the last 30 days and
// the rest left before my next shift, read-only (GET /time/me/standby: only the signed-in person's own rows). Call-outs
// are logged by the manager on Standby and call-outs. Designed for the phone; on a desk the same screen.
export default function YxMyStandbyPage() {
  const q = useTime<MyStandbyData>('/me/standby');
  return <StandbyPhone live={{ state: timeState(q), data: q.data ?? null, onRetry: () => void q.refetch() }} />;
}
