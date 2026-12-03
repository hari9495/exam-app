import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService, PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { buildViewer, inScopeSql, type ScopeUser, type Viewer } from '../access/scope';
import { CompanyContext, Tx, inCompany } from '../org-structure/org-structure.service';
import { todayIst } from '../org-structure/org-validation';
import { RuleError, evaluate, parseGroup, type Group } from '../rules-engine/conditions';
import { EMPLOYEE_RECORD, KEY_FIELDS, KEY_FIELD_LABEL, MAX_RULES, employeeFields, keyChoices, lookupsOn, lookupKey, type KeyField, type ValidationAction } from './validation-core';

// Platform tools group 3 part 2 (PLT-34 lookup tables, PLT-36 validation rules) for System admins (org.settings.manage).
// Lookup tables: a People field (location, department, grade, designation or employment type) to a value, each row
// dated; a new row for a key ends the open one the day before. Validation rules: on the employee record (new joiners
// first), "when this is true" on the allow-listed fields and lookups, Block or Warn with a message; Block can be
// overridden by HR with a reason (audited). Every write is audited; the rule language is data (parseGroup), never code.
const iso = (d: Date) => d.toISOString().slice(0, 10);
const day = (s: string) => new Date(`${s}T00:00:00Z`);
const addDays = (s: string, n: number) => iso(new Date(day(s).getTime() + n * 86_400_000));
/** The longest a "records that fail today" scan runs before it stops and reports what it counted. */
const SCAN_MS = 3000;
/** Notice of change before a change in conditions of service takes effect (IR Code 2020 s. 40; ID Act s. 9A). */
const NOTICE_DAYS = 21;
const KEY_COLUMN: Record<KeyField, string> = { location: 'location_id', department: 'department_id', grade: 'grade_id', designation: 'designation_id', employment_type: 'employment_type_id' };
type RowInput = { keyId: string; value: string; validFrom: string; noticeIssuedOn?: string; noticeRef?: string };
const audit = (tx: Tx, c: CompanyContext, action: string, entityType: string, entityId: string, metadata: Record<string, unknown>) =>
  AuditService.recordIn(tx, c, { actorUserId: c.userId ?? null, action, entityType, entityId, metadata });

export interface LookupTableInput {
  name: string;
  keyField: KeyField;
  valueLabel: string;
  valueType: 'number' | 'text';
}
export interface ValidationInput {
  name: string;
  condition: unknown;
  message: string;
  mode: 'block' | 'warn';
}

@Injectable()
export class LookupsValidationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
  ) {}

  /** Whose names and counts the reader may see (employee.profile.view and its scope; HR sees everyone). */
  viewer(user: ScopeUser): Promise<Viewer> {
    return buildViewer(this.prisma, this.tenantPrisma, user, ['employee.profile.view']);
  }

  // ------------------------------------------------------------------------------------------ lookup tables

  /** The rules that read a table (their current condition names its field). */
  private async usedBy(tx: Tx, org: string, tableIds: string[]) {
    const rules = await tx.rule.findMany({ where: { organizationId: org, kind: 'validation', status: { not: 'retired' } }, take: MAX_RULES * 2 });
    const versions = rules.length ? await tx.ruleVersion.findMany({ where: { organizationId: org, OR: rules.map((r) => ({ ruleId: r.id, version: r.currentVersion })) } }) : [];
    const out = new Map<string, { id: string; name: string; status: string }[]>();
    for (const id of tableIds) {
      const key = lookupKey(id);
      out.set(id, rules.filter((r) => JSON.stringify(versions.find((v) => v.ruleId === r.id)?.condition ?? null).includes(`"${key}"`)).map((r) => ({ id: r.id, name: r.name, status: r.status })));
    }
    return out;
  }

  listTables(ctx: TenantContext) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const tables = await tx.lookupTable.findMany({ where: { organizationId: org }, orderBy: { name: 'asc' }, take: 100 });
      const counts = tables.length ? await tx.lookupRow.groupBy({ by: ['tableId'], where: { organizationId: org, tableId: { in: tables.map((t) => t.id) } }, _count: { _all: true } }) : [];
      const owners = new Map((await tx.user.findMany({ where: { organizationId: org, id: { in: tables.map((t) => t.ownerUserId).filter((x): x is string => Boolean(x)) } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
      const used = await this.usedBy(tx, org, tables.map((t) => t.id));
      return {
        keyFields: KEY_FIELDS.map((k) => ({ value: k, label: KEY_FIELD_LABEL[k] })),
        tables: tables.map((t) => ({
          id: t.id,
          name: t.name,
          keyField: t.keyField,
          keyLabel: KEY_FIELD_LABEL[t.keyField as KeyField],
          valueLabel: t.valueLabel,
          valueType: t.valueType,
          rows: counts.find((x) => x.tableId === t.id)?._count._all ?? 0,
          usedBy: (used.get(t.id) ?? []).map((r) => r.name),
          updated: t.updatedAt,
          owner: (t.ownerUserId && owners.get(t.ownerUserId)) || '',
          version: t.version,
        })),
      };
    });
  }

  createTable(ctx: TenantContext, input: LookupTableInput) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      if (await tx.lookupTable.findFirst({ where: { organizationId: org, name: input.name.trim() }, select: { id: true } })) throw new ConflictException('A lookup table with this name exists. Pick another name.');
      if ((await tx.lookupTable.count({ where: { organizationId: org } })) >= 100) throw new ConflictException('A company keeps up to 100 lookup tables.');
      const t = await tx.lookupTable.create({ data: { organizationId: org, name: input.name.trim(), keyField: input.keyField, valueLabel: input.valueLabel.trim(), valueType: input.valueType, ownerUserId: c.userId ?? null } });
      await audit(tx, c, 'lookup.table.created', 'lookup_table', t.id, { name: t.name, keyField: t.keyField });
      return { id: t.id };
    });
  }

  private async table(tx: Tx, org: string, id: string) {
    const t = await tx.lookupTable.findFirst({ where: { organizationId: org, id } });
    if (!t) throw new NotFoundException('No such lookup table.');
    return t;
  }

  getTable(ctx: TenantContext, id: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const t = await this.table(tx, org, id);
      const keys = await keyChoices(tx, org, t.keyField as KeyField);
      const names = new Map(keys.map((k) => [k.value, k.label]));
      const rows = await tx.lookupRow.findMany({ where: { organizationId: org, tableId: id }, orderBy: [{ validFrom: 'desc' }], take: 2000 });
      const history = await tx.auditLog.findMany({ where: { organizationId: org, entityType: 'lookup_table', entityId: id }, orderBy: { createdAt: 'desc' }, take: 50 });
      const actors = new Map((await tx.user.findMany({ where: { organizationId: org, id: { in: history.map((h) => h.actorUserId).filter((x): x is string => Boolean(x)) } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
      return {
        id: t.id,
        name: t.name,
        keyField: t.keyField,
        keyLabel: KEY_FIELD_LABEL[t.keyField as KeyField],
        valueLabel: t.valueLabel,
        valueType: t.valueType,
        version: t.version,
        keys,
        today: todayIst(),
        rows: rows.map((r) => ({ id: r.id, keyId: r.keyId, key: names.get(r.keyId) ?? 'Removed', value: r.value, validFrom: iso(r.validFrom), validTo: r.validTo ? iso(r.validTo) : null })),
        usedBy: (await this.usedBy(tx, org, [id])).get(id) ?? [],
        history: history.map((h) => ({ id: h.id, action: h.action, by: (h.actorUserId && actors.get(h.actorUserId)) || 'System', at: h.createdAt, metadata: h.metadataJson })),
      };
    });
  }

  /** The checks a new row passes (the key is the company's, the value fits the table), and the value in force before. */
  private async rowCheck(tx: Tx, org: string, id: string, input: RowInput) {
    const t = await this.table(tx, org, id);
    const keys = await keyChoices(tx, org, t.keyField as KeyField);
    const key = keys.find((k) => k.value === input.keyId);
    if (!key) throw new BadRequestException(`Pick a ${KEY_FIELD_LABEL[t.keyField as KeyField].toLowerCase()} of this company.`);
    const value = input.value.trim();
    if (!value) throw new BadRequestException('Enter a value.');
    if (t.valueType === 'number' && !/^-?\d{1,12}(\.\d{1,4})?$/.test(value)) throw new BadRequestException(`${t.valueLabel} is a number, such as 2000 or 12.5.`);
    const before = await tx.lookupRow.findFirst({ where: { organizationId: org, tableId: id, keyId: input.keyId, validFrom: { lt: day(input.validFrom) } }, orderBy: { validFrom: 'desc' } });
    const old = before && (!before.validTo || iso(before.validTo) >= addDays(input.validFrom, -1)) ? before.value : null;
    // PLT-44: lowering a number people get is a change in their conditions of service (notice first).
    const lowers = t.valueType === 'number' && old !== null && Number(value) < Number(old);
    return { t, key, value, old, lowers };
  }

  /** The current employees who hold a key on a date: those in the viewer's scope (named), and how many in all. */
  private async holders(tx: Tx, c: CompanyContext, v: Viewer, keyField: KeyField, keyId: string, on: string) {
    const col = Prisma.raw(`a.${KEY_COLUMN[keyField]}`);
    const scope = inScopeSql(c, v, 'employee.profile.view', Prisma.sql`e.id`, Prisma.sql`${on}::date`, null);
    const rows = await tx.$queryRaw<{ id: string; name: string; department: string | null; visible: boolean }[]>`
      SELECT e.id::text, concat_ws(' ', coalesce(e.preferred_name, e.given_name), e.family_name) AS name, d.name AS department, (${scope}) AS visible
      FROM employees e
      JOIN employee_assignments a ON a.organization_id = e.organization_id AND a.employee_id = e.id AND a.superseded_at IS NULL AND ${on}::date <@ daterange(a.valid_from, a.valid_to, '[]')
      JOIN employments m ON m.organization_id = e.organization_id AND m.id = a.employment_id AND (m.exited_on IS NULL OR m.exited_on >= ${on}::date)
      LEFT JOIN departments d ON d.organization_id = e.organization_id AND d.id = a.department_id
      WHERE e.organization_id = ${c.organizationId}::uuid AND ${col} = ${keyId}::uuid
      ORDER BY 2 LIMIT 2000`;
    return { visible: rows.filter((r) => r.visible), total: rows.length };
  }

  /**
   * PLT-33 impact preview of a new row (read only): who holds the key on its date, their value now and after, counted
   * and named only within the viewer's employee scope; PLT-44 whether a notice is needed and the earliest date.
   */
  impact(ctx: TenantContext, viewer: Viewer, id: string, input: RowInput) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const { t, key, value, old, lowers } = await this.rowCheck(tx, c.organizationId, id, input);
      const people = await this.holders(tx, c, viewer, t.keyField as KeyField, input.keyId, input.validFrom);
      return {
        subject: `${t.name}: ${key.label} from ${input.validFrom}`,
        valueLabel: t.valueLabel,
        inScope: people.visible.length,
        rows: people.visible.slice(0, 200).map((p) => ({ id: p.id, name: p.name, department: p.department ?? '', oldValue: old ?? 'None', newValue: value })),
        notice: { required: lowers && people.total > 0, workersAffected: people.visible.length, periodDays: NOTICE_DAYS, earliestIfIssuedToday: addDays(todayIst(), NOTICE_DAYS) },
      };
    });
  }

  /** A row for a key from a date: the open row for that key ends the day before (history is kept). */
  addRow(ctx: TenantContext, viewer: Viewer, id: string, input: RowInput) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const { t, value, lowers } = await this.rowCheck(tx, org, id, input);
      if ((await tx.lookupRow.count({ where: { organizationId: org, tableId: id } })) >= 2000) throw new ConflictException('A lookup table keeps up to 2,000 rows.');
      const rows = await tx.lookupRow.findMany({ where: { organizationId: org, tableId: id, keyId: input.keyId }, orderBy: { validFrom: 'desc' } });
      if (rows.some((r) => iso(r.validFrom) >= input.validFrom)) throw new ConflictException('This key already has a row from this date or later. Add a later date, or change that row.');
      const ref = input.noticeRef?.trim() || null;
      const issued = input.noticeIssuedOn ?? null;
      const needsNotice = lowers && (await this.holders(tx, c, viewer, t.keyField as KeyField, input.keyId, input.validFrom)).total > 0;
      if (needsNotice && !ref) {
        if (!issued) throw new BadRequestException({ statusCode: 400, code: 'NOTICE_REQUIRED', message: `This lowers ${t.valueLabel} for people who have it. Issue a notice of change first (the change can apply ${NOTICE_DAYS} days after it), or record the settlement or award it is made under.` });
        if (issued > todayIst()) throw new BadRequestException('The notice date cannot be in the future.');
        const earliest = addDays(issued, NOTICE_DAYS);
        if (input.validFrom < earliest) throw new BadRequestException({ statusCode: 400, code: 'NOTICE_REQUIRED', message: `The notice period runs until ${earliest}. Choose ${earliest} or later.`, earliest });
      }
      const open = rows.find((r) => !r.validTo);
      if (open) await tx.lookupRow.update({ where: { id: open.id }, data: { validTo: day(addDays(input.validFrom, -1)) } });
      const row = await tx.lookupRow.create({ data: { organizationId: org, tableId: id, keyId: input.keyId, value, validFrom: day(input.validFrom), noticeIssuedOn: needsNotice && !ref && issued ? day(issued) : null, noticeRef: needsNotice ? ref : null, createdBy: c.userId ?? null } });
      await tx.lookupTable.update({ where: { id }, data: { version: { increment: 1 }, updatedAt: new Date() } });
      await audit(tx, c, 'lookup.row.added', 'lookup_table', id, { rowId: row.id, keyId: input.keyId, value, validFrom: input.validFrom, endedRowId: open?.id ?? null, noticeNeeded: needsNotice, noticeIssuedOn: row.noticeIssuedOn ? iso(row.noticeIssuedOn) : null, noticeRef: row.noticeRef });
      return { id: row.id };
    });
  }

  // ------------------------------------------------------------------------------------------ validation rules

  private async check(tx: Tx, org: string, input: ValidationInput) {
    const fields = await employeeFields(tx, org);
    try {
      return { condition: parseGroup(input.condition, fields), fields };
    } catch (e) {
      if (e instanceof RuleError) throw new BadRequestException(e.message);
      throw e;
    }
  }

  /**
   * The current employees in the reader's scope that fail each condition today (listed, never blocked): a count and at
   * most `limit` names per condition. Bounded: 2000 employees, lookups read once, and the scan stops after SCAN_MS (counts so far).
   */
  private async invalid(tx: Tx, c: CompanyContext, viewer: Viewer, conditions: Group[], limit = 50) {
    const org = c.organizationId;
    const today = todayIst();
    const fields = await employeeFields(tx, org);
    const valuesOf = await lookupsOn(tx, org, today);
    const rows = await tx.$queryRaw<{ id: string; name: string; code: string | null; joinedOn: Date; locationId: string | null; departmentId: string | null; gradeId: string | null; designationId: string | null; employmentTypeId: string | null }[]>`
      SELECT e.id::text, concat_ws(' ', coalesce(e.preferred_name, e.given_name), e.family_name) AS name, m.employee_code::text AS code, m.joined_on AS "joinedOn",
             a.location_id::text AS "locationId", a.department_id::text AS "departmentId", a.grade_id::text AS "gradeId",
             a.designation_id::text AS "designationId", a.employment_type_id::text AS "employmentTypeId"
      FROM employees e
      JOIN employee_assignments a ON a.organization_id = e.organization_id AND a.employee_id = e.id AND a.superseded_at IS NULL AND ${today}::date <@ daterange(a.valid_from, a.valid_to, '[]')
      JOIN employments m ON m.organization_id = e.organization_id AND m.id = a.employment_id AND (m.exited_on IS NULL OR m.exited_on >= ${today}::date)
      WHERE e.organization_id = ${org}::uuid AND (${inScopeSql(c, viewer, 'employee.profile.view', Prisma.sql`e.id`, Prisma.sql`${today}::date`, null)})
      ORDER BY 2 LIMIT 2000`;
    const out = conditions.map(() => ({ count: 0, sample: [] as { id: string; name: string; value: string }[] }));
    const stopAt = Date.now() + SCAN_MS;
    for (const r of rows) {
      if (Date.now() > stopAt) break;
      const values = valuesOf({ ...r, joinedOn: iso(r.joinedOn) });
      conditions.forEach((g, i) => {
        if (!evaluate(g, values, fields).pass) return;
        out[i].count++;
        if (out[i].sample.length < limit) out[i].sample.push({ id: r.code ?? r.id.slice(0, 8), name: r.name, value: `Joined ${iso(r.joinedOn)}` });
      });
    }
    return out;
  }

  listRules(ctx: TenantContext, viewer: Viewer) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const rules = await tx.rule.findMany({ where: { organizationId: org, kind: 'validation', status: { not: 'retired' } }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }], take: MAX_RULES });
      const versions = rules.length ? await tx.ruleVersion.findMany({ where: { organizationId: org, OR: rules.map((r) => ({ ruleId: r.id, version: r.currentVersion })) } }) : [];
      const vs = rules.map((r) => versions.find((x) => x.ruleId === r.id)!);
      const inv = await this.invalid(tx, c, viewer, vs.map((v) => v.condition as unknown as Group), 0);
      const out = rules.map((r, i) => {
        const a = (vs[i].actions as unknown as ValidationAction[])[0];
        return { id: r.id, recordType: 'Employee', name: r.name, message: a?.message ?? '', mode: a?.mode ?? 'block', status: r.status, version: r.version, invalidExisting: inv[i].count };
      });
      return { rules: out, fields: await employeeFields(tx, org) };
    });
  }

  getRule(ctx: TenantContext, viewer: Viewer, id: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const r = await tx.rule.findFirst({ where: { organizationId: org, id, kind: 'validation' } });
      if (!r) throw new NotFoundException('No such validation rule.');
      const v = await tx.ruleVersion.findFirstOrThrow({ where: { organizationId: org, ruleId: id, version: r.currentVersion } });
      const a = (v.actions as unknown as ValidationAction[])[0];
      const [inv] = await this.invalid(tx, c, viewer, [v.condition as unknown as Group]);
      return { id: r.id, recordType: 'Employee', name: r.name, message: a?.message ?? '', mode: a?.mode ?? 'block', status: r.status, version: r.version, condition: v.condition, fields: await employeeFields(tx, org), invalidExisting: inv.count, invalid: inv.sample };
    });
  }

  /** A new rule starts as a draft; switching it on is a separate step (after looking at the records that fail). */
  createRule(ctx: TenantContext, input: ValidationInput) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      if ((await tx.rule.count({ where: { organizationId: org, kind: 'validation', status: { not: 'retired' } } })) >= MAX_RULES) throw new ConflictException(`A company keeps up to ${MAX_RULES} validation rules.`);
      const { condition } = await this.check(tx, org, input);
      const r = await tx.rule.create({ data: { organizationId: org, ownerModule: 'people', recordType: EMPLOYEE_RECORD, kind: 'validation', name: input.name.trim(), status: 'draft', createdBy: c.userId ?? null } });
      await tx.ruleVersion.create({ data: { organizationId: org, ruleId: r.id, version: 1, trigger: { type: 'save' }, condition: condition as never, actions: [{ type: 'validate', mode: input.mode, message: input.message.trim() }] as never, createdBy: c.userId ?? null } });
      await audit(tx, c, 'validation.rule.created', 'rule', r.id, { name: r.name, mode: input.mode });
      return { id: r.id, version: r.version };
    });
  }

  updateRule(ctx: TenantContext, id: string, version: number, input: ValidationInput) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const r = await tx.rule.findFirst({ where: { organizationId: org, id, kind: 'validation' } });
      if (!r) throw new NotFoundException('No such validation rule.');
      if (r.version !== version) throw new ConflictException('Someone changed this rule. Reload to see the latest.');
      const { condition } = await this.check(tx, org, input);
      const next = r.currentVersion + 1;
      await tx.ruleVersion.create({ data: { organizationId: org, ruleId: id, version: next, trigger: { type: 'save' }, condition: condition as never, actions: [{ type: 'validate', mode: input.mode, message: input.message.trim() }] as never, createdBy: c.userId ?? null } });
      const n = await tx.rule.updateMany({ where: { organizationId: org, id, version }, data: { name: input.name.trim(), currentVersion: next, version: { increment: 1 }, updatedAt: new Date() } });
      if (!n.count) throw new ConflictException('Someone changed this rule. Reload to see the latest.');
      await audit(tx, c, 'validation.rule.changed', 'rule', id, { version: next, mode: input.mode });
      return { id, version: version + 1 };
    });
  }

  setRuleStatus(ctx: TenantContext, id: string, version: number, status: 'active' | 'paused') {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const n = await tx.rule.updateMany({ where: { organizationId: org, id, kind: 'validation', version }, data: { status, version: { increment: 1 }, updatedAt: new Date() } });
      if (!n.count) {
        if (!(await tx.rule.findFirst({ where: { organizationId: org, id, kind: 'validation' }, select: { id: true } }))) throw new NotFoundException('No such validation rule.');
        throw new ConflictException('Someone changed this rule. Reload to see the latest.');
      }
      await audit(tx, c, `validation.rule.${status === 'active' ? 'on' : 'off'}`, 'rule', id, {});
      return { id, status, version: version + 1 };
    });
  }
}
