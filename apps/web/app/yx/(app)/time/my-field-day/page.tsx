'use client';

import { FieldVisitPhone, type MyFieldDay } from '@yukthix/ui/time';
import { browserLocation, timeState, useTime, useTimeWrite } from '../../../../../lib/yx-time';

// My time › My field day (TIM-31 phone, founder answer 2991): my beat plan for today, location tracking consent, check
// in at a visit with my location, check out with the outcome, and unplanned visits, on the existing /time/me/field calls
// (the API checks each: my own visits only, not while acting for someone else, a visit of today). Designed for the phone;
// on a desk the same screen. The photo and the distance / mileage views wait for their API.
export default function YxMyFieldDayPage() {
  const q = useTime<MyFieldDay>('/me/field');
  const write = useTimeWrite();
  return (
    <FieldVisitPhone
      live={{
        state: timeState(q),
        onRetry: () => void q.refetch(),
        data: q.data ?? null,
        getLocation: browserLocation,
        onConsent: (noticeVersion) => write('/me/field/consent', 'POST', { noticeVersion }),
        onWithdraw: () => write('/me/field/consent/withdraw', 'POST'),
        onCheckIn: (id, pin) => write(`/me/field/visits/${encodeURIComponent(id)}/check-in`, 'POST', pin),
        onCheckOut: (id, input) => write(`/me/field/visits/${encodeURIComponent(id)}/check-out`, 'POST', input),
        onUnplanned: (input) => write('/me/field/visits', 'POST', input),
      }}
    />
  );
}
