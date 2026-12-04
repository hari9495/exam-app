// Workflow runner part 1, live (3062, 3071): Settings › Workflows for System admins. The list (record type and desk,
// status, published version, steps), a new workflow (what it is about and for which desk), the template gallery
// (PLT-56: a template installs as a checked draft), the studio (PLT-55: the canvas edits conditions, messages, record
// updates and waits in hours; Save keeps a draft with what is still missing; Publish freezes the next version) and the
// versions page (PLT-58: compare and roll back into the draft). Part 2: a published workflow is switched on, paused or
// switched off here, and a dry run walks the draft over recent records (nothing changes). Part 3: approval steps are on
// the canvas (Yes approved, No not approved), routed by the workflow's approval policy.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, FlaskConical, History, Pause, Play, Plus, Sparkles, Square } from 'lucide-react';
import { Button } from '../../components/button';
import { Badge } from '../../components/display';
import { Drawer } from '../../components/drawer';
import { EmptyState, ErrorState, InlineAlert, NoAccessState, Skeleton } from '../../components/feedback';
import { FormField } from '../../components/field';
import { NumberField, TextArea, TextField } from '../../components/inputs';
import { useToastIfAny } from '../../components/notify';
import { ConfirmDialog, Dialog } from '../../components/overlay';
import { MultiSelect, Select } from '../../components/select';
import { Card, DescriptionList, PageHeader, Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/shell';
import { DataTable, type TableColumn } from '../../components/table';
import { BuilderCanvas, VersionCompare, type Flow, type FlowVersion } from '../../components/builder';
import { formatDate } from '../../lib/format';
import type { RuleField, RuleSchema } from '../../lib/rules';
import { canvasEditable, definitionToFlow, flowToDefinition, type FlowLayout, type ServerDefinition, type ServerTrigger } from '../../lib/workflow-flow';
import { SettingsFrame } from './platform-b-kit';

type LoadState = 'ready' | 'loading' | 'error' | 'no-access';
const errorText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);
const STATUS_WORD: Record<string, string> = { draft: 'Off', active: 'On', paused: 'Paused', retired: 'Retired' };

export interface WorkflowRecordType {
  key: string;
  label: string;
  scopes: { id: string; name: string }[] | null;
}

/* ------------------------------------------------------------------ the list */

export interface WorkflowRow {
  id: string;
  name: string;
  recordType: string;
  scope: string | null;
  status: string;
  publishedVersion: number | null;
  steps: number;
  updatedBy: string;
  updatedAt: string;
  version: number;
}
export interface LiveWorkflows {
  state: LoadState;
  onRetry: () => void;
  rows: WorkflowRow[];
  used: number;
  limit: number;
  recordTypes: WorkflowRecordType[];
  onOpen: (id: string) => void;
  onCreate: (input: { name: string; recordType: string; scopeId: string | null }) => Promise<{ id: string }>;
  onTemplates: () => void;
  /** Part 5 (PLT-62): the assistant drafts a workflow from the admin's words. */
  onDraftWithAi?: () => void;
}

export function LiveWorkflowsScreen({ live }: { live: LiveWorkflows }) {
  const toast = useToastIfAny();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState<{ name: string; recordType: string | null; scopeId: string | null }>({ name: '', recordType: null, scopeId: null });
  const [tried, setTried] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (live.state === 'no-access') return <NoAccessState grantedBy="your System Admin" what="workflows" />;
  const rt = live.recordTypes.find((r) => r.key === form.recordType) ?? null;
  const problems = { name: form.name.trim().length < 3 ? 'Enter a name of at least 3 characters.' : null, recordType: rt ? null : 'Choose what the workflow is about.', scope: rt?.scopes && !form.scopeId ? 'Choose the desk it is for.' : null };
  const cols: TableColumn<WorkflowRow>[] = [
    { key: 'name', header: 'Workflow', value: (r) => r.name, render: (r) => <strong>{r.name}</strong> },
    { key: 'about', header: 'About', value: (r) => (r.scope ? `${r.recordType} · ${r.scope}` : r.recordType) },
    { key: 'status', header: 'Status', type: 'status', value: (r) => (r.status === 'draft' ? (r.publishedVersion ? `Off · v${r.publishedVersion}` : 'Draft') : `${STATUS_WORD[r.status] ?? r.status}${r.publishedVersion ? ` · v${r.publishedVersion}` : ''}`), statusTone: (_, r) => (r?.status === 'active' ? 'success' : r?.status === 'paused' ? 'warning' : r?.status === 'retired' ? 'neutral' : 'info') },
    { key: 'steps', header: 'Steps', type: 'number', value: (r) => r.steps },
    { key: 'changed', header: 'Changed', type: 'date', value: (r) => new Date(r.updatedAt) },
  ];
  const create = async () => {
    setTried(true);
    if (problems.name || problems.recordType || problems.scope) return;
    setBusy(true);
    setFailed(null);
    try {
      const out = await live.onCreate({ name: form.name.trim(), recordType: form.recordType!, scopeId: rt?.scopes ? form.scopeId : null });
      toast?.toast({ tone: 'success', title: `${form.name.trim()} added as a draft` });
      setAdding(false);
      live.onOpen(out.id);
    } catch (e) {
      setFailed(errorText(e, 'That did not go through.'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <SettingsFrame active="Workflow Studio">
      <PageHeader
        title="Workflows"
        description={`Multi-step workflows on the automation engine: conditions, messages, record updates and waits. ${live.used} of ${live.limit} in use.`}
        actions={
          <>
            <Button onClick={live.onTemplates}>Templates</Button>
            {live.onDraftWithAi && (
              <Button icon={Sparkles} disabled={live.used >= live.limit} onClick={live.onDraftWithAi}>
                Draft with AI
              </Button>
            )}
            <Button variant="primary" icon={Plus} disabled={live.used >= live.limit} onClick={() => setAdding(true)}>
              New workflow
            </Button>
          </>
        }
      />
      <DataTable
        label="Workflows"
        columns={cols}
        rows={live.state === 'ready' ? live.rows : []}
        // Pages of 6: the list fits 1278 x 635 (desk walk 4 Dec 2026).
        pageSize={6}
        getRowId={(r) => r.id}
        state={live.state}
        onRetry={live.onRetry}
        onRowClick={(r) => live.onOpen(r.id)}
        empty={<EmptyState title="No workflows yet." description="Start from a template or a blank workflow." action={<Button onClick={live.onTemplates}>Templates</Button>} />}
      />
      <Drawer
        open={adding}
        onOpenChange={setAdding}
        title="New workflow"
        subtitle="It starts as a draft; nothing runs until you publish it and switch it on."
        notice={failed ? <InlineAlert tone="danger" title="Not added">{failed}</InlineAlert> : undefined}
        footer={
          <>
            <Button onClick={() => setAdding(false)}>Cancel</Button>
            <Button variant="primary" loading={busy} onClick={() => void create()}>
              Add workflow
            </Button>
          </>
        }
      >
        <div className="yxp-stack">
          <FormField id="wf-name" label="Name" required error={tried ? problems.name : null}>
            <TextField value={form.name} onChange={(name) => setForm({ ...form, name })} maxLength={100} />
          </FormField>
          <FormField label="About" required error={tried ? problems.recordType : null}>
            <Select options={live.recordTypes.map((r) => ({ value: r.key, label: r.label }))} value={form.recordType} onChange={(recordType) => setForm({ ...form, recordType, scopeId: null })} placeholder="Choose" />
          </FormField>
          {rt?.scopes && (
            <FormField label="Desk" required error={tried ? problems.scope : null} helper={rt.scopes.length ? undefined : 'Set up a desk first.'}>
              <Select options={rt.scopes.map((s) => ({ value: s.id, label: s.name }))} value={form.scopeId} onChange={(scopeId) => setForm({ ...form, scopeId })} placeholder="Choose" />
            </FormField>
          )}
        </div>
      </Drawer>
    </SettingsFrame>
  );
}

/* ------------------------------------------------------------------ the template gallery (PLT-56) */

export interface LiveTemplates {
  state: LoadState;
  onRetry: () => void;
  templates: { key: string; name: string; description: string; recordType: string; steps: number }[];
  recordTypes: WorkflowRecordType[];
  onInstall: (key: string, input: { scopeId: string | null; name: string }) => Promise<{ id: string }>;
  onOpen: (id: string) => void;
  onBack: () => void;
}

export function LiveTemplateGallery({ live }: { live: LiveTemplates }) {
  const toast = useToastIfAny();
  const [picked, setPicked] = useState<string | null>(null);
  const [scopeId, setScopeId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [tried, setTried] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (live.state === 'no-access') return <NoAccessState grantedBy="your System Admin" what="workflows" />;
  const t = live.templates.find((x) => x.key === picked) ?? null;
  const rt = t ? (live.recordTypes.find((r) => r.key === t.recordType) ?? null) : null;
  const labelOf = (key: string) => live.recordTypes.find((r) => r.key === key)?.label ?? key;
  const open = (key: string) => {
    const x = live.templates.find((y) => y.key === key)!;
    setPicked(key);
    setName(x.name);
    setScopeId(null);
    setTried(false);
    setFailed(null);
  };
  const install = async () => {
    setTried(true);
    if (!t || (rt?.scopes && !scopeId) || name.trim().length < 3) return;
    setBusy(true);
    setFailed(null);
    try {
      const out = await live.onInstall(t.key, { scopeId: rt?.scopes ? scopeId : null, name: name.trim() });
      toast?.toast({ tone: 'success', title: `${name.trim()} added as a draft` });
      live.onOpen(out.id);
    } catch (e) {
      setFailed(errorText(e, 'That did not go through.'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <SettingsFrame active="Workflow Studio">
      <PageHeader title="Template gallery" description="Starter workflows. Each opens as an editable draft; nothing runs until you publish." actions={<Button icon={ArrowLeft} onClick={live.onBack}>Workflows</Button>} />
      {live.state === 'error' ? (
        <ErrorState title="We couldn't load the templates." description="Try again." onRetry={live.onRetry} />
      ) : live.state === 'loading' ? (
        <Skeleton height={240} />
      ) : (
        <ul className="yxp-grid yxp-plain" aria-label="Templates">
          {live.templates.map((x) => (
            <li key={x.key} className="yxp-tile">
              <span className="yxp-row">
                <Badge tone="neutral">{labelOf(x.recordType)}</Badge>
              </span>
              <h2 className="yxp-tile__title">{x.name}</h2>
              <p>{x.description}</p>
              <p className="yxp-muted">{x.steps} steps</p>
              <div className="yxp-tile__foot">
                <Button aria-label={`Use this: ${x.name}`} onClick={() => open(x.key)}>
                  Use this
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Drawer
        open={t != null}
        onOpenChange={(o) => !o && setPicked(null)}
        title={t ? `Use “${t.name}”` : ''}
        subtitle="It is added as a draft for the desk you choose, checked against that desk's fields."
        notice={failed ? <InlineAlert tone="danger" title="Not added">{failed}</InlineAlert> : undefined}
        footer={
          <>
            <Button onClick={() => setPicked(null)}>Cancel</Button>
            <Button variant="primary" loading={busy} onClick={() => void install()}>
              Add as a draft
            </Button>
          </>
        }
      >
        <div className="yxp-stack">
          <FormField id="wf-t-name" label="Name" required error={tried && name.trim().length < 3 ? 'Enter a name of at least 3 characters.' : null}>
            <TextField value={name} onChange={setName} maxLength={100} />
          </FormField>
          {rt?.scopes && (
            <FormField label="Desk" required error={tried && !scopeId ? 'Choose the desk it is for.' : null}>
              <Select options={rt.scopes.map((s) => ({ value: s.id, label: s.name }))} value={scopeId} onChange={setScopeId} placeholder="Choose" />
            </FormField>
          )}
        </div>
      </Drawer>
    </SettingsFrame>
  );
}

/* ------------------------------------------------------------------ the studio (PLT-55) */

export interface WorkflowSchema {
  triggers: { value: string; label: string; time: boolean }[];
  fields: RuleField[];
  recipients: { value: string; label: string }[];
  updatable: { key: string; label: string; options?: { value: string; label: string }[]; numeric?: boolean }[];
}
export interface WorkflowRecord {
  id: string;
  name: string;
  description: string | null;
  recordType: { key: string; label: string };
  scope: { id: string; name: string } | null;
  status: string;
  publishedVersion: number | null;
  version: number;
  definition: ServerDefinition;
  layout: FlowLayout;
  problems: string[];
  changed: boolean;
  versions: { version: number; publishedAt: string; publishedBy: string; note: string | null; steps: number }[];
  schema: WorkflowSchema;
  limits: Record<string, number>;
  /** Part 3: who approves the workflow's approval steps (its approval policy, or the starter route). */
  approval?: { policyKey: string; starter: boolean; words: string };
}
export interface LiveWorkflowStudio {
  state: LoadState | 'not-found';
  onRetry: () => void;
  data: WorkflowRecord | null;
  onSave: (input: { name: string; description: string | null; definition: ServerDefinition; layout: FlowLayout }, version: number) => Promise<{ version: number; problems: string[] }>;
  onPublish: (version: number, note: string | null) => Promise<unknown>;
  onRetire: (version: number) => Promise<unknown>;
  /** Part 2: switch on, pause, switch off. */
  onStatus: (status: 'active' | 'paused' | 'off', version: number) => Promise<unknown>;
  /** Part 2: the draft walked over recent records (changes nothing). */
  onDryRun: () => Promise<WorkflowDryRun>;
  onRunLog: () => void;
  /** Part 3: opens the approval policy editor on the workflow's policy. */
  onOpenPolicy?: () => void;
  onVersions: () => void;
  onBack: () => void;
}
export interface WorkflowDryRun {
  checked: number;
  /** `record` is null for a record the module keeps private (it was checked; its path is not shown). */
  records: { record: string | null; steps: { id: string; title: string; kind: string; outcome: string }[] }[];
}

/** The studio's rule schema from the server's (waits in hours; fields a step may set with their values). */
export function studioSchema(s: WorkflowSchema, approvalRoute?: string): RuleSchema {
  return {
    ...(approvalRoute ? { approvalRoute } : {}),
    triggers: s.triggers.map((t) => ({ value: t.value, label: t.label })),
    fields: s.fields,
    recipients: s.recipients,
    updatable: s.updatable.map((u) => ({ key: u.key, label: u.label, type: u.numeric ? 'number' : u.options ? 'choice' : 'text', ...(u.options ? { options: u.options } : {}) })),
    waitHours: true,
  };
}

export function LiveWorkflowStudio({ live }: { live: LiveWorkflowStudio }) {
  if (live.state === 'no-access') return <NoAccessState grantedBy="your System Admin" what="workflows" />;
  if (live.state === 'not-found') return <EmptyState title="This workflow does not exist." action={<Button onClick={live.onBack}>Workflows</Button>} />;
  if (live.state === 'error') return <ErrorState title="We couldn't load the workflow." description="Try again." onRetry={live.onRetry} />;
  if (live.state === 'loading' || !live.data) return <Skeleton height={360} />;
  return <Studio key={`${live.data.id}:${live.data.version}`} live={live} data={live.data} />;
}

function Studio({ live, data }: { live: LiveWorkflowStudio; data: WorkflowRecord }) {
  const toast = useToastIfAny();
  const schema = useMemo(() => studioSchema(data.schema, data.approval?.words ?? 'the approval policy'), [data.schema, data.approval]);
  const editable = canvasEditable(data.definition) && data.status !== 'retired';
  const [flow, setFlow] = useState<Flow>(() => definitionToFlow(data.definition, data.layout, data.schema.fields));
  const [trigger, setTrigger] = useState<ServerTrigger | null>(data.definition.trigger);
  const [name, setName] = useState(data.name);
  const [dirty, setDirty] = useState(false);
  // The version to send next: a save bumps it before the page reloads the workflow.
  const [ver, setVer] = useState(data.version);
  const [problems, setProblems] = useState<string[]>(data.problems);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [note, setNote] = useState('');
  const [retiring, setRetiring] = useState(false);
  const [switching, setSwitching] = useState<'paused' | 'off' | null>(null);
  const [dry, setDry] = useState<WorkflowDryRun | 'running' | null>(null);
  // The canvas takes what the window leaves below it, whatever message shows above (fits 1278 x 635: desk walk 4 Dec 2026).
  const canvasEl = useRef<HTMLDivElement | null>(null);
  const [canvasH, setCanvasH] = useState<number | null>(null);
  const fit = useCallback(() => {
    const el = canvasEl.current;
    if (!el || typeof window === 'undefined') return;
    const bottom = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--yx-space-6')) || 24;
    setCanvasH(Math.max(200, Math.floor(window.innerHeight - el.getBoundingClientRect().top - bottom)));
  }, []);
  const canvasRef = useCallback((el: HTMLDivElement | null) => {
    canvasEl.current = el;
    fit();
  }, [fit]);
  useEffect(() => {
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [fit, failed, problems, editable, data.status]);
  const triggerKey = flow.nodes.find((n) => n.kind === 'trigger')?.config?.trigger ?? null;
  const triggerDef = data.schema.triggers.find((t) => t.value === triggerKey) ?? null;
  const setTriggerKey = (type: string | null) => {
    setFlow((f) => ({ ...f, nodes: f.nodes.map((n) => (n.kind === 'trigger' ? { ...n, config: { ...n.config, trigger: type } } : n)) }));
    setTrigger(type ? { type, ...(data.schema.triggers.find((t) => t.value === type)?.time ? { hours: 24 } : {}) } : null);
    setDirty(true);
  };
  const run = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setFailed(null);
    try {
      await fn();
      toast?.toast({ tone: 'success', title: done });
      return true;
    } catch (e) {
      setFailed(errorText(e, 'That did not go through.'));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const nameProblem = name.trim().length < 3 ? 'Enter a name of at least 3 characters.' : null;
  /** Saves when changed; resolves with the version to use next. */
  const saveDraft = async () => {
    if (!dirty) return ver;
    const { definition, layout } = flowToDefinition(flow, schema, trigger?.type === triggerKey ? trigger : triggerKey ? { type: triggerKey } : null);
    const out = await live.onSave({ name: name.trim(), description: data.description, definition, layout }, ver);
    setProblems(out.problems);
    setDirty(false);
    setVer(out.version);
    return out.version;
  };
  const save = () => {
    if (nameProblem) return setFailed(nameProblem);
    void run(saveDraft, 'Draft saved');
  };
  const publish = () =>
    void run(async () => {
      const v = await saveDraft();
      await live.onPublish(v, note.trim() || null);
      setPublishing(false);
    }, `Version ${(data.publishedVersion ?? 0) + 1} published`);
  const retired = data.status === 'retired';
  const on = data.status === 'active';
  const paused = data.status === 'paused';
  // A short badge, not a sentence: the header stays one line high whatever else shows (fits 1278 x 635).
  const readOnly = !editable && !retired ? <Badge tone="neutral">Read-only on the canvas</Badge> : null;
  const stateBadge = retired ? <Badge>Retired</Badge> : on ? <Badge tone="success">On · v{data.publishedVersion}</Badge> : paused ? <Badge tone="warning">Paused · v{data.publishedVersion}</Badge> : data.publishedVersion ? <Badge tone="info">Off · v{data.publishedVersion}</Badge> : <Badge tone="info">Draft</Badge>;
  const setStatus = (to: 'active' | 'paused' | 'off') => void run(() => live.onStatus(to, ver), to === 'active' ? `${data.name} is on` : to === 'paused' ? `${data.name} is paused` : `${data.name} is off`).then(() => setSwitching(null));
  const dryRun = async () => {
    setDry('running');
    setFailed(null);
    try {
      setDry(await live.onDryRun());
    } catch (e) {
      setDry(null);
      setFailed(errorText(e, 'The dry run did not go through.'));
    }
  };
  return (
    <SettingsFrame active="Workflow Studio">
      <PageHeader
        title={data.name}
        status={
          <span className="yxp-row">
            {stateBadge}
            {readOnly}
          </span>
        }
        description={`${data.recordType.label}${data.scope ? ` · ${data.scope.name}` : ''}${data.changed && data.publishedVersion ? ` · unpublished changes: runs use v${data.publishedVersion} until you publish` : ''}`}
        actions={
          <>
            <Button icon={ArrowLeft} onClick={live.onBack}>
              Workflows
            </Button>
            <Button icon={History} onClick={live.onVersions}>
              Versions
            </Button>
            {!retired && (
              <>
                <Button icon={FlaskConical} onClick={() => void dryRun()} loading={dry === 'running'} disabled={busy}>
                  Dry run
                </Button>
                {on ? (
                  <Button icon={Pause} onClick={() => setSwitching('paused')} disabled={busy}>
                    Pause
                  </Button>
                ) : (
                  <Button icon={Play} onClick={() => setStatus('active')} disabled={busy || !data.publishedVersion}>
                    {paused ? 'Resume' : 'Switch on'}
                  </Button>
                )}
                {(on || paused) && (
                  <Button icon={Square} onClick={() => setSwitching('off')} disabled={busy}>
                    Switch off
                  </Button>
                )}
                {!on && !paused && (
                  <Button onClick={() => setRetiring(true)} disabled={busy}>
                    Retire
                  </Button>
                )}
                <Button variant="primary" onClick={save} loading={busy && !publishing} disabled={!editable}>
                  Save draft
                </Button>
              </>
            )}
          </>
        }
      />
      {failed && (
        <InlineAlert tone="danger" title="That did not go through">
          {failed}
        </InlineAlert>
      )}
      {!failed && problems.length > 0 && !retired && <InlineAlert tone="warning" title={`${problems.length} ${problems.length === 1 ? 'thing stops' : 'things stop'} Publish: ${problems.slice(0, 2).join(' ')}`} />}
      <Tabs defaultValue="canvas">
        <TabsList aria-label="Workflow">
          <TabsTrigger value="canvas">Canvas</TabsTrigger>
          <TabsTrigger value="trigger">Trigger</TabsTrigger>
          <TabsTrigger value="errors">Error handling</TabsTrigger>
          <TabsTrigger value="limits">Loops and limits</TabsTrigger>
        </TabsList>
        <TabsContent value="canvas">
          <div ref={canvasRef} className="yxp-canvas yxp-canvas--fill" style={canvasH ? { height: canvasH } : undefined}>
            <BuilderCanvas
              layout={editable ? 'edit' : 'read'}
              name={name}
              schema={schema}
              value={flow}
              onChange={(f) => {
                setFlow(f);
                const t = f.nodes.find((n) => n.kind === 'trigger')?.config?.trigger ?? null;
                if (t !== triggerKey) setTrigger(t ? { type: t, ...(data.schema.triggers.find((x) => x.value === t)?.time ? { hours: 24 } : {}) } : null);
                setDirty(true);
              }}
              statusText={retired ? 'Retired' : dirty ? 'Unsaved changes' : data.publishedVersion ? `Published · v${data.publishedVersion}` : 'Draft'}
              onPublish={() => (retired || !editable ? undefined : setPublishing(true))}
              version={data.publishedVersion ? `v${data.publishedVersion}` : undefined}
            />
          </div>
        </TabsContent>
        <TabsContent value="trigger">
          <Card title="Starts when">
            <div className="yxp-stack yxp-narrow">
              <FormField label="Name" required error={nameProblem}>
                <TextField value={name} onChange={(v) => (setName(v), setDirty(true))} maxLength={100} disabled={!editable} />
              </FormField>
              <FormField label="Trigger" required>
                <Select options={data.schema.triggers.map((t) => ({ value: t.value, label: t.label }))} value={triggerKey} onChange={setTriggerKey} placeholder="Event" disabled={!editable} />
              </FormField>
              {triggerDef?.time && (
                <FormField label="After (hours)" required helper="1 to 2,160 hours.">
                  <NumberField value={trigger?.hours ?? null} onChange={(hours) => (setTrigger({ type: triggerDef.value, hours: hours ?? undefined }), setDirty(true))} min={1} max={2160} disabled={!editable} />
                </FormField>
              )}
              {triggerKey === 'updated' && (
                <FormField label="Only when these change" optional>
                  <MultiSelect options={data.schema.fields.map((f) => ({ value: f.key, label: f.label }))} value={trigger?.fields ?? []} onChange={(fields) => (setTrigger({ type: 'updated', ...(fields.length ? { fields } : {}) }), setDirty(true))} placeholder="Any field" disabled={!editable} />
                </FormField>
              )}
            </div>
          </Card>
        </TabsContent>
        <TabsContent value="errors">
          {data.approval && (
            <Card title="Who approves">
              <div className="yxp-stack yxp-stack--tight">
                <p className="yxp-muted">
                  Approval steps follow {data.approval.starter ? 'the starter route' : "this workflow's approval policy"}: {data.approval.words}. The person a record is about, and whoever approved an earlier step, never approve it.
                </p>
                {live.onOpenPolicy && (
                  <div className="yxp-row">
                    <Button size="sm" onClick={live.onOpenPolicy}>
                      Open approval policy
                    </Button>
                  </div>
                )}
              </div>
            </Card>
          )}
          <Card title="If a step fails">
            <p className="yxp-muted">A failed step stops the run and the System admins are told. Retry, for steps that are safe to run twice, comes with the runner.</p>
          </Card>
        </TabsContent>
        <TabsContent value="limits">
          <Card title="Limits">
            <DescriptionList
              items={[
                { label: 'Steps in a workflow', value: String(data.limits.steps) },
                { label: 'Moves in one run', value: String(data.limits.moves) },
                { label: 'One wait', value: `${data.limits.waitHoursMin} hour to ${data.limits.waitHoursMax / 24} days` },
                { label: 'Longest run', value: `${data.limits.runDays} days` },
                { label: 'Open runs of one workflow', value: data.limits.openRuns.toLocaleString('en-IN') },
                { label: 'Loops', value: 'None: a workflow never goes back to an earlier step' },
              ]}
            />
          </Card>
        </TabsContent>
      </Tabs>
      <Dialog
        open={publishing}
        onOpenChange={setPublishing}
        size="sm"
        title={`Publish version ${(data.publishedVersion ?? 0) + 1}?`}
        description="The version is frozen; runs will keep the version they started with. You can roll back into the draft later."
        footer={
          <>
            <Button onClick={() => setPublishing(false)}>Cancel</Button>
            <Button variant="primary" loading={busy} onClick={publish}>
              Publish
            </Button>
          </>
        }
      >
        <FormField id="wf-note" label="Change note" optional>
          <TextArea value={note} onChange={setNote} rows={2} maxLength={300} />
        </FormField>
      </Dialog>
      {switching && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setSwitching(null)}
          title={switching === 'paused' ? `Pause ${data.name}?` : `Switch ${data.name} off?`}
          consequence={switching === 'paused' ? 'No new runs start. Runs in progress wait before their next step until you resume.' : 'No new runs start, and runs in progress are cancelled. Their history stays in the run log.'}
          confirmLabel={switching === 'paused' ? 'Pause' : 'Switch off'}
          destructive={switching === 'off'}
          onConfirm={() => setStatus(switching)}
        />
      )}
      <Drawer
        open={dry !== null}
        onOpenChange={(o) => !o && setDry(null)}
        size="lg"
        title="Dry run"
        subtitle={`${data.name} · the draft on recent records · nothing is changed, sent or started`}
        footer={
          <>
            <Button onClick={live.onRunLog}>Run log</Button>
            <Button variant="primary" onClick={() => setDry(null)}>
              Close
            </Button>
          </>
        }
      >
        {dry === 'running' ? (
          <p className="yxp-muted" aria-live="polite">
            Walking the draft over recent records…
          </p>
        ) : dry && dry.records.length === 0 ? (
          <EmptyState title="No recent records to try it on." />
        ) : dry ? (
          <ol className="yxp-plain yxp-stack" aria-label="Dry run results">
            {dry.records.map((r, i) => (
              <li key={i}>
                <strong>{r.record ?? 'A private record'}</strong>
                {r.record === null ? (
                  <p className="yxp-muted">Checked; what it would do is not shown for a private record.</p>
                ) : (
                  <ul className="yxp-plain">
                    {r.steps.map((s) => (
                      <li key={s.id} className="yxp-row">
                        <Badge tone={s.outcome === 'No' ? 'neutral' : 'info'}>{s.outcome}</Badge>
                        <span>{s.title}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        ) : null}
      </Drawer>
      {retiring && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setRetiring(false)}
          title={`Retire ${data.name}?`}
          consequence="It can no longer change or run. Its versions stay."
          confirmLabel="Retire"
          onConfirm={() => void run(() => live.onRetire(ver), `${data.name} retired`).then(() => setRetiring(false))}
        />
      )}
    </SettingsFrame>
  );
}

/* ------------------------------------------------------------------ versions (PLT-58) */

export interface LiveWorkflowVersions {
  state: LoadState | 'not-found';
  onRetry: () => void;
  data: WorkflowRecord | null;
  /** Each published version's definition and layout, by number (loaded for the compare). */
  versions: Record<number, { definition: ServerDefinition; layout: FlowLayout } | undefined>;
  onRollback: (from: number, version: number) => Promise<unknown>;
  onStudio: () => void;
}

export function LiveWorkflowVersions({ live }: { live: LiveWorkflowVersions }) {
  const toast = useToastIfAny();
  const [failed, setFailed] = useState<string | null>(null);
  if (live.state === 'no-access') return <NoAccessState grantedBy="your System Admin" what="workflows" />;
  if (live.state === 'not-found') return <EmptyState title="This workflow does not exist." action={<Button onClick={live.onStudio}>Workflows</Button>} />;
  if (live.state === 'error') return <ErrorState title="We couldn't load the versions." description="Try again." onRetry={live.onRetry} />;
  if (live.state === 'loading' || !live.data) return <Skeleton height={320} />;
  const d = live.data;
  const schema = studioSchema(d.schema);
  const flows: FlowVersion[] = d.versions.flatMap((v) => {
    const def = live.versions[v.version];
    return def ? [{ id: `v${v.version}`, number: v.version, status: v.version === d.publishedVersion ? ('published' as const) : ('archived' as const), date: new Date(v.publishedAt), author: v.publishedBy || '—', note: v.note ?? undefined, flow: definitionToFlow(def.definition, def.layout, d.schema.fields) }] : [];
  });
  const cols: TableColumn<WorkflowRecord['versions'][number]>[] = [
    { key: 'v', header: 'Version', type: 'id', value: (v) => `v${v.version}` },
    { key: 'status', header: 'Status', type: 'status', value: (v) => (v.version === d.publishedVersion ? 'Published' : 'Earlier'), statusTone: (s) => (s === 'Published' ? 'success' : 'neutral') },
    { key: 'date', header: 'Published', type: 'date', value: (v) => new Date(v.publishedAt) },
    { key: 'by', header: 'By', value: (v) => v.publishedBy || '—' },
    { key: 'steps', header: 'Steps', type: 'number', value: (v) => v.steps },
    { key: 'note', header: 'Change note', value: (v) => v.note ?? '' },
  ];
  return (
    <SettingsFrame active="Workflow Studio">
      <PageHeader title={`${d.name} · versions`} description="Every version is kept. Runs will record the version they used." actions={<Button icon={ArrowLeft} onClick={live.onStudio}>Studio</Button>} />
      {failed && <InlineAlert tone="danger" title="That did not go through">{failed}</InlineAlert>}
      <Tabs defaultValue="list">
        <TabsList aria-label="Versions">
          <TabsTrigger value="list">Versions</TabsTrigger>
          <TabsTrigger value="compare" disabled={flows.length < 2}>
            Compare
          </TabsTrigger>
        </TabsList>
        <TabsContent value="list">
          <DataTable
            label="Versions"
            columns={cols}
            rows={d.versions}
            getRowId={(v) => String(v.version)}
            empty={<EmptyState title="No version published yet." description="Publish the draft in the studio." />}
            rowButtons={
              d.status === 'retired'
                ? undefined
                : (v) => (
                    <ConfirmDialog
                      trigger={<Button size="sm">Use as draft</Button>}
                      title={`Make v${v.version} the draft?`}
                      consequence={`The draft is replaced by v${v.version}. Publish it to make it the next version; v${d.publishedVersion ?? v.version} stays published until then.`}
                      confirmLabel={`Use v${v.version}`}
                      onConfirm={async () => {
                        setFailed(null);
                        try {
                          await live.onRollback(v.version, d.version);
                          toast?.toast({ tone: 'success', title: `v${v.version} is the draft` });
                        } catch (e) {
                          setFailed(errorText(e, 'That did not go through.'));
                        }
                      }}
                    />
                  )
            }
          />
          {flows.length === 1 && <p className="yxp-muted">Compare opens when there are two versions (v1 published {formatDate(new Date(d.versions[0].publishedAt))}).</p>}
        </TabsContent>
        <TabsContent value="compare">{flows.length > 1 && <VersionCompare versions={flows} schema={schema} />}</TabsContent>
      </Tabs>
    </SettingsFrame>
  );
}
