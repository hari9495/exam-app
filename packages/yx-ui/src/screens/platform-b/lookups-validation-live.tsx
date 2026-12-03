// Platform tools group 3 part 2, live: PLT-34 lookup tables (list and record) and PLT-36 validation rules (list and
// the rule drawer) for System admins. A lookup table maps a People field (location, department, grade, designation,
// employment type) to a value, each row dated; rules read the value in force on the record's date. A validation rule
// checks a new employee when HR saves it: Block stops the save (HR may override with a reason, audited), Warn lets it
// through with the message. A new rule starts as a draft; the records that would fail today are listed, never blocked.
import { useState } from 'react';
import { FileSpreadsheet, Plus } from 'lucide-react';
import { Button } from '../../components/button';
import { Badge } from '../../components/display';
import { Drawer } from '../../components/drawer';
import { EmptyState, ErrorState, InlineAlert, NoAccessState, Skeleton } from '../../components/feedback';
import { FormField } from '../../components/field';
import { DatePicker } from '../../components/date';
import { TextArea, TextField } from '../../components/inputs';
import { Select } from '../../components/select';
import { RadioGroup } from '../../components/choice';
import { ConditionBuilder } from '../../components/condition';
import { Card, ObjectHeader, PageHeader, Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/shell';
import { DataTable, type TableColumn } from '../../components/table';
import { useToastIfAny } from '../../components/notify';
import { formatDate } from '../../lib/format';
import { fromServerGroup, toServerGroup } from '../../lib/forms';
import { emptyGroup, validateConditions, type Rule, type RuleField } from '../../lib/rules';

type LoadState = 'ready' | 'loading' | 'error' | 'no-access';
const errorText = (e: unknown) => (e instanceof Error && e.message ? e.message : 'That did not go through. Try again.');
const isoDay = (s: string) => new Date(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
const toIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/* ------------------------------------------------------------------ PLT-34 lookup tables */

export interface LookupTableRow {
  id: string;
  name: string;
  keyField: string;
  keyLabel: string;
  valueLabel: string;
  valueType: 'number' | 'text';
  rows: number;
  usedBy: string[];
  updated: string;
  owner: string;
  version: number;
}
export interface LiveLookupTables {
  state: LoadState;
  onRetry: () => void;
  tables: LookupTableRow[];
  keyFields: { value: string; label: string }[];
  onOpen: (id: string) => void;
  onCreate: (input: { name: string; keyField: string; valueLabel: string; valueType: 'number' | 'text' }) => Promise<{ id: string }>;
}

export function LiveLookupTablesScreen({ live }: { live: LiveLookupTables }) {
  const toast = useToastIfAny();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: '', keyField: null as string | null, valueLabel: '', valueType: 'number' as 'number' | 'text' });
  const [tried, setTried] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (live.state === 'no-access') return <NoAccessState grantedBy="your System Admin" what="lookup tables" />;
  const cols: TableColumn<LookupTableRow>[] = [
    { key: 'name', header: 'Table', value: (t) => t.name, render: (t) => <strong>{t.name}</strong> },
    { key: 'shape', header: 'Key → value', value: (t) => `${t.keyLabel} → ${t.valueLabel}` },
    { key: 'rows', header: 'Rows', type: 'number', value: (t) => t.rows },
    { key: 'used', header: 'Used by', value: (t) => t.usedBy.length, render: (t) => (t.usedBy.length ? `${t.usedBy.length} ${t.usedBy.length === 1 ? 'rule' : 'rules'}` : 'Not used') },
    { key: 'owner', header: 'Owner', type: 'person', value: (t) => t.owner, person: (t) => ({ name: t.owner || 'Unknown' }) },
    { key: 'updated', header: 'Last change', type: 'date', value: (t) => new Date(t.updated) },
  ];
  const problems = { name: form.name.trim().length < 2 ? 'Enter a name of at least 2 characters.' : null, keyField: form.keyField ? null : 'Pick what the table is looked up by.', valueLabel: form.valueLabel.trim() ? null : 'Say what the value is, such as "Per diem (₹)".' };
  const create = async () => {
    setTried(true);
    if (problems.name || problems.keyField || problems.valueLabel) return;
    setBusy(true);
    setFailed(null);
    try {
      const out = await live.onCreate({ name: form.name.trim(), keyField: form.keyField!, valueLabel: form.valueLabel.trim(), valueType: form.valueType });
      toast?.toast({ tone: 'success', title: `${form.name.trim()} added` });
      setAdding(false);
      live.onOpen(out.id);
    } catch (e) {
      setFailed(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <PageHeader title="Lookup tables" description="Company tables that validation rules read, such as location to per diem. Every row has a valid-from date." actions={<Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>Add table</Button>} />
      <DataTable
        label="Lookup tables"
        columns={cols}
        rows={live.state === 'ready' ? live.tables : []}
        getRowId={(t) => t.id}
        state={live.state === 'ready' ? 'ready' : live.state}
        errorTitle="We couldn't load lookup tables."
        onRetry={live.onRetry}
        onRowClick={(t) => live.onOpen(t.id)}
        empty={<EmptyState title="No lookup tables yet." description="Add a table when a rule needs values by location, department or grade." action={<Button variant="primary" onClick={() => setAdding(true)}>Add table</Button>} />}
      />
      <Drawer
        open={adding}
        onOpenChange={setAdding}
        title="Add a lookup table"
        notice={failed ? <InlineAlert tone="danger" title="Not added">{failed}</InlineAlert> : undefined}
        footer={
          <>
            <Button onClick={() => setAdding(false)}>Cancel</Button>
            <Button variant="primary" loading={busy} onClick={() => void create()}>
              Add table
            </Button>
          </>
        }
      >
        <div className="yxp-stack">
          <FormField id="lk-name" label="Name" required error={tried ? problems.name : null}>
            <TextField value={form.name} onChange={(v) => setForm({ ...form, name: v })} maxLength={100} />
          </FormField>
          <FormField id="lk-key" label="Looked up by" required error={tried ? problems.keyField : null}>
            <Select options={live.keyFields} value={form.keyField} onChange={(v) => setForm({ ...form, keyField: v })} />
          </FormField>
          <FormField id="lk-value" label="Value" required helper="What each row holds, such as Per diem (₹)." error={tried ? problems.valueLabel : null}>
            <TextField value={form.valueLabel} onChange={(v) => setForm({ ...form, valueLabel: v })} maxLength={60} />
          </FormField>
          <FormField label="Value is">
            <RadioGroup value={form.valueType} onChange={(v) => setForm({ ...form, valueType: v as 'number' | 'text' })} options={[{ value: 'number', label: 'A number' }, { value: 'text', label: 'Text' }]} />
          </FormField>
        </div>
      </Drawer>
    </>
  );
}

export interface LookupTableRecord {
  id: string;
  name: string;
  keyField: string;
  keyLabel: string;
  valueLabel: string;
  valueType: 'number' | 'text';
  version: number;
  keys: { value: string; label: string }[];
  today: string;
  rows: { id: string; keyId: string; key: string; value: string; validFrom: string; validTo: string | null }[];
  usedBy: { id: string; name: string; status: string }[];
  history: { id: string; action: string; by: string; at: string }[];
}
export interface LiveLookupTable {
  state: LoadState | 'not-found';
  onRetry: () => void;
  data: LookupTableRecord | null;
  /** Group 3 part 3: a new row opens its impact preview (PLT-33, with the notice of change when it lowers a value);
   * the row is added from there. */
  onPreview: (input: { keyId: string; key: string; value: string; validFrom: string }) => void;
  onBack: () => void;
}

const HISTORY: Record<string, string> = { 'lookup.table.created': 'added the table', 'lookup.row.added': 'added a row' };

export function LiveLookupTableScreen({ live }: { live: LiveLookupTable }) {
  const [adding, setAdding] = useState(false);
  const [row, setRow] = useState<{ keyId: string | null; value: string; from: Date | null }>({ keyId: null, value: '', from: null });
  const [tried, setTried] = useState(false);
  if (live.state === 'no-access') return <NoAccessState grantedBy="your System Admin" what="lookup tables" />;
  if (live.state === 'not-found') return <EmptyState title="This lookup table does not exist." action={<Button onClick={live.onBack}>Back to lookup tables</Button>} />;
  if (live.state === 'error') return <ErrorState title="We couldn't load this lookup table." description="Try again in a moment." onRetry={live.onRetry} />;
  const t = live.data;
  if (live.state === 'loading' || !t) return <Skeleton height={320} />;
  const status = (r: LookupTableRecord['rows'][number]) => (r.validFrom > t.today ? 'Future' : r.validTo && r.validTo < t.today ? 'Past' : 'Current');
  const cols: TableColumn<LookupTableRecord['rows'][number]>[] = [
    { key: 'key', header: t.keyLabel, value: (r) => r.key },
    { key: 'value', header: t.valueLabel, value: (r) => r.value },
    { key: 'from', header: 'Valid from', type: 'date', value: (r) => isoDay(r.validFrom) },
    { key: 'to', header: 'Valid to', value: (r) => (r.validTo ? formatDate(isoDay(r.validTo)) : 'Open') },
    { key: 'status', header: 'Status', type: 'status', value: (r) => status(r), statusTone: (v) => (v === 'Current' ? 'success' : v === 'Future' ? 'info' : 'neutral') },
  ];
  const numberOk = t.valueType !== 'number' || /^-?\d{1,12}(\.\d{1,4})?$/.test(row.value.trim());
  const problems = { key: row.keyId ? null : `Pick a ${t.keyLabel.toLowerCase()}.`, value: !row.value.trim() ? 'Enter a value.' : numberOk ? null : `${t.valueLabel} is a number, such as 2000 or 12.5.`, from: row.from ? null : 'Pick the date it applies from.' };
  const preview = () => {
    setTried(true);
    if (problems.key || problems.value || problems.from) return;
    live.onPreview({ keyId: row.keyId!, key: t.keys.find((k) => k.value === row.keyId)?.label ?? '', value: row.value.trim(), validFrom: toIso(row.from!) });
    setAdding(false);
    setRow({ keyId: null, value: '', from: null });
    setTried(false);
  };
  return (
    <>
      <ObjectHeader
        name={t.name}
        icon={FileSpreadsheet}
        secondary={`${t.keyLabel} → ${t.valueLabel}`}
        facts={[
          { label: 'Rows', value: t.rows.length },
          { label: 'Current', value: t.rows.filter((r) => status(r) === 'Current').length },
          { label: 'Used by', value: `${t.usedBy.length} ${t.usedBy.length === 1 ? 'rule' : 'rules'}` },
        ]}
        actions={
          <>
            <Button onClick={live.onBack}>Back to lookup tables</Button>
            <Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>
              Add row
            </Button>
          </>
        }
      />
      <Tabs defaultValue="rows">
        <TabsList aria-label="Lookup table">
          <TabsTrigger value="rows" count={t.rows.length}>
            Rows
          </TabsTrigger>
          <TabsTrigger value="used" count={t.usedBy.length}>
            Used by
          </TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>
        <TabsContent value="rows">
          <DataTable label={`${t.name} rows`} columns={cols} rows={t.rows} getRowId={(r) => r.id} empty={<EmptyState compact title="No rows yet." description="Add a row for each key, from the date it applies." />} />
        </TabsContent>
        <TabsContent value="used">
          {t.usedBy.length ? (
            <ul className="yxp-plain" aria-label="Rules that read this table">
              {t.usedBy.map((r) => (
                <li key={r.id} className="yxp-row">
                  <span>{r.name}</span>
                  <Badge tone={r.status === 'active' ? 'success' : 'neutral'}>{r.status === 'active' ? 'On' : r.status === 'draft' ? 'Draft' : 'Off'}</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="yxp-muted">No validation rule reads this table yet.</p>
          )}
        </TabsContent>
        <TabsContent value="history">
          <ul className="yxp-plain" aria-label="History">
            {t.history.map((h) => (
              <li key={h.id} className="yxp-row">
                {h.by} {HISTORY[h.action] ?? h.action} · {formatDate(new Date(h.at))}
              </li>
            ))}
          </ul>
        </TabsContent>
      </Tabs>
      <Drawer
        open={adding}
        onOpenChange={setAdding}
        title="Add a row"
        subtitle="The open row for the same key ends the day before. Next you see who it affects."
        footer={
          <>
            <Button onClick={() => setAdding(false)}>Cancel</Button>
            <Button variant="primary" onClick={preview}>
              Preview impact
            </Button>
          </>
        }
      >
        <div className="yxp-stack">
          <FormField id="lr-key" label={t.keyLabel} required error={tried ? problems.key : null}>
            <Select options={t.keys} value={row.keyId} onChange={(v) => setRow({ ...row, keyId: v })} />
          </FormField>
          <FormField id="lr-value" label={t.valueLabel} required error={tried ? problems.value : null}>
            <TextField value={row.value} onChange={(v) => setRow({ ...row, value: v })} maxLength={200} />
          </FormField>
          <FormField id="lr-from" label="Valid from" required error={tried ? problems.from : null}>
            <DatePicker value={row.from} onChange={(d) => setRow({ ...row, from: d })} />
          </FormField>
        </div>
      </Drawer>
    </>
  );
}

/* ------------------------------------------------------------------ PLT-36 validation rules */

export interface ValidationRuleRow {
  id: string;
  recordType: string;
  name: string;
  message: string;
  mode: 'block' | 'warn';
  status: 'draft' | 'active' | 'paused' | string;
  version: number;
  invalidExisting: number;
}
export interface ValidationRuleRecord extends ValidationRuleRow {
  condition: unknown;
  fields: RuleField[];
  invalid: { id: string; name: string; value: string }[];
}
export interface ValidationRuleInput {
  name: string;
  condition: unknown;
  message: string;
  mode: 'block' | 'warn';
}
export interface LiveValidationRules {
  state: LoadState;
  onRetry: () => void;
  rules: ValidationRuleRow[];
  fields: RuleField[];
  /** The rule open in the drawer: 'new', an id, or null. */
  open: string | 'new' | null;
  onOpen: (id: string | 'new' | null) => void;
  /** The open rule's record (with the records that fail today), while it loads null. */
  record: ValidationRuleRecord | null;
  onSave: (id: string | null, input: ValidationRuleInput, version: number | null) => Promise<unknown>;
  onStatus: (id: string, status: 'active' | 'paused', version: number) => Promise<unknown>;
}

const STATUS_WORD: Record<string, string> = { draft: 'Draft', active: 'On', paused: 'Off' };

export function LiveValidationRulesScreen({ live }: { live: LiveValidationRules }) {
  if (live.state === 'no-access') return <NoAccessState grantedBy="your System Admin" what="validation rules" />;
  const cols: TableColumn<ValidationRuleRow>[] = [
    { key: 'name', header: 'Rule', value: (r) => r.name, render: (r) => <strong>{r.name}</strong> },
    { key: 'type', header: 'Record type', value: (r) => r.recordType },
    { key: 'mode', header: 'On save', type: 'status', value: (r) => (r.mode === 'block' ? 'Block' : 'Warn'), statusTone: (v) => (v === 'Block' ? 'danger' : 'warning') },
    { key: 'status', header: 'Status', type: 'status', value: (r) => STATUS_WORD[r.status] ?? r.status, statusTone: (v) => (v === 'On' ? 'success' : v === 'Draft' ? 'info' : 'neutral') },
    { key: 'invalid', header: 'Existing records that fail', type: 'number', value: (r) => r.invalidExisting },
  ];
  return (
    <>
      <PageHeader
        title="Validation rules"
        description="Checks that run when HR adds an employee. Block stops the save (HR may override with a reason, recorded); Warn lets it through with the message."
        actions={<Button variant="primary" icon={Plus} onClick={() => live.onOpen('new')}>Add validation rule</Button>}
      />
      <DataTable
        label="Validation rules"
        columns={cols}
        rows={live.state === 'ready' ? live.rules : []}
        getRowId={(r) => r.id}
        state={live.state === 'ready' ? 'ready' : live.state}
        errorTitle="We couldn't load validation rules."
        onRetry={live.onRetry}
        onRowClick={(r) => live.onOpen(r.id)}
        empty={<EmptyState title="No validation rules yet." description="Add one to stop wrong data at save, such as a joining date in the past for a new location." action={<Button variant="primary" onClick={() => live.onOpen('new')}>Add validation rule</Button>} />}
      />
      {live.open && <LiveValidationRuleDrawer key={`${live.open}:${live.record ? live.record.version : 'loading'}`} live={live} />}
    </>
  );
}

export function LiveValidationRuleDrawer({ live }: { live: LiveValidationRules }) {
  const toast = useToastIfAny();
  const isNew = live.open === 'new';
  const r = isNew ? null : live.record;
  const fields = r?.fields ?? live.fields;
  const [name, setName] = useState(r?.name ?? '');
  const [message, setMessage] = useState(r?.message ?? '');
  const [mode, setMode] = useState<'block' | 'warn'>(r?.mode === 'warn' ? 'warn' : 'block');
  const [rule, setRule] = useState<Rule>({ trigger: null, conditions: r ? fromServerGroup(r.condition as Parameters<typeof fromServerGroup>[0], fields) : emptyGroup(), actions: [] });
  const [tried, setTried] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!isNew && !r) {
    return (
      <Drawer open onOpenChange={(o) => !o && live.onOpen(null)} title="Validation rule">
        <Skeleton height={240} />
      </Drawer>
    );
  }
  const condErrors = validateConditions(rule.conditions, fields);
  const problems = { name: name.trim().length < 3 ? 'Enter a name of at least 3 characters.' : null, message: message.trim().length < 5 ? 'Say what to do, in at least 5 characters.' : null, condition: Object.keys(condErrors).length ? 'Finish each condition.' : null };
  const run = async (fn: () => Promise<unknown>, done: string, close = true) => {
    setBusy(true);
    setFailed(null);
    try {
      await fn();
      toast?.toast({ tone: 'success', title: done });
      if (close) live.onOpen(null);
    } catch (e) {
      setFailed(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const save = () => {
    setTried(true);
    if (problems.name || problems.message || problems.condition) return;
    void run(() => live.onSave(r?.id ?? null, { name: name.trim(), condition: toServerGroup(rule.conditions), message: message.trim(), mode }, r?.version ?? null), isNew ? `${name.trim()} saved as a draft` : `${name.trim()} saved`);
  };
  return (
    <Drawer
      open
      onOpenChange={(o) => !o && live.onOpen(null)}
      size="lg"
      title={isNew ? 'Add validation rule' : r!.name}
      subtitle={isNew ? 'Employee · Draft until you switch it on' : `${r!.recordType} · ${STATUS_WORD[r!.status] ?? r!.status}`}
      notice={failed ? <InlineAlert tone="danger" title="That did not work">{failed}</InlineAlert> : undefined}
      footer={
        <>
          <Button onClick={() => live.onOpen(null)}>Cancel</Button>
          {r && (r.status === 'active' ? (
            <Button loading={busy} onClick={() => void run(() => live.onStatus(r.id, 'paused', r.version), `${r.name} is off`)}>
              Switch off
            </Button>
          ) : (
            <Button loading={busy} onClick={() => void run(() => live.onStatus(r.id, 'active', r.version), `${r.name} is on`)}>
              Switch on
            </Button>
          ))}
          <Button variant="primary" loading={busy} onClick={save}>
            Save
          </Button>
        </>
      }
    >
      <div className="yxp-stack">
        <FormField id="vr-name" label="Name" required error={tried ? problems.name : null}>
          <TextField value={name} onChange={setName} maxLength={100} />
        </FormField>
        <FormField label="Record type">
          <TextField value="Employee (when HR adds one)" onChange={() => undefined} readOnly />
        </FormField>
        <FormField label="When this is true" required error={tried ? problems.condition : null}>
          <ConditionBuilder schema={{ triggers: [], fields, recipients: [] }} value={rule} onChange={setRule} parts={['if']} showErrors={tried} />
        </FormField>
        <FormField id="vr-message" label="Message shown to the person" required helper="Say what to do: “Choose a weekday for the joining date.”" error={tried ? problems.message : null}>
          <TextArea value={message} onChange={setMessage} rows={2} maxLength={300} />
        </FormField>
        <FormField label="On save">
          <RadioGroup
            value={mode}
            onChange={(v) => setMode(v as 'block' | 'warn')}
            options={[
              { value: 'block', label: 'Block the save', description: 'HR can still save with a reason, which is recorded.' },
              { value: 'warn', label: 'Warn and allow', description: 'The person sees the message and can continue.' },
            ]}
          />
        </FormField>
        {r && (
          <Card title={`Existing records that fail: ${r.invalidExisting}`}>
            {r.invalid.length ? (
              <>
                <p className="yxp-muted">These records are listed, not blocked. The rule checks new employees when HR adds them.</p>
                <ul className="yxp-plain" aria-label="Records that fail">
                  {r.invalid.map((x) => (
                    <li key={x.id} className="yxp-row yxp-row--between">
                      <span>
                        {x.name} <span className="yxp-muted">{x.id}</span>
                      </span>
                      <span>{x.value}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="yxp-muted">No existing record fails this rule.</p>
            )}
          </Card>
        )}
      </div>
    </Drawer>
  );
}
