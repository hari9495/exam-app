'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Spinner, useToast } from '@yukthix/ui';
import { AttendanceCalendarPhone, AttendanceCalendarScreen, DayCardPhone, MobileCheckInSheet, MyAttendanceTodayScreen, type DayCard, type LiveMyAttendance, type MyAttendance, type MyInsights, type MyNightWork, type NightCodeSent, type PunchResult } from '@yukthix/ui/time';
import { usePhone } from '../../../../../lib/yx-phone';
import { useCopilotDraft } from '../../../../../lib/yx-copilot';
import { browserLocation, timeState, todayIndia, useOtherWrite, useTime, useTimeRead, useTimeWrite } from '../../../../../lib/yx-time';

// Me › Attendance: the designed attendance calendar (my month, day cards, fixes, work from home, night work) and, with
// ?view=today, the designed "My attendance today" clock page. No permission key; punches and fixes are the person's own.
// The location is read only when they press Clock in or Clock out, and only to send with that punch. Night work: the
// person's own opt-in and consent confirmation (one-time code) or withdrawal (founder decisions 9 Oct 2026). Home's
// "Request work from home" opens the sheet here (?request=wfh); its Regularise opens the fix sheet (?request=regularise).
function YxMyAttendanceInner() {
  const params = useSearchParams();
  const request = params.get('request');
  const today = params.get('view') === 'today';
  const phone = usePhone();
  const dayParam = params.get('day');
  const day = dayParam && /^\d{4}-\d{2}-\d{2}$/.test(dayParam) ? dayParam : null;
  const [month, setMonth] = useState((day ?? todayIndia()).slice(0, 7));
  const att = useTime<MyAttendance>(`/me/attendance?month=${today ? todayIndia().slice(0, 7) : month}`);
  const night = useTime<MyNightWork>(today ? null : '/me/night-work');
  // Tier 3 item 88: my hours a day against my team's average (the month page only).
  const insights = useTime<MyInsights>(today ? null : '/me/insights');
  // Answer 2282: a late request may say which leave the day was (the person's own leave types).
  const leave = useTime<{ balances: { code: string; name: string }[] }>(today ? null : '/me/leave');
  const write = useTimeWrite();
  const fixDraft = useCopilotDraft<{ on: string; kind: 'missed_in' | 'missed_out' | 'wrong_time' | 'full_day'; inMinute?: number; outMinute?: number; reason: string }>('attendance.regularise')?.payload ?? null;
  const read = useTimeRead();
  const other = useOtherWrite();
  const { toast } = useToast();
  const live: LiveMyAttendance = {
    state: timeState(att),
    onRetry: () => void att.refetch(),
    data: att.data ?? null,
    month,
    onMonth: setMonth,
    compare: insights.data?.compare?.hoursPerDay ?? null,
    getLocation: browserLocation,
    onPunch: (kind, pin, opts) => write<PunchResult>('/me/punch', 'POST', { kind, ...(pin ?? {}), ...(opts?.wfh ? { wfh: true } : {}), ...(opts?.note ? { note: opts.note } : {}) }),
    // DeviceNotApproved: the card says "Request sent to HR · this computer"; a failure puts the button back.
    onAskDevice: () => write('/me/web-device', 'POST', undefined, true, 'Request sent to HR').catch((e: unknown) => {
      toast({ tone: 'error', title: e instanceof Error ? e.message : 'The request did not go. Try again.' });
      throw e;
    }),
    onFix: (input) => write('/me/regularise', 'POST', input),
    onWithdrawFix: (rid) => write(`/me/regularise/${encodeURIComponent(rid)}/withdraw`),
    onOpenDay: (on) => read<DayCard>(`/people/${encodeURIComponent(att.data!.employee.id)}/days/${on}`),
    onWfh: (input) => write('/me/wfh', 'POST', input),
    onOnDuty: (input) => write('/me/on-duty', 'POST', input),
    // Batch A item 7 (B4): hourly permission, to the manager; never uses leave.
    onPermission: (input) => write('/me/permission', 'POST', input),
    onOtPlan: (input) => write('/me/overtime/plans', 'POST', input),
    onWithdrawOtPlan: (pid) => write(`/me/overtime/plans/${encodeURIComponent(pid)}/withdraw`),
    // TIM-07: a day of a frozen or locked month goes as a late correction (manager, HR, payroll), paid next payroll.
    onLateCorrection: (input) => other('/payroll/me/late-corrections', input),
    leaveTypes: (leave.data?.balances ?? []).map((b) => ({ code: b.code, name: b.name })),
    defaultRequest: request === 'wfh' || (request === 'regularise' && !fixDraft) ? request : undefined,
    // Copilot Edit (?copilot=): the fix sheet opens on the card's day, filled in; the person sends it.
    defaultDraft: fixDraft,
    night: night.data ?? null,
    onNightOptIn: (optIn) => write('/me/night-work/opt-in', 'PUT', { optIn }),
    onNightCode: (id) => write<NightCodeSent>(`/me/night-consents/${encodeURIComponent(id)}/code`, 'POST', undefined, false),
    onNightConfirm: (id, code) => write(`/me/night-consents/${encodeURIComponent(id)}/confirm`, 'POST', { code }),
    onNightWithdraw: (id) => write(`/me/night-consents/${encodeURIComponent(id)}/withdraw`),
    todayHref: '/yx/time/attendance?view=today',
    monthHref: '/yx/time/attendance',
  };
  // T2-H: on a phone, the designed phone calendar (?day= opens that day's card, DayCardPhone) with the same calls.
  if (phone && !today) return day ? <DayCardPhone live={live} on={day} /> : <AttendanceCalendarPhone live={live} />;
  // T2-H (2927): on a phone, ?view=today is the designed check-in sheet with the same clock card and punch call.
  if (phone && today) return <MobileCheckInSheet live={live} />;
  return today ? <MyAttendanceTodayScreen live={live} /> : <AttendanceCalendarScreen live={live} />;
}

export default function YxMyAttendancePage() {
  return (
    <Suspense fallback={<Spinner />}>
      <YxMyAttendanceInner />
    </Suspense>
  );
}
