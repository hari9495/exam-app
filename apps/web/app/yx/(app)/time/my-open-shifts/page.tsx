'use client';

import { MyOpenShiftsScreen, OpenShiftsPhone, type LiveMyOpenShifts, type MyOpenShifts } from '@yukthix/ui/time';
import { usePhone } from '../../../../../lib/yx-phone';
import { timeState, useTime, useTimeWrite } from '../../../../../lib/yx-time';

// T2-H (answer 2931): Time › Open shifts to take (TIM-35 employee): the open shifts at my location I can claim, my bids
// and the ones I won (GET /time/me/open-shifts, claim, withdraw; no key, the API reads only my own record). On a phone,
// the designed OpenShiftsPhone with the same calls.
export default function YxMyOpenShiftsPage() {
  const mine = useTime<MyOpenShifts>('/me/open-shifts');
  const write = useTimeWrite();
  const phone = usePhone();
  const live: LiveMyOpenShifts = {
    state: timeState(mine),
    onRetry: () => void mine.refetch(),
    data: mine.data ?? null,
    onClaim: (id) => write(`/me/open-shifts/${encodeURIComponent(id)}/claim`),
    onWithdraw: (id) => write(`/me/open-shifts/${encodeURIComponent(id)}/withdraw`),
    myShiftsHref: '/yx/time/shifts',
  };
  return phone ? <OpenShiftsPhone live={live} /> : <MyOpenShiftsScreen live={live} />;
}
