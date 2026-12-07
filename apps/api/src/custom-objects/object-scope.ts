import { Prisma } from '@prisma/client';
import { inScopeSql, tenantWide, type Viewer } from '../access/scope';
import type { CompanyContext } from '../org-structure/org-structure.service';
import { objectKey, type ObjectAction, type ScopeModel } from './object-rules';

// Item 103 (design note §3): the ONE predicate that decides which records of an object a viewer reaches. Every read and
// write of the records table appends it (records.repository.ts is the only file that queries the table: a guard test
// checks that). Built from the object's scope model and the viewer's object keys with their grant scopes, never written
// per object. Another company's rows never leave the database (forced row-level security).

export interface ScopeObject {
  id: string;
  key: string;
  scopeModel: ScopeModel;
  selfService: boolean;
}
export interface ScopeWho {
  /** The viewer's own employee record, if any. */
  own: string | null;
  userId: string | null;
  /** A System Admin (base role), not acting for someone: company-wide on every object. */
  systemAdmin: boolean;
  /** Impersonation or a support session: reads as the person, never writes. */
  acting: boolean;
}

const r = Prisma.raw;

/** A key's grant scopes over a record's own place columns (legal entity, location, department subtree). */
function placeSql(c: CompanyContext, v: Viewer, key: string, alias: string): Prisma.Sql {
  if (tenantWide(v, key)) return Prisma.sql`TRUE`;
  const parts = (v.scopes.get(key) ?? []).flatMap((s): Prisma.Sql[] => {
    if (s.type === 'legal_entity' && s.id) return [Prisma.sql`${r(alias)}.legal_entity_id = ${s.id}::uuid`];
    if (s.type === 'location' && s.id) return [Prisma.sql`${r(alias)}.location_id = ${s.id}::uuid`];
    if (s.type === 'department_subtree' && s.id)
      return [Prisma.sql`EXISTS (SELECT 1 FROM departments dp WHERE dp.organization_id = ${c.organizationId}::uuid AND dp.id = ${r(alias)}.department_id AND dp.path LIKE ${`%/${s.id}/%`})`];
    return [];
  });
  return parts.length ? Prisma.sql`(${Prisma.join(parts, ' OR ')})` : Prisma.sql`FALSE`;
}

/**
 * The SQL condition on the records table (alias `alias`) for this action. View: the scope model; create, edit and delete
 * the same reach with their own keys. The person themselves reads their own records of a "follows the person" object
 * (and writes them only where the object allows self-service). Acting for someone never writes.
 */
export function objectScopeSql(c: CompanyContext, v: Viewer, who: ScopeWho, o: ScopeObject, action: Exclude<ObjectAction, 'special'>, alias = 'cr'): Prisma.Sql {
  if (who.acting && action !== 'view') return Prisma.sql`FALSE`;
  if (who.systemAdmin && !who.acting) return Prisma.sql`TRUE`;
  const key = objectKey(o.key, action);
  const today = Prisma.sql`(now() AT TIME ZONE 'Asia/Kolkata')::date`;
  const a = r(alias);
  switch (o.scopeModel) {
    case 'follows_person': {
      const self = who.own && (action === 'view' || o.selfService) ? Prisma.sql`${a}.person_id = ${who.own}::uuid` : Prisma.sql`FALSE`;
      return Prisma.sql`(${self} OR (${a}.person_id IS NOT NULL AND ${inScopeSql(c, v, key, Prisma.sql`${a}.person_id`, today, who.own)}))`;
    }
    case 'owner': {
      const ownerEmp = Prisma.sql`(SELECT oe.id FROM employees oe WHERE oe.organization_id = ${a}.organization_id AND oe.user_id = ${a}.owner_user_id LIMIT 1)`;
      // The owner reads their own records; creating, editing or deleting them still needs that action's key (review MUST 1).
      const mine = who.userId && (action === 'view' || v.grants.has(key)) ? Prisma.sql`${a}.owner_user_id = ${who.userId}::uuid` : Prisma.sql`FALSE`;
      // The owner's managers up the chain read (never write) the owner's records.
      const above = who.own && action === 'view' ? Prisma.sql`yx_scope_periods(${c.organizationId}::uuid, ${ownerEmp}, 'all_reports', NULL::uuid, ${who.own}::uuid) @> ${today}` : Prisma.sql`FALSE`;
      return Prisma.sql`(${mine} OR COALESCE(${above}, FALSE) OR COALESCE(${inScopeSql(c, v, key, ownerEmp, today, who.own)}, FALSE))`;
    }
    case 'entity':
      return placeSql(c, v, key, alias);
    case 'restricted':
      // Named members only (the action's key still has to be held, company-wide or over the record's place).
      return who.userId
        ? Prisma.sql`(EXISTS (SELECT 1 FROM custom_object_members m WHERE m.organization_id = ${a}.organization_id AND m.object_id = ${a}.object_id AND m.user_id = ${who.userId}::uuid) AND (${action === 'view' ? Prisma.sql`TRUE` : placeSql(c, v, key, alias)}))`
        : Prisma.sql`FALSE`;
  }
}

/** Whether the viewer may create a record for this person / place at all (the same rules, before a row exists). */
export function mayCreateSql(c: CompanyContext, v: Viewer, who: ScopeWho, o: ScopeObject, row: { personId: string | null; legalEntityId: string | null; locationId: string | null; departmentId: string | null }): Prisma.Sql {
  const values = Prisma.sql`(SELECT ${c.organizationId}::uuid AS organization_id, ${o.id}::uuid AS object_id, ${row.personId}::uuid AS person_id, ${who.userId}::uuid AS owner_user_id,
    ${row.legalEntityId}::uuid AS legal_entity_id, ${row.locationId}::uuid AS location_id, ${row.departmentId}::uuid AS department_id)`;
  return Prisma.sql`EXISTS (SELECT 1 FROM ${values} nr WHERE ${objectScopeSql(c, v, who, o, 'create', 'nr')})`;
}
