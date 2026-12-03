# Custom objects: design note (3037)

Builder 1, 3 Dec 2026. A design note only: nothing here is built. Founder answer 3037 (2 Dec 2026, "Ok for all"):
**one generic table with JSONB**, with **RLS and scope generated from the object definition**, a design note first.
Plan group 2 (`platform-tools-plan.md`, item 103): objects and fields (PLT-22), records (PLT-26 desk and phone),
layouts (PLT-23), packages (PLT-25). Field access (item 106, builder 2) is the gate for every field read.

What exists and is reused:

| Exists | How custom objects use it |
| --- | --- |
| The P18 forms engine (`rules-engine/forms.ts`: `parseForm`, `checkAnswers`, `formSchema`, `summarise`, limits) | An object's fields *are* a form definition: one parser checks the definition, `checkAnswers` checks every record write. Conditions and formulas are P19 data (`conditions.ts`, `expressions.ts`), never `eval`. |
| Request types (group 1): draft / publish / frozen versions, `answer-access.ts` | The same draft-and-publish model and the same "one place decides who reads which answer" shape (section 4). |
| Scope (`access/scope.ts`: `buildViewer`, `inScopeSql`, `tenantWide`) | The per-record scope predicate is built from these, once, from the object's scope model (section 3). |
| Field access (item 106: `field-access-rules.ts`, `FieldAccessService.gate` / `gates`) | Each object field becomes a governed field; its cap, floor and mask apply exactly as on employee fields (section 4). |
| Custom fields on built-in records (`custom_field_definitions` / `custom_field_values`) | Not reused for objects (a value row per field per record is too slow at 100k records with filters), but the P02 class vocabulary and the "values fetched only for readable classes" rule carry over. |
| Uploads (`FilesService`, virus scan, areas), audit (`AuditService.recordIn`), company export rules, `stored-files.ts`, `rls-isolation` | As every module: file fields are files of area `custom-object`; tables go on the lists. |

## 1. The definition model

### Tables (all tenant tables: `organization_id`, forced RLS with `tenant_isolation` and `support_session_excluded`, an `(organization_id, id)` key, on the `rls-isolation` list)

- `custom_objects`: id, `key` (api name, lower snake case, 40 chars, unique per company, **never changes**), label,
  plural label, icon, description, `scope_model` (section 3), `person_field` (the field that names the person the
  record is about, if any), `owner_field_enabled`, `title_field` (what lists and search show), status (`draft` /
  `active` / `retired`), `published_version`, `draft` (jsonb: the definition being edited), version (row lock),
  created / updated by and at.
- `custom_object_versions`: object_id, version, `definition` (jsonb), published_by / at. Frozen (a trigger refuses
  UPDATE), as `request_type_versions`.
- `custom_object_members`: object_id, user_id or role id, for the `restricted` scope model only.

### The definition (jsonb, parsed by one function `parseObjectDefinition` that wraps `parseForm`)

```
{ sections: Section[]            // the forms engine's sections: fields grouped for the default layout
  rules: FormRule[],             // show / require / validate rules (P19 data, forms engine limits)
  fields: per field (inside sections):
    key            api name, immutable once published (a rename changes the label only)
    label, help
    type           text | textarea | number | currency | date | choice | multi_choice | checkbox | email | phone |
                   url | person (employee) | location | cost_centre | department | legal_entity | object (a record
                   of another custom object) | file | formula (read only, P19 expression)
    required       boolean (or a forms-engine rule: "required when ...")
    unique         boolean (text, number, email, phone only; at most 3 per object; never on Personal and above)
    indexed        boolean (filterable and sortable in lists; at most 4 per object; never on Confidential or Special)
    dataClass      public | internal | personal | confidential | special   (P02; the designed builder's Sensitive
                   label check forces Special for health, disability, Aadhaar, caste, religion, biometric)
    statutory      boolean (PAN, UAN, ESIC, bank account and the like: floored like Special, section 4)
    options        choice lists (up to 200)
    relation       for person / object types: { to: 'employee' | <objectKey>, kind: 'lookup' | 'parent',
                   onDelete: 'restrict' | 'clear' | 'cascade' (parent only) }
    min / max / pattern / maxLength   (the forms engine's checks)
}
```

Relations: a `person` field is many-to-one to an employee (the person a record is about, which can also be the
scope anchor). An `object` field is a lookup to a record of another object of the same company; `kind: 'parent'`
makes this a master-detail child (at most one parent field per object, depth 2, so no deep chains; the parent's
scope governs the child: section 3). Reverse lists ("PPE returns of this issue") come from the link table (section
2). No many-to-many in the first release (a junction object does it).

**Versioning**: the draft is edited freely; Publish checks it again and freezes the next version (as request types).
Every record stores the `schema_version` it was last written with; reads use the **current** published version
(section 7 says how older records are brought along). A version is not a copy of the data, only of the definition.

## 2. Records: storage

One generic table, `custom_records`, for every object of every company:

| Column | Type | Why |
| --- | --- | --- |
| id, organization_id, object_id | uuid | `(organization_id, object_id, …)` leads every index |
| schema_version | int | the definition version it was written with |
| `data` | jsonb | Public, Internal and Personal values, keyed by field key |
| `protected` | jsonb | Confidential and Special values only, kept apart (as `custom_requests.sensitive_answers`); Special values encrypted with the company's data key (`CryptoModule`, as Aadhaar); never selected unless the gate opens them |
| `title` | text | the title field's value (lists, search, links); never from Personal or above |
| `person_id` | uuid null | the person field's employee (scope anchor, "the person it is about") |
| `owner_user_id` | uuid null | the owner (when the object has an owner) |
| `legal_entity_id`, `location_id`, `department_id` | uuid null | **scope columns**: copied from the person's current assignment (when the object follows a person) or from the record's own fields; kept current by the people module's assignment event |
| `parent_id` | uuid null | the parent record (master-detail), composite FK to `custom_records` |
| `idx_text1`, `idx_text2`, `idx_num1`, `idx_date1` | typed | the **indexed fields** (up to 4 per object) copied into typed slots on write; the definition says which field fills which slot |
| version, created_by, created_at, updated_by, updated_at, `deleted_at` | | row lock, audit facts, soft delete |

Side tables:
- `custom_record_uniques` (organization_id, object_id, field_key, value_norm): a unique index enforces "unique"
  fields without any per-object DDL; written in the record's transaction, so a race loses with a 409.
- `custom_record_links` (organization_id, from_record_id, field_key, to_type, to_id): every relation value, for
  reverse lists and for `onDelete` checks. Object-to-object links have a composite FK to `custom_records`.
  Employee links point at `employees`.

**Why this shape (and not a table per object, or a row per value)**:
- No DDL at run time: a company defining an object never creates tables, columns, indexes or policies. RLS stays one
  policy on a handful of tables, reviewed once. This is the founder's answer and the main security reason.
- The hot paths (lists filtered by person, entity, location or department, sorted by date, searched by title) hit
  typed, btree-indexed columns, not JSON.
- Ad-hoc equality filters on non-indexed Public/Internal fields use one GIN index (`jsonb_path_ops` on `data`), within
  an object's rows; the builder only offers filters on indexed fields in lists, so this is for reports and the API.

**Indexes** (all partial `WHERE deleted_at IS NULL`):
`(organization_id, object_id, updated_at DESC)`; `(organization_id, object_id, person_id)`;
`(organization_id, object_id, legal_entity_id, location_id)`; `(organization_id, object_id, owner_user_id)`;
`(organization_id, object_id, parent_id)`; one per slot `(organization_id, object_id, idx_…)`;
`(organization_id, object_id, lower(title) text_pattern_ops)` and a trigram index on `title` for search;
GIN `(data jsonb_path_ops)`. `protected` is never indexed.

**Performance target** (10k to 100k records per company, the limit per object being 100k): a list page (50 rows,
scope predicate, one indexed filter, sort by an indexed field) under 150 ms p95 on the walk database seeded with 100k
records over 5 objects; a record read under 50 ms; a CSV export of 50k rows streamed (no full load into memory).
Counts on lists are capped ("10,000+") rather than exact past 10,000.

## 3. RLS, scope and who sees which record

Two layers, both generated from the definition, never written per object:

1. **Company (database)**: forced RLS on every table above (`tenant_isolation`, `support_session_excluded`). Another
   company's record never leaves the database: it is a 404.
2. **Record scope (one predicate)**: `objectScopeSql(object, viewer, action)` returns the SQL condition every read
   path appends (list, record, search, export, report, API, reverse lists, the parent check). It is the only place a
   scope rule is written; a channel cannot read `custom_records` except through the repository that adds it (a unit
   test greps that no other file queries the table).

Keys are generated per object: `obj.<key>.view`, `obj.<key>.create`, `obj.<key>.edit`, `obj.<key>.delete`,
`obj.<key>.special` (past the Special and statutory floor). Holding a key works with the grant's scope (company,
legal entity, location, department, team), exactly as built-in keys, through `inScopeSql`. They appear in Roles &
access under the object's name; retiring an object keeps the grants but they open nothing.

Scope models (the designed PLT-22 "Scope" tab):

| Model | Who sees a record (besides System admins company-wide) |
| --- | --- |
| `follows_person` | The person it is about (their own records, read only unless the layout lets them edit); holders of `obj.<key>.view` whose grant covers that person today (`inScopeSql` on `person_id`, so HR in scope and managers through team grants). |
| `owner` | The owner and the owner's managers up the chain; holders of `view` whose grant covers the owner. |
| `entity` | Holders of `view` whose grant covers the record's legal entity / location / department columns. |
| `restricted` | Named members (`custom_object_members`) only, plus company-wide System admins. |

Children (`parent` relation) take their parent's scope: a child is visible only if its parent is. Create, edit and
delete check the same predicate with their own keys, plus "the person themselves may create their own records" when
the object allows self-service. Acting for someone else (impersonation, support) never widens (as field access).

## 4. Field access (item 106) on object fields

Every object field is a **governed field** of field access, generated from the definition:
`{ key: 'obj:<objectKey>.<fieldKey>', label, group: <object label>, cls, statutory, floorKey: 'obj:<key>.special',
baseKeys: ['obj.<key>.view'] }`. Builder 2's page lists them under the object; caps (level and reach), the second
person for an opening, the audit and the floor are the same code, not a copy.

- **The gate**: reading a record calls `FieldAccessService.gate(...)` (one record) or `gates(...)` (a list or an
  export: caps and roles loaded once). The relation (self, manager, same entity) is computed against the record's
  `person_id` when the object follows a person, else against the record's scope columns (no "self" or "manager").
- **Classes**: Public and Internal come back for anyone who sees the record (Internal not to colleagues on the
  directory); Personal needs `employee.personal.view` on the person (or being the person); Confidential and Special
  are in `protected` and are read only when the gate gives at least Masked. Masked values are made on the server
  (`maskValue`, the last four or a fixed mark): the full value never leaves.
- **Floors**: Special and statutory fields cannot be capped above Masked for anyone without `obj.<key>.special`
  (the person: their own statutory values in full, Special masked, as built-in fields). The builder refuses to make
  a Special field indexed, unique, the title or part of a formula.
- **One redaction step**: `redactRecord(definition, row, gate, channel)` is the single function every channel calls,
  as `answer-access.ts` is for request answers. It drops fields the gate hides, masks what it masks, and applies the
  channel's own ceiling (section 5). Filters and sorts are checked against the same gate: filtering or sorting on a
  field the viewer cannot read is refused (no inference by "filter where salary > X").

## 5. Validation, limits, and the channels

**Server validation**: the definition by `parseObjectDefinition` (forms engine limits, the field rules above, the
relation targets exist and are the company's); every write by `checkAnswers` against the current version, then the
company checks (persons, locations, cost centres and linked records are the company's and in the writer's scope;
files are the writer's own uploads of area `custom-object`, scanned before anyone opens them). Formulas and rules are
P19 expressions; nothing is evaluated as code. Unknown keys are refused (no silent extra fields in `data`).

**Limits** (refused at save, with the number in the message):

| Limit | Value |
| --- | --- |
| Active objects per company | 30 |
| Fields per object | 200 (as the designed builder) |
| Indexed fields / unique fields per object | 4 / 3 |
| Special and statutory fields per object | 10 |
| Relations per object / parent depth | 10 / 2 |
| Records per object | 100,000 (a soft warning at 80,000) |
| Size of one record (`data` + `protected`) | 64 KB; text 5,000 characters; files 10 per record |
| Writes per company | 50 records per second (bulk import queued above that) |

**Channels** (all through `redactRecord`; each has a ceiling on top of the viewer's gate):

- **Layouts (PLT-23)**: per object (and per role, and desk / phone), sections and conditional show / require rules
  from the forms engine, locked fields. A layout can only hide or lock: it never shows a field the gate hides (the
  gate runs after the layout). Records list and record (PLT-26 desk and phone) render the layout.
- **Packages (PLT-25)**: a versioned JSON bundle of definitions (objects, layouts, request types, rules, lookups),
  **never records**. Export, a diff against the target company's current definitions, a promotion request, and a
  second person promotes (maker-checker, audited). Imports go through the same parsers as a person's draft and land as
  drafts; a changed class may only tighten unless the second person approves the loosening.
- **Search** (top-bar `/workspace/search`): one section per object the viewer can see, matching `title` and indexed
  text slots only (never Personal and above), with the scope predicate, 5 results per object.
- **Reports** (group 5, the metric layer): objects register as a source with their fields and classes; only fields
  the viewer reads appear; groups smaller than 5 are suppressed (3069); Special fields are never a dimension.
- **Exports**: CSV from a list (gated per row with `gates`, audited with the row count and field keys). The whole-
  company export (`export-rules.ts`) takes the generic tables; `protected` is left out (its Special values are
  encrypted, and the rule "encrypted stays at rest" applies to the column as a whole).
- **Public API**: `GET/POST/PATCH /public/v1/objects/:key/records` behind a named API key whose scopes list the
  objects and actions (`obj.<key>.view`, …); the key is an audience on the field access page (default ceiling:
  Internal); Special and statutory values are never returned through the API.
- **Webhooks**: `object.<key>.created` / `updated` / `deleted` with the record id, the object key and the changed
  field keys; values only of Public and Internal fields; signed, through the existing SSRF allow-list.
- **Ask YukthiX**: the assistant has no tools today; when copilot actions arrive (group 9) records are read through
  the same `redactRecord` with the asker's gate and an Ask ceiling of Personal; Special and statutory values are never
  sent to the model.

## 6. Audit, delete, retention and company deletion

- **Audit** (`AuditService.recordIn`, field keys and versions, never values; P08): `custom_object.created`,
  `.version_published` (with the structural diff: fields added, removed, retyped, class changes),
  `.retired`; `custom_record.created`, `.updated` (changed field keys), `.deleted`, `.restored`, `.exported`;
  `.protected_viewed` when a Confidential or Special value is read in full (as `employee.aadhaar.viewed`).
- **Delete**: soft delete (`deleted_at`), restorable for 30 days by `obj.<key>.delete` holders, then purged by the
  nightly sweep (links, uniques and files of area `custom-object` with it). `onDelete: restrict` stops deleting a
  record that others point to; `cascade` soft-deletes children with it.
- **Retention**: per object, "delete N months after <date field>" or "after the person leaves" (0 = keep); the same
  nightly sweep; a legal hold on the person stops it. Person-linked records are part of a DSAR export and of erasure
  (Special values purged first, as the people erasure does).
- **Company deletion**: every table has `organization_id` with `ON DELETE CASCADE`; files are rows of `files`
  (already deleted with the company). No new column is file-like (`company-deletion` checks the names: `data`,
  `protected`, `title`, `field_key`, `value_norm`, the `idx_*` slots); the spec is run in the batch, and any new
  `_ref` / `_path` / `_url` column is classified in `stored-files.ts`.

## 7. When a definition changes with data present

Publishing a version is checked against the records it would affect; a change that cannot be applied safely is
refused with the count of affected records, or offered as a background job with a dry run.

| Change | What happens |
| --- | --- |
| Add a field | Free. A required one applies on the next edit of an old record (the form asks for it then); an optional default is not written into old rows. |
| Remove (archive) a field | Hidden at once; values kept 30 days (restorable by publishing it back), then a job strips the key from `data` / `protected` in batches of 500. |
| Rename | Label only; the key never changes. |
| Retype | Only safe widenings in place (text to long text, number to text, choice gaining options, date to text). Anything else is "add a new field, copy with a conversion job": a dry run lists the values that would not convert; the person chooses, the job copies, the old field is archived. |
| Make required | Allowed; old records without a value are listed and fixed on their next edit (or refused if the admin asks for "now" and any are empty). |
| Make unique | Refused while duplicates exist (the list is shown); the uniques table is built in the same job. |
| Make indexed / not indexed | A job fills or clears the slot; the list filter appears when it finishes. |
| Tighten a class (e.g. Internal to Confidential) | Applies at once; a job moves the values from `data` to `protected` (encrypting for Special); reads honour the new class from the moment of publish (the gate reads the definition, not the column). |
| Loosen a class | A second person (as a field access opening); never below the floor for Special and statutory. |
| Change the scope model or person field | A second person; a job recomputes the scope columns; the preview shows how many records change who sees them. |

Jobs: one BullMQ queue, batches of 500 per transaction, idempotent (by record id and target version), progress on the
object page, records carry `schema_version` so a half-done job resumes where it stopped.

## 8. Size in parts

| Part | Size | What |
| --- | --- | --- |
| 1 | M | Definitions and versions (PLT-22 live: fields, relations, scope tab), `custom_records` and side tables, the scope predicate and generated keys, records list and record (PLT-26 desk), create / edit / delete with validation and limits, audit. |
| 2 | M | Field access on object fields (governed fields generated, `redactRecord`, `protected` storage with Special encrypted, filter and sort checks); depends on builder 2's custom-field batch (3061). |
| 3 | S | Layouts (PLT-23) and the phone record (PLT-26 phone). |
| 4 | M | Channels: search, CSV export, public API, webhooks; reports when the metric layer lands (group 5). |
| 5 | S | Definition changes (section 7) and the background jobs; retention and the purge sweep. |
| 6 | M | Packages (PLT-25): bundle, diff, promotion with a second person. |

## 9. Tests

- **Unit**: `parseObjectDefinition` at every limit and one over; refused types, keys, relations to another company's
  object, a Special field marked indexed / unique / title, a cycle in parent relations; `objectScopeSql` for each
  scope model; `redactRecord` per class, channel ceiling and gate level (hidden, masked, view); the migration
  classifier (section 7) for each change.
- **Security e2e (real database, the app role)**:
  - another company: every route 404 (list, record, search, export, API, webhook replay, reverse list); a tampered
    `object_id` / record id pair (a record of object A through object B's route) is 404;
  - keys: no `obj.<key>.view` 403; a grant on Chennai sees Chennai records only; a manager sees the team's records
    of a `follows_person` object and not others'; `restricted` only to members; children follow the parent;
  - fields: each class to each audience (the person, a colleague, a manager, HR in scope, an API key); Masked values
    never contain more than the last four; Special and statutory never above Masked without `obj.<key>.special`;
    filtering or sorting on a hidden field refused; search never matches a Personal value; webhooks and the API never
    carry Confidential or Special values;
  - acting for someone else never sees more than the most limited audience;
  - unique race (two writes at once: one 409); a write of an unknown key, an oversize record, a file not one's own or
    not scanned, refused;
  - definition changes: a loosening without a second person refused; a retype dry run; archive then purge;
  - the `rls-isolation` list carries every new table; `company-deletion` passes; RLS: company B cannot read or write
    company A's rows even with A's ids.
- **Performance**: 100k records over 5 objects seeded in the walk database; list, record, search and export timings
  against the targets in section 2 (run by hand before part 1 is merged, then in the nightly full run).
- **Walks**: the builder, the list and the record at 1278 x 635 (no page scroll) and the phone record at 390 x 844,
  as a System admin, HR in scope, a manager, the person and someone without the key.

## 10. Open points for the founder

- Encrypting Special values in `protected` means they cannot be searched, sorted or reported on at all. Suggested:
  yes (as Aadhaar today).
- Self-service create (people adding their own records, e.g. "my certifications"): per object, off by default.
  Suggested: yes, with the person's own records editable only while the record has no approval.
