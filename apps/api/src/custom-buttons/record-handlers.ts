import { Injectable, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { CompanyContext, Tx } from '../org-structure/org-structure.service';
import { recentRecordIds, recordRef } from '../custom-objects/records.repository';
import { RuleError, type FieldDef } from '../rules-engine/conditions';
import { AutomationService, type Action, type Loaded, type RecordTypeHandler } from '../rules-engine/automation.service';

// Answer 3332 (1): people and custom object records as workflow record types, for custom buttons only. They have no
// events and no timers (only the 'manual' trigger starts them) and no module actions: a workflow on them uses the
// runner's condition, wait and approval steps and the engine's webhook. A webhook body is ids only; the fields come from
// what the person who pressed the button could see (custom-buttons.service keeps them on the run).

export const PERSON = 'person';
export const OBJECT_RECORD = 'object_record';

const noActions = (): Promise<Action> => {
  throw new RuleError('This record type has no actions of its own: use a webhook, an approval, a wait or a condition.');
};

abstract class ManualOnly implements Partial<RecordTypeHandler> {
  readonly triggers = [];
  fromEvent() {
    return null;
  }
  async system() {}
  parseAction = noActions;
  async execute(): Promise<string> {
    throw new Error('This record type has no actions of its own.');
  }
  async timeCandidates() {
    return [];
  }
  webhookBody(_l: Loaded, recordId: string) {
    return { recordId };
  }
  async tellAdmins() {}
}

@Injectable()
export class PersonRecordType extends ManualOnly implements RecordTypeHandler, OnModuleInit {
  readonly key = PERSON;
  readonly module = 'people';
  readonly label = 'Person';
  constructor(private readonly engine: AutomationService) {
    super();
  }
  onModuleInit() {
    this.engine.register(this);
  }
  async fields(): Promise<FieldDef[]> {
    return [
      { key: 'employee_code', label: 'Employee code', type: 'text' },
      { key: 'joined_on', label: 'Joined on', type: 'date' },
    ];
  }
  async load(tx: Tx, org: string, id: string): Promise<Loaded | null> {
    if (!(await tx.employee.findFirst({ where: { organizationId: org, id }, select: { id: true } }))) return null;
    const job = await tx.employment.findFirst({ where: { organizationId: org, employeeId: id }, orderBy: { joinedOn: 'desc' }, select: { employeeCode: true, joinedOn: true } });
    return { values: { employee_code: job?.employeeCode ?? null, joined_on: job?.joinedOn.toISOString().slice(0, 10) ?? null }, scopeId: null, hide: false, label: job?.employeeCode ?? 'A person' };
  }
  async recent(tx: Tx, org: string, _s: string | null, limit: number) {
    return (await tx.employee.findMany({ where: { organizationId: org }, select: { id: true }, orderBy: { createdAt: 'desc' }, take: limit })).map((e) => e.id);
  }
  async personOf(tx: Tx, org: string, id: string) {
    return (await tx.employee.findFirst({ where: { organizationId: org, id }, select: { personId: true } }))?.personId ?? null;
  }
}

@Injectable()
export class ObjectRecordType extends ManualOnly implements RecordTypeHandler, OnModuleInit {
  readonly key = OBJECT_RECORD;
  readonly module = 'custom_objects';
  readonly label = 'Custom object record';
  constructor(private readonly engine: AutomationService) {
    super();
  }
  onModuleInit() {
    this.engine.register(this);
  }
  /** A workflow on records is for one object. */
  async scopes(tx: Tx, org: string) {
    return (await tx.customObject.findMany({ where: { organizationId: org, status: 'active' }, select: { id: true, label: true }, orderBy: { label: 'asc' } })).map((o) => ({ id: o.id, name: o.label }));
  }
  async fields(): Promise<FieldDef[]> {
    return [];
  }
  // Item 103: custom_records only through the repository. The engine runs as the system for the company (no viewer),
  // so the scope predicate is TRUE, as for the other system paths of custom objects.
  private row(tx: Tx, org: string, id: string) {
    return recordRef(tx, { organizationId: org } as CompanyContext, id, Prisma.sql`TRUE`);
  }
  async load(tx: Tx, org: string, id: string): Promise<Loaded | null> {
    const r = await this.row(tx, org, id);
    return r ? { values: {}, scopeId: r.object_id, hide: false, label: 'A record' } : null;
  }
  async recent(tx: Tx, org: string, scopeId: string | null, limit: number) {
    if (!scopeId) return [];
    return recentRecordIds(tx, { organizationId: org } as CompanyContext, scopeId, Prisma.sql`TRUE`, limit);
  }
  async personOf(tx: Tx, org: string, id: string) {
    return (await this.row(tx, org, id))?.person_id ?? null;
  }
}
