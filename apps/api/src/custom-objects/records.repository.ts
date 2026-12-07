import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { CompanyContext, Tx } from '../org-structure/org-structure.service';
import type { Slot } from './object-rules';

// Item 103 (design note §3): the ONLY file that reads or writes `custom_records`. Every function takes the scope
// predicate (object-scope.ts) and adds it, so no channel can reach a record outside the viewer's scope; a guard test
// fails if another file queries the table.

/** The records table, its unique index and its links, by name (the whole-company export skips them in its generic pass: a
 * link of a Confidential field would give its value away; Public and Internal links are in each record's data; history
 * holds old values the admin caps would hide). */
export const RECORD_TABLES: readonly string[] = ['custom_records', 'custom_record_uniques', 'custom_record_links', 'custom_record_changes'];

export interface RecordRow {
  id: string;
  object_id: string;
  schema_version: number;
  data: Record<string, unknown>;
  protected: Record<string, unknown>;
  title: string | null;
  person_id: string | null;
  owner_user_id: string | null;
  legal_entity_id: string | null;
  location_id: string | null;
  department_id: string | null;
  version: number;
  created_by: string | null;
  created_at: Date;
  updated_by: string | null;
  updated_at: Date;
}

const COLUMNS = Prisma.sql`cr.id::text, cr.object_id::text, cr.schema_version, cr.data, cr.protected, cr.title, cr.person_id::text, cr.owner_user_id::text,
  cr.legal_entity_id::text, cr.location_id::text, cr.department_id::text, cr.version, cr.created_by::text, cr.created_at, cr.updated_by::text, cr.updated_at`;

/** A LIKE pattern for words typed by a person: \, % and _ match themselves. */
const likeOf = (q: string) => `%${q.toLowerCase().replace(/[\\%_]/g, (m) => `\\${m}`)}%`;

export interface ListQuery {
  filter?: { slot: Slot; value: string | number } | null;
  sort?: { slot: Slot | 'updated_at' | 'title'; dir: 'asc' | 'desc' };
  /** Part 3: words in the title (% and _ are plain text). */
  search?: string | null;
  limit: number;
  offset: number;
}

/** A page of an object's records the scope predicate lets through, and the count (capped at 10,000). */
export async function listRecords(tx: Tx, c: CompanyContext, objectId: string, scope: Prisma.Sql, q: ListQuery): Promise<{ rows: RecordRow[]; total: number }> {
  const where = Prisma.sql`cr.organization_id = ${c.organizationId}::uuid AND cr.object_id = ${objectId}::uuid AND cr.deleted_at IS NULL AND (${scope})
    ${q.filter ? Prisma.sql`AND cr.${Prisma.raw(q.filter.slot)} = ${q.filter.slot === 'idx_num1' ? Prisma.sql`${Number(q.filter.value)}::numeric` : q.filter.slot === 'idx_date1' ? Prisma.sql`${String(q.filter.value)}::date` : Prisma.sql`${String(q.filter.value)}`}` : Prisma.empty}
    ${q.search ? Prisma.sql`AND lower(cr.title) LIKE ${likeOf(q.search)}` : Prisma.empty}`;
  const sort = q.sort ?? { slot: 'updated_at', dir: 'desc' };
  const order = Prisma.sql`ORDER BY cr.${Prisma.raw(sort.slot)} ${Prisma.raw(sort.dir === 'asc' ? 'ASC' : 'DESC')} NULLS LAST, cr.id`;
  const rows = await tx.$queryRaw<RecordRow[]>`SELECT ${COLUMNS} FROM custom_records cr WHERE ${where} ${order} LIMIT ${q.limit} OFFSET ${q.offset}`;
  const [n] = await tx.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM (SELECT 1 FROM custom_records cr WHERE ${where} LIMIT 10001) x`;
  return { rows, total: n?.n ?? 0 };
}

/** One record of this object, if the scope predicate lets it through (another object's record is not found). */
export async function getRecord(tx: Tx, c: CompanyContext, objectId: string, id: string, scope: Prisma.Sql, lock = false): Promise<RecordRow | null> {
  const [row] = await tx.$queryRaw<RecordRow[]>`SELECT ${COLUMNS} FROM custom_records cr
    WHERE cr.organization_id = ${c.organizationId}::uuid AND cr.object_id = ${objectId}::uuid AND cr.id = ${id}::uuid AND cr.deleted_at IS NULL AND (${scope})
    ${lock ? Prisma.sql`FOR UPDATE` : Prisma.empty}`;
  return row ?? null;
}

/** Report builder part 5: an object's records created from `first` to `last` (India dates) the scope predicate lets through. */
export async function reportRecords(tx: Tx, c: CompanyContext, objectId: string, scope: Prisma.Sql, first: string, last: string): Promise<(RecordRow & { day: string })[]> {
  const day = Prisma.sql`(cr.created_at AT TIME ZONE 'Asia/Kolkata')::date`;
  return tx.$queryRaw<(RecordRow & { day: string })[]>`SELECT ${COLUMNS}, ${day}::text AS day FROM custom_records cr
    WHERE cr.organization_id = ${c.organizationId}::uuid AND cr.object_id = ${objectId}::uuid AND cr.deleted_at IS NULL AND ${day} BETWEEN ${first}::date AND ${last}::date AND (${scope})`;
}

/** The whole-company export (System Admin): live records of published objects, without `protected` or the slots. */
export async function exportRecords(tx: Tx, c: CompanyContext, limit: number): Promise<Omit<RecordRow, 'protected'>[]> {
  return tx.$queryRaw<Omit<RecordRow, 'protected'>[]>`SELECT cr.id::text, cr.object_id::text, cr.schema_version, cr.data, cr.title, cr.person_id::text, cr.owner_user_id::text,
      cr.legal_entity_id::text, cr.location_id::text, cr.department_id::text, cr.version, cr.created_by::text, cr.created_at, cr.updated_by::text, cr.updated_at
    FROM custom_records cr WHERE cr.organization_id = ${c.organizationId}::uuid AND cr.deleted_at IS NULL ORDER BY cr.object_id, cr.created_at LIMIT ${limit}`;
}

/** How many live records an object has (the 100,000 limit). */
export async function countRecords(tx: Tx, c: CompanyContext, objectId: string): Promise<number> {
  const [n] = await tx.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM custom_records cr WHERE cr.organization_id = ${c.organizationId}::uuid AND cr.object_id = ${objectId}::uuid AND cr.deleted_at IS NULL`;
  return n?.n ?? 0;
}

export interface RecordWrite {
  schemaVersion: number;
  data: Record<string, unknown>;
  protected: Record<string, unknown>;
  title: string | null;
  personId: string | null;
  legalEntityId: string | null;
  locationId: string | null;
  departmentId: string | null;
  slots: Partial<Record<Slot, string | number | null>>;
}

const slotSql = (w: RecordWrite) => ({
  t1: (w.slots.idx_text1 ?? null) as string | null,
  t2: (w.slots.idx_text2 ?? null) as string | null,
  n1: (w.slots.idx_num1 ?? null) as number | null,
  d1: (w.slots.idx_date1 ?? null) as string | null,
});

/** Inserts a record the caller checked with the create predicate (mayCreateSql). */
export async function insertRecord(tx: Tx, c: CompanyContext, objectId: string, id: string, w: RecordWrite, by: string | null): Promise<void> {
  const s = slotSql(w);
  await tx.$executeRaw`INSERT INTO custom_records (id, organization_id, object_id, schema_version, data, protected, title, person_id, owner_user_id, legal_entity_id, location_id, department_id,
      idx_text1, idx_text2, idx_num1, idx_date1, created_by, updated_by)
    VALUES (${id}::uuid, ${c.organizationId}::uuid, ${objectId}::uuid, ${w.schemaVersion}, ${JSON.stringify(w.data)}::jsonb, ${JSON.stringify(w.protected)}::jsonb, ${w.title},
      ${w.personId}::uuid, ${by}::uuid, ${w.legalEntityId}::uuid, ${w.locationId}::uuid, ${w.departmentId}::uuid, ${s.t1}, ${s.t2}, ${s.n1}::numeric, ${s.d1}::date, ${by}::uuid, ${by}::uuid)`;
}

/** Updates a record inside the edit predicate, if it is still at `version` (row lock); false when it was not. */
export async function updateRecord(tx: Tx, c: CompanyContext, objectId: string, id: string, version: number, scope: Prisma.Sql, w: RecordWrite, by: string | null): Promise<boolean> {
  const s = slotSql(w);
  const n = await tx.$executeRaw`UPDATE custom_records cr SET schema_version = ${w.schemaVersion}, data = ${JSON.stringify(w.data)}::jsonb, protected = ${JSON.stringify(w.protected)}::jsonb, title = ${w.title},
      person_id = ${w.personId}::uuid, legal_entity_id = ${w.legalEntityId}::uuid, location_id = ${w.locationId}::uuid, department_id = ${w.departmentId}::uuid,
      idx_text1 = ${s.t1}, idx_text2 = ${s.t2}, idx_num1 = ${s.n1}::numeric, idx_date1 = ${s.d1}::date, version = cr.version + 1, updated_by = ${by}::uuid, updated_at = now()
    WHERE cr.organization_id = ${c.organizationId}::uuid AND cr.object_id = ${objectId}::uuid AND cr.id = ${id}::uuid AND cr.version = ${version} AND cr.deleted_at IS NULL AND (${scope})`;
  return n === 1;
}

/** Soft-deletes a record inside the delete predicate (restorable; the purge sweep is part 5). */
export async function softDeleteRecord(tx: Tx, c: CompanyContext, objectId: string, id: string, scope: Prisma.Sql, by: string | null): Promise<boolean> {
  const n = await tx.$executeRaw`UPDATE custom_records cr SET deleted_at = now(), updated_by = ${by}::uuid, updated_at = now(), version = cr.version + 1
    WHERE cr.organization_id = ${c.organizationId}::uuid AND cr.object_id = ${objectId}::uuid AND cr.id = ${id}::uuid AND cr.deleted_at IS NULL AND (${scope})`;
  return n === 1;
}

// ------------------------------------------------------------------------------------------ part 2: links, search, export

export interface RecordLink {
  fieldKey: string;
  toType: 'record' | 'file';
  toId: string;
}

/** Replaces a record's links (its link and file fields) in the record's transaction; a file held by another record is refused. */
export async function writeLinks(tx: Tx, c: CompanyContext, recordId: string, links: RecordLink[]): Promise<void> {
  await tx.$executeRaw`DELETE FROM custom_record_links WHERE organization_id = ${c.organizationId}::uuid AND record_id = ${recordId}::uuid`;
  for (const l of links)
    await tx.$executeRaw`INSERT INTO custom_record_links (organization_id, record_id, field_key, to_type, to_id) VALUES (${c.organizationId}::uuid, ${recordId}::uuid, ${l.fieldKey}, ${l.toType}, ${l.toId}::uuid)`.catch((e: unknown) => {
      // Two saves at once with the same new file: the second meets the one-record-per-file index (a plain 409, not a 500).
      if (l.toType === 'file' && String((e as { meta?: { code?: string } }).meta?.code ?? (e as Error).message).includes('23505')) throw new ConflictException('That file was just attached to another record. Upload it again.');
      throw e;
    });
}

/** How many live records link to this record ("restrict" on delete: it is not deleted while others point at it). */
export async function countLinksTo(tx: Tx, c: CompanyContext, recordId: string): Promise<number> {
  const [n] = await tx.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM custom_record_links l JOIN custom_records cr ON cr.organization_id = l.organization_id AND cr.id = l.record_id
    WHERE l.organization_id = ${c.organizationId}::uuid AND l.to_type = 'record' AND l.to_id = ${recordId}::uuid AND cr.deleted_at IS NULL`;
  return n?.n ?? 0;
}

/** Which record (live or deleted) holds this file, if any. */
export async function holderOfFile(tx: Tx, c: CompanyContext, fileId: string): Promise<{ record_id: string; field_key: string } | null> {
  const [row] = await tx.$queryRaw<{ record_id: string; field_key: string }[]>`SELECT record_id::text, field_key FROM custom_record_links
    WHERE organization_id = ${c.organizationId}::uuid AND to_type = 'file' AND to_id = ${fileId}::uuid LIMIT 1`;
  return row ?? null;
}

/** Records of one object by id, inside the scope predicate (link labels; ids outside the scope are simply not returned). */
export async function recordsByIds(tx: Tx, c: CompanyContext, objectId: string, ids: string[], scope: Prisma.Sql): Promise<RecordRow[]> {
  if (!ids.length) return [];
  return tx.$queryRaw<RecordRow[]>`SELECT ${COLUMNS} FROM custom_records cr
    WHERE cr.organization_id = ${c.organizationId}::uuid AND cr.object_id = ${objectId}::uuid AND cr.id = ANY(${ids}::uuid[]) AND cr.deleted_at IS NULL AND (${scope})`;
}

/** The related list: live records of `objectId` whose link field `fieldKey` points at `toId`, inside the scope predicate. */
export async function linkingRecords(tx: Tx, c: CompanyContext, objectId: string, fieldKey: string, toId: string, scope: Prisma.Sql, limit: number): Promise<RecordRow[]> {
  return tx.$queryRaw<RecordRow[]>`SELECT ${COLUMNS} FROM custom_records cr
    WHERE cr.organization_id = ${c.organizationId}::uuid AND cr.object_id = ${objectId}::uuid AND cr.deleted_at IS NULL AND (${scope})
      AND EXISTS (SELECT 1 FROM custom_record_links l WHERE l.organization_id = cr.organization_id AND l.record_id = cr.id AND l.field_key = ${fieldKey} AND l.to_type = 'record' AND l.to_id = ${toId}::uuid)
    ORDER BY cr.updated_at DESC, cr.id LIMIT ${limit}`;
}

/** Search: titles that contain the text (% and _ are literal, escaped for LIKE; title only: never Personal or above, design note §5), in scope. */
export async function searchTitles(tx: Tx, c: CompanyContext, objectId: string, q: string, scope: Prisma.Sql, limit: number, offset = 0): Promise<RecordRow[]> {
  const like = likeOf(q);
  return tx.$queryRaw<RecordRow[]>`SELECT ${COLUMNS} FROM custom_records cr
    WHERE cr.organization_id = ${c.organizationId}::uuid AND cr.object_id = ${objectId}::uuid AND cr.deleted_at IS NULL AND cr.title IS NOT NULL AND lower(cr.title) LIKE ${like} AND (${scope})
    ORDER BY cr.updated_at DESC, cr.id LIMIT ${limit} OFFSET ${offset}`;
}
