import { BadRequestException } from '@nestjs/common';
import type { Tx } from '../org-structure/org-structure.service';
import { evaluate, type FieldDef, type Group, type RecordValues } from '../rules-engine/conditions';
import { explain, type WhyStep } from './why';

// Platform tools group 3 part 2 (PLT-34, PLT-36): validation rules on People records and the lookup tables they read,
// on the P19 rule language (data, never code: parseGroup checks a rule against these allow-listed fields when it is
// saved, evaluate reads it; no eval). Only org-structure fields and the joining date are offered, never statutory or
// personal fields, so a rule can never block a statutory correction. Bounded: at most MAX_RULES active rules per
// record type, each within the language's own size and depth limits (conditions LIMITS).
export const EMPLOYEE_RECORD = 'people.employee';
export const MAX_RULES = 50;
export const KEY_FIELDS = ['location', 'department', 'grade', 'designation', 'employment_type'] as const;
export type KeyField = (typeof KEY_FIELDS)[number];
export const KEY_FIELD_LABEL: Record<KeyField, string> = { location: 'Location', department: 'Department', grade: 'Grade', designation: 'Designation', employment_type: 'Employment type' };
/** The record property each key field is read from (the rule's own field key is the key field itself, snake_case). */
const VALUE_KEY: Record<KeyField, string> = { location: 'locationId', department: 'departmentId', grade: 'gradeId', designation: 'designationId', employment_type: 'employmentTypeId' };

export interface EmployeeValues {
  joinedOn: string | null;
  locationId?: string | null;
  departmentId?: string | null;
  gradeId?: string | null;
  designationId?: string | null;
  employmentTypeId?: string | null;
}
export type ValidationAction = { type: 'validate'; mode: 'block' | 'warn'; message: string };

/** The lookup field a rule reads: "<table> (by <key>)", keyed lk_<table id without dashes>. */
export const lookupKey = (tableId: string) => `lk_${tableId.replace(/-/g, '')}`;

/** Each key field's choices for the company (live ids, names). */
export async function keyChoices(tx: Tx, org: string, f: KeyField): Promise<{ value: string; label: string }[]> {
  const where = { organizationId: org };
  const rows: { id: string; name: string }[] =
    f === 'location'
      ? await tx.location.findMany({ where, select: { id: true, name: true }, orderBy: { name: 'asc' }, take: 500 })
      : f === 'department'
        ? await tx.department.findMany({ where, select: { id: true, name: true }, orderBy: { name: 'asc' }, take: 500 })
        : f === 'grade'
          ? await tx.grade.findMany({ where, select: { id: true, name: true }, orderBy: { name: 'asc' }, take: 500 })
          : f === 'designation'
            ? await tx.designation.findMany({ where, select: { id: true, name: true }, orderBy: { name: 'asc' }, take: 500 })
            : await tx.employmentType.findMany({ where, select: { id: true, name: true }, orderBy: { name: 'asc' }, take: 500 });
  return rows.map((r) => ({ value: r.id, label: r.name }));
}

/** The allow-listed fields of an employee record, with one field per lookup table. */
export async function employeeFields(tx: Tx, org: string): Promise<FieldDef[]> {
  const fields: FieldDef[] = [{ key: 'joined_on', label: 'Joining date', type: 'date' }];
  for (const f of KEY_FIELDS) fields.push({ key: f, label: KEY_FIELD_LABEL[f], type: 'choice', options: await keyChoices(tx, org, f) });
  const tables = await tx.lookupTable.findMany({ where: { organizationId: org }, orderBy: { name: 'asc' }, take: 100 });
  for (const t of tables) fields.push({ key: lookupKey(t.id), label: `${t.name} (by ${KEY_FIELD_LABEL[t.keyField as KeyField].toLowerCase()})`, type: t.valueType === 'number' ? 'number' : 'text' });
  return fields;
}

/** A record's values, each lookup table read for the record's key on its date (the row in force that day). */
export async function employeeValues(tx: Tx, org: string, v: EmployeeValues, on: string): Promise<RecordValues> {
  return (await lookupsOn(tx, org, on))(v);
}

/** Every lookup table's rows in force on a date, read once; the returned function fills a record's values in memory. */
export async function lookupsOn(tx: Tx, org: string, on: string): Promise<(v: EmployeeValues) => RecordValues> {
  const day = new Date(`${on}T00:00:00Z`);
  const tables = await tx.lookupTable.findMany({ where: { organizationId: org }, take: 100 });
  const rows = tables.length ? await tx.lookupRow.findMany({ where: { organizationId: org, tableId: { in: tables.map((t) => t.id) }, validFrom: { lte: day }, OR: [{ validTo: null }, { validTo: { gte: day } }] }, orderBy: { validFrom: 'asc' } }) : [];
  const inForce = new Map<string, string>(); // later valid-from wins (ordered ascending)
  for (const r of rows) inForce.set(`${r.tableId}|${r.keyId}`, r.value);
  return (v) => {
    const out: Record<string, string | number | null> = { joined_on: v.joinedOn };
    for (const f of KEY_FIELDS) out[f] = (v as unknown as Record<string, string | null | undefined>)[VALUE_KEY[f]] ?? null;
    for (const t of tables) {
      const keyId = out[t.keyField];
      const value = typeof keyId === 'string' ? inForce.get(`${t.id}|${keyId}`) : undefined;
      out[lookupKey(t.id)] = value === undefined ? null : t.valueType === 'number' ? Number(value) : value;
    }
    return out;
  };
}

export interface Finding {
  ruleId: string;
  version: number;
  steps: WhyStep[];
  name: string;
  mode: 'block' | 'warn';
  message: string;
}

/** The active validation rules a record breaks (block and warn), in their order. */
export async function checkEmployee(tx: Tx, org: string, v: EmployeeValues, on: string): Promise<Finding[]> {
  const rules = await tx.rule.findMany({ where: { organizationId: org, kind: 'validation', recordType: EMPLOYEE_RECORD, status: 'active' }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }], take: MAX_RULES });
  if (!rules.length) return [];
  const versions = await tx.ruleVersion.findMany({ where: { organizationId: org, OR: rules.map((r) => ({ ruleId: r.id, version: r.currentVersion })) } });
  const fields = await employeeFields(tx, org);
  const values = await employeeValues(tx, org, v, on);
  const out: Finding[] = [];
  for (const r of rules) {
    const ver = versions.find((x) => x.ruleId === r.id);
    if (!ver) continue;
    const action = (ver.actions as unknown as ValidationAction[])[0];
    // A rule's condition describes the invalid record ("when this is true"): a pass is a finding.
    if (!action) continue;
    const e = evaluate(ver.condition as unknown as Group, values, fields);
    // PLT-37: the trace in words for the Why panel (the values are the ones HR entered, so they are shown).
    if (e.pass) out.push({ ruleId: r.id, version: ver.version, steps: explain(e.trace, fields), name: r.name, mode: action.mode, message: action.message });
  }
  return out;
}

/**
 * At save: a blocking finding refuses the save unless HR gives an override reason (at least 10 characters; the
 * caller audits it). Warnings never stop it; they are returned for the screen.
 */
export async function enforceEmployee(tx: Tx, org: string, v: EmployeeValues, on: string, overrideReason: string | null | undefined): Promise<{ warnings: Finding[]; overridden: Finding[] }> {
  const found = await checkEmployee(tx, org, v, on);
  const blocks = found.filter((f) => f.mode === 'block');
  if (blocks.length && !(overrideReason && overrideReason.trim().length >= 10)) {
    throw new BadRequestException({ statusCode: 400, code: 'VALIDATION_RULE', message: blocks.map((b) => b.message).join(' '), rules: blocks.map((b) => ({ id: b.ruleId, name: b.name })), why: blocks.map((b) => ({ result: `Stopped by "${b.name}": ${b.message}`, steps: [...b.steps, { kind: 'rule', text: 'Its conditions hold, so the rule stops the save.' }], ruleName: b.name, ruleVersion: `v${b.version}`, effective: on })) });
  }
  return { warnings: found.filter((f) => f.mode === 'warn'), overridden: blocks };
}
