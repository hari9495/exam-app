import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import ExcelJS from 'exceljs';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { audit, CompanyContext, Tx } from '../org-structure/org-structure.service';
import { entityTimeZone, isoDate, localDate, todayIst } from '../org-structure/org-validation';
import { displayName, EmployeeHistoryService, Viewer, type RequestUser } from '../employee-history/employee-history.service';
import { buildViewer, has, tenantWide } from '../access/scope';
import { entitiesFor, payViewer, withPayScope } from '../payroll/pay-access';
import { FieldAccessService } from '../field-access/field-access.service';
import { maskFor } from '../field-access/field-access-rules';

// People › Directory on the designed screen (PPL-01, design audit step 2): the whole workforce in one list for the
// screen to filter, group and sort, the count cards with "vs last month" from monthly snapshots, saved views and export.
// Field classes as in the paged directory (P02 Q4, §4.3–4.4, YX-SEC-05): Public fields for every colleague; ID, joining
// date and status only where employee.profile.view reaches the person; phone only where employee.personal.view does.
// Consultants (payroll 5h) only for the consultant keys, never in a support session (P02 Q8). No pay (R1).

/** One flat list, like the org chart. */
// shortcut: 5,000 people in one response, page on the server when a company passes that.
const MAX = 5000;
export const EXPORT_COLUMNS = ['name', 'designation', 'department', 'location', 'legalEntity', 'manager', 'email', 'code', 'joined', 'status', 'phone'] as const;
export type ExportColumn = (typeof EXPORT_COLUMNS)[number];
type Status = 'Active' | 'Probation' | 'Notice period' | 'On leave' | 'Paused';

export interface WorkforceRow {
  id: string;
  kind: 'employee' | 'consultant' | 'contract_worker';
  name: string;
  designation: string | null;
  department: { id: string; name: string | null } | null;
  /** The department and those above it, top first, so filtering Operations finds Quality under it. */
  departmentPath?: string[];
  location: { id: string; name: string | null } | null;
  legalEntity: { id: string; name: string | null } | null;
  manager: { id: string; name: string | null } | null;
  workEmail: string | null;
  /** Internal: HR within its scope. */
  employeeCode?: string;
  joinedOn?: string;
  status?: Status;
  /** Personal: employee.personal.view within its scope. */
  phone?: string | null;
  /** Consultants: individual or firm; contract workers: the contractor. */
  via?: string | null;
  /** Contract workers (CL-2): the deployment's state. */
  deployment?: 'Deployed' | 'Pending approval';
}

interface Counts {
  employees: number;
  consultants: number;
  persons: number;
  employeePersons: number;
}

/** All persons with contract workers added (the month-on-month change then has no comparison). */
const plusContract = (p: { roles: number; people: number; previous: number | null }, cw: { roles: number; people: number } | null) => (cw && cw.roles ? { roles: p.roles + cw.roles, people: p.people + cw.people, previous: null } : p);
const monthStart = (d: string) => `${d.slice(0, 7)}-01`;
const previousMonth = (d: string) => {
  const x = new Date(`${d.slice(0, 7)}-01T00:00:00Z`);
  x.setUTCMonth(x.getUTCMonth() - 1);
  return x.toISOString().slice(0, 10);
};

/** Today in each legal entity's own time zone: a company in Dubai and one in India can be on different dates. */
async function entityDays(tx: Tx, org: string, now = new Date()): Promise<Map<string, string>> {
  const ids = (await tx.legalEntity.findMany({ where: { organizationId: org }, select: { id: true } })).map((e) => e.id);
  const days = new Map<string, string>();
  for (const id of ids) days.set(id, localDate(now, await entityTimeZone(tx, org, id)));
  return days;
}

/** The days as a joinable table d(entity_id, day). */
const daysTable = (days: Map<string, string>) =>
  days.size
    ? Prisma.sql`(VALUES ${Prisma.join([...days].map(([id, day]) => Prisma.sql`(${id}::uuid, ${day}::date)`))}) AS d(entity_id, day)`
    : Prisma.sql`(SELECT NULL::uuid AS entity_id, NULL::date AS day WHERE false) AS d`;

@Injectable()
export class WorkforceService {
  constructor(
    private readonly history: EmployeeHistoryService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly prisma: PrismaService,
    private readonly fieldAccess: FieldAccessService,
  ) {}

  /**
   * The legal entities whose consultants the person may see: the consultant keys' reach (payroll keys, read through the
   * database pay guard). Never while acting for someone else (P02 YX-SEC-20, Q8).
   */
  private async consultantEntities(tx: Tx, c: CompanyContext, user: RequestUser): Promise<string[]> {
    const pv = await payViewer(this.prisma, this.tenantPrisma, user);
    return [...new Set([...(await entitiesFor(tx, c, pv, 'consultant.manage')), ...(await entitiesFor(tx, c, pv, 'consultant.invoice.approve'))])];
  }

  /** Head counts on a date for the company or one entity: the cards and the monthly snapshot use the same numbers. */
  private async counts(tx: Tx, org: string, days: Map<string, string>, legalEntityId: string | null): Promise<Counts> {
    const entity = (col: Prisma.Sql) => (legalEntityId ? Prisma.sql`AND ${col} = ${legalEntityId}::uuid` : Prisma.empty);
    const [r] = await tx.$queryRaw<{ employees: number; consultants: number; persons: number; employee_persons: number }[]>`
      WITH emp AS (
        SELECT e.person_id, lower(e.work_email::text) AS work, lower(p.primary_email::text) AS main
        FROM employees e
        JOIN employments m ON m.organization_id = e.organization_id AND m.employee_id = e.id ${entity(Prisma.sql`m.legal_entity_id`)}
        JOIN ${daysTable(days)} ON d.entity_id = m.legal_entity_id AND m.joined_on <= d.day AND (m.exited_on IS NULL OR m.exited_on >= d.day)
        LEFT JOIN persons p ON p.organization_id = e.organization_id AND p.id = e.person_id
        WHERE e.organization_id = ${org}::uuid),
      con AS (
        SELECT lower(k.email) AS email FROM consultants k
        WHERE k.organization_id = ${org}::uuid AND k.status = 'active' ${entity(Prisma.sql`k.legal_entity_id`)})
      SELECT (SELECT count(*) FROM emp)::int AS employees,
             (SELECT count(*) FROM con)::int AS consultants,
             (SELECT count(DISTINCT person_id) FROM emp)::int AS employee_persons,
             -- A consultant who is also an employee (same email) is one person with two roles.
             ((SELECT count(DISTINCT person_id) FROM emp) + (SELECT count(*) FROM con WHERE NOT EXISTS (SELECT 1 FROM emp WHERE con.email IN (emp.work, emp.main))))::int AS persons`;
    return { employees: r.employees, consultants: r.consultants, persons: r.persons, employeePersons: r.employee_persons };
  }

  /** Everyone in the workforce today, with the cards. */
  workforce(ctx: TenantContext, user: RequestUser, legalEntityId: string | null) {
    return this.history.viewer(user).then((v) =>
      this.history.run(ctx, async (tx, c) => {
        const own = await this.history.ownEmployeeId(tx, c, v);
        if (!has(v, 'employee.profile.view') && !own) throw new ForbiddenException('The directory is for employees of this company.');
        const days = await entityDays(tx, c.organizationId);
        // The whole company's month follows India time, as the monthly snapshot does; one entity follows its own.
        const today = (legalEntityId && days.get(legalEntityId)) || todayIst();
        const reach = v.actingForOther ? [] : await this.consultantEntities(tx, c, user);
        const consultants = reach.length > 0;
        // Last month's snapshot counts every consultant: compare only when the person sees all the ones in this scope.
        const allEntities = (await tx.legalEntity.findMany({ where: { organizationId: c.organizationId }, select: { id: true } })).map((e) => e.id);
        const fullReach = legalEntityId ? reach.includes(legalEntityId) : allEntities.every((id) => reach.includes(id));
        // HR with no employee record of their own is not a colleague: they list only the people their grant reaches
        // (a plant HR sees the plant), never out-of-scope rows with blanked fields.
        const scoped = !own;
        const rows = await this.employeeRows(tx, c, v, days, legalEntityId, null, scoped);
        // CL-2 (PPL-01): contract workers for the contract labour keys of the whole company, never while acting for someone else.
        const cv = await buildViewer(this.prisma, this.tenantPrisma, user, ['clra.contractor.manage', 'clra.contractor.view']);
        const cw = !cv.actingForOther && (tenantWide(cv, 'clra.contractor.manage') || tenantWide(cv, 'clra.contractor.view')) ? await this.contractWorkerRows(tx, c, legalEntityId) : null;
        const { k, now } = await withPayScope(tx, reach, async () => ({ k: consultants ? await this.consultantRows(tx, c, legalEntityId, null) : [], now: await this.counts(tx, c.organizationId, days, legalEntityId) }));
        const snap = await tx.workforceSnapshot.findFirst({ where: { organizationId: c.organizationId, legalEntityId, month: new Date(`${previousMonth(today)}T00:00:00Z`) } });
        const prev = snap ? { ...snap, consultants: fullReach ? snap.consultants : null, persons: fullReach ? snap.persons : null } : null;
        const me = own ? rows.find((r) => r.id === own) : undefined;
        return {
          asOf: today,
          truncated: rows.length >= MAX,
          me: me ? { id: me.id, managerId: me.manager?.id ?? null, departmentId: me.department?.id ?? null, locationId: me.location?.id ?? null } : null,
          rows: [...rows, ...k, ...(cw ?? [])],
          cards: {
            employees: scoped && rows.length < now.employees ? { count: rows.length, previous: null } : { count: now.employees, previous: prev?.employees ?? null },
            consultants: consultants ? { count: now.consultants, previous: prev?.consultants ?? null } : null,
            contractWorkers: cw ? { count: cw.length, previous: null } : null,
            // Answer 686: contract workers count in All persons for the contract labour keys (a person who is also an
            // employee is one person with two roles).
            persons: plusContract(
              consultants
                ? { roles: now.employees + now.consultants, people: now.persons, previous: prev?.persons ?? null }
                : scoped && rows.length < now.employees
                  ? { roles: rows.length, people: rows.length, previous: null }
                  : { roles: now.employees, people: now.employeePersons, previous: prev?.employeePersons ?? null },
              cw ? { roles: cw.length, people: await this.contractOnlyPersons(tx, c, cw.map((r) => r.id)) } : null,
            ),
          },
          previousMonth: prev ? previousMonth(today).slice(0, 7) : null,
        };
      }),
    );
  }

  private async employeeRows(tx: Tx, c: CompanyContext, v: Viewer, days: Map<string, string>, legalEntityId: string | null, ids: string[] | null, scopedOnly = false): Promise<WorkforceRow[]> {
    const inScope = await this.history.scopeFilter(tx, c, v, 'employee.profile.view', Prisma.sql`e.id`, Prisma.sql`d.day`);
    const personal = await this.history.scopeFilter(tx, c, v, 'employee.personal.view', Prisma.sql`e.id`, Prisma.sql`d.day`);
    const rows = await tx.$queryRaw<
      { id: string; given_name: string; family_name: string | null; preferred_name: string | null; work_email: string | null; employee_code: string; joined_on: Date; legal_entity_id: string; location_id: string; department_id: string; designation_id: string; manager_employee_id: string | null; in_scope: boolean; phone: string | null; period_status: string | null; notice: boolean; on_leave: boolean; paused: boolean }[]
    >`
      SELECT e.id::text, e.given_name, e.family_name, e.preferred_name, e.work_email::text, m.employee_code::text, m.joined_on, m.legal_entity_id::text,
             a.location_id::text, a.department_id::text, a.designation_id::text, a.manager_employee_id::text,
             (${inScope}) AS in_scope,
             CASE WHEN (${personal}) THEN p.primary_phone ELSE NULL END AS phone,
             CASE WHEN (${inScope}) THEN (SELECT sp.status FROM employment_status_periods sp WHERE sp.organization_id = m.organization_id AND sp.employment_id = m.id
               AND sp.superseded_at IS NULL AND d.day <@ daterange(sp.valid_from, sp.valid_to, '[]') ORDER BY sp.valid_from DESC LIMIT 1) END AS period_status,
             (${inScope}) AND EXISTS (SELECT 1 FROM exit_cases x WHERE x.organization_id = m.organization_id AND x.employment_id = m.id AND x.status IN ('accepted', 'cleared')) AS notice,
             (${inScope}) AND EXISTS (SELECT 1 FROM leave_requests l WHERE l.organization_id = m.organization_id AND l.employee_id = e.id
               AND l.status IN ('approved', 'cancel_pending') AND d.day BETWEEN l.from_on AND l.to_on) AS on_leave,
             -- Answer 3300 (1): on a pause that day.
             (${inScope}) AND EXISTS (SELECT 1 FROM long_absences la WHERE la.organization_id = m.organization_id AND la.employee_id = e.id
               AND la.kind = 'pause' AND d.day BETWEEN la.from_on AND la.to_on) AS paused
      FROM employees e
      JOIN employments m ON m.organization_id = e.organization_id AND m.employee_id = e.id
      JOIN ${daysTable(days)} ON d.entity_id = m.legal_entity_id AND m.joined_on <= d.day AND (m.exited_on IS NULL OR m.exited_on >= d.day)
      JOIN employee_assignments a ON a.organization_id = m.organization_id AND a.employment_id = m.id AND a.superseded_at IS NULL
       AND d.day <@ daterange(a.valid_from, a.valid_to, '[]')
      LEFT JOIN persons p ON p.organization_id = e.organization_id AND p.id = e.person_id
      WHERE e.organization_id = ${c.organizationId}::uuid
        ${legalEntityId ? Prisma.sql`AND m.legal_entity_id = ${legalEntityId}::uuid` : Prisma.empty}
        ${ids ? Prisma.sql`AND e.id = ANY(${ids}::uuid[])` : Prisma.empty}
        ${scopedOnly ? Prisma.sql`AND (${inScope})` : Prisma.empty}
      ORDER BY e.given_name, e.family_name NULLS FIRST, e.id
      LIMIT ${MAX}`;
    const org = { organizationId: c.organizationId };
    const uniq = (f: (r: (typeof rows)[number]) => string | null) => [...new Set(rows.map(f).filter((x): x is string => Boolean(x)))];
    const [locs, depts, desigs, ents, mgrs] = await Promise.all([
      tx.location.findMany({ where: { ...org, id: { in: uniq((r) => r.location_id) } }, select: { id: true, name: true } }),
      tx.department.findMany({ where: { ...org, id: { in: uniq((r) => r.department_id) } }, select: { id: true, name: true, path: true } }),
      tx.designation.findMany({ where: { ...org, id: { in: uniq((r) => r.designation_id) } }, select: { id: true, name: true } }),
      tx.legalEntity.findMany({ where: { ...org, id: { in: uniq((r) => r.legal_entity_id) } }, select: { id: true, name: true } }),
      tx.employee.findMany({ where: { ...org, id: { in: uniq((r) => r.manager_employee_id) } }, select: { id: true, givenName: true, familyName: true, preferredName: true } }),
    ]);
    const name = (list: { id: string; name: string }[]) => new Map(list.map((x) => [x.id, x.name]));
    const [L, D, G, E] = [name(locs), name(depts), name(desigs), name(ents)];
    const M = new Map(mgrs.map((m) => [m.id, displayName(m)]));
    // The materialised path ("/root/.../self/") names every department above.
    const pathIds = new Map(depts.map((d) => [d.id, d.path.split('/').filter(Boolean)]));
    const above = [...new Set([...pathIds.values()].flat())].filter((id) => !D.has(id));
    for (const a of await tx.department.findMany({ where: { ...org, id: { in: above } }, select: { id: true, name: true } })) D.set(a.id, a.name);
    const ref = (m: Map<string, string>, id: string | null) => (id ? { id, name: m.get(id) ?? null } : null);
    // Item 106: the person's phone (a copy of the personal phone) follows field access per row, in the list and its export.
    const gates = await this.fieldAccess.gates(tx, c, v, rows.filter((r) => r.phone !== null).map((r) => r.id));
    const phoneOf = (r: (typeof rows)[number]) => {
      if (r.phone === null) return null;
      const l = gates.get(r.id)?.('personalPhone', 'view') ?? 'view';
      return l === 'hidden' ? null : l === 'masked' ? maskFor('personalPhone', r.phone) : r.phone;
    };
    return rows.map((r) => ({
      id: r.id,
      kind: 'employee' as const,
      name: displayName({ givenName: r.given_name, familyName: r.family_name, preferredName: r.preferred_name }),
      designation: G.get(r.designation_id) ?? null,
      department: ref(D, r.department_id),
      departmentPath: (pathIds.get(r.department_id) ?? [r.department_id]).map((id) => D.get(id)).filter((n): n is string => Boolean(n)),
      location: ref(L, r.location_id),
      legalEntity: ref(E, r.legal_entity_id),
      manager: ref(M, r.manager_employee_id),
      workEmail: r.work_email,
      ...(r.in_scope
        ? { employeeCode: r.employee_code, joinedOn: isoDate(r.joined_on), status: (r.notice || r.period_status === 'notice' ? 'Notice period' : r.paused ? 'Paused' : r.on_leave ? 'On leave' : r.period_status === 'probation' ? 'Probation' : 'Active') as Status }
        : {}),
      ...(phoneOf(r) !== null ? { phone: phoneOf(r) } : {}),
    }));
  }

  /** Persons among these deployments who have no employee record (counted once each). */
  private async contractOnlyPersons(tx: Tx, c: CompanyContext, deploymentIds: string[]): Promise<number> {
    if (!deploymentIds.length) return 0;
    const [r] = await tx.$queryRaw<{ n: number }[]>`
      SELECT count(DISTINCT d.person_id)::int AS n FROM contract_deployments d
      WHERE d.organization_id = ${c.organizationId}::uuid AND d.id = ANY(${deploymentIds}::uuid[])
        AND NOT EXISTS (SELECT 1 FROM employees e WHERE e.organization_id = d.organization_id AND e.person_id = d.person_id)`;
    return r?.n ?? 0;
  }

  /** CL-2: contract workers deployed or waiting for approval today, at the entity's sites when one is chosen. */
  private async contractWorkerRows(tx: Tx, c: CompanyContext, legalEntityId: string | null): Promise<WorkforceRow[]> {
    const org = c.organizationId;
    const today = new Date(`${todayIst()}T00:00:00Z`);
    const sites = legalEntityId ? (await tx.location.findMany({ where: { organizationId: org, legalEntityId }, select: { id: true } })).map((l) => l.id) : null;
    const list = await tx.contractDeployment.findMany({ where: { organizationId: org, status: { in: ['pending', 'deployed'] }, OR: [{ toOn: null }, { toOn: { gte: today } }], ...(sites ? { locationId: { in: sites } } : {}) }, take: MAX });
    const [persons, agencies, locs] = await Promise.all([
      tx.person.findMany({ where: { organizationId: org, id: { in: [...new Set(list.map((d) => d.personId))] } }, select: { id: true, givenName: true, familyName: true } }),
      tx.agency.findMany({ where: { organizationId: org, id: { in: [...new Set(list.map((d) => d.agencyId))] } }, select: { id: true, name: true } }),
      tx.location.findMany({ where: { organizationId: org, id: { in: [...new Set(list.map((d) => d.locationId))] } }, select: { id: true, name: true, legalEntityId: true } }),
    ]);
    const ents = new Map((await tx.legalEntity.findMany({ where: { organizationId: org, id: { in: [...new Set(locs.map((l) => l.legalEntityId))] } }, select: { id: true, name: true } })).map((e) => [e.id, e.name]));
    const SKILL: Record<string, string> = { unskilled: 'Unskilled', semi_skilled: 'Semi-skilled', skilled: 'Skilled', highly_skilled: 'Highly skilled' };
    return list
      .map((d) => {
        const p = persons.find((x) => x.id === d.personId);
        const l = locs.find((x) => x.id === d.locationId);
        return {
          id: d.id,
          kind: 'contract_worker' as const,
          name: p ? [p.givenName, p.familyName].filter(Boolean).join(' ') : 'Contract worker',
          designation: `Contract worker · ${SKILL[d.skill] ?? d.skill}`,
          department: null,
          location: l ? { id: l.id, name: l.name } : null,
          legalEntity: l ? { id: l.legalEntityId, name: ents.get(l.legalEntityId) ?? null } : null,
          manager: null,
          workEmail: null,
          joinedOn: isoDate(d.fromOn),
          via: agencies.find((a) => a.id === d.agencyId)?.name ?? null,
          deployment: d.status === 'deployed' ? ('Deployed' as const) : ('Pending approval' as const),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  private async consultantRows(tx: Tx, c: CompanyContext, legalEntityId: string | null, ids: string[] | null): Promise<WorkforceRow[]> {
    const list = await tx.consultant.findMany({
      where: { organizationId: c.organizationId, status: 'active', ...(legalEntityId ? { legalEntityId } : {}), ...(ids ? { id: { in: ids } } : {}) },
      select: { id: true, name: true, kind: true, email: true, legalEntityId: true },
      orderBy: { name: 'asc' },
      take: MAX,
    });
    const ents = new Map((await tx.legalEntity.findMany({ where: { organizationId: c.organizationId, id: { in: [...new Set(list.map((k) => k.legalEntityId))] } }, select: { id: true, name: true } })).map((e) => [e.id, e.name]));
    return list.map((k) => ({
      id: k.id,
      kind: 'consultant' as const,
      name: k.name,
      designation: k.kind === 'firm' ? 'Consulting firm' : 'Consultant',
      department: null,
      location: null,
      legalEntity: { id: k.legalEntityId, name: ents.get(k.legalEntityId) ?? null },
      manager: null,
      workEmail: k.email,
      via: k.kind === 'firm' ? k.name : null,
    }));
  }

  /** CSV of the rows the person can see (all, or the selected ones), with only the fields they can see; recorded. */
  export(ctx: TenantContext, user: RequestUser, dto: { legalEntityId?: string | null; ids?: string[]; columns: ExportColumn[]; format?: 'csv' | 'xlsx' }): Promise<Buffer> {
    return this.history.viewer(user).then((v) =>
      this.history.run(ctx, async (tx, c) => {
        if (!has(v, 'employee.profile.view')) throw new ForbiddenException('Exporting the directory is for HR.');
        const entity = dto.legalEntityId ?? null;
        const reach = v.actingForOther ? [] : await this.consultantEntities(tx, c, user);
        const k = reach.length ? await withPayScope(tx, reach, () => this.consultantRows(tx, c, entity, dto.ids ?? null)) : [];
        const own = await this.history.ownEmployeeId(tx, c, v);
        const rows = [...(await this.employeeRows(tx, c, v, await entityDays(tx, c.organizationId), entity, dto.ids ?? null, !own)), ...k];
        const cell: Record<ExportColumn, (r: WorkforceRow) => string> = {
          name: (r) => r.name,
          designation: (r) => r.designation ?? '',
          department: (r) => r.department?.name ?? '',
          location: (r) => r.location?.name ?? '',
          legalEntity: (r) => r.legalEntity?.name ?? '',
          manager: (r) => r.manager?.name ?? '',
          email: (r) => r.workEmail ?? '',
          code: (r) => r.employeeCode ?? '',
          joined: (r) => r.joinedOn ?? '',
          status: (r) => r.status ?? '',
          phone: (r) => r.phone ?? '',
        };
        const HEAD: Record<ExportColumn, string> = { name: 'Name', designation: 'Designation', department: 'Department', location: 'Location', legalEntity: 'Legal entity', manager: 'Manager', email: 'Work email', code: 'ID', joined: 'Joined', status: 'Status', phone: 'Phone' };
        await audit(tx, c, 'people.directory.exported', 'directory', 'people.directory', { rows: rows.length, columns: dto.columns, legalEntityId: entity, selected: Boolean(dto.ids), format: dto.format ?? 'csv' });
        if (dto.format === 'xlsx') {
          // Cells are written as text values, never formulas.
          const book = new ExcelJS.Workbook();
          const sheet = book.addWorksheet('Directory');
          sheet.addRow(dto.columns.map((k) => HEAD[k]));
          for (const r of rows) sheet.addRow(dto.columns.map((k) => cell[k](r)));
          sheet.getRow(1).font = { bold: true };
          return Buffer.from(await book.xlsx.writeBuffer());
        }
        // Quote every cell, and neutralise spreadsheet formulas (CSV injection, OWASP). A plain number (a +91 phone) is
        // not a formula and stays as it is.
        const esc = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) && !/^[+-]?\d[\d .]*$/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
        return Buffer.from([dto.columns.map((k) => esc(HEAD[k])).join(','), ...rows.map((r) => dto.columns.map((k) => esc(cell[k](r))).join(','))].join('\r\n'), 'utf8');
      }),
    );
  }

  // ---------------- saved views ----------------

  private views(ctx: TenantContext, user: RequestUser) {
    if (!user.userId) throw new ForbiddenException('Sign in to save views.');
    return { c: ctx, me: user.userId };
  }

  listViews(ctx: TenantContext, user: RequestUser) {
    const { me } = this.views(ctx, user);
    return this.history.run(ctx, (tx, c) =>
      tx.savedView.findMany({ where: { organizationId: c.organizationId, page: 'people.directory', OR: [{ ownerUserId: me }, { shared: true }] }, orderBy: { name: 'asc' }, select: { id: true, name: true, shared: true, state: true, ownerUserId: true } }),
    ).then((list) => list.map(({ ownerUserId, ...x }) => ({ ...x, mine: ownerUserId === me })));
  }

  createView(ctx: TenantContext, user: RequestUser, dto: { name: string; shared: boolean; state: Record<string, unknown> }) {
    const { me } = this.views(ctx, user);
    if (user.actingSuperAdmin || user.impersonatorUserId) throw new ForbiddenException('Not available while acting for someone else');
    return this.history.viewer(user).then((v) =>
      this.history.run(ctx, async (tx, c) => {
        // A shared view shows in every colleague's View menu, so only HR may share one.
        if (dto.shared && !has(v, 'employee.profile.view')) throw new ForbiddenException('Only HR can share a view with everyone.');
        const row = await tx.savedView.create({ data: { organizationId: c.organizationId, ownerUserId: me, page: 'people.directory', name: dto.name.trim(), shared: dto.shared, state: dto.state as Prisma.InputJsonValue }, select: { id: true, name: true, shared: true, state: true } });
        if (dto.shared) await audit(tx, c, 'people.directory.view_shared', 'saved_view', row.id, { name: row.name });
        return { ...row, mine: true };
      }),
    );
  }

  deleteView(ctx: TenantContext, user: RequestUser, id: string) {
    const { me } = this.views(ctx, user);
    return this.history.run(ctx, async (tx, c) => {
      const { count } = await tx.savedView.deleteMany({ where: { id, organizationId: c.organizationId, ownerUserId: me } });
      if (!count) throw new NotFoundException('No such view of yours.');
      return { deleted: true };
    });
  }

  // ---------------- monthly snapshots ----------------

  /** This month's counts for the company and each entity (the last run in the month stands for the month). */
  snapshot(org: string): Promise<number> {
    return this.tenantPrisma.forTenant({ organizationId: org, isSuperAdmin: false }, async (tx) => {
      const days = await entityDays(tx as unknown as Tx, org);
      const entities = await tx.legalEntity.findMany({ where: { organizationId: org, archivedAt: null }, select: { id: true } });
      // The job counts every consultant: the pay guard is opened to all of the company's entities for this read only.
      const all = (await tx.legalEntity.findMany({ where: { organizationId: org }, select: { id: true } })).map((e) => e.id);
      let n = 0;
      for (const entity of [null, ...entities.map((e) => e.id)]) {
        // Each entity's month follows its own date; the whole company's follows India time.
        const month = monthStart((entity && days.get(entity)) || todayIst());
        const k = await withPayScope(tx as unknown as Tx, all, () => this.counts(tx as unknown as Tx, org, days, entity));
        await tx.$executeRaw`
          INSERT INTO workforce_snapshots (organization_id, legal_entity_id, month, employees, consultants, persons, employee_persons)
          VALUES (${org}::uuid, ${entity}::uuid, ${month}::date, ${k.employees}, ${k.consultants}, ${k.persons}, ${k.employeePersons})
          ON CONFLICT (organization_id, COALESCE(legal_entity_id, '00000000-0000-0000-0000-000000000000'::uuid), month)
          DO UPDATE SET employees = EXCLUDED.employees, consultants = EXCLUDED.consultants, persons = EXCLUDED.persons,
                        employee_persons = EXCLUDED.employee_persons, taken_at = now()`;
        n++;
      }
      return n;
    });
  }
}
