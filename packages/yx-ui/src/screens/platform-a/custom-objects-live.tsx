// Item 103 part 1 (custom objects): the designed PLT-22 object builder and PLT-26 list and record with `live`. The API
// decides everything (definitions are checked on publish; who sees which record is the object's scope; each field's
// value comes through field access, masked or left out on the server). These screens only show what it sent.
import { useState } from 'react';
import { Boxes, Plus } from 'lucide-react';
import { Button } from '../../components/button';
import { Badge } from '../../components/display';
import { EmptyState, ErrorState, InlineAlert, NoAccessState, Skeleton } from '../../components/feedback';
import { Drawer } from '../../components/drawer';
import { ConfirmDialog } from '../../components/overlay';
import { FormField, FieldRow } from '../../components/field';
import { TextField } from '../../components/inputs';
import { Select } from '../../components/select';
import { Checkbox, RadioGroup } from '../../components/choice';
import { DataTable, type TableColumn } from '../../components/table';
import { Card, DescriptionList, ObjectHeader, Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/shell';
import { useToast } from '../../components/notify';
import { ListPage } from './platform-kit';
import { sensitiveCategory, apiNameFrom } from './custom';

type LoadState = 'loading' | 'ready' | 'error' | 'no-access';
export type ObjectFieldType = 'text' | 'textarea' | 'number' | 'email' | 'phone' | 'url' | 'date' | 'choice' | 'multi_choice' | 'checkbox' | 'person' | 'location' | 'cost_centre';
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
}

const TYPE_LABEL: Record<ObjectFieldType, string> = { text: 'Short text', textarea: 'Long text', number: 'Number', email: 'Email', phone: 'Phone', url: 'Web address', date: 'Date', choice: 'Pick one', multi_choice: 'Pick several', checkbox: 'Tick box', person: 'Person', location: 'Location', cost_centre: 'Cost centre' };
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
  const picker = (
    <div className="yx-plt-row">
      {live.objects.length > 0 && <Select aria-label="Object" value={draft?.key ?? null} onChange={(k) => k && live.onOpen(k)} options={live.objects.map((o) => ({ value: o.key, label: `${o.label}${o.status === 'draft' ? ' (draft)' : o.status === 'retired' ? ' (retired)' : ''}` }))} />}
      <Button icon={Plus} onClick={() => setCreating(true)}>
        New object
      </Button>
      {published && live.onOpenRecords && <Button onClick={live.onOpenRecords}>Open records</Button>}
    </div>
  );
  const columns: TableColumn<ObjectFieldDraft>[] = [
    { key: 'label', header: 'Field', value: (r) => r.label },
    { key: 'key', header: 'API name', type: 'id', value: (r) => r.key },
    { key: 'type', header: 'Type', value: (r) => TYPE_LABEL[r.type] },
    { key: 'cls', header: 'Class', type: 'status', value: (r) => `${CLASS_LABEL[r.dataClass]}${r.statutory ? ' · statutory' : ''}`, statusTone: (v) => (String(v).startsWith('Special') || String(v).includes('statutory') ? 'danger' : String(v).startsWith('Confidential') ? 'warning' : 'neutral') },
    { key: 'rules', header: 'Rules', value: (r) => [r.required && 'Required', r.unique && 'Unique', r.indexed && 'Filter and sort'].filter(Boolean).join(' · ') },
  ];
  const sensitive = sheet ? sensitiveCategory(sheet.label) : null;
  const needsSpecial = Boolean(sensitive) && sheet?.dataClass !== 'special';
  const saveField = () => {
    if (!draft || !sheet) return;
    const f = { ...sheet, key: sheet.key || apiNameFrom(sheet.label) };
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
            secondary={`Custom object · api name ${draft.key}`}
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
                  <span className="yx-plt-muted">Relationships to other objects and files come in the next part.</span>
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
        <Drawer open onOpenChange={(o) => !o && setSheet(null)} title={sheet.label ? `Field · ${sheet.label}` : 'Add field'} size="lg" footer={<><Button onClick={() => setSheet(null)}>Cancel</Button><Button variant="primary" disabled={needsSpecial || sheet.label.trim().length < 2} onClick={saveField}>Save field</Button></>}>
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
                <Select aria-label="Data class" options={(Object.keys(CLASS_LABEL) as ObjectDataClass[]).map((c) => ({ value: c, label: CLASS_LABEL[c] }))} value={sheet.dataClass} onChange={(v) => v && setSheet({ ...sheet, dataClass: v as ObjectDataClass })} />
              </FormField>
            </FieldRow>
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
            <Checkbox checked={Boolean(sheet.statutory)} onChange={(v) => setSheet({ ...sheet, statutory: v })} label="Statutory (PAN, UAN, a bank account)" description="Floored like Special: Masked for anyone without the Special key." />
            <Checkbox checked={Boolean(sheet.unique)} onChange={(v) => setSheet({ ...sheet, unique: v })} label="Unique" description="Public or Internal text, number, email or phone; up to 3." />
            <Checkbox checked={Boolean(sheet.indexed)} onChange={(v) => setSheet({ ...sheet, indexed: v })} label="Filter and sort on it" description="Below Confidential; up to 4." />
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
  const [plural, setPlural] = useState('');
  const [scope, setScope] = useState<ObjectScopeModel>('entity');
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    setFailed(null);
    try {
      await onCreate({ key: apiNameFrom(label), label: label.trim(), pluralLabel: (plural || `${label}s`).trim(), scopeModel: scope });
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
          <TextField value={plural} onChange={setPlural} maxLength={80} />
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
}
export interface LiveObjectRecords {
  state: LoadState;
  onRetry: () => void;
  object: { key: string; label: string; pluralLabel: string } | null;
  fields: LiveObjectField[];
  rows: LiveObjectRecord[];
  total: number;
  canCreate: boolean;
  /** Pick lists for person, location and cost centre fields. */
  picks?: Partial<Record<'person' | 'location' | 'cost_centre', { value: string; label: string }[]>>;
  /** The record open (null: the list). */
  open: (LiveObjectRecord & { canDelete: boolean }) | null;
  onOpen: (id: string | null) => void;
  onCreate: (values: Record<string, unknown>) => Promise<unknown>;
  onUpdate: (id: string, values: Record<string, unknown>, version: number) => Promise<unknown>;
  onDelete: (id: string) => Promise<unknown>;
}

const shown = (f: LiveObjectField, r: LiveObjectRecord, picks: LiveObjectRecords['picks']): string => {
  if (r.levels[f.key] === 'hidden' || !(f.key in r.values)) return 'Hidden by field access';
  const v = r.values[f.key];
  if (v === null || v === undefined || v === '') return '—';
  if (r.levels[f.key] === 'masked') return String(v);
  if (f.type === 'checkbox') return v ? 'Yes' : 'No';
  if ((f.type === 'person' || f.type === 'location' || f.type === 'cost_centre') && typeof v === 'string') return picks?.[f.type]?.find((p) => p.value === v)?.label ?? v;
  if ((f.type === 'choice' || f.type === 'multi_choice') && f.options) return (Array.isArray(v) ? v : [v]).map((x) => f.options!.find((o) => o.value === x)?.label ?? String(x)).join(', ');
  return Array.isArray(v) ? v.join(', ') : String(v);
};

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
  const listFields = live.fields.slice(0, 5);
  const columns: TableColumn<LiveObjectRecord>[] = [
    { key: 'title', header: 'Record', value: (r) => r.title ?? r.id.slice(0, 8) },
    ...listFields.map((f): TableColumn<LiveObjectRecord> => ({ key: f.key, header: f.label, value: (r) => shown(f, r, live.picks) })),
  ];
  const editable = (f: LiveObjectField) => !form?.id || live.open?.levels[f.key] === 'edit';
  const save = async () => {
    if (!form) return;
    setBusy(true);
    setFailed(null);
    try {
      const values = Object.fromEntries(Object.entries(form.values).filter(([k]) => editable(live.fields.find((f) => f.key === k)!)));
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
    if (f.type === 'choice' || f.type === 'person' || f.type === 'location' || f.type === 'cost_centre') {
      const options = f.type === 'choice' ? (f.options ?? []) : (live.picks?.[f.type] ?? []);
      return <Select aria-label={f.label} value={(v as string) ?? null} onChange={set} options={options} />;
    }
    if (f.type === 'number') return <TextField value={v === undefined || v === null ? '' : String(v)} onChange={(x) => set(x === '' ? null : Number(x))} />;
    return <TextField value={(v as string) ?? ''} onChange={(x) => set(x === '' ? null : x)} type={f.type === 'date' ? 'date' : undefined} />;
  };
  const r = live.open;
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
                {r.canEdit && <Button variant="primary" onClick={() => setForm({ id: r.id, values: Object.fromEntries(Object.entries(r.values).filter(([k]) => r.levels[k] === 'edit')), version: r.version })}>Edit</Button>}
              </>
            }
          />
          <DescriptionList columns={2} items={live.fields.map((f) => ({ label: f.label, value: shown(f, r, live.picks) }))} />
        </>
      )}
      {form && (
        <Drawer open onOpenChange={(x) => !x && setForm(null)} title={form.id ? `Edit ${o.label.toLowerCase()}` : `New ${o.label.toLowerCase()}`} size="lg" notice={failed && <InlineAlert tone="danger" title="Not saved">{failed}</InlineAlert>} footer={<><Button onClick={() => setForm(null)}>Cancel</Button><Button variant="primary" loading={busy} onClick={() => void save()}>Save</Button></>}>
          <div className="yx-plt-stack">
            {live.fields.map((f) =>
              f.type === 'checkbox' ? <div key={f.key}>{input(f)}</div> : (
                <FormField key={f.key} label={f.label} required={f.required} optional={!f.required}>
                  {input(f)}
                </FormField>
              ),
            )}
          </div>
        </Drawer>
      )}
      {r && confirmDelete && (
        <ConfirmDialog open onOpenChange={setConfirmDelete} title={`Delete this ${o.label.toLowerCase()}?`} consequence="It can be restored for 30 days." confirmLabel="Delete" destructive onConfirm={async () => { await live.onDelete(r.id); toast({ tone: 'success', title: 'Record deleted' }); setConfirmDelete(false); live.onOpen(null); }} />
      )}
    </>
  );
}
