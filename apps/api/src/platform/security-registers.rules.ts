/** YX-SECOPS-05 (Q5): fix-by time from triage, per severity. */
export const VULN_SLA_HOURS = { critical: 72, high: 14 * 24, medium: 45 * 24, low: 90 * 24 } as const;
export type Severity = keyof typeof VULN_SLA_HOURS;

export const vulnDueAt = (severity: Severity, triagedAt: Date) => new Date(triagedAt.getTime() + VULN_SLA_HOURS[severity] * 3_600_000);

/** Open and past its fix-by time. */
export const vulnOverdue = (v: { status: string; dueAt: Date }, now: Date) => v.status === 'open' && v.dueAt.getTime() < now.getTime();

/** YX-SECOPS-09: a sub-processor is added or taken off at least this many days after tenants are told. */
export const SUBPROCESSOR_NOTICE_DAYS = 30;

/** The earliest day (YYYY-MM-DD, UTC) a change announced at `announcedAt` may take effect. */
export const earliestEffective = (announcedAt: Date) => new Date(announcedAt.getTime() + SUBPROCESSOR_NOTICE_DAYS * 86_400_000).toISOString().slice(0, 10);
