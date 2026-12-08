// Controls that still do nothing when pressed, per role, as "page | label" (dead-controls.spec.ts, W-007).
// Shrink-only: the guard fails when a control not listed is dead, and when a listed one now acts (take it off).
// 8 Dec 2026 crawl: 24 dead controls per role before the fix (breadcrumbs with no page, the recognition wall's
// Comment, the restricted not-found Go back), none after.
export type DeadControlRole = 'employee' | 'manager' | 'hr' | 'payroll';

export const DEAD_CONTROLS_STILL_TO_FIX: Record<DeadControlRole, string[]> = {
  employee: [],
  manager: [],
  hr: [],
  payroll: [],
};
