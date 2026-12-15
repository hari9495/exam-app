'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AttendanceReportsScreen, type AbsentRuns, type AttendanceReport, type HoursReport, type NightRegister } from '@yukthix/ui/time';
import { lastMonth, timeState, useTime } from '../../../../../lib/yx-time';
import { useScopeParams, withParams } from '../../../../../lib/yx-shell';

// Team / HR › Attendance reports (TIM-16): late marks and early exits, and overtime, for a manager's team (by person)
// or HR's scope (by department and site); the register of women night-shift workers for HR (attendance.view); short hours
// and breaks (batch C item 16).
export default function YxAttendanceReportsPage() {
  const { entity } = useScopeParams();
  const router = useRouter();
  const [report, setReport] = useState<'late' | 'ot' | 'night' | 'hours' | 'absent'>('late');
  const [month, setMonth] = useState(lastMonth());
  const rows = useTime<AttendanceReport>(report === 'night' || report === 'hours' || report === 'absent' ? null : withParams(`/reports/attendance?month=${month}`, entity));
  // Batch C item 16: Short hours and Breaks.
  const hours = useTime<HoursReport>(report === 'hours' ? withParams(`/reports/hours?month=${month}`, entity) : null);
  const night = useTime<NightRegister>(report === 'night' ? withParams(`/reports/night?month=${month}`, entity) : null);
  // Answer 3311 (1): absent days in a row; HR opens the absconding start form filled in (answer 3335: HR decides).
  const absent = useTime<AbsentRuns>(report === 'absent' ? withParams('/reports/absent-runs', entity) : null);
  const base = { month, onMonth: setMonth, onReport: setReport };
  if (report === 'absent')
    return <AttendanceReportsScreen live={{ ...base, report, state: timeState(absent), onRetry: () => void absent.refetch(), data: absent.data ?? null, onStart: (r) => router.push(`/yx/people/absconding?start=${encodeURIComponent(r.id)}&last=${r.lastPresentOn}`) }} />;
  if (report === 'hours') return <AttendanceReportsScreen live={{ ...base, report, state: timeState(hours), onRetry: () => void hours.refetch(), data: hours.data ?? null }} />;
  return report === 'night' ? (
    <AttendanceReportsScreen live={{ ...base, report, state: timeState(night), onRetry: () => void night.refetch(), data: night.data ?? null }} />
  ) : (
    <AttendanceReportsScreen live={{ ...base, report, state: timeState(rows), onRetry: () => void rows.refetch(), data: rows.data ?? null }} />
  );
}
