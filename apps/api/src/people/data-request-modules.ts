import { CompanyContext, Tx } from '../org-structure/org-structure.service';
import { isoDate } from '../org-structure/org-validation';
import { withPayScope } from '../payroll/pay-access';
import { deskExportOf } from '../service-desk/privacy.service';
import { DSAR_MODULES, type DsarModule } from './data-request-rules';
import { plainOf } from '../common/rich-text-scope';

// DSAR part 2 (dsar-design.md section 4): what each module holds about one person, read with the person's own view
// (what the module already shows them about themselves: their own requests, their published payslips, reviews released
// to them; never notes others wrote about them). Counts make the checklist; reads make the answer.
//   self    the person's own session (Me › Privacy): every module.
//   officer the privacy officer answering someone with no sign-in (a former employee, a pre-boarding hire). Ask
//           YukthiX history is the owner's alone (owner_only), so it is collected by hand (null).
// Candidates are answered by Hire's own data-rights actions (answer 3173): the tracker only counts their record.

export interface DsarSubject {
  employeeId: string | null;
  personId: string | null;
  userId: string | null;
  preboardingId: string | null;
  candidateId: string | null;
  /** The legal entities of the person's employments (payslips are read in these only). */
  entityIds: string[];
}

type Rows = Record<string, unknown>[];
interface Reader {
  count(tx: Tx, org: string, s: DsarSubject, self: boolean): Promise<number | null>;
  read(tx: Tx, org: string, s: DsarSubject, self: boolean): Promise<Rows | Record<string, unknown> | null>;
}

const day = (d: Date | null | undefined) => (d ? isoDate(d) : null);
const name = (p: { givenName: string; familyName: string | null; preferredName: string | null }) => [p.preferredName ?? p.givenName, p.familyName].filter(Boolean).join(' ');

/** The person's approved payslips of published runs (what Me › Payslips shows them). */
async function slips(tx: Tx, org: string, s: DsarSubject) {
  if (!s.employeeId || !s.entityIds.length) return [];
  return withPayScope(tx, s.entityIds, async () => {
    const all = await tx.payslip.findMany({ where: { organizationId: org, employeeId: s.employeeId!, status: 'approved' }, orderBy: [{ periodStart: 'asc' }, { subPeriod: 'asc' }], select: { runId: true, periodStart: true, runType: true, gross: true, deductions: true, net: true } });
    const runIds = [...new Set(all.map((x) => x.runId).filter((x): x is string => Boolean(x)))];
    const [{ ids }] = runIds.length ? await tx.$queryRaw<{ ids: string[] }[]>`SELECT payroll_runs_published(${org}::uuid, ${runIds}::uuid[])::text[] AS ids` : [{ ids: [] as string[] }];
    const published = new Set(ids ?? []);
    return all.filter((x) => !x.runId || published.has(x.runId));
  });
}

async function desk<T>(tx: Tx, fn: () => Promise<T>): Promise<T> {
  // The desk's own privacy export reads as the desk (app.sd_system), as its privacy requests do (SD-1.30).
  await tx.$executeRaw`SELECT set_config('app.sd_system', 'on', true)`;
  try {
    return await fn();
  } finally {
    await tx.$executeRaw`SELECT set_config('app.sd_system', 'off', true)`;
  }
}

const READERS: Record<DsarModule, Reader> = {
  people: {
    count: async (tx, org, s) => (s.employeeId || s.personId ? 1 : 0),
    read: async (tx, org, s) => {
      const e = s.employeeId ? await tx.employee.findFirst({ where: { organizationId: org, id: s.employeeId }, select: { givenName: true, familyName: true, preferredName: true, workEmail: true, workPhone: true, aboutMe: true } }) : null;
      const p = s.personId ? await tx.person.findFirst({ where: { organizationId: org, id: s.personId }, select: { givenName: true, familyName: true, preferredName: true, primaryEmail: true, primaryPhone: true } }) : null;
      const jobs = s.employeeId ? await tx.employment.findMany({ where: { organizationId: org, employeeId: s.employeeId }, orderBy: { joinedOn: 'asc' }, select: { employeeCode: true, joinedOn: true, exitedOn: true } }) : [];
      const docs = s.personId ? await tx.document.findMany({ where: { organizationId: org, personId: s.personId }, orderBy: { createdAt: 'asc' }, select: { typeKey: true, status: true, createdAt: true, expiresOn: true } }) : [];
      const letters = s.personId ? await tx.letterIssue.findMany({ where: { organizationId: org, personId: s.personId, status: 'issued' }, orderBy: { issuedAt: 'asc' }, select: { title: true, referenceNo: true, issuedAt: true } }) : [];
      return {
        name: e ? name(e) : p ? name(p) : null,
        personalEmail: p?.primaryEmail ?? null,
        personalPhone: p?.primaryPhone ?? null,
        workEmail: e?.workEmail ?? null,
        workPhone: e?.workPhone ?? null,
        aboutMe: e?.aboutMe ?? null,
        employments: jobs.map((j) => ({ employeeCode: j.employeeCode, joinedOn: day(j.joinedOn), leftOn: day(j.exitedOn) })),
        documents: docs.map((d) => ({ type: d.typeKey, status: d.status, addedOn: day(d.createdAt), expiresOn: day(d.expiresOn) })),
        letters: letters.map((l) => ({ title: l.title, reference: l.referenceNo, issuedOn: day(l.issuedAt) })),
      };
    },
  },
  preboarding: {
    count: (tx, org, s) => (s.personId ? tx.preboarding.count({ where: { organizationId: org, personId: s.personId } }) : Promise.resolve(0)),
    read: async (tx, org, s) =>
      s.personId
        ? (await tx.preboarding.findMany({ where: { organizationId: org, personId: s.personId }, orderBy: { createdAt: 'asc' }, select: { status: true, joiningOn: true, completion: true, outcome: true, joinedAt: true, cancelledOn: true } })).map((b) => ({ status: b.status, joiningOn: day(b.joiningOn), formsComplete: `${b.completion}%`, outcome: b.outcome, joinedOn: day(b.joinedAt), cancelledOn: day(b.cancelledOn) }))
        : [],
  },
  hiring: {
    count: (tx, org, s) => (s.candidateId ? tx.candidate.count({ where: { organizationId: org, id: s.candidateId } }) : Promise.resolve(0)),
    // Answer 3173: Hire's own export (Hire › the candidate › Data rights) is the answer; the tracker does not copy it.
    read: async () => null,
  },
  leave: {
    count: (tx, org, s) => (s.employeeId ? tx.leaveRequest.count({ where: { organizationId: org, employeeId: s.employeeId } }) : Promise.resolve(0)),
    read: async (tx, org, s) => {
      const rows = await tx.leaveRequest.findMany({ where: { organizationId: org, employeeId: s.employeeId! }, orderBy: { fromOn: 'asc' }, select: { leaveTypeId: true, fromOn: true, toOn: true, days: true, status: true, reason: true } });
      const types = new Map((await tx.leaveType.findMany({ where: { organizationId: org, id: { in: [...new Set(rows.map((r) => r.leaveTypeId))] } }, select: { id: true, name: true } })).map((t) => [t.id, t.name]));
      return rows.map((r) => ({ type: types.get(r.leaveTypeId) ?? 'Leave', from: day(r.fromOn), to: day(r.toOn), days: Number(r.days), status: r.status, reason: r.reason }));
    },
  },
  attendance: {
    count: (tx, org, s) => (s.employeeId ? tx.attendanceDay.count({ where: { organizationId: org, employeeId: s.employeeId } }) : Promise.resolve(0)),
    read: async (tx, org, s) =>
      (await tx.attendanceDay.findMany({ where: { organizationId: org, employeeId: s.employeeId! }, orderBy: { workOn: 'asc' }, select: { workOn: true, status: true, firstIn: true, lastOut: true, workedMinutes: true } })).map((d) => ({ day: day(d.workOn), status: d.status, firstIn: d.firstIn?.toISOString() ?? null, lastOut: d.lastOut?.toISOString() ?? null, workedMinutes: d.workedMinutes })),
  },
  timesheets: {
    count: (tx, org, s) => (s.employeeId ? tx.timesheet.count({ where: { organizationId: org, employeeId: s.employeeId } }) : Promise.resolve(0)),
    read: async (tx, org, s) => (await tx.timesheet.findMany({ where: { organizationId: org, employeeId: s.employeeId! }, orderBy: { weekStart: 'asc' }, select: { weekStart: true, status: true, totalMinutes: true } })).map((t) => ({ weekOf: day(t.weekStart), status: t.status, minutes: t.totalMinutes })),
  },
  payroll: {
    count: async (tx, org, s) => (await slips(tx, org, s)).length,
    read: async (tx, org, s) => (await slips(tx, org, s)).map((p) => ({ month: day(p.periodStart)?.slice(0, 7), run: p.runType, gross: p.gross.toString(), deductions: p.deductions.toString(), net: p.net.toString() })),
  },
  expenses: {
    count: (tx, org, s) => (s.employeeId ? tx.expenseClaim.count({ where: { organizationId: org, employeeId: s.employeeId } }) : Promise.resolve(0)),
    read: async (tx, org, s) => (await tx.expenseClaim.findMany({ where: { organizationId: org, employeeId: s.employeeId! }, orderBy: { createdAt: 'asc' }, select: { title: true, currency: true, claimedTotal: true, approvedTotal: true, status: true, submittedAt: true, paidAt: true } })).map((x) => ({ title: x.title, claimed: `${x.claimedTotal.toString()} ${x.currency}`, approved: x.approvedTotal ? `${x.approvedTotal.toString()} ${x.currency}` : null, status: x.status, submittedOn: day(x.submittedAt), paidOn: day(x.paidAt) })),
  },
  performance: {
    // Only reviews released to the person (what My performance shows them); drafts and calibration are not theirs yet.
    count: (tx, org, s) => (s.employeeId ? tx.review.count({ where: { organizationId: org, employeeId: s.employeeId, releasedAt: { not: null } } }) : Promise.resolve(0)),
    read: async (tx, org, s) => {
      const rows = await tx.review.findMany({ where: { organizationId: org, employeeId: s.employeeId!, releasedAt: { not: null } }, orderBy: { releasedAt: 'asc' }, select: { cycleId: true, finalScore: true, band: true, releasedAt: true, acknowledgedAt: true, acknowledgeComment: true } });
      const cycles = new Map((await tx.reviewCycle.findMany({ where: { organizationId: org, id: { in: rows.map((r) => r.cycleId) } }, select: { id: true, name: true } })).map((c) => [c.id, c.name]));
      return rows.map((r) => ({ cycle: cycles.get(r.cycleId) ?? null, score: r.finalScore?.toString() ?? null, band: r.band, releasedOn: day(r.releasedAt), acknowledgedOn: day(r.acknowledgedAt), yourComment: plainOf(r.acknowledgeComment) }));
    },
  },
  learning: {
    count: (tx, org, s) => (s.employeeId ? tx.learningEnrolment.count({ where: { organizationId: org, employeeId: s.employeeId } }) : Promise.resolve(0)),
    read: async (tx, org, s) => {
      const rows = await tx.learningEnrolment.findMany({ where: { organizationId: org, employeeId: s.employeeId! }, orderBy: { assignedOn: 'asc' }, select: { courseId: true, status: true, assignedOn: true, completedAt: true } });
      const courses = new Map((await tx.learningCourse.findMany({ where: { organizationId: org, id: { in: rows.map((r) => r.courseId) } }, select: { id: true, title: true } })).map((c) => [c.id, c.title]));
      return rows.map((r) => ({ course: courses.get(r.courseId) ?? null, status: r.status, assignedOn: day(r.assignedOn), completedOn: day(r.completedAt) }));
    },
  },
  assets: {
    count: (tx, org, s) => (s.personId ? tx.assetAssignment.count({ where: { organizationId: org, personId: s.personId } }) : Promise.resolve(0)),
    read: async (tx, org, s) => {
      const rows = await tx.assetAssignment.findMany({ where: { organizationId: org, personId: s.personId! }, orderBy: { issuedOn: 'asc' }, select: { assetId: true, issuedOn: true, returnedOn: true, issueCondition: true, returnCondition: true } });
      const assets = new Map((await tx.asset.findMany({ where: { organizationId: org, id: { in: rows.map((r) => r.assetId) } }, select: { id: true, name: true, tag: true } })).map((a) => [a.id, `${a.name} (${a.tag})`]));
      return rows.map((r) => ({ asset: assets.get(r.assetId) ?? null, issuedOn: day(r.issuedOn), returnedOn: day(r.returnedOn), conditionGiven: r.issueCondition, conditionReturned: r.returnCondition }));
    },
  },
  helpdesk: {
    count: (tx, org, s) => (s.personId ? desk(tx, () => tx.sdTicket.count({ where: { organizationId: org, OR: [{ requesterPersonId: s.personId! }, { requestedForPersonId: s.personId! }] } })) : Promise.resolve(0)),
    read: async (tx, org, s) => {
      const out = await desk(tx, () => deskExportOf(tx, org, s.personId!));
      return { tickets: out.tickets, surveys: out.surveys };
    },
  },
  assistant: {
    // owner_only: only the person's own session reads their Ask YukthiX history.
    count: (tx, org, s, self) => (!s.userId ? Promise.resolve(0) : self ? tx.assistantConversation.count({ where: { organizationId: org, userId: s.userId } }) : Promise.resolve(null)),
    read: async (tx, org, s, self) => {
      if (!self || !s.userId) return null;
      const msgs = await tx.assistantMessage.findMany({ where: { organizationId: org, userId: s.userId }, orderBy: { createdAt: 'asc' }, select: { conversationId: true, role: true, text: true, createdAt: true } });
      return msgs.map((m) => ({ conversation: m.conversationId, from: m.role === 'user' ? 'You' : 'Ask YukthiX', at: m.createdAt.toISOString(), text: m.text }));
    },
  },
};

/** Which modules hold the person's data, and how many records (null: collected by hand). */
export async function dsarFound(tx: Tx, c: CompanyContext, s: DsarSubject, self: boolean): Promise<Partial<Record<DsarModule, number | null>>> {
  const out: Partial<Record<DsarModule, number | null>> = {};
  for (const m of DSAR_MODULES) out[m] = await READERS[m].count(tx, c.organizationId, s, self);
  return out;
}

/** The answer: each module's own view of the person, for the modules given (the checklist rows marked done). */
export async function dsarPack(tx: Tx, c: CompanyContext, s: DsarSubject, modules: readonly string[], self: boolean): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  for (const m of DSAR_MODULES) if (modules.includes(m)) out[m] = await READERS[m].read(tx, c.organizationId, s, self);
  return out;
}
