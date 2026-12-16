import type { ExitListRow } from '@yukthix/ui/frame';
import type { ExitRow } from '@yukthix/ui/lifecycle';

// People › Exit cases (PPL-19) from the live API: pure mapping, unit-tested. Every case comes (answer 3308 (8)); the list
// filters by status (open by default), exit type and year. An open case's stage follows where it stands: approval and
// notice, clearance, exit interview, F&F, documents.

const OPEN = new Set(['submitted', 'accepted', 'cleared']);
const STATUS_LABEL: Record<string, string> = { withdrawn: 'Withdrawn', rejected: 'Not accepted', exited: 'Left', closed: 'Left' };

/** Where a case stands, in the design's five stages. */
export function exitStage(r: ExitRow): string {
  if (r.status === 'withdrawn' || r.status === 'rejected') return STATUS_LABEL[r.status]!;
  if (r.status === 'submitted') return 'Approval and notice';
  if (r.status === 'accepted' && r.clearance.open > 0) return 'Clearance';
  if (r.status === 'accepted' && r.interview === 'sent') return 'Exit interview';
  if (r.status === 'accepted' || r.status === 'cleared') return 'F&F';
  return 'Documents';
}

export function exitRows(rows: ExitRow[]): ExitListRow[] {
  return rows.map((r) => ({
      id: r.id,
      name: r.name,
      code: r.employeeCode ?? '',
      type: r.typeLabel,
      lwd: new Date(`${r.lastDay}T00:00:00`),
      stage: exitStage(r),
      manager: r.manager ?? '',
      flags: r.lettersHeld ? 'Letters held' : r.pendingChange ? 'Notice change waiting' : '',
      ...(r.lettersHeld || r.pendingChange ? { flagTone: 'warning' as const } : {}),
      status: OPEN.has(r.status) ? 'Open' : (STATUS_LABEL[r.status] ?? 'Left'),
    }));
}
