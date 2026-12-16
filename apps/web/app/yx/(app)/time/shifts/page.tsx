'use client';

import { MyShiftsPhone, ShiftSwapSheet, type LiveMyShifts, type MyShifts } from '@yukthix/ui/time';
import { usePhone } from '../../../../../lib/yx-phone';
import { mondayOf, timeState, todayIndia, useTime, useTimeWrite } from '../../../../../lib/yx-time';

// Me › My shifts, the TIM-08 design: the person's own published shifts and swaps (no key; the API reads only their own record).
export default function YxMyShiftsPage() {
  const today = todayIndia();
  const mine = useTime<MyShifts>(`/me/shifts?week=${mondayOf(today)}`);
  const write = useTimeWrite();
  const phone = usePhone();
  const live: LiveMyShifts = {
    state: timeState(mine),
    onRetry: () => void mine.refetch(),
    data: mine.data ?? null,
    today,
    onSwap: (input) => write('/me/swaps', 'POST', input, true, 'Swap sent to your colleague'),
    onWithdrawSwap: (sid) => write(`/me/swaps/${encodeURIComponent(sid)}/withdraw`, 'POST', undefined, true, 'Swap withdrawn'),
    // Answers 3320 (2) and (3): the days I cannot work, and giving a shift away (shown only when the company uses them).
    onAddAvailability: (input) => write('/me/availability', 'POST', input, true, 'Day added'),
    onEndAvailability: (aid) => write(`/me/availability/${encodeURIComponent(aid)}/end`, 'POST', undefined, true, 'Day removed'),
    onGiveaway: (input) => write('/me/giveaways', 'POST', input, true, input.colleagueEmployeeId ? 'Sent to your colleague' : 'Sent to your manager'),
    onWithdrawGiveaway: (gid) => write(`/me/giveaways/${encodeURIComponent(gid)}/withdraw`, 'POST', undefined, true, 'Request withdrawn'),
  };
  // T2-H: on a phone, the designed My shifts phone screen with the same swap calls.
  return phone ? <MyShiftsPhone live={live} /> : <ShiftSwapSheet live={live} />;
}
