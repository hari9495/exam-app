// PLT-35 Automations, live (platform tools group 3 part 1): every module's automations on the shared P19 engine, for
// System admins. The list (status, runs and failures in 30 days, owner, last run), and the record: its condition (read
// only: each module edits its own rules, e.g. Desk set-up › Rules), the run log, the failures, a dry run that changes
// nothing, and pause or resume. A run on a record the module keeps private shows that it ran, never the record.
import { useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { Button } from '../../components/button';
import { Badge } from '../../components/display';
import { EmptyState, ErrorState, InlineAlert, NoAccessState, Skeleton } from '../../components/feedback';
import { Card, ObjectHeader, PageHeader, Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/shell';
import { DataTable, type TableColumn } from '../../components/table';
import { FilterBar } from '../../components/filters';
import { ConditionBuilder } from '../../components/condition';
import { useToastIfAny } from '../../components/notify';
import { formatDate } from '../../lib/format';
import { fromServerGroup } from '../../lib/forms';
import type { RuleField } from '../../lib/rules';
import type { FilterValue } from '../../lib/table';
import { LiveWhyDrawer } from './why';

export type AutomationStatus = 'Active' | 'Paused' | 'Draft' | 'Failing';
export interface AutomationRow {
  id: string;
  name: string;
  module: string;
  trigger: string;
  status: AutomationStatus;
  runs30: number;
  failures: number;
  owner: string;
  lastRun: string | null;
  version: number;
}
export interface AutomationRecord {
  id: string;
  name: string;
  description: string | null;
  module: string;
  status: 'draft' | 'active' | 'paused' | string;
  version: number;
  owner: string;
  pausedReason: string | null;
  trigger: string;
  condition: unknown;
  actions: string[];
  fields: RuleField[];
  /** Each run with its trace in words (PLT-37 "why"): what each condition saw, and whether it held. */
  runs: { id: string; at: string; record: string | null; outcome: string; error: string | null; version?: number; steps?: { text: string; kind: 'rule' | 'lookup' | 'legal' }[] }[];
}
export interface AutomationDryRun {
  checked: number;
  matched: number;
  records: { label: string | null; match: boolean }[];
}
type LoadState = 'ready' | 'loading' | 'error' | 'no-access';

export interface LiveAutomations {
  state: LoadState;
  onRetry: () => void;
  items: AutomationRow[];
  runsToday: number;
  onOpen: (id: string) => void;
  /** Pause or resume the chosen ones (each with its version; the server refuses a stale one). */
  onStatus: (rows: AutomationRow[], status: 'active' | 'paused') => Promise<unknown>;
}
export interface LiveAutomationDetail {
  state: LoadState | 'not-found';
  onRetry: () => void;
  data: AutomationRecord | null;
  onDryRun: () => Promise<AutomationDryRun>;
  onStatus: (status: 'active' | 'paused') => Promise<unknown>;
  onBack: () => void;
}

const TONE = { Active: 'success', Paused: 'neutral', Draft: 'info', Failing: 'danger' } as const;
/** An action key in words (the module's own editor names them in full). */
const ACTION_WORD: Record<string, string> = { add_tag: 'add a tag', assign: 'assign it', escalate: 'escalate it', notify: 'send a notification', email: 'send an email', create_task: 'create a task', set_priority: 'set the priority', set_status: 'set the status', webhook: 'call a webhook' };
const RESULT: Record<string, string> = { matched: 'Done', not_matched: 'Skipped', failed: 'Failed', loop_stopped: 'Loop stopped', limit_stopped: 'Over its limit' };
const FAILED = new Set(['failed', 'loop_stopped', 'limit_stopped']);
const errorText = (e: unknown) => (e instanceof Error && e.message ? e.message : 'That did not go through. Try again.');
const when = (iso: string) => {
  const d = new Date(iso);
  return `${formatDate(d)}, ${d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })}`;
};

export function LiveAutomationsScreen({ live }: { live: LiveAutomations }) {
  const toast = useToastIfAny();
  const [filters, setFilters] = useState<FilterValue[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  if (live.state === 'no-access') return <NoAccessState grantedBy="your System Admin" what="automations" />;
  const rows = live.items.filter((a) => {
    const f = filters.find((x) => x.key === 'status');
    const m = filters.find((x) => x.key === 'module');
    return (!f || f.type !== 'multi' || !f.values.length || f.values.includes(a.status)) && (!m || m.type !== 'multi' || !m.values.length || m.values.includes(a.module));
  });
  const cols: TableColumn<AutomationRow>[] = [
    { key: 'name', header: 'Automation', value: (a) => a.name, render: (a) => <strong>{a.name}</strong> },
    { key: 'module', header: 'Module', value: (a) => a.module },
    { key: 'trigger', header: 'Trigger', value: (a) => a.trigger },
    { key: 'status', header: 'Status', type: 'status', value: (a) => a.status, statusTone: (v) => TONE[v as AutomationStatus] },
    { key: 'runs', header: 'Runs, 30 days', type: 'number', value: (a) => a.runs30 },
    { key: 'fail', header: 'Failures', type: 'number', value: (a) => a.failures },
    { key: 'owner', header: 'Owner', type: 'person', value: (a) => a.owner, person: (a) => ({ name: a.owner || 'Unknown' }) },
    { key: 'last', header: 'Last run', type: 'date', value: (a) => (a.lastRun ? new Date(a.lastRun) : null) },
  ];
  const set = (ids: string[], status: 'active' | 'paused') => {
    const chosen = live.items.filter((a) => ids.includes(a.id));
    setFailed(null);
    void live.onStatus(chosen, status).then(
      () => {
        setSelected([]);
        toast?.toast({ tone: 'success', title: `${chosen.length} ${chosen.length === 1 ? 'automation' : 'automations'} ${status === 'paused' ? 'paused' : 'resumed'}` });
      },
      (e: unknown) => setFailed(errorText(e)),
    );
  };
  const modules = [...new Set(live.items.map((a) => a.module))];
  return (
    <>
      <PageHeader title="Automations" description={`Every module's automations: when something happens, do something. Each module edits its own (for example Desk set-up › Rules). ${live.runsToday.toLocaleString('en-IN')} ${live.runsToday === 1 ? 'run' : 'runs'} today.`} />
      {failed && (
        <InlineAlert tone="danger" title="Not changed">
          {failed}
        </InlineAlert>
      )}
      <DataTable
        label="Automations"
        columns={cols}
        rows={live.state === 'ready' ? rows : []}
        getRowId={(a) => a.id}
        state={live.state === 'ready' ? 'ready' : live.state}
        errorTitle="We couldn't load automations."
        onRetry={live.onRetry}
        selectable
        selectedIds={selected}
        onSelectedChange={setSelected}
        bulkActions={(ids) => (
          <>
            <Button size="sm" icon={Pause} onClick={() => set(ids, 'paused')}>
              Pause
            </Button>
            <Button size="sm" icon={Play} onClick={() => set(ids, 'active')}>
              Resume
            </Button>
          </>
        )}
        onRowClick={(a) => live.onOpen(a.id)}
        filtered={filters.length > 0}
        onClearFilters={() => setFilters([])}
        empty={<EmptyState title="No automations yet." description="Modules add them where they work, for example Desk set-up › Rules." />}
        toolbar={
          <FilterBar
            fields={[
              { key: 'status', label: 'Status', type: 'multi', options: ['Active', 'Paused', 'Draft', 'Failing'].map((v) => ({ value: v, label: v })) },
              { key: 'module', label: 'Module', type: 'multi', options: modules.map((v) => ({ value: v, label: v })) },
            ]}
            value={filters}
            onChange={setFilters}
          />
        }
      />
    </>
  );
}

export function LiveAutomationDetailScreen({ live }: { live: LiveAutomationDetail }) {
  const toast = useToastIfAny();
  const [dry, setDry] = useState<AutomationDryRun | 'running' | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [why, setWhy] = useState<AutomationRecord['runs'][number] | null>(null);
  if (live.state === 'no-access') return <NoAccessState grantedBy="your System Admin" what="automations" />;
  if (live.state === 'not-found') return <EmptyState title="This automation does not exist." description="It may have been retired." action={<Button onClick={live.onBack}>Back to automations</Button>} />;
  if (live.state === 'error') return <ErrorState title="We couldn't load this automation." description="Try again in a moment." onRetry={live.onRetry} />;
  const a = live.data;
  if (live.state === 'loading' || !a) return <Skeleton height={320} />;
  const status: AutomationStatus = a.status === 'active' ? 'Active' : a.status === 'paused' ? 'Paused' : 'Draft';
  const failures = a.runs.filter((r) => FAILED.has(r.outcome));
  const condition = { trigger: null, conditions: fromServerGroup(a.condition as Parameters<typeof fromServerGroup>[0], a.fields), actions: [] };
  const runCols: TableColumn<AutomationRecord['runs'][number]>[] = [
    { key: 'at', header: 'When', type: 'date', value: (r) => new Date(r.at), render: (r) => when(r.at) },
    { key: 'record', header: 'Record', value: (r) => r.record ?? 'A record you cannot open' },
    { key: 'result', header: 'Result', type: 'status', value: (r) => RESULT[r.outcome] ?? r.outcome, statusTone: (v) => (v === 'Done' ? 'success' : v === 'Skipped' ? 'neutral' : 'danger') },
    { key: 'detail', header: 'What happened', value: (r) => r.error ?? (r.outcome === 'matched' ? 'Ran its actions' : r.outcome === 'not_matched' ? 'Conditions not met' : '') },
  ];
  const dryRun = () => {
    setDry('running');
    setFailed(null);
    void live.onDryRun().then(setDry, (e: unknown) => {
      setDry(null);
      setFailed(errorText(e));
    });
  };
  const switchTo = (s: 'active' | 'paused') => {
    setBusy(true);
    setFailed(null);
    void live
      .onStatus(s)
      .then(
        () => toast?.toast({ tone: 'success', title: s === 'paused' ? `${a.name} paused` : `${a.name} is on` }),
        (e: unknown) => setFailed(errorText(e)),
      )
      .finally(() => setBusy(false));
  };
  return (
    <>
      <ObjectHeader
        name={a.name}
        icon={Play}
        secondary={`${a.module} · ${a.trigger}`}
        status={<Badge tone={TONE[status]}>{status}</Badge>}
        facts={[
          { label: 'Runs shown', value: a.runs.length },
          { label: 'Failures', value: failures.length },
          { label: 'Owner', value: a.owner || 'Unknown' },
          { label: 'Loop protection', value: 'On' },
        ]}
        actions={
          <>
            <Button onClick={live.onBack}>Back to automations</Button>
            {a.status === 'active' ? (
              <Button icon={Pause} loading={busy} onClick={() => switchTo('paused')}>
                Pause
              </Button>
            ) : (
              <Button variant="primary" icon={Play} loading={busy} onClick={() => switchTo('active')}>
                {a.status === 'draft' ? 'Activate' : 'Resume'}
              </Button>
            )}
          </>
        }
      />
      {a.pausedReason && <InlineAlert tone="warning" title="Paused by the engine">{a.pausedReason}</InlineAlert>}
      {failed && (
        <InlineAlert tone="danger" title="That did not work">
          {failed}
        </InlineAlert>
      )}
      <Tabs defaultValue="build">
        <TabsList aria-label="Automation">
          <TabsTrigger value="build">Trigger, conditions, actions</TabsTrigger>
          <TabsTrigger value="runs" count={a.runs.length}>
            Run log
          </TabsTrigger>
          <TabsTrigger value="failures" count={failures.length}>
            Failures
          </TabsTrigger>
        </TabsList>
        <TabsContent value="build">
          {/* Side by side so the dry run sits beside the rule at 1278 x 635 (desk walk, no page scroll). */}
          <div className="yxp-split">
            <Card title={`When ${a.trigger.toLowerCase()}`}>
              <ConditionBuilder schema={{ triggers: [], fields: a.fields, recipients: [] }} value={condition} onChange={() => undefined} readOnly parts={['if']} />
              <p className="yxp-muted">Then: {a.actions.length ? a.actions.map((t) => ACTION_WORD[t] ?? t.replace(/_/g, ' ')).join(', ') : 'nothing yet'}. {a.module} edits this automation where it works.</p>
            </Card>
            <Card title="Dry run on recent records" actions={<Button size="sm" loading={dry === 'running'} onClick={dryRun}>Run dry run</Button>}>
              {dry === 'running' ? (
                <p className="yxp-muted" aria-live="polite">
                  Checking recent records. Nothing is sent or changed.
                </p>
              ) : !dry ? (
                <p className="yxp-muted">Run a dry run before you switch it on. It checks recent records without sending or changing anything.</p>
              ) : (
                <div className="yxp-stack">
                  <p aria-live="polite">
                    Of {dry.checked} recent records, it would run on {dry.matched} and skip {dry.checked - dry.matched}.
                  </p>
                  <ul className="yxp-list" aria-label="Dry run records">
                    {dry.records.slice(0, 10).map((r, i) => (
                      <li key={i}>
                        {r.label ?? 'A record you cannot open'}: {r.match ? 'would run' : 'would skip'}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>
          </div>
        </TabsContent>
        <TabsContent value="runs">
          <DataTable label="Run log" columns={runCols} rows={a.runs} getRowId={(r) => r.id} pageSize={10} onRowClick={setWhy} empty={<EmptyState compact title="No runs yet." description="Runs appear here once the automation is on." />} />
        </TabsContent>
        <TabsContent value="failures">
          <DataTable label="Failures" columns={runCols} rows={failures} getRowId={(r) => r.id} onRowClick={setWhy} empty={<EmptyState compact title="No failures." description="Failed and stopped runs show here with why." />} />
        </TabsContent>
      </Tabs>
      {why && (
        <LiveWhyDrawer
          live={{
            title: 'Why it ran this way',
            subject: `${why.record ?? 'A record you cannot open'} · ${formatDate(new Date(why.at))}`,
            why: {
              result: `${RESULT[why.outcome] ?? why.outcome}${why.error ? `: ${why.error}` : ''}`,
              steps: why.steps?.length ? why.steps : [{ kind: 'rule', text: a.condition && (a.condition as { items?: unknown[] }).items?.length ? 'The values this run saw are kept out of the record (a private record), or the trace has expired.' : 'No conditions: it runs every time.' }],
              ruleName: a.name,
              ruleVersion: `v${why.version ?? a.version}`,
              effective: why.at.slice(0, 10),
            },
            note: 'From the run trace, kept 30 days. Values of private records are left out.',
            onClose: () => setWhy(null),
          }}
        />
      )}
    </>
  );
}
