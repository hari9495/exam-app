// Item 103 part 1 (custom objects): the designed PLT-22 object builder and PLT-26 list and record with `live`. The API
// decides everything (definitions are checked on publish; who sees which record is the object's scope; each field's
// value comes through field access, masked or left out on the server). These screens only show what it sent.
import { useEffect, useState, type ReactNode } from 'react';
import { ArrowLeft, Boxes, ChevronDown, Download, EyeOff, GripVertical, Lock, Monitor, MoveRight, Plus, Smartphone, Upload } from 'lucide-react';
import { Button, IconButton } from '../../components/button';
import { Badge } from '../../components/display';
import { EmptyState, ErrorState, InlineAlert, Meter, NoAccessState, Skeleton } from '../../components/feedback';
import { formatDate } from '../../lib/format';
import { Drawer } from '../../components/drawer';
import { ConfirmDialog, Dialog } from '../../components/overlay';
import { Segment } from '../../components/segment';
import { isFilterActive } from '../../lib/table';
import { ConditionBuilder, emptyRule } from '../../components/condition';
import { evalGroup, fromServerGroup, toServerGroup, type FormDef, type FormEffect, type FormRuleDef } from '../../lib/forms';
import { summariseConditions, type Rule } from '../../lib/rules';
import { formRuleFields } from '../desk/catalog-admin';
import { FormField, FieldRow } from '../../components/field';
import { NumberField, TextField } from '../../components/inputs';
import { Select } from '../../components/select';
import { Checkbox, RadioGroup, Switch } from '../../components/choice';
import { DataTable, type TableColumn } from '../../components/table';
import { Card, DescriptionList, FillPage, ListRow, ObjectHeader, PageHeader, Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/shell';
import { Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger } from '../../components/menu';
import { Icon } from '../../components/foundations';
import { useToast } from '../../components/notify';
import { FileUpload } from '../../components/upload';
import { Timeline } from '../../components/timeline';
import { PhoneFrame } from '../_kit/frames';
import { ListPage, Tile, Workspace } from './platform-kit';
import { sensitiveCategory, apiNameFrom } from './custom';
import { CustomButtonBar, type RecordButton } from '../platform-b/custom-buttons-screens';

type LoadState = 'loading' | 'ready' | 'error' | 'no-access';
export type ObjectFieldType = 'text' | 'textarea' | 'number' | 'email' | 'phone' | 'url' | 'date' | 'choice' | 'multi_choice' | 'checkbox' | 'person' | 'location' | 'cost_centre' | 'record' | 'file';
export type ObjectDataClass = 'public' | 'internal' | 'personal' | 'confidential' | 'special';
export type ObjectScopeModel = 'follows_person' | 'owner' | 'entity' | 'restricted';

/** One field of the draft (what the builder edits; the API checks it again on publish). */
export interface ObjectFieldDraft {
  key: string;
  label: string;
  type: ObjectFieldType;
  dataClass: ObjectDataClass;
  statutory?: boolean;
  required?: boolean;
  unique?: boolean;
  indexed?: boolean;
  options?: { value: string; label: string }[];
  /** Part 2: a record field links to a record of this object (its API name). */
  relation?: { to: string };
}
export interface ObjectDraft {
  key: string;
  label: string;
  pluralLabel: string;
  scopeModel: ObjectScopeModel;
  personField: string | null;
  titleField: string | null;
  selfService: boolean;
  /** Answer 3137: "Send changes to your webhook" (on unless switched off). */
  sendWebhooks?: boolean;
  status: 'draft' | 'active' | 'retired';
  publishedVersion: number | null;
  version: number;
  fields: ObjectFieldDraft[];
  /** Part 5: fields removed from a published version (values kept 30 days; bring one back with the same type). */
  archivedFields?: ObjectArchivedField[];
  /** Part 5: a publish waiting for a second System Admin. */
  pendingPublish?: { by: string | null; at: string; reasons: string[] } | null;
  /** Part 5: records go this many months after `retentionFrom` (a date field, or "person_left"); 0 keeps them. */
  retentionMonths?: number;
  retentionFrom?: string | null;
  /** Part 5: the latest jobs on the records (a version applied, values copied), with progress. */
  jobs?: ObjectJob[];
}
export interface ObjectArchivedField {
  key: string;
  type: ObjectFieldType;
  label: string;
  dataClass?: ObjectDataClass;
  statutory?: boolean;
  at: string;
}
export interface ObjectJob {
  id: string;
  kind: 'apply' | 'convert';
  version: number;
  from: string | null;
  to: string | null;
  status: 'queued' | 'running' | 'done' | 'failed';
  total: number;
  done: number;
  skipped: number;
  error: string | null;
  createdAt: string;
}
/** Part 5: a dry run of copying one field into another (nothing changed). */
export interface CopyCheck {
  copy: number;
  alreadyFilled: number;
  empty: number;
  notConverted: number;
  examples: { recordId: string; title: string | null; value: string | null }[];
}
/** Part 5: a removed field's values are kept this many days. */
export const ARCHIVE_DAYS = 30;
export interface LiveObjectBuilder {
  state: LoadState;
  onRetry: () => void;
  /** The company's objects, to switch between them, and the one open (null: none yet). */
  objects: { key: string; label: string; status: string }[];
  data: ObjectDraft | null;
  onOpen: (key: string) => void;
  onCreate: (input: { key: string; label: string; pluralLabel: string; scopeModel: ObjectScopeModel }) => Promise<unknown>;
  onSave: (draft: ObjectDraft) => Promise<unknown>;
  onPublish: () => Promise<unknown>;
  /** Where the records list opens (for a published object). */
  onOpenRecords?: () => void;
  /** Part 2: the page layout builder (PLT-23) for a published object. */
  onOpenLayout?: () => void;
  /** Part 3 (PLT-22): published objects whose link fields point at this one. */
  incoming?: { key: string; label: string; field: string }[];
  /** Part 3 (PLT-22 Starters): a new draft object from a YukthiX starter (edited before it is published). */
  onUseStarter?: (s: ObjectStarter) => Promise<unknown>;
  /** Answer 3137: switches this object's webhook events at once (System Admins). */
  onWebhook?: (on: boolean) => Promise<unknown>;
  /** Part 5: who is signed in (a publish they asked for waits for someone else). */
  me?: string | null;
  /** Part 5: copy one field's values into another; `dryRun` checks and changes nothing. */
  onCopyValues?: (input: { from: string; to: string; dryRun: boolean }) => Promise<CopyCheck | { job: string; total: number }>;
  onRetryJob?: (id: string) => Promise<unknown>;
}

export interface ObjectStarter {
  key: string;
  label: string;
  pluralLabel: string;
  scopeModel: ObjectScopeModel;
  personField: string | null;
  titleField: string;
  summary: string;
  fields: ObjectFieldDraft[];
}
const ch = (...l: string[]) => l.map((x) => ({ value: x.toLowerCase().replace(/\W+/g, '_').replace(/^_|_$/g, ''), label: x }));
/** PLT-22 starters: drafts a company edits before publishing (the API checks them as any draft). */
export const OBJECT_STARTERS: ObjectStarter[] = [
  { key: 'vehicle', label: 'Vehicle', pluralLabel: 'Vehicles', scopeModel: 'entity', personField: null, titleField: 'registration', summary: 'Company vehicles by site: registration, type, insurance and fitness dates.', fields: [{ key: 'registration', label: 'Registration number', type: 'text', dataClass: 'internal', required: true, unique: true, indexed: true }, { key: 'vehicle_type', label: 'Type', type: 'choice', dataClass: 'internal', options: ch('Car', 'Two-wheeler', 'Bus', 'Truck') }, { key: 'site', label: 'Site', type: 'location', dataClass: 'internal', required: true }, { key: 'insurance_until', label: 'Insurance valid until', type: 'date', dataClass: 'internal' }, { key: 'fitness_until', label: 'Fitness valid until', type: 'date', dataClass: 'internal' }] },
  { key: 'ppe_issue', label: 'Uniform & PPE issue', pluralLabel: 'Uniform & PPE issues', scopeModel: 'follows_person', personField: 'employee', titleField: 'reference', summary: 'What each person was given, when, and when it comes back.', fields: [{ key: 'reference', label: 'Reference', type: 'text', dataClass: 'internal', required: true, unique: true, indexed: true }, { key: 'employee', label: 'Employee', type: 'person', dataClass: 'internal', required: true }, { key: 'item', label: 'Item', type: 'choice', dataClass: 'internal', required: true, options: ch('Safety shoes', 'Helmet', 'Uniform shirt', 'Gloves') }, { key: 'size', label: 'Size', type: 'text', dataClass: 'internal' }, { key: 'issued_on', label: 'Issued on', type: 'date', dataClass: 'internal', required: true }, { key: 'return_due', label: 'Return due', type: 'date', dataClass: 'internal' }] },
  { key: 'transport_pass', label: 'Canteen / transport pass', pluralLabel: 'Canteen / transport passes', scopeModel: 'follows_person', personField: 'employee', titleField: 'pass_number', summary: 'Passes for the canteen or the company bus, with the route and validity.', fields: [{ key: 'pass_number', label: 'Pass number', type: 'text', dataClass: 'internal', required: true, unique: true, indexed: true }, { key: 'employee', label: 'Employee', type: 'person', dataClass: 'internal', required: true }, { key: 'pass_type', label: 'Pass for', type: 'choice', dataClass: 'internal', required: true, options: ch('Canteen', 'Transport') }, { key: 'route', label: 'Route', type: 'text', dataClass: 'internal' }, { key: 'valid_until', label: 'Valid until', type: 'date', dataClass: 'internal' }] },
  { key: 'union_membership', label: 'Union membership', pluralLabel: 'Union memberships', scopeModel: 'follows_person', personField: 'employee', titleField: 'membership_number', summary: 'Trade union membership. Special data: kept apart and encrypted.', fields: [{ key: 'membership_number', label: 'Membership number', type: 'text', dataClass: 'internal', required: true }, { key: 'employee', label: 'Employee', type: 'person', dataClass: 'internal', required: true }, { key: 'union_name', label: 'Union', type: 'text', dataClass: 'special', required: true }, { key: 'joined_on', label: 'Joined on', type: 'date', dataClass: 'confidential' }] },
  { key: 'site_induction', label: 'Site induction', pluralLabel: 'Site inductions', scopeModel: 'follows_person', personField: 'employee', titleField: 'reference', summary: 'Who was inducted at which site, by whom, and when it is due again.', fields: [{ key: 'reference', label: 'Reference', type: 'text', dataClass: 'internal', required: true, unique: true }, { key: 'employee', label: 'Employee', type: 'person', dataClass: 'internal', required: true }, { key: 'site', label: 'Site', type: 'location', dataClass: 'internal', required: true }, { key: 'inducted_on', label: 'Inducted on', type: 'date', dataClass: 'internal', required: true }, { key: 'refresher_due', label: 'Refresher due', type: 'date', dataClass: 'internal' }] },
];

/** PLT-22 live: this object's links out (people, places, cost centres, other objects) and the links into it. */
function LiveRelationshipDiagram({ label, fields, incoming, names = {} }: { label: string; fields: ObjectFieldDraft[]; incoming: { label: string; field: string }[]; names?: Record<string, string> }) {
  const KIND: Partial<Record<ObjectFieldType, string>> = { person: 'Employee', location: 'Location', cost_centre: 'Cost centre' };
  const out = fields.filter((f) => KIND[f.type] || f.type === 'record').map((f) => ({ label: f.type === 'record' ? (f.relation?.to ? (names[f.relation.to] ?? f.relation.to) : 'another object') : KIND[f.type]!, sub: `${f.label} · link · many-to-one` }));
  const into = incoming.map((x) => ({ label: x.label, sub: `${x.field} · links here` }));
  const rows = Math.max(out.length, into.length, 1);
  const h = rows * 80 + 20;
  const mid = h / 2 - 30;
  const name = `Relationships: ${label}${out.length ? ` links to ${out.map((o) => o.label).join(', ')}` : ''}${into.length ? `; ${into.map((o) => o.label).join(', ')} link here` : ''}`;
  return (
    <svg className="yx-plt-diagram" viewBox={`0 0 700 ${h}`} role="img" aria-label={name}>
      {out.map((b, i) => <line key={`lo${i}`} x1="190" y1={10 + i * 80 + 30} x2="250" y2={mid + 30} />)}
      {into.map((b, i) => <line key={`li${i}`} x1="440" y1={mid + 30} x2="500" y2={10 + i * 80 + 30} />)}
      {[{ x: 250, y: mid, label, sub: 'this object', self: true }, ...out.map((b, i) => ({ ...b, x: 10, y: 10 + i * 80, self: false })), ...into.map((b, i) => ({ ...b, x: 500, y: 10 + i * 80, self: false }))].map((b, i) => (
        <g key={i}>
          <rect x={b.x} y={b.y} width={190} height={60} rx={6} data-self={b.self || undefined} />
          <text x={b.x + 12} y={b.y + 26}>{b.label.length > 24 ? `${b.label.slice(0, 23)}…` : b.label}</text>
          <text x={b.x + 12} y={b.y + 46} data-muted>
            {b.sub.length > 28 ? `${b.sub.slice(0, 27)}…` : b.sub}
          </text>
        </g>
      ))}
    </svg>
  );
}

/** The usual English plural of a name's last word (bus: buses, category: categories, vehicle: vehicles). */
export function pluralOf(name: string) {
  const n = name.trim();
  if (!n) return '';
  if (/[^aeiou]y$/i.test(n)) return `${n.slice(0, -1)}ies`;
  if (/(s|x|z|ch|sh)$/i.test(n)) return `${n}es`;
  return `${n}s`;
}

const TYPE_LABEL: Record<ObjectFieldType, string> = { text: 'Short text', textarea: 'Long text', number: 'Number', email: 'Email', phone: 'Phone', url: 'Web address', date: 'Date', choice: 'Pick one', multi_choice: 'Pick several', checkbox: 'Tick box', person: 'Person', location: 'Location', cost_centre: 'Cost centre', record: 'Link to a record', file: 'File' };
const CLASS_LABEL: Record<ObjectDataClass, string> = { public: 'Public', internal: 'Internal', personal: 'Personal', confidential: 'Confidential', special: 'Special' };
const SCOPE_LABEL: Record<ObjectScopeModel, string> = { follows_person: 'Follows the person', owner: 'Owner and their managers', entity: 'By legal entity, location and department', restricted: 'Named members only' };

/** PLT-22 live: the company's object, its fields with their class, and who sees its records. */
export function LiveObjectBuilderBody({ live }: { live: LiveObjectBuilder }) {
  if (live.state === 'no-access') return <NoAccessState grantedBy="your System Admin" what="custom objects" />;
  if (live.state === 'error') return <ErrorState title="Custom objects did not load" description="Try again in a moment." onRetry={live.onRetry} />;
  if (live.state === 'loading') return <Skeleton height={320} />;
  return <Builder key={live.data ? `${live.data.key}:${live.data.version}` : 'none'} live={live} />;
}

function Builder({ live }: { live: LiveObjectBuilder }) {
  const { toast } = useToast();
  const [draft, setDraft] = useState<ObjectDraft | null>(live.data);
  const [sheet, setSheet] = useState<ObjectFieldDraft | null>(null);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (what: () => Promise<unknown>, done: string | ((result: unknown) => string)) => {
    setBusy(true);
    setFailed(null);
    try {
      const result = await what();
      toast({ tone: 'success', title: typeof done === 'string' ? done : done(result) });
    } catch (e) {
      setFailed(e instanceof Error ? e.message : 'That did not go through.');
    } finally {
      setBusy(false);
    }
  };
  const [starting, setStarting] = useState<string | null>(null);
  const startFrom = async (st: ObjectStarter) => {
    setStarting(st.key);
    await run(() => live.onUseStarter!(st), `${st.label} started as a draft`);
    setStarting(null);
  };
  const fields = draft?.fields ?? [];
  const published = Boolean(draft?.publishedVersion);
  const retired = draft?.status === 'retired';
  const [copying, setCopying] = useState(false);
  // Part 5: the second person publishes the version asked for as it is (saving the draft first would withdraw the request).
  const pending = draft?.pendingPublish ?? null;
  const mine = Boolean(pending && live.me && pending.by === live.me);
  const dirty = JSON.stringify(draft) !== JSON.stringify(live.data);
  const publish = () =>
    void run(
      async () => {
        if (dirty || !pending) await live.onSave(draft!);
        return live.onPublish();
      },
      (r) => ((r as { pending?: unknown } | undefined)?.pending ? 'Sent: another System Admin publishes this version' : 'Published: the new version is live'),
    );
  const bringBack = (a: ObjectArchivedField) => draft && setDraft({ ...draft, fields: [...draft.fields, { key: a.key, label: a.label, type: a.type, dataClass: a.dataClass ?? 'internal', statutory: a.statutory }] });
  const removeField = () => {
    if (!draft || !editingKey) return;
    setDraft({ ...draft, fields: draft.fields.filter((x) => x.key !== editingKey) });
    setSheet(null);
    setEditingKey(null);
  };
  const keepUntil = (at: string) => formatDate(new Date(new Date(at).getTime() + ARCHIVE_DAYS * 86_400_000));
  const labelOf = (k: string | null) => fields.find((f) => f.key === k)?.label ?? k ?? '';
  const retentionFields = fields.filter((f) => f.type === 'date' && f.dataClass !== 'confidential' && f.dataClass !== 'special');
  // One menu to switch object or start a new one, so the header keeps the design's single row of actions.
  const picker = (
    <>
      <Menu>
        <MenuTrigger asChild>
          <Button icon={ChevronDown}>Objects</Button>
        </MenuTrigger>
        <MenuContent align="end">
          <MenuLabel>Open an object</MenuLabel>
          {live.objects.map((o) => (
            <MenuItem key={o.key} onSelect={() => live.onOpen(o.key)}>
              {`${o.label}${o.status === 'draft' ? ' (draft)' : o.status === 'retired' ? ' (retired)' : ''}`}
            </MenuItem>
          ))}
          <MenuItem icon={Plus} onSelect={() => setCreating(true)}>
            New object
          </MenuItem>
        </MenuContent>
      </Menu>
      {published && live.onOpenRecords && <Button onClick={live.onOpenRecords}>Open records</Button>}
      {published && live.onOpenLayout && <Button onClick={live.onOpenLayout}>Page layout</Button>}
    </>
  );
  const columns: TableColumn<ObjectFieldDraft>[] = [
    { key: 'label', header: 'Field', value: (r) => r.label },
    { key: 'key', header: 'API name', type: 'id', value: (r) => r.key },
    { key: 'type', header: 'Type', value: (r) => TYPE_LABEL[r.type] },
    { key: 'cls', header: 'Class', type: 'status', value: (r) => `${CLASS_LABEL[r.dataClass]}${r.statutory ? ' · statutory' : ''}`, statusTone: (v) => (String(v).startsWith('Special') || String(v).includes('statutory') ? 'danger' : String(v).startsWith('Confidential') ? 'warning' : 'neutral') },
    { key: 'rules', header: 'Rules', value: (r) => [r.required && 'Required', r.unique && 'Unique', r.indexed && 'Filter and sort'].filter(Boolean).join(' · ') },
  ];
  const sensitive = sheet ? sensitiveCategory(sheet.label) : null;
  // A link or a file is never Special or statutory (its value is an id; what it points at keeps its own class).
  const linkish = sheet?.type === 'record' || sheet?.type === 'file';
  const needsSpecial = Boolean(sensitive) && sheet?.dataClass !== 'special' && !linkish;
  const targets = live.objects.filter((x) => x.key !== draft?.key && x.status !== 'retired');
  const needsTarget = sheet?.type === 'record' && !sheet.relation?.to;
  const saveField = () => {
    if (!draft || !sheet) return;
    const f = { ...sheet, key: sheet.key || apiNameFrom(sheet.label), ...(linkish ? { statutory: false, unique: false, indexed: false, dataClass: sheet.dataClass === 'special' ? ('confidential' as const) : sheet.dataClass } : {}) };
    if (f.type !== 'record') delete f.relation;
    setDraft({ ...draft, fields: editingKey ? draft.fields.map((x) => (x.key === editingKey ? f : x)) : [...draft.fields, f] });
    setSheet(null);
    setEditingKey(null);
  };
  return (
    <>
      {!draft ? (
        <EmptyState title="No custom objects yet" description="Make an object for what your company tracks: a vehicle register, a uniform issue, a club." action={<Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>New object</Button>} />
      ) : (
        <FillPage>
          <ObjectHeader
            name={draft.label}
            icon={Boxes}
            secondary={`Custom object · api name ${draft.key} · placed under People › More`}
            status={<Badge tone={draft.status === 'active' ? 'success' : draft.status === 'retired' ? 'neutral' : 'info'}>{draft.status === 'active' ? `Published v${draft.publishedVersion}` : draft.status === 'retired' ? 'Retired' : 'Draft'}</Badge>}
            facts={[
              { label: 'Fields', value: `${fields.length} of 200` },
              { label: 'Scope model', value: SCOPE_LABEL[draft.scopeModel] },
              { label: 'Self-service', value: draft.selfService ? 'On' : 'Off' },
            ]}
            actions={
              <>
                {picker}
                {!retired && (
                  <>
                    <Button loading={busy} onClick={() => void run(() => live.onSave(draft), 'Draft saved')}>
                      Save draft
                    </Button>
                    <Button variant="primary" loading={busy} disabled={mine && !dirty} onClick={publish}>
                      {pending && !mine && !dirty ? 'Publish as second person' : 'Publish'}
                    </Button>
                  </>
                )}
              </>
            }
          />
          {failed && <InlineAlert tone="danger" title="That did not go through">{failed}</InlineAlert>}
          {pending && (
            <InlineAlert tone="warning" title={mine ? 'Waiting for another System Admin to publish' : 'Another System Admin asked you to publish this version'}>
              {`${pending.reasons.join('; ')}. Asked on ${formatDate(new Date(pending.at))}. `}
              {mine ? 'Changing the draft withdraws the request.' : 'Check the change, then publish it as the second person.'}
            </InlineAlert>
          )}
          <Tabs defaultValue="fields" className="yx-fill__body">
            <TabsList aria-label="Object builder">
              <TabsTrigger value="fields" count={fields.length}>Fields</TabsTrigger>
              <TabsTrigger value="relationships">Relationships</TabsTrigger>
              <TabsTrigger value="scope">Scope model</TabsTrigger>
              {published && (live.onCopyValues || draft.jobs?.length) ? <TabsTrigger value="changes" count={draft.jobs?.filter((j) => j.status === 'queued' || j.status === 'running').length || undefined}>Record changes</TabsTrigger> : null}
              {live.onUseStarter && <TabsTrigger value="starters">Starters</TabsTrigger>}
            </TabsList>
            <TabsContent value="relationships">
              <Card title="Relationships" actions={<Button size="sm" icon={Plus} onClick={() => { setEditingKey(null); setSheet({ key: '', label: '', type: 'record', dataClass: 'internal' }); }}>Add relationship</Button>}>
                <LiveRelationshipDiagram label={draft.label} fields={fields} incoming={live.incoming ?? []} names={Object.fromEntries((live.objects ?? []).map((x) => [x.key, x.label]))} />
                <p className="yx-plt-muted">A record that others link to stays until those links are removed; you see how many first.</p>
              </Card>
            </TabsContent>
            {live.onUseStarter && (
              <TabsContent value="starters">
                <div className="yx-plt-grid" data-cols="3">
                  {OBJECT_STARTERS.map((st) => (
                    <Tile key={st.key} title={st.label} badge={<Badge tone="info">YukthiX starter</Badge>} actions={<Button size="sm" loading={starting === st.key} onClick={() => void startFrom(st)}>Use starter</Button>}>
                      <p className="yx-plt-muted">{st.summary} Edit for your company after you start.</p>
                    </Tile>
                  ))}
                </div>
              </TabsContent>
            )}
            <TabsContent value="fields">
              <div className="yx-plt-stack">
                <div className="yx-plt-row">
                  <Button icon={Plus} onClick={() => { setEditingKey(null); setSheet({ key: '', label: '', type: 'text', dataClass: 'internal' }); }}>
                    Add field
                  </Button>
                  <span className="yx-plt-muted">A field can link to a record of another object, or hold a file.</span>
                </div>
                <DataTable label="Fields" columns={columns} rows={fields} getRowId={(r) => r.key} onRowClick={(r) => { setEditingKey(r.key); setSheet(r); }} empty={<EmptyState compact title="No fields yet" description="Add the fields a record holds." />} />
                {Boolean(draft.archivedFields?.length) && (
                  <Card title="Removed fields">
                    <p className="yx-plt-muted">{`Hidden since they were removed; their values are kept ${ARCHIVE_DAYS} days. Bring one back, then publish, to show them again.`}</p>
                    <div className="yx-plt-stack">
                      {draft.archivedFields!.map((a) => (
                        <div key={a.key} className="yx-plt-row">
                          <span>{`${a.label} · ${TYPE_LABEL[a.type]} · values kept until ${keepUntil(a.at)}`}</span>
                          <Button size="sm" disabled={fields.some((f) => f.key === a.key)} onClick={() => bringBack(a)}>
                            {fields.some((f) => f.key === a.key) ? 'Back in the draft' : 'Bring back'}
                          </Button>
                        </div>
                      ))}
                    </div>
                  </Card>
                )}
              </div>
            </TabsContent>
            {published && (live.onCopyValues || draft.jobs?.length) ? (
              <TabsContent value="changes">
                <div className="yx-plt-stack">
                  {live.onCopyValues && (
                    <div className="yx-plt-row">
                      <Button onClick={() => setCopying(true)}>Copy values between fields</Button>
                      <span className="yx-plt-muted">To change a field&apos;s type: add the new field, copy the values into it, then remove the old one.</span>
                    </div>
                  )}
                  <Card title="Changes to records">
                    <p className="yx-plt-muted">A published version that changes how records are kept, and each copy, is applied to the records in the background.</p>
                    {draft.jobs?.length ? (
                      <div className="yx-plt-stack">
                        {draft.jobs.map((j) => (
                          <div key={j.id} className="yx-plt-row">
                            <span>{j.kind === 'apply' ? `Version ${j.version} applied to the records` : `Copy "${labelOf(j.from)}" into "${labelOf(j.to)}"`}</span>
                            <Meter label="Records done" value={j.done} max={Math.max(j.total, 1)} warnAt={101} dangerAt={101} valueText={`${j.done.toLocaleString('en-IN')} of ${j.total.toLocaleString('en-IN')}`} />
                            <Badge tone={j.status === 'done' ? 'success' : j.status === 'failed' ? 'danger' : 'info'}>{j.status === 'done' ? 'Done' : j.status === 'failed' ? 'Stopped' : j.status === 'running' ? 'Running' : 'Waiting'}</Badge>
                            {j.skipped > 0 && <span className="yx-plt-muted">{`${j.skipped} did not convert (left empty)`}</span>}
                            {j.error && <span className="yx-plt-muted">{j.error}</span>}
                            {j.status === 'failed' && live.onRetryJob && (
                              <Button size="sm" loading={busy} onClick={() => void run(() => live.onRetryJob!(j.id), 'Started again: it goes on where it stopped')}>
                                Run again
                              </Button>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <EmptyState compact title="No changes to records yet" />
                    )}
                  </Card>
                </div>
              </TabsContent>
            ) : null}
            <TabsContent value="scope">
              <Card title="Who can see records">
                <div className="yx-plt-stack">
                  <RadioGroup aria-label="Scope model" value={draft.scopeModel} onChange={(v) => setDraft({ ...draft, scopeModel: v as ObjectScopeModel })} options={(Object.keys(SCOPE_LABEL) as ObjectScopeModel[]).map((v) => ({ value: v, label: SCOPE_LABEL[v] }))} />
                  {published && <InlineAlert tone="info" title="Changes here apply when you publish. A new scope model or person field needs another System Admin to publish it; the records are then written again." />}
                  <FieldRow>
                    <FormField label="The person a record is about" optional={draft.scopeModel !== 'follows_person'}>
                      <Select aria-label="Person field" value={draft.personField ?? 'none'} onChange={(v) => setDraft({ ...draft, personField: v === 'none' ? null : v })} options={[{ value: 'none', label: 'None' }, ...fields.filter((f) => f.type === 'person').map((f) => ({ value: f.key, label: f.label }))]} />
                    </FormField>
                    <FormField label="Title in lists and search" optional>
                      <Select aria-label="Title field" value={draft.titleField ?? 'none'} onChange={(v) => setDraft({ ...draft, titleField: v === 'none' ? null : v })} options={[{ value: 'none', label: 'None' }, ...fields.filter((f) => (f.dataClass === 'public' || f.dataClass === 'internal') && !f.statutory).map((f) => ({ value: f.key, label: f.label }))]} />
                    </FormField>
                  </FieldRow>
                  <Checkbox checked={draft.selfService} onChange={(v) => setDraft({ ...draft, selfService: v })} label="People add and change their own records" description="Off by default. Only for an object that follows the person." />
                </div>
              </Card>
              <Card title="Keep records">
                <p className="yx-plt-muted">Off by default: records are kept until someone deletes them. A deleted record can be brought back for 30 days; nothing is deleted while a legal hold covers the person or the company.</p>
                <FieldRow>
                  <FormField label="Delete records" helper={published ? 'Applies from the next nightly run after you save the draft.' : 'Publish the object first: retention counts from one of its published fields.'}>
                    <Select
                      aria-label="Delete records"
                      disabled={!published}
                      value={draft.retentionMonths ? (draft.retentionFrom ?? 'keep') : 'keep'}
                      onChange={(v) => setDraft({ ...draft, retentionFrom: !v || v === 'keep' ? null : v, retentionMonths: !v || v === 'keep' ? 0 : draft.retentionMonths || 12 })}
                      options={[{ value: 'keep', label: 'Never (keep them)' }, ...retentionFields.map((f) => ({ value: f.key, label: `After "${f.label}"` })), ...(draft.personField ? [{ value: 'person_left', label: 'After the person leaves' }] : [])]}
                    />
                  </FormField>
                  {draft.retentionMonths ? (
                    <FormField label="Months after">
                      <NumberField aria-label="Months after" value={draft.retentionMonths} min={1} max={120} onChange={(n) => setDraft({ ...draft, retentionMonths: n ?? 1 })} />
                    </FormField>
                  ) : null}
                </FieldRow>
              </Card>
              {live.onWebhook && (
                <Card title="Webhook">
                  <Switch
                    checked={draft.sendWebhooks !== false}
                    disabled={busy}
                    onChange={(on) => void run(async () => (await live.onWebhook!(on), setDraft({ ...draft, sendWebhooks: on })), on ? 'Changes are sent to your webhook' : 'Changes are no longer sent to your webhook')}
                    label="Send changes to your webhook"
                    description="On by default. An event names the record and the fields that changed, never their values. Restricted objects never send one."
                  />
                </Card>
              )}
            </TabsContent>
          </Tabs>
        </FillPage>
      )}
      {sheet && (
        <Drawer open onOpenChange={(o) => !o && setSheet(null)} title={sheet.label ? `Field · ${sheet.label}` : 'Add field'} size="lg" footer={<>{editingKey && <Button variant="danger" onClick={removeField}>Remove field</Button>}<Button onClick={() => setSheet(null)}>Cancel</Button><Button variant="primary" disabled={needsSpecial || needsTarget || sheet.label.trim().length < 2} onClick={saveField}>Save field</Button></>}>
          <div className="yx-plt-stack">
            {editingKey && published && draft?.publishedVersion && <InlineAlert tone="info" title={`Removing a published field hides it when you publish; its values are kept ${ARCHIVE_DAYS} days. A type changes in place only from short text to long text, or from a number or date to text.`} />}
            <FieldRow>
              <FormField label="Label" required>
                <TextField value={sheet.label} onChange={(v) => setSheet({ ...sheet, label: v })} maxLength={120} />
              </FormField>
              <FormField label="API name" helper="Fixed once the object is published.">
                <TextField value={editingKey ?? apiNameFrom(sheet.label)} readOnly />
              </FormField>
            </FieldRow>
            <FieldRow>
              <FormField label="Type">
                <Select aria-label="Type" options={(Object.keys(TYPE_LABEL) as ObjectFieldType[]).map((t) => ({ value: t, label: TYPE_LABEL[t] }))} value={sheet.type} onChange={(v) => v && setSheet({ ...sheet, type: v as ObjectFieldType })} />
              </FormField>
              <FormField label="Data class" error={needsSpecial ? `This looks like ${sensitive} data. Set the class to Special.` : null}>
                <Select aria-label="Data class" options={(Object.keys(CLASS_LABEL) as ObjectDataClass[]).filter((c) => !linkish || c !== 'special').map((c) => ({ value: c, label: CLASS_LABEL[c] }))} value={sheet.dataClass} onChange={(v) => v && setSheet({ ...sheet, dataClass: v as ObjectDataClass })} />
              </FormField>
            </FieldRow>
            {sheet.type === 'record' && (
              <FormField label="Links to" required error={targets.length ? null : 'Make the other object first: a link points at a record of another object.'}>
                <Select aria-label="Links to" disabled={Boolean(editingKey && published)} value={sheet.relation?.to ?? null} onChange={(v) => v && setSheet({ ...sheet, relation: { to: v } })} options={targets.map((x) => ({ value: x.key, label: x.label }))} />
              </FormField>
            )}
            {sheet.type === 'file' && <InlineAlert tone="info" title="One file per record: PDF, JPG, PNG, Word or Excel, up to 10 MB. It opens only after the virus scan." />}
            {(sheet.dataClass === 'special' || sheet.statutory) && (
              <InlineAlert tone="warning" title="Special and statutory values">
                Kept apart and encrypted when Special; never searchable, filterable or a title; only roles with this object&apos;s Special key see them in full.
              </InlineAlert>
            )}
            {(sheet.type === 'choice' || sheet.type === 'multi_choice') && (
              <FormField label="Choices" helper="One per line.">
                <TextField value={(sheet.options ?? []).map((o) => o.label).join('\n')} onChange={(v) => setSheet({ ...sheet, options: v.split('\n').map((x) => x.trim()).filter(Boolean).map((l) => ({ value: apiNameFrom(l) || l.toLowerCase(), label: l })) })} />
              </FormField>
            )}
            <Checkbox checked={Boolean(sheet.required)} onChange={(v) => setSheet({ ...sheet, required: v })} label="Required" />
            {!linkish && (
              <>
                <Checkbox checked={Boolean(sheet.statutory)} onChange={(v) => setSheet({ ...sheet, statutory: v })} label="Statutory (PAN, UAN, a bank account)" description="Floored like Special: Masked for anyone without the Special key." />
                <Checkbox checked={Boolean(sheet.unique)} onChange={(v) => setSheet({ ...sheet, unique: v })} label="Unique" description="Public or Internal text, number, email or phone; up to 3." />
                <Checkbox checked={Boolean(sheet.indexed)} onChange={(v) => setSheet({ ...sheet, indexed: v })} label="Filter and sort on it" description="Below Confidential; up to 4." />
              </>
            )}
          </div>
        </Drawer>
      )}
      {creating && <NewObject onClose={() => setCreating(false)} onCreate={live.onCreate} />}
      {copying && live.onCopyValues && draft && <CopyValues fields={fields} onCopy={live.onCopyValues} onClose={() => setCopying(false)} />}
    </>
  );
}

/** Part 5: one field's values copied into another, checked first (nothing changes until Copy). */
function CopyValues({ fields, onCopy, onClose }: { fields: ObjectFieldDraft[]; onCopy: NonNullable<LiveObjectBuilder['onCopyValues']>; onClose: () => void }) {
  const { toast } = useToast();
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [check, setCheck] = useState<CopyCheck | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const fillable = fields.filter((f) => !['person', 'location', 'cost_centre', 'record', 'file'].includes(f.type));
  const go = async (dryRun: boolean) => {
    setBusy(true);
    setFailed(null);
    try {
      const r = await onCopy({ from: from!, to: to!, dryRun });
      if (dryRun) setCheck(r as CopyCheck);
      else {
        toast({ tone: 'success', title: 'Copying started: follow it under Record changes' });
        onClose();
      }
    } catch (e) {
      setFailed(e instanceof Error ? e.message : 'That did not go through.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      size="md"
      onOpenChange={(o) => !o && onClose()}
      title="Copy values between fields"
      description="Only empty fields are filled. A value that does not fit the new field is left out and listed first."
      notice={failed ? <InlineAlert tone="danger" title="That did not go through">{failed}</InlineAlert> : undefined}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          {check ? (
            <Button variant="primary" loading={busy} disabled={!check.copy} onClick={() => void go(false)}>
              {`Copy ${check.copy.toLocaleString('en-IN')} ${check.copy === 1 ? 'value' : 'values'}`}
            </Button>
          ) : (
            <Button variant="primary" loading={busy} disabled={!from || !to || from === to} onClick={() => void go(true)}>
              Check
            </Button>
          )}
        </>
      }
    >
      <div className="yx-plt-stack">
        <FieldRow>
          <FormField label="From">
            <Select aria-label="From" value={from} onChange={(v) => (setFrom(v), setCheck(null))} options={fields.filter((f) => f.key !== to).map((f) => ({ value: f.key, label: f.label }))} />
          </FormField>
          <FormField label="Into" helper="Its class is the same as the first field's or higher.">
            <Select aria-label="Into" value={to} onChange={(v) => (setTo(v), setCheck(null))} options={fillable.filter((f) => f.key !== from).map((f) => ({ value: f.key, label: `${f.label} (${TYPE_LABEL[f.type]})` }))} />
          </FormField>
        </FieldRow>
        {check && (
          <>
            <InlineAlert tone={check.notConverted ? 'warning' : 'success'} title={`${check.copy.toLocaleString('en-IN')} to copy · ${check.notConverted.toLocaleString('en-IN')} do not fit · ${check.alreadyFilled.toLocaleString('en-IN')} already filled · ${check.empty.toLocaleString('en-IN')} empty`} />
            {check.examples.length > 0 && (
              <DescriptionList items={check.examples.map((x) => ({ label: x.title ?? 'A record', value: x.value ?? 'Its value is not shown (above Internal)' }))} />
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}

function NewObject({ onClose, onCreate }: { onClose: () => void; onCreate: LiveObjectBuilder['onCreate'] }) {
  const { toast } = useToast();
  const [label, setLabel] = useState('');
  // 3087: the name for many follows the name (an English plural) until the admin types their own.
  const [plural, setPlural] = useState<string | null>(null);
  const many = plural ?? pluralOf(label);
  const [scope, setScope] = useState<ObjectScopeModel>('entity');
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    setFailed(null);
    try {
      await onCreate({ key: apiNameFrom(label), label: label.trim(), pluralLabel: many.trim() || pluralOf(label), scopeModel: scope });
      toast({ tone: 'success', title: 'Object added as a draft' });
      onClose();
    } catch (e) {
      setFailed(e instanceof Error ? e.message : 'It could not be added.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Drawer open onOpenChange={(o) => !o && onClose()} title="New object" size="md" notice={failed && <InlineAlert tone="danger" title="Not added">{failed}</InlineAlert>} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={label.trim().length < 2} onClick={() => void save()}>Add object</Button></>}>
      <div className="yx-plt-stack">
        <FormField label="Name" required>
          <TextField value={label} onChange={setLabel} maxLength={80} />
        </FormField>
        <FormField label="Name for many" optional helper="For example, Vehicles.">
          <TextField value={many} onChange={setPlural} maxLength={80} />
        </FormField>
        <FormField label="API name" helper="Fixed for good.">
          <TextField value={apiNameFrom(label)} readOnly />
        </FormField>
        <RadioGroup aria-label="Scope model" value={scope} onChange={(v) => setScope(v as ObjectScopeModel)} options={(Object.keys(SCOPE_LABEL) as ObjectScopeModel[]).map((v) => ({ value: v, label: SCOPE_LABEL[v] }))} />
      </div>
    </Drawer>
  );
}

/* ---------------------------------------------------------------- PLT-26 records */

export interface LiveObjectField {
  key: string;
  label: string;
  type: ObjectFieldType;
  dataClass: ObjectDataClass;
  statutory: boolean;
  filterable?: boolean;
  required?: boolean;
  options?: { value: string; label: string }[];
  /** Part 2: a record field's object. */
  relation?: { to: string };
}
export interface LiveObjectRecord {
  id: string;
  title: string | null;
  person: string | null;
  values: Record<string, unknown>;
  /** The viewer's level on each field after field access: hidden ones are not in `values`. */
  levels: Record<string, 'hidden' | 'masked' | 'view' | 'edit'>;
  canEdit: boolean;
  version: number;
  updatedAt: string;
  /** Part 2: linked records (the title only when the viewer may open that record) and files, for fields read in full. */
  links?: Record<string, { id: string; object: string; title: string | null; visible: boolean }>;
  files?: Record<string, { id: string; name: string; size: number; scan: string }>;
  /** People, places and cost centres by name (from the API), where the field is read in full. */
  names?: Record<string, string>;
}
/** Part 2 (PLT-23): a layout section as the API sends it for this device. */
export interface RecordImportResult {
  rows: number;
  ok: number;
  saved: number;
  dryRun: boolean;
  errors: { row: number; message: string }[];
}

export interface LiveLayoutSection {
  id: string;
  title: string;
  columns: 1 | 2;
  fields: { key: string; hidden?: boolean; locked?: boolean }[];
}
export interface LiveObjectRecords {
  state: LoadState;
  onRetry: () => void;
  object: { key: string; label: string; pluralLabel: string; titleField?: string | null } | null;
  fields: LiveObjectField[];
  rows: LiveObjectRecord[];
  total: number;
  canCreate: boolean;
  /** Pick lists for person, location and cost centre fields. */
  picks?: Partial<Record<'person' | 'location' | 'cost_centre', { value: string; label: string }[]>>;
  /** Part 2: records a link field can point at, by object (the ones the viewer may open). */
  recordPicks?: Record<string, { value: string; label: string }[]>;
  /** Part 3: a link, place or cost centre field's options from the API, searched and 20 a page. */
  onPick?: (field: string, q: string, page: number) => Promise<{ options: { value: string; label: string }[]; more: boolean }>;
  /** The record open (null: the list). */
  open: (LiveObjectRecord & { canDelete: boolean }) | null;
  /** Answer 3332: the custom buttons this person sees on the open record (the API checks each press again). */
  customButtons?: { buttons: RecordButton[]; onPress: (id: string) => Promise<unknown> };
  onOpen: (id: string | null) => void;
  onCreate: (values: Record<string, unknown>) => Promise<unknown>;
  onUpdate: (id: string, values: Record<string, unknown>, version: number) => Promise<unknown>;
  onDelete: (id: string) => Promise<unknown>;
  /** Part 2: the saved page layout for this device (else the form's order). */
  layout?: LiveLayoutSection[];
  /** Part 3: the layout's show / hide / require / lock rules (worked out as answers change; the API checks on save). */
  layoutRules?: FormRuleDef[];
  /** System admins change locked fields; everyone else sees them read-only. */
  unlocked?: boolean;
  /** The open record's related lists (records of other objects that link here) and its activity. */
  related?: { object: { key: string; label: string; pluralLabel: string }; field: string; rows: { id: string; title: string | null }[]; more: boolean }[];
  activity?: { id: string; actor: string; action: string; at: string }[];
  /** Part 3: field-by-field history; a field the viewer cannot see says "changed" with no values. */
  history?: { id: string; at: string; by: string; changes: ({ field: string; label: string; changed: true } | { field: string; label: string; from: unknown; to: unknown })[] }[];
  onOpenLinked?: (objectKey: string, id: string) => void;
  onUpload?: (file: File) => Promise<{ id: string; name: string }>;
  onOpenFile?: (recordId: string, fieldKey: string) => Promise<unknown>;
  onExport?: () => Promise<unknown>;
  /** Part 3 (PLT-26): the API searches titles and filters one filterable field; views are kept on the server. */
  onSearch?: (q: string) => void;
  onFilter?: (f: { field: string; value: string } | null) => void;
  views?: { id: string; name: string; shared: boolean; mine: boolean; query: { search?: string; filterField?: string; filterValue?: string; sort?: string; dir?: 'asc' | 'desc'; columns?: string[] } }[];
  view?: string;
  onView?: (id: string) => void;
  onSaveView?: (name: string, shared: boolean, columns: string[]) => Promise<unknown>;
  /** Part 3 (PLT-26 import): a CSV checked row by row as "New" (dry run first); saved only when no row fails. */
  onImport?: (file: File, dryRun: boolean) => Promise<RecordImportResult>;
  /** The designed phone list and record (CustomObjectPhone). */
  phone?: boolean;
  /** Part 5: records deleted in the last 30 days that the viewer may delete, and bringing one back. */
  deleted?: { load: () => Promise<{ id: string; title: string | null; deletedAt: string; purgeAfter: string }[]>; onRestore: (id: string) => Promise<unknown> };
}

/** Part 5: deleted records, kept 30 days; one at a time back into the list. */
function DeletedDrawer({ label, deleted, onClose }: { label: string; deleted: NonNullable<LiveObjectRecords['deleted']>; onClose: () => void }) {
  const { toast } = useToast();
  const [rows, setRows] = useState<{ id: string; title: string | null; deletedAt: string; purgeAfter: string }[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = () => deleted.load().then(setRows, (e: unknown) => setFailed(e instanceof Error ? e.message : 'These did not load.'));
  useEffect(() => void load(), []); // eslint-disable-line react-hooks/exhaustive-deps
  const restore = async (id: string) => {
    setBusy(id);
    setFailed(null);
    try {
      await deleted.onRestore(id);
      toast({ tone: 'success', title: 'Restored: it is back in the list' });
      setRows((r) => (r ?? []).filter((x) => x.id !== id));
    } catch (e) {
      setFailed(e instanceof Error ? e.message : 'That did not go through.');
    } finally {
      setBusy(null);
    }
  };
  return (
    <Drawer open onOpenChange={(o) => !o && onClose()} title={`Deleted ${label.toLowerCase()}`} footer={<Button onClick={onClose}>Close</Button>}>
      <div className="yx-plt-stack">
        <InlineAlert tone="info" title="A deleted record can be brought back for 30 days; after that it is gone for good." />
        {failed && <InlineAlert tone="danger" title="That did not go through">{failed}</InlineAlert>}
        {!rows ? (
          <Skeleton height={120} />
        ) : rows.length ? (
          rows.map((x) => (
            <div key={x.id} className="yx-plt-row">
              <span>{`${x.title ?? 'A record'} · deleted ${formatDate(new Date(x.deletedAt))} · gone after ${formatDate(new Date(x.purgeAfter))}`}</span>
              <Button size="sm" loading={busy === x.id} onClick={() => void restore(x.id)}>
                Restore
              </Button>
            </div>
          ))
        ) : (
          <EmptyState compact title="Nothing deleted in the last 30 days." />
        )}
      </div>
    </Drawer>
  );
}

const shown = (f: LiveObjectField, r: LiveObjectRecord, picks: LiveObjectRecords['picks']): string => {
  if (r.levels[f.key] === 'hidden' || !(f.key in r.values)) return 'Hidden by field access';
  const v = r.values[f.key];
  if (v === null || v === undefined || v === '') return '—';
  if (r.levels[f.key] === 'masked') return String(v);
  if (f.type === 'checkbox') return v ? 'Yes' : 'No';
  if (f.type === 'record') return r.links?.[f.key]?.visible ? (r.links[f.key].title ?? 'A record') : 'A record you cannot open';
  if (f.type === 'file') return r.files?.[f.key]?.name ?? 'A file';
  if ((f.type === 'person' || f.type === 'location' || f.type === 'cost_centre') && typeof v === 'string') return r.names?.[f.key] ?? picks?.[f.type]?.find((p) => p.value === v)?.label ?? v;
  if ((f.type === 'choice' || f.type === 'multi_choice') && f.options) return (Array.isArray(v) ? v : [v]).map((x) => f.options!.find((o) => o.value === x)?.label ?? String(x)).join(', ');
  return Array.isArray(v) ? v.join(', ') : String(v);
};

/** PLT-26 import: the template, the file, a check of every row (nothing saved), then the import (all or nothing). */
function ImportDialog({ object, fields, onImport, onClose }: { object: { label: string; pluralLabel: string }; fields: LiveObjectField[]; onImport: (file: File, dryRun: boolean) => Promise<RecordImportResult>; onClose: () => void }) {
  const { toast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [checked, setChecked] = useState<RecordImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const importable = fields.filter((f) => f.type !== 'record' && f.type !== 'file');
  const template = () => {
    const cell = (x: string) => (/[",\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x);
    const url = URL.createObjectURL(new Blob([`\uFEFF${importable.map((f) => cell(f.label)).join(',')}\n`], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${object.pluralLabel.toLowerCase().replace(/\W+/g, '-')}-template.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const go = async (dryRun: boolean) => {
    if (!file) {
      setFailed('Choose the CSV file first.');
      return;
    }
    setBusy(true);
    setFailed(null);
    try {
      const r = await onImport(file, dryRun);
      if (!dryRun && r.saved) {
        toast({ tone: 'success', title: `${r.saved} ${r.saved === 1 ? 'record' : 'records'} imported` });
        onClose();
      } else setChecked(r);
    } catch (e) {
      setFailed(e instanceof Error ? e.message : 'The file was not checked.');
    } finally {
      setBusy(false);
    }
  };
  const ready = checked && checked.dryRun && !checked.errors.length;
  return (
    <Dialog
      open
      onOpenChange={(x) => !x && onClose()}
      title={`Import ${object.pluralLabel}`}
      description="Use the template: one column per field, people by work email or employee code, places by name. You see a check of every row before anything is saved."
      size="md"
      notice={failed && <InlineAlert tone="danger" title="Not imported">{failed}</InlineAlert>}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          {ready ? (
            <Button variant="primary" loading={busy} onClick={() => void go(false)}>
              Import {checked.ok} {checked.ok === 1 ? 'record' : 'records'}
            </Button>
          ) : (
            <Button variant="primary" loading={busy} onClick={() => void go(true)}>
              Check file
            </Button>
          )}
        </>
      }
    >
      <div className="yx-plt-stack">
        <Button icon={Download} onClick={template}>
          Download template
        </Button>
        <FileUpload multiple={false} accept={['.csv']} maxSize={1024 * 1024} upload={async (f) => (setFile(f), setChecked(null))} />
        <p className="yx-plt-muted">Up to 500 rows a file. Link and file fields are filled in on each record.</p>
        {checked && (
          checked.errors.length ? (
            <InlineAlert tone="warning" title={`${checked.errors.length} of ${checked.rows} rows need fixing`}>
              Nothing was saved. Fix these rows in the file and check it again.
              <ul className="yx-plt-stack" data-gap="sm">
                {checked.errors.slice(0, 20).map((e) => (
                  <li key={e.row}>
                    Row {e.row}: {e.message}
                  </li>
                ))}
              </ul>
              {checked.errors.length > 20 && <span>And {checked.errors.length - 20} more.</span>}
            </InlineAlert>
          ) : (
            <InlineAlert tone="success" title={`All ${checked.rows} rows are ready`}>Nothing is saved until you import.</InlineAlert>
          )
        )}
      </div>
    </Dialog>
  );
}

const MORE = '__more';
/** A picker that searches on the server and pages 20 at a time ("Show more matches" loads the next page). */
export function PickField({ label, value, current, onChange, load }: { label: string; value: string | null; current: { value: string; label: string } | null; onChange: (v: string | null) => void; load: (q: string, page: number) => Promise<{ options: { value: string; label: string }[]; more: boolean }> }) {
  const [got, setGot] = useState<{ q: string; page: number; options: { value: string; label: string }[]; more: boolean } | null>(null);
  const fetchPage = (q: string, page: number) =>
    load(q, page).then(
      (r) => setGot((g) => ({ q, page, more: r.more, options: page > 1 && g ? [...g.options, ...r.options] : r.options })),
      () => setGot({ q, page, options: [], more: false }),
    );
  useEffect(() => {
    void fetchPage('', 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const list = [...(current && !got?.options.some((o) => o.value === current.value) ? [current] : []), ...(got?.options ?? []), ...(got?.more ? [{ value: MORE, label: 'Show more matches…' }] : [])];
  return (
    <Select
      aria-label={label}
      value={value}
      clearable
      options={list}
      emptyText={got ? 'No matches. Try other words.' : 'Loading…'}
      onSearchChange={(q) => void fetchPage(q, 1)}
      onChange={(v) => (v === MORE ? void fetchPage(got?.q ?? '', (got?.page ?? 1) + 1) : onChange(v))}
    />
  );
}

/** One history row in words: "colour: White → Red; owner note changed" (a choice by its label; blank as "—"). */
export function historyText(fields: LiveObjectField[], changes: NonNullable<LiveObjectRecords['history']>[number]['changes']): string {
  const word = (key: string, v: unknown) => {
    if (v === null || v === undefined || v === '') return '—';
    const opts = fields.find((f) => f.key === key)?.options;
    const one = (x: unknown) => opts?.find((o) => o.value === x)?.label ?? (typeof x === 'boolean' ? (x ? 'Yes' : 'No') : String(x));
    return Array.isArray(v) ? v.map(one).join(', ') : one(v);
  };
  return changes.map((c) => ('changed' in c ? `${c.label} changed` : `${c.label}: ${word(c.field, c.from)} → ${word(c.field, c.to)}`)).join('; ') || 'changed this record';
}

/** The layout's sections with their fields (hidden ones left out); without a layout, one section in the form's order. */
export function laidOut(fields: LiveObjectField[], layout: LiveLayoutSection[] | undefined) {
  if (!layout?.length) return [{ id: 'all', title: '', columns: 2 as const, fields: fields.map((f) => ({ f, locked: false })) }];
  return layout
    .map((s) => ({ id: s.id, title: s.title, columns: s.columns, fields: s.fields.filter((x) => !x.hidden).flatMap((x) => fields.filter((f) => f.key === x.key).map((f) => ({ f, locked: Boolean(x.locked) }))) }))
    .filter((s) => s.fields.length);
}

/** PLT-26 live: the records list (scope and field access applied by the API) and one record. */
export function LiveObjectRecordsBody({ live }: { live: LiveObjectRecords }) {
  const { toast } = useToast();
  const [form, setForm] = useState<{ id: string | null; values: Record<string, unknown>; version: number } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [cols, setCols] = useState<string[] | null>(null);
  const [importing, setImporting] = useState(false);
  const [showDeleted, setShowDeleted] = useState(false);
  if (live.state === 'no-access') return <NoAccessState grantedBy="your System Admin" what={live.object?.pluralLabel.toLowerCase() ?? 'these records'} />;
  if (live.state === 'error') return <ErrorState title="These records did not load" description="Try again in a moment." onRetry={live.onRetry} />;
  if (live.state === 'loading' || !live.object) return <Skeleton height={320} />;
  const o = live.object;
  const sections = laidOut(live.fields, live.layout);
  const locked = new Set(live.unlocked ? [] : sections.flatMap((s) => s.fields.filter((x) => x.locked).map((x) => x.f.key)));
  const placed = sections.flatMap((s) => s.fields.map((x) => x.f));
  const listFields = placed.slice(0, 5);
  const current = live.views?.find((v) => v.id === live.view);
  // Every placed field is a column (the Columns menu shows or hides it); the first five show unless a view says.
  const columns: TableColumn<LiveObjectRecord>[] = [
    { key: 'title', header: 'Record', value: (r) => r.title ?? r.id.slice(0, 8) },
    ...placed.map((f): TableColumn<LiveObjectRecord> => ({ key: f.key, header: f.label, value: (r) => shown(f, r, live.picks), optional: true })),
  ];
  const shownCols = current?.query.columns ?? listFields.map((f) => f.key);
  const filterDefs = live.onFilter ? live.fields.filter((f) => f.filterable && (f.dataClass === 'public' || f.dataClass === 'internal')).map((f) => (f.type === 'choice' && f.options ? { key: f.key, label: f.label, type: 'multi' as const, options: f.options } : { key: f.key, label: f.label, type: 'text' as const })) : undefined;
  const ruled = layoutRuleState(live.layoutRules, form?.values ?? {});
  if (!live.unlocked) ruled.locked.forEach((k) => locked.add(k));
  const editable = (f: LiveObjectField) => (!form?.id || live.open?.levels[f.key] === 'edit') && !(form?.id && locked.has(f.key));
  const run = async (what: () => Promise<unknown>, done: string | null) => {
    try {
      await what();
      if (done) toast({ tone: 'success', title: done });
    } catch (e) {
      toast({ tone: 'error', title: e instanceof Error ? e.message : 'That did not go through.' });
    }
  };
  const save = async () => {
    if (!form) return;
    setBusy(true);
    setFailed(null);
    try {
      const values = Object.fromEntries(Object.entries(form.values).filter(([k]) => { const f = live.fields.find((x) => x.key === k); return f ? editable(f) : false; }));
      if (form.id) await live.onUpdate(form.id, values, form.version);
      else await live.onCreate(values);
      toast({ tone: 'success', title: form.id ? 'Record saved' : 'Record added' });
      setForm(null);
    } catch (e) {
      setFailed(e instanceof Error ? e.message : 'It could not be saved.');
    } finally {
      setBusy(false);
    }
  };
  const input = (f: LiveObjectField) => {
    const v = form?.values[f.key];
    const set = (x: unknown) => setForm((s) => (s ? { ...s, values: { ...s.values, [f.key]: x } } : s));
    if (!editable(f)) return <span>{live.open ? shown(f, live.open, live.picks) : '—'}</span>;
    if (f.type === 'checkbox') return <Checkbox checked={Boolean(v)} onChange={set} label={f.label} />;
    if (live.onPick && (f.type === 'record' || f.type === 'location' || f.type === 'cost_centre')) {
      const now = typeof v === 'string' && live.open && live.open.values[f.key] === v ? { value: v, label: shown(f, live.open, live.picks) } : null;
      return <PickField label={f.label} value={(v as string) ?? null} current={now} onChange={set} load={(q, page) => live.onPick!(f.key, q, page)} />;
    }
    if (f.type === 'record') return <Select aria-label={f.label} value={(v as string) ?? null} onChange={set} options={live.recordPicks?.[f.relation?.to ?? ''] ?? []} />;
    if (f.type === 'file') {
      const had = form?.id && live.open?.files?.[f.key];
      return (
        <div className="yx-plt-stack" data-gap="sm">
          {had && v === live.open?.values[f.key] && <span className="yx-plt-muted">Now: {had.name}. A new file replaces it.</span>}
          <FileUpload
            multiple={false}
            accept={['.pdf', '.jpg', '.jpeg', '.png', '.docx', '.xlsx']}
            disabled={!live.onUpload}
            upload={async (file) => {
              const up = await live.onUpload!(file);
              set(up.id);
            }}
          />
        </div>
      );
    }
    if (f.type === 'choice' || f.type === 'person' || f.type === 'location' || f.type === 'cost_centre') {
      const options = f.type === 'choice' ? (f.options ?? []) : (live.picks?.[f.type] ?? []);
      return <Select aria-label={f.label} value={(v as string) ?? null} onChange={set} options={options} />;
    }
    if (f.type === 'number') return <TextField value={v === undefined || v === null ? '' : String(v)} onChange={(x) => set(x === '' ? null : Number(x))} />;
    return <TextField value={(v as string) ?? ''} onChange={(x) => set(x === '' ? null : x)} type={f.type === 'date' ? 'date' : undefined} />;
  };
  // A record field opens the linked record; a file field downloads the file (both only where the API sent them).
  const valueOf = (f: LiveObjectField, r: LiveObjectRecord): ReactNode => {
    const link = f.type === 'record' ? r.links?.[f.key] : undefined;
    if (link?.visible && live.onOpenLinked) return <Button size="sm" onClick={() => live.onOpenLinked!(link.object, link.id)}>{shown(f, r, live.picks)}</Button>;
    const file = f.type === 'file' ? r.files?.[f.key] : undefined;
    if (file && live.onOpenFile)
      return file.scan === 'clean' ? <Button size="sm" icon={Download} onClick={() => void run(() => live.onOpenFile!(r.id, f.key), null)}>{file.name}</Button> : <span>{file.name} · {file.scan === 'pending' ? 'virus scan running' : 'blocked by the virus scan'}</span>;
    return shown(f, r, live.picks);
  };
  const r = live.open;
  const editRecord = () => r && setForm({ id: r.id, values: Object.fromEntries(Object.entries(r.values).filter(([k]) => r.levels[k] === 'edit')), version: r.version });
  const onExport = live.onExport ? () => void run(live.onExport!, 'Export downloaded') : undefined;
  const drawer = form && (
    <Drawer open onOpenChange={(x) => !x && setForm(null)} title={form.id ? `Edit ${o.label.toLowerCase()}` : `New ${o.label.toLowerCase()}`} size="lg" notice={failed && <InlineAlert tone="danger" title="Not saved">{failed}</InlineAlert>} footer={<><Button onClick={() => setForm(null)}>Cancel</Button><Button variant="primary" loading={busy} onClick={() => void save()}>Save</Button></>}>
      <div className="yx-plt-stack">
        {sections.map((s) => (
          <div key={s.id} className="yx-plt-stack" data-gap="sm">
            {s.title && <h3 className="yx-plt-h">{s.title}</h3>}
            {s.fields.filter(({ f }) => !ruled.hidden.has(f.key)).map(({ f }) =>
              f.type === 'checkbox' ? <div key={f.key}>{input(f)}</div> : (
                <FormField key={f.key} label={f.label} required={f.required || ruled.required.has(f.key)} optional={!f.required && !ruled.required.has(f.key)} helper={form.id && locked.has(f.key) ? 'Locked on this page layout.' : undefined}>
                  {input(f)}
                </FormField>
              ),
            )}
          </div>
        ))}
      </div>
    </Drawer>
  );
  const remove = r && confirmDelete && (
    <ConfirmDialog open onOpenChange={setConfirmDelete} title={`Delete this ${o.label.toLowerCase()}?`} consequence="It can be restored for 30 days." confirmLabel="Delete" destructive onConfirm={async () => { await live.onDelete(r.id); toast({ tone: 'success', title: 'Record deleted' }); setConfirmDelete(false); live.onOpen(null); }} />
  );
  if (live.phone)
    return (
      <PhoneFrame tab="me" title={r ? (r.title ?? o.label) : o.pluralLabel} back={r ? <IconButton icon={ArrowLeft} label="Back to list" onClick={() => live.onOpen(null)} /> : undefined}>
        {!r ? (
          live.rows.length ? (
            <ul className="yx-plt-list">
              {live.rows.map((x) => (
                <li key={x.id}>
                  <ListRow
                    title={x.title ?? o.label}
                    detail={listFields.filter((f) => f.key !== o.titleField).slice(0, 2).map((f) => shown(f, x, live.picks)).join(' · ')}
                    onClick={() => live.onOpen(x.id)}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState compact title={`No ${o.pluralLabel.toLowerCase()} you can see yet.`} action={live.canCreate ? <Button variant="primary" onClick={() => setForm({ id: null, values: {}, version: 0 })}>New {o.label.toLowerCase()}</Button> : undefined} />
          )
        ) : (
          <div className="yx-plt-stack">
            {sections.map((s) => <DescriptionList key={s.id} items={s.fields.map(({ f }) => ({ label: f.label, value: valueOf(f, r) }))} />)}
            {r.canEdit && <Button variant="primary" onClick={editRecord}>Edit</Button>}
          </div>
        )}
        {drawer}
      </PhoneFrame>
    );
  return (
    <>
      {!r ? (
        <FillPage>
        <ListPage
          key={live.view ?? 'all'}
          title={o.pluralLabel}
          description="Custom object"
          facts={`${live.total.toLocaleString('en-IN')}${live.total > 10_000 ? '+' : ''} ${live.total === 1 ? 'record' : 'records'}`}
          actions={
            <>
              {live.deleted && <Button onClick={() => setShowDeleted(true)}>Deleted</Button>}
              {live.canCreate && live.onImport && (
                <Button icon={Upload} onClick={() => setImporting(true)}>
                  Import
                </Button>
              )}
              {live.canCreate && <Button variant="primary" icon={Plus} onClick={() => setForm({ id: null, values: {}, version: 0 })}>New {o.label.toLowerCase()}</Button>}
            </>
          }
          label={o.pluralLabel}
          columns={columns}
          rows={live.rows}
          getRowId={(x) => x.id}
          onRowClick={(x) => live.onOpen(x.id)}
          onExport={onExport}
          filters={live.onSearch ? (filterDefs ?? []) : undefined}
          searchPlaceholder={o.titleField ? `Search ${o.pluralLabel.toLowerCase()} by title` : undefined}
          defaultSearch={current?.query.search}
          views={live.views ? [{ id: 'all', name: `All ${o.pluralLabel.toLowerCase()}` }, ...live.views.map((v) => ({ id: v.id, name: v.name, shared: v.shared }))] : undefined}
          server={
            live.onSearch
              ? {
                  onSearch: live.onSearch,
                  onFilters: (f) => {
                    // shortcut: the API filters one field by one value; the first chosen value applies (several values with an IN filter later).
                    const a = f.find(isFilterActive);
                    const value = !a ? null : a.type === 'multi' ? a.values[0] : a.type === 'text' ? a.contains : null;
                    live.onFilter?.(a && value ? { field: a.key, value } : null);
                  },
                  view: live.view ?? 'all',
                  onView: (id) => live.onView?.(id),
                  onSaveViewAs: live.onSaveView ? (name, shared) => void run(() => live.onSaveView!(name, shared, cols ?? shownCols), 'View saved') : undefined,
                  canShareViews: Boolean(live.unlocked),
                  columnState: { hidden: columns.map((c) => c.key).filter((k) => k !== 'title' && !shownCols.includes(k)) },
                  onColumnState: (st) => setCols(columns.map((c) => c.key).filter((k) => k !== 'title' && !st.hidden.includes(k))),
                }
              : undefined
          }
          empty={<EmptyState title={`No ${o.pluralLabel.toLowerCase()} you can see yet.`} />}
        >
          {showDeleted && live.deleted && <DeletedDrawer label={o.pluralLabel} deleted={live.deleted} onClose={() => setShowDeleted(false)} />}
          {importing && live.onImport && <ImportDialog object={o} fields={live.fields} onImport={live.onImport} onClose={() => setImporting(false)} />}
        </ListPage>
        </FillPage>
      ) : (
        <>
          <ObjectHeader
            name={r.title ?? o.label}
            icon={Boxes}
            secondary={`${o.label}${r.person ? ` · ${r.person}` : ''}`}
            actions={
              <>
                <Button onClick={() => live.onOpen(null)}>Back to the list</Button>
                {live.customButtons && <CustomButtonBar buttons={live.customButtons.buttons} onPress={live.customButtons.onPress} />}
                {r.canDelete && <Button onClick={() => setConfirmDelete(true)}>Delete</Button>}
                {r.canEdit && <Button variant="primary" onClick={editRecord}>Edit</Button>}
              </>
            }
          />
          <Workspace
            aside={
              <>
                <h2 className="yx-plt-h">Activity</h2>
                {live.history?.length ? (
                  <Timeline items={live.history.map((h) => ({ id: h.id, actor: { name: h.by }, action: historyText(live.fields, h.changes), at: new Date(h.at) }))} />
                ) : live.activity?.length ? (
                  <Timeline items={live.activity.map((a) => ({ id: a.id, actor: { name: a.actor }, action: a.action, at: new Date(a.at) }))} />
                ) : (
                  <p className="yx-plt-muted">No activity yet.</p>
                )}
              </>
            }
          >
            {sections.map((s) => (
              <Card key={s.id} title={s.title || undefined}>
                <DescriptionList columns={s.columns} items={s.fields.map(({ f }) => ({ label: f.label, value: valueOf(f, r) }))} />
              </Card>
            ))}
            {(live.related ?? []).map((x) => (
              <Card key={`${x.object.key}.${x.field}`} title={`${x.object.pluralLabel} (related)`}>
                {x.rows.length ? (
                  <ul className="yx-plt-list">
                    {x.rows.map((y) => (
                      <li key={y.id}>
                        <Button size="sm" onClick={() => live.onOpenLinked?.(x.object.key, y.id)}>{y.title ?? x.object.label}</Button>
                      </li>
                    ))}
                    {x.more && <li className="yx-plt-muted">More in {x.object.pluralLabel}.</li>}
                  </ul>
                ) : (
                  <EmptyState compact title={`No ${x.object.pluralLabel.toLowerCase()} link here yet.`} />
                )}
              </Card>
            ))}
          </Workspace>
        </>
      )}
      {drawer}
      {remove}
    </>
  );
}

/* ---------------------------------------------------------------- PLT-23 page layout (part 2) */

export interface LiveLayoutBuilder {
  state: LoadState;
  onRetry: () => void;
  object: { key: string; label: string; pluralLabel: string } | null;
  fields: { key: string; label: string; required?: boolean }[];
  layouts: Record<'desk' | 'phone', { sections: LiveLayoutSection[]; version: number; saved: boolean; rules?: FormRuleDef[]; inherited?: boolean }> | null;
  onSave: (device: 'desk' | 'phone', sections: LiveLayoutSection[], version: number, rules: FormRuleDef[]) => Promise<unknown>;
  onBack?: () => void;
  /** Part 3: the object's form (its fields' types and choices, for the show / hide rules). */
  form?: FormDef;
  /** Part 3: the company's roles; the layout being edited is the default (null) or one role's own. */
  roles?: { id: string; name: string; desk: boolean; phone: boolean }[];
  roleId?: string | null;
  onRole?: (roleId: string | null) => void;
  /** Part 3: a role's own layout removed (it sees the default again). */
  onReset?: (device: 'desk' | 'phone') => Promise<unknown>;
  /** Part 3 (PLT-23 "Preview as role"): each field as a holder of the role sees it, and why one is not shown. */
  onPreview?: (roleId: string, device: 'desk' | 'phone') => Promise<LayoutPreview>;
}
export interface LayoutPreview {
  layoutOf: 'role' | 'default' | 'form';
  canOpen: boolean;
  fields: { key: string; label: string; level: 'hidden' | 'masked' | 'view' | 'edit'; reason: 'access' | 'layout' | null; locked: boolean; required: boolean }[];
}

/** A layout's rules for these answers, as the API's forms engine works them out (the API is the judge on save). */
export function layoutRuleState(rules: readonly FormRuleDef[] | undefined, values: Record<string, unknown>) {
  const list = rules ?? [];
  const hits = list.filter((r) => evalGroup(r.when, values)).flatMap((r) => r.then);
  const on = (a: FormEffect['action']) => new Set(hits.filter((e) => e.action === a).map((e) => e.field));
  const shown = on('show');
  const showRuled = list.flatMap((r) => r.then.filter((e) => e.action === 'show').map((e) => e.field));
  return { hidden: new Set([...showRuled.filter((k) => !shown.has(k)), ...on('hide')]), required: on('require'), locked: on('lock') };
}

/** Move a field to another section (the menu and keyboard alternative to dragging). */
export function moveLayoutField(sections: LiveLayoutSection[], key: string, to: string): LiveLayoutSection[] {
  const f = sections.flatMap((s) => s.fields).find((x) => x.key === key);
  if (!f) return sections;
  return sections.map((s) => ({ ...s, fields: s.id === to ? [...s.fields.filter((x) => x.key !== key), f] : s.fields.filter((x) => x.key !== key) }));
}

/** PLT-23 live: an object's desk and phone page layouts. A layout places, hides and locks; it never opens a field. */
export function LiveLayoutBuilderBody({ live }: { live: LiveLayoutBuilder }) {
  if (live.state === 'no-access') return <NoAccessState grantedBy="your System Admin" what="page layouts" />;
  if (live.state === 'error') return <ErrorState title="The layout did not load" description="Publish the object first, then try again." onRetry={live.onRetry} />;
  if (live.state === 'loading' || !live.object || !live.layouts) return <Skeleton height={320} />;
  return <LayoutEditor key={`${live.roleId ?? ''}:${live.layouts.desk.version}:${live.layouts.phone.version}:${live.layouts.desk.saved}:${live.layouts.phone.saved}`} live={live} />;
}

function LayoutEditor({ live }: { live: LiveLayoutBuilder }) {
  const { toast } = useToast();
  const [device, setDevice] = useState<'desk' | 'phone'>('desk');
  const [all, setAll] = useState({ desk: live.layouts!.desk.sections, phone: live.layouts!.phone.sections });
  const [rulesOf, setRulesOf] = useState({ desk: live.layouts!.desk.rules ?? [], phone: live.layouts!.phone.rules ?? [] });
  const [dirty, setDirty] = useState(false);
  const [drop, setDrop] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ruleFor, setRuleFor] = useState<string | null>(null);
  const [ruleAction, setRuleAction] = useState<'show' | 'hide' | 'require' | 'lock'>('show');
  const [ruleCond, setRuleCond] = useState<Rule>(emptyRule());
  const [asRole, setAsRole] = useState<string | null>(null);
  const [preview, setPreview] = useState<LayoutPreview | null>(null);
  const sections = all[device];
  const rules = rulesOf[device];
  const layout = live.layouts![device];
  const label = (k: string) => live.fields.find((f) => f.key === k)?.label ?? k;
  const required = (k: string) => Boolean(live.fields.find((f) => f.key === k)?.required);
  // The rules ask about fields with an answer the forms engine compares (not links or files).
  const ruleFields = live.form ? formRuleFields({ ...live.form, sections: live.form.sections.map((s) => ({ ...s, fields: s.fields.filter((f) => (f.type as string) !== 'record' && (f.type as string) !== 'file') })) }) : [];
  const roleName = live.roleId ? (live.roles?.find((r) => r.id === live.roleId)?.name ?? 'a role') : null;
  const set = (next: LiveLayoutSection[], say?: string) => {
    setAll((a) => ({ ...a, [device]: next }));
    setDirty(true);
    if (say) setSaid(say);
  };
  const setRules = (next: FormRuleDef[], say: string) => {
    setRulesOf((a) => ({ ...a, [device]: next }));
    setDirty(true);
    setSaid(say);
  };
  const toggle = (key: string, p: 'hidden' | 'locked') => {
    if (required(key)) {
      setSaid(`${label(key)} is required, so it stays on the page and open to edit.`);
      return;
    }
    set(sections.map((s) => ({ ...s, fields: s.fields.map((x) => (x.key === key ? { ...x, [p]: !x[p] } : x)) })));
  };
  const save = async () => {
    setBusy(true);
    setFailed(null);
    try {
      await live.onSave(device, sections, layout.version, rules);
      toast({ tone: 'success', title: `${device === 'desk' ? 'Desk' : 'Phone'} layout saved${roleName ? ` for ${roleName}` : ''}` });
      setDirty(false);
    } catch (e) {
      setFailed(e instanceof Error ? e.message : 'The layout was not saved.');
    } finally {
      setBusy(false);
    }
  };
  const reset = async () => {
    setBusy(true);
    setFailed(null);
    try {
      await live.onReset!(device);
      toast({ tone: 'success', title: `${roleName} sees the default ${device} layout again` });
    } catch (e) {
      setFailed(e instanceof Error ? e.message : 'The layout was not reset.');
    } finally {
      setBusy(false);
    }
  };
  const look = async (roleId: string | null) => {
    setAsRole(roleId);
    setPreview(null);
    if (!roleId || !live.onPreview) return;
    try {
      setPreview(await live.onPreview(roleId, device));
    } catch (e) {
      toast({ tone: 'error', title: e instanceof Error ? e.message : 'The preview did not load.' });
    }
  };
  const openRule = (key: string) => {
    if (!ruleFields.length) {
      setSaid('Add a field with an answer to compare first: a rule shows or hides by an answer.');
      return;
    }
    setRuleFor(key);
    setRuleAction('show');
    setRuleCond(emptyRule());
  };
  const addRule = () => {
    if (!ruleFor) return;
    if ((ruleAction === 'hide' || ruleAction === 'lock') && required(ruleFor)) {
      setSaid(`${label(ruleFor)} is required, so a rule cannot hide or lock it.`);
      return;
    }
    setRules([...rules, { id: `r${Date.now().toString(36)}`, when: toServerGroup(ruleCond.conditions), then: [{ action: ruleAction, field: ruleFor }] }], `Rule added for ${label(ruleFor)}.`);
    setRuleFor(null);
  };
  const ACTION = { show: 'Show', hide: 'Hide', require: 'Require', lock: 'Lock' } as const;
  const addSection = () => set([...sections, { id: `s${Date.now().toString(36)}`, title: 'New section', columns: 1, fields: [] }], 'Section added at the end.');
  const seen = preview ? new Map(preview.fields.map((f) => [f.key, f])) : null;
  return (
    <FillPage>
      <PageHeader
        title={`${live.object!.label} page layout${roleName ? ` · ${roleName}` : ''}`}
        description="Drag fields between sections, or use each field's menu. Hiding a field doesn't change who can see it; a locked field is changed only by a System Admin."
        status={dirty ? <Badge tone="warning">Unsaved changes</Badge> : layout.inherited ? <Badge>Uses the default layout</Badge> : layout.saved ? <Badge tone="success">Saved</Badge> : <Badge>Default: the form's order</Badge>}
        actions={
          <>
            {live.onBack && <Button onClick={live.onBack}>Back to the object</Button>}
            {live.roleId && live.onReset && layout.saved && !layout.inherited && (
              <Button loading={busy} onClick={() => void reset()}>
                Use the default layout
              </Button>
            )}
            <Button disabled={!dirty || busy} onClick={() => (setAll({ desk: live.layouts!.desk.sections, phone: live.layouts!.phone.sections }), setRulesOf({ desk: live.layouts!.desk.rules ?? [], phone: live.layouts!.phone.rules ?? [] }), setDirty(false))}>
              Discard
            </Button>
            <Button variant="primary" loading={busy} disabled={!dirty} onClick={() => void save()}>
              Save layout
            </Button>
          </>
        }
      />
      <span className="yx-visually-hidden" aria-live="polite">
        {said}
      </span>
      {failed && <InlineAlert tone="danger" title="Not saved">{failed}</InlineAlert>}
      {said.includes('required') && <InlineAlert tone="danger" title="Can’t hide or lock this field">{said}</InlineAlert>}
      <div className="yx-plt-canvas yx-fill__body" data-fit>
        <Card title="Sections">
          <div className="yx-plt-stack" data-gap="sm">
            {live.roles && live.onRole && (
              <FormField label="Layout for">
                <Select
                  aria-label="Layout for"
                  value={live.roleId ?? '__default'}
                  onChange={(v) => {
                    if (dirty) return setSaid('Save or discard first.');
                    live.onRole!(v && v !== '__default' ? v : null);
                  }}
                  options={[{ value: '__default', label: 'Everyone (default)' }, ...live.roles.map((r) => ({ value: r.id, label: r.desk || r.phone ? `${r.name} · own layout` : r.name }))]}
                />
              </FormField>
            )}
            <RadioGroup aria-label="Layout for device" orientation="horizontal" value={device} onChange={(v) => { if (dirty) { setSaid('Save or discard first.'); return; } setDevice(v as 'desk' | 'phone'); setPreview(null); setAsRole(null); }} options={[{ value: 'desk', label: <span className="yx-plt-row"><Icon icon={Monitor} /> Desk</span> }, { value: 'phone', label: <span className="yx-plt-row"><Icon icon={Smartphone} /> Phone</span> }]} />
            <Button size="sm" icon={Plus} disabled={sections.length >= 12} onClick={addSection}>
              Add section
            </Button>
            {layout.inherited && <p className="yx-plt-muted">This role uses the default layout. Saving here gives it its own.</p>}
          </div>
        </Card>
        <div className="yx-plt-stack">
          {sections.map((s, i) => (
            <section
              key={s.id}
              className="yx-plt-section"
              data-drop={drop === s.id || undefined}
              aria-label={`Section ${s.title}`}
              onDragOver={(e) => (e.preventDefault(), setDrop(s.id))}
              onDragLeave={() => setDrop(null)}
              onDrop={(e) => {
                e.preventDefault();
                setDrop(null);
                const k = e.dataTransfer.getData('text/plain');
                if (k) set(moveLayoutField(sections, k, s.id), `Moved to ${s.title}.`);
              }}
            >
              <FieldRow>
                <FormField label="Section title">
                  <TextField value={s.title} maxLength={120} onChange={(v) => set(sections.map((x) => (x.id === s.id ? { ...x, title: v } : x)))} />
                </FormField>
                <FormField label="Columns">
                  <Select aria-label={`Columns of ${s.title}`} value={String(s.columns)} onChange={(v) => v && set(sections.map((x) => (x.id === s.id ? { ...x, columns: v === '2' ? 2 : 1 } : x)))} options={[{ value: '1', label: '1 column' }, { value: '2', label: '2 columns' }]} />
                </FormField>
              </FieldRow>
              <div className="yx-plt-section__fields" style={{ ['--yx-plt-cols' as string]: s.columns }}>
                {s.fields.map((f) => {
                  const ruled = rules.filter((r) => r.then.some((e) => e.field === f.key));
                  return (
                    <div key={f.key} className="yx-plt-placed" draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', f.key)} data-locked={f.locked || undefined} data-hidden={f.hidden || undefined}>
                      {f.locked ? <Icon icon={Lock} label="Locked" /> : <Icon icon={GripVertical} />}
                      <span className="yx-plt-placed__name">
                        {label(f.key)}
                        {f.hidden && <span className="yx-plt-muted"> · hidden</span>}
                        {f.locked && <span className="yx-plt-muted"> · locked</span>}
                        {ruled.length > 0 && <span className="yx-plt-muted"> · {ruled.length === 1 ? '1 rule' : `${ruled.length} rules`}</span>}
                      </span>
                      <Menu>
                        <MenuTrigger asChild>
                          <IconButton icon={MoveRight} label={`Options for ${label(f.key)}`} size="sm" />
                        </MenuTrigger>
                        <MenuContent align="end">
                          <MenuLabel>Move to</MenuLabel>
                          {sections.filter((x) => x.id !== s.id).map((x) => (
                            <MenuItem key={x.id} onSelect={() => set(moveLayoutField(sections, f.key, x.id), `Moved to ${x.title}.`)}>
                              {x.title}
                            </MenuItem>
                          ))}
                          <MenuItem icon={EyeOff} onSelect={() => toggle(f.key, 'hidden')}>
                            {f.hidden ? 'Show field' : 'Hide field'}
                          </MenuItem>
                          <MenuItem icon={Lock} onSelect={() => toggle(f.key, 'locked')}>
                            {f.locked ? 'Unlock field' : 'Lock field'}
                          </MenuItem>
                          <MenuItem onSelect={() => openRule(f.key)}>Add show / hide rule</MenuItem>
                        </MenuContent>
                      </Menu>
                    </div>
                  );
                })}
                {!s.fields.length && <span className="yx-plt-muted">Drop fields here.</span>}
              </div>
              {!s.fields.length && (
                <Button size="sm" onClick={() => set(sections.filter((x) => x.id !== s.id), 'Section removed.')} disabled={i === 0 && sections.length === 1}>
                  Remove section
                </Button>
              )}
            </section>
          ))}
          <Card title="Rules">
            {rules.length ? (
              <ul className="yx-plt-stack" data-gap="sm">
                {rules.map((r) => (
                  <li key={r.id} className="yx-plt-row" data-justify="between">
                    <span>
                      {r.then.map((e) => `${ACTION[e.action as keyof typeof ACTION] ?? e.action} ${label(e.field)}`).join(', ')} when {summariseConditions(fromServerGroup(r.when, ruleFields), ruleFields)}
                    </span>
                    <Button size="sm" onClick={() => setRules(rules.filter((x) => x.id !== r.id), 'Rule removed.')}>
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="yx-plt-muted">No rules. Add one from a field's menu to show, hide, require or lock it by an answer.</p>
            )}
          </Card>
        </div>
        <Card title="Preview">
          <div className="yx-plt-stack">
            {live.onPreview && live.roles && (
              <FormField label="Preview as role" helper="What a holder of the role sees on someone else's record, after field access.">
                <Select aria-label="Preview as role" value={asRole} onChange={(v) => void look(v)} options={live.roles.map((r) => ({ value: r.id, label: r.name }))} placeholder="Choose a role" />
              </FormField>
            )}
            {preview && !preview.canOpen && <InlineAlert tone="warning" title="This role cannot open these records">Give the role a key for this object first.</InlineAlert>}
            {preview && preview.layoutOf !== 'role' && <p className="yx-plt-muted">This role sees the {preview.layoutOf === 'default' ? 'default layout (saved)' : "form's order"}.</p>}
            <div className={device === 'phone' ? 'yx-plt-phone-preview' : 'yx-plt-stack'}>
              {sections.map((s) => (
                <div key={s.id} className="yx-plt-stack" data-gap="sm">
                  <strong>{s.title}</strong>
                  <DescriptionList
                    items={s.fields
                      .filter((f) => !f.hidden && (!seen || seen.get(f.key)?.reason !== 'layout'))
                      .map((f) => {
                        const p = seen?.get(f.key);
                        const value = !p ? (f.locked ? 'Sample value · locked' : 'Sample value') : p.reason === 'access' ? 'Hidden by field access' : p.level === 'masked' ? '•••• (masked)' : p.locked ? 'Sample value · locked' : p.level === 'edit' ? 'Sample value · can edit' : 'Sample value · read only';
                        return { label: label(f.key), value };
                      })}
                  />
                </div>
              ))}
            </div>
            <p className="yx-plt-muted">Sample record. Rules show or hide fields as answers are given.</p>
          </div>
        </Card>
      </div>
      <Dialog
        open={Boolean(ruleFor)}
        onOpenChange={(x) => !x && setRuleFor(null)}
        title={ruleFor ? `Rule for ${label(ruleFor)}` : 'Rule'}
        size="md"
        footer={
          <>
            <Button onClick={() => setRuleFor(null)}>Cancel</Button>
            <Button variant="primary" onClick={addRule}>
              Save rule
            </Button>
          </>
        }
      >
        <div className="yx-plt-stack">
          <Segment label="What the rule does" value={ruleAction} onChange={setRuleAction} options={[{ value: 'show', label: 'Show only when' }, { value: 'hide', label: 'Hide when' }, { value: 'require', label: 'Require when' }, { value: 'lock', label: 'Lock when' }]} />
          <ConditionBuilder schema={{ triggers: [], fields: ruleFields, recipients: [] }} value={ruleCond} onChange={setRuleCond} parts={['if']} showSummary={false} />
          <p className="yx-plt-muted">A rule only shows, hides, requires or locks on this layout. It never shows a field that field access hides.</p>
        </div>
      </Dialog>
    </FillPage>
  );
}
