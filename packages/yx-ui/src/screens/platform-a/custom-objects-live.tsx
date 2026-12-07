// Item 103 part 1 (custom objects): the designed PLT-22 object builder and PLT-26 list and record with `live`. The API
// decides everything (definitions are checked on publish; who sees which record is the object's scope; each field's
// value comes through field access, masked or left out on the server). These screens only show what it sent.
import { useState, type ReactNode } from 'react';
import { ArrowLeft, Boxes, ChevronDown, Download, EyeOff, GripVertical, Lock, Monitor, MoveRight, Plus, Smartphone } from 'lucide-react';
import { Button, IconButton } from '../../components/button';
import { Badge } from '../../components/display';
import { EmptyState, ErrorState, InlineAlert, NoAccessState, Skeleton } from '../../components/feedback';
import { Drawer } from '../../components/drawer';
import { ConfirmDialog } from '../../components/overlay';
import { FormField, FieldRow } from '../../components/field';
import { TextField } from '../../components/inputs';
import { Select } from '../../components/select';
import { Checkbox, RadioGroup } from '../../components/choice';
import { DataTable, type TableColumn } from '../../components/table';
import { Card, DescriptionList, ObjectHeader, PageHeader, Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/shell';
import { Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger } from '../../components/menu';
import { Icon } from '../../components/foundations';
import { useToast } from '../../components/notify';
import { FileUpload } from '../../components/upload';
import { Timeline } from '../../components/timeline';
import { PhoneFrame } from '../_kit/frames';
import { ListPage, Workspace } from './platform-kit';
import { sensitiveCategory, apiNameFrom } from './custom';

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
  status: 'draft' | 'active' | 'retired';
  publishedVersion: number | null;
  version: number;
  fields: ObjectFieldDraft[];
}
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
  const run = async (what: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setFailed(null);
    try {
      await what();
      toast({ tone: 'success', title: done });
    } catch (e) {
      setFailed(e instanceof Error ? e.message : 'That did not go through.');
    } finally {
      setBusy(false);
    }
  };
  const fields = draft?.fields ?? [];
  const published = Boolean(draft?.publishedVersion);
  const retired = draft?.status === 'retired';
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
        <>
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
                    <Button variant="primary" loading={busy} onClick={() => void run(async () => (await live.onSave(draft), await live.onPublish()), 'Published: the new version is live')}>
                      Publish
                    </Button>
                  </>
                )}
              </>
            }
          />
          {failed && <InlineAlert tone="danger" title="That did not go through">{failed}</InlineAlert>}
          <Tabs defaultValue="fields">
            <TabsList aria-label="Object builder">
              <TabsTrigger value="fields" count={fields.length}>Fields</TabsTrigger>
              <TabsTrigger value="scope">Scope model</TabsTrigger>
            </TabsList>
            <TabsContent value="fields">
              <div className="yx-plt-stack">
                <div className="yx-plt-row">
                  <Button icon={Plus} onClick={() => { setEditingKey(null); setSheet({ key: '', label: '', type: 'text', dataClass: 'internal' }); }}>
                    Add field
                  </Button>
                  <span className="yx-plt-muted">A field can link to a record of another object, or hold a file.</span>
                </div>
                <DataTable label="Fields" columns={columns} rows={fields} getRowId={(r) => r.key} onRowClick={(r) => { setEditingKey(r.key); setSheet(r); }} empty={<EmptyState compact title="No fields yet" description="Add the fields a record holds." />} />
              </div>
            </TabsContent>
            <TabsContent value="scope">
              <Card title="Who can see records">
                <div className="yx-plt-stack">
                  <RadioGroup aria-label="Scope model" value={draft.scopeModel} onChange={(v) => setDraft({ ...draft, scopeModel: v as ObjectScopeModel })} disabled={published} options={(Object.keys(SCOPE_LABEL) as ObjectScopeModel[]).map((v) => ({ value: v, label: SCOPE_LABEL[v] }))} />
                  {published && <InlineAlert tone="info" title="The scope model, the person field and the title stay as published (changing them needs a second person)." />}
                  <FieldRow>
                    <FormField label="The person a record is about" optional={draft.scopeModel !== 'follows_person'}>
                      <Select aria-label="Person field" disabled={published} value={draft.personField ?? 'none'} onChange={(v) => setDraft({ ...draft, personField: v === 'none' ? null : v })} options={[{ value: 'none', label: 'None' }, ...fields.filter((f) => f.type === 'person').map((f) => ({ value: f.key, label: f.label }))]} />
                    </FormField>
                    <FormField label="Title in lists and search" optional>
                      <Select aria-label="Title field" disabled={published} value={draft.titleField ?? 'none'} onChange={(v) => setDraft({ ...draft, titleField: v === 'none' ? null : v })} options={[{ value: 'none', label: 'None' }, ...fields.filter((f) => (f.dataClass === 'public' || f.dataClass === 'internal') && !f.statutory).map((f) => ({ value: f.key, label: f.label }))]} />
                    </FormField>
                  </FieldRow>
                  <Checkbox checked={draft.selfService} onChange={(v) => setDraft({ ...draft, selfService: v })} label="People add and change their own records" description="Off by default. Only for an object that follows the person." />
                </div>
              </Card>
            </TabsContent>
          </Tabs>
        </>
      )}
      {sheet && (
        <Drawer open onOpenChange={(o) => !o && setSheet(null)} title={sheet.label ? `Field · ${sheet.label}` : 'Add field'} size="lg" footer={<><Button onClick={() => setSheet(null)}>Cancel</Button><Button variant="primary" disabled={needsSpecial || needsTarget || sheet.label.trim().length < 2} onClick={saveField}>Save field</Button></>}>
          <div className="yx-plt-stack">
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
                <Select aria-label="Type" disabled={Boolean(editingKey && published)} options={(Object.keys(TYPE_LABEL) as ObjectFieldType[]).map((t) => ({ value: t, label: TYPE_LABEL[t] }))} value={sheet.type} onChange={(v) => v && setSheet({ ...sheet, type: v as ObjectFieldType })} />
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
    </>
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
  /** The record open (null: the list). */
  open: (LiveObjectRecord & { canDelete: boolean }) | null;
  onOpen: (id: string | null) => void;
  onCreate: (values: Record<string, unknown>) => Promise<unknown>;
  onUpdate: (id: string, values: Record<string, unknown>, version: number) => Promise<unknown>;
  onDelete: (id: string) => Promise<unknown>;
  /** Part 2: the saved page layout for this device (else the form's order). */
  layout?: LiveLayoutSection[];
  /** System admins change locked fields; everyone else sees them read-only. */
  unlocked?: boolean;
  /** The open record's related lists (records of other objects that link here) and its activity. */
  related?: { object: { key: string; label: string; pluralLabel: string }; field: string; rows: { id: string; title: string | null }[]; more: boolean }[];
  activity?: { id: string; actor: string; action: string; at: string }[];
  onOpenLinked?: (objectKey: string, id: string) => void;
  onUpload?: (file: File) => Promise<{ id: string; name: string }>;
  onOpenFile?: (recordId: string, fieldKey: string) => Promise<unknown>;
  onExport?: () => Promise<unknown>;
  /** The designed phone list and record (CustomObjectPhone). */
  phone?: boolean;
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
  if (live.state === 'no-access') return <NoAccessState grantedBy="your System Admin" what={live.object?.pluralLabel.toLowerCase() ?? 'these records'} />;
  if (live.state === 'error') return <ErrorState title="These records did not load" description="Try again in a moment." onRetry={live.onRetry} />;
  if (live.state === 'loading' || !live.object) return <Skeleton height={320} />;
  const o = live.object;
  const sections = laidOut(live.fields, live.layout);
  const locked = new Set(live.unlocked ? [] : sections.flatMap((s) => s.fields.filter((x) => x.locked).map((x) => x.f.key)));
  const listFields = sections.flatMap((s) => s.fields.map((x) => x.f)).slice(0, 5);
  const columns: TableColumn<LiveObjectRecord>[] = [
    { key: 'title', header: 'Record', value: (r) => r.title ?? r.id.slice(0, 8) },
    ...listFields.map((f): TableColumn<LiveObjectRecord> => ({ key: f.key, header: f.label, value: (r) => shown(f, r, live.picks) })),
  ];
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
            {s.fields.map(({ f }) =>
              f.type === 'checkbox' ? <div key={f.key}>{input(f)}</div> : (
                <FormField key={f.key} label={f.label} required={f.required} optional={!f.required} helper={form.id && locked.has(f.key) ? 'Locked on this page layout.' : undefined}>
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
                  <button type="button" className="yx-plt-list__main" onClick={() => live.onOpen(x.id)}>
                    <strong>{x.title ?? o.label}</strong>
                    <span className="yx-plt-muted">{listFields.filter((f) => f.key !== o.titleField).slice(0, 2).map((f) => shown(f, x, live.picks)).join(' · ')}</span>
                  </button>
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
        <ListPage
          title={o.pluralLabel}
          description="Custom object"
          facts={`${live.total.toLocaleString('en-IN')}${live.total > 10_000 ? '+' : ''} ${live.total === 1 ? 'record' : 'records'}`}
          actions={live.canCreate ? <Button variant="primary" icon={Plus} onClick={() => setForm({ id: null, values: {}, version: 0 })}>New {o.label.toLowerCase()}</Button> : undefined}
          label={o.pluralLabel}
          columns={columns}
          rows={live.rows}
          getRowId={(x) => x.id}
          onRowClick={(x) => live.onOpen(x.id)}
          onExport={onExport}
          empty={<EmptyState title={`No ${o.pluralLabel.toLowerCase()} you can see yet.`} />}
        />
      ) : (
        <>
          <ObjectHeader
            name={r.title ?? o.label}
            icon={Boxes}
            secondary={`${o.label}${r.person ? ` · ${r.person}` : ''}`}
            actions={
              <>
                <Button onClick={() => live.onOpen(null)}>Back to the list</Button>
                {r.canDelete && <Button onClick={() => setConfirmDelete(true)}>Delete</Button>}
                {r.canEdit && <Button variant="primary" onClick={editRecord}>Edit</Button>}
              </>
            }
          />
          <Workspace
            aside={
              <>
                <h2 className="yx-plt-h">Activity</h2>
                {live.activity?.length ? <Timeline items={live.activity.map((a) => ({ id: a.id, actor: { name: a.actor }, action: a.action, at: new Date(a.at) }))} /> : <p className="yx-plt-muted">No activity yet.</p>}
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
  layouts: Record<'desk' | 'phone', { sections: LiveLayoutSection[]; version: number; saved: boolean }> | null;
  onSave: (device: 'desk' | 'phone', sections: LiveLayoutSection[], version: number) => Promise<unknown>;
  onBack?: () => void;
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
  return <LayoutEditor key={`${live.layouts.desk.version}:${live.layouts.phone.version}`} live={live} />;
}

function LayoutEditor({ live }: { live: LiveLayoutBuilder }) {
  const { toast } = useToast();
  const [device, setDevice] = useState<'desk' | 'phone'>('desk');
  const [all, setAll] = useState({ desk: live.layouts!.desk.sections, phone: live.layouts!.phone.sections });
  const [dirty, setDirty] = useState(false);
  const [drop, setDrop] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sections = all[device];
  const label = (k: string) => live.fields.find((f) => f.key === k)?.label ?? k;
  const required = (k: string) => Boolean(live.fields.find((f) => f.key === k)?.required);
  const set = (next: LiveLayoutSection[], say?: string) => {
    setAll((a) => ({ ...a, [device]: next }));
    setDirty(true);
    if (say) setSaid(say);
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
      await live.onSave(device, sections, live.layouts![device].version);
      toast({ tone: 'success', title: `${device === 'desk' ? 'Desk' : 'Phone'} layout saved` });
      setDirty(false);
    } catch (e) {
      setFailed(e instanceof Error ? e.message : 'The layout was not saved.');
    } finally {
      setBusy(false);
    }
  };
  const addSection = () => set([...sections, { id: `s${Date.now().toString(36)}`, title: 'New section', columns: 1, fields: [] }], 'Section added at the end.');
  return (
    <>
      <PageHeader
        title={`${live.object!.label} page layout`}
        description="Drag fields between sections, or use each field's menu. Hiding a field doesn't change who can see it; a locked field is changed only by a System Admin."
        status={dirty ? <Badge tone="warning">Unsaved changes</Badge> : live.layouts![device].saved ? <Badge tone="success">Saved</Badge> : <Badge>Default: the form's order</Badge>}
        actions={
          <>
            {live.onBack && <Button onClick={live.onBack}>Back to the object</Button>}
            <Button disabled={!dirty || busy} onClick={() => (setAll({ desk: live.layouts!.desk.sections, phone: live.layouts!.phone.sections }), setDirty(false))}>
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
      <div className="yx-plt-canvas">
        <Card title="Sections">
          <div className="yx-plt-stack" data-gap="sm">
            <RadioGroup aria-label="Layout for" orientation="horizontal" value={device} onChange={(v) => { if (dirty) { setSaid('Save or discard first.'); return; } setDevice(v as 'desk' | 'phone'); }} options={[{ value: 'desk', label: <span className="yx-plt-row"><Icon icon={Monitor} /> Desk</span> }, { value: 'phone', label: <span className="yx-plt-row"><Icon icon={Smartphone} /> Phone</span> }]} />
            <Button size="sm" icon={Plus} disabled={sections.length >= 12} onClick={addSection}>
              Add section
            </Button>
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
                {s.fields.map((f) => (
                  <div key={f.key} className="yx-plt-placed" draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', f.key)} data-locked={f.locked || undefined} data-hidden={f.hidden || undefined}>
                    {f.locked ? <Icon icon={Lock} label="Locked" /> : <Icon icon={GripVertical} />}
                    <span className="yx-plt-placed__name">
                      {label(f.key)}
                      {f.hidden && <span className="yx-plt-muted"> · hidden</span>}
                      {f.locked && <span className="yx-plt-muted"> · locked</span>}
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
                      </MenuContent>
                    </Menu>
                  </div>
                ))}
                {!s.fields.length && <span className="yx-plt-muted">Drop fields here.</span>}
              </div>
              {!s.fields.length && (
                <Button size="sm" onClick={() => set(sections.filter((x) => x.id !== s.id), 'Section removed.')} disabled={i === 0 && sections.length === 1}>
                  Remove section
                </Button>
              )}
            </section>
          ))}
        </div>
        <Card title="Preview">
          <div className={device === 'phone' ? 'yx-plt-phone-preview' : 'yx-plt-stack'}>
            {sections.map((s) => (
              <div key={s.id} className="yx-plt-stack" data-gap="sm">
                <strong>{s.title}</strong>
                <DescriptionList items={s.fields.filter((f) => !f.hidden).map((f) => ({ label: label(f.key), value: f.locked ? 'Sample value · locked' : 'Sample value' }))} />
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
