// Answer 3336, live (ANL-01 Analytics home, ANL-03 Dashboard builder). A dashboard is a list of governed-metric queries;
// every figure on it comes from the metric layer already cut to the viewer's own scope, field access and the company's
// minimum group, so a shared dashboard never shows anyone more than their own access allows. Charts the metric layer
// cannot feed yet (stacked bar, funnel, gauge) are shown as "Coming soon" and cannot be picked.
import { useMemo, useState } from 'react';
import { Lock, Plus, Search } from 'lucide-react';
import { Button, ButtonGroup, Link } from '../../components/button';
import { BarChart, LineChart, StatCard } from '../../components/charts';
import { Badge } from '../../components/display';
import { DashboardGrid, type DashboardWidget } from '../../components/dashboard';
import { EmptyState, ErrorState, InlineAlert, NoAccessState, Skeleton } from '../../components/feedback';
import { FormField } from '../../components/field';
import { Icon } from '../../components/foundations';
import { TextField } from '../../components/inputs';
import { Dialog } from '../../components/overlay';
import { MultiSelect, Select } from '../../components/select';
import { RadioGroup, Switch } from '../../components/choice';
import { Card, FillBody, FillPage, PageHeader } from '../../components/shell';
import { DataTable } from '../../components/table';
import { findingsLine, type MetricCatalogue, type MetricInfo, type MetricSeriesView } from './metric-explorer-live';
import { AnlFrame, ScopeChip } from './proctoring-shared';

export type DashChart = 'number' | 'trend' | 'bar' | 'table';
export type DashPeriod = 'last_6' | 'last_12' | 'fy';
export interface DashWidgetQuery {
  metric: string;
  by: string;
  period: DashPeriod;
  compare: boolean;
  chart: DashChart;
}
export interface DashSeries {
  state: 'loading' | 'ready' | 'error' | 'refused';
  data: MetricSeriesView | null;
  message?: string;
}
export interface LiveDashWidget extends DashWidgetQuery {
  id: string;
  /** The viewer does not hold this metric's key: the widget shows no figure. */
  locked: boolean;
  series: DashSeries;
  onRetry: () => void;
  /** Where "Open in the explorer" goes for this widget. */
  drillHref: string;
}
export interface DashCard {
  id: string;
  name: string;
  widgets: number;
  sharedWith: number;
  owner: string | null;
  home: boolean;
  updatedAt: string;
}

/* ------------------------------------------------------------------ */
/* ANL-01 · Analytics home                                             */
/* ------------------------------------------------------------------ */

export interface LiveAnalyticsHome {
  state: 'loading' | 'error' | 'no-access' | 'ready';
  onRetry: () => void;
  mine: DashCard[];
  shared: DashCard[];
  /** Starter dashboards built only from metrics this person holds. */
  templates: { id: string; label: string; widgets: number }[];
  /** The report library's questions, with how many reports this person may open for each. */
  questions: { question: string; reports: number }[];
  onOpen: (id: string) => void;
  onNew: () => void;
  onTemplate: (id: string, how: 'open' | 'clone') => void;
  onExplorer: () => void;
  onAsk?: () => void;
  onQuestion: (question: string) => void;
}

const edited = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

export function LiveAnalyticsHomeScreen({ live }: { live: LiveAnalyticsHome }) {
  const [q, setQ] = useState('');
  const header = <PageHeader title="Analytics" description="Every number comes from one governed metric, so it matches everywhere." actions={<Button variant="primary" icon={Plus} onClick={live.onNew}>New dashboard</Button>} />;
  if (live.state !== 'ready')
    return (
      <AnlFrame page="Dashboards">
        {header}
        {live.state === 'loading' && <Skeleton height={320} />}
        {live.state === 'error' && <ErrorState title="We couldn't load your dashboards." description="Check your connection and try again." onRetry={live.onRetry} />}
        {live.state === 'no-access' && <NoAccessState what="analytics" grantedBy="your System Admin" />}
      </AnlFrame>
    );
  const term = q.trim().toLowerCase();
  const hit = (s: string) => !term || s.toLowerCase().includes(term);
  const mine = live.mine.filter((d) => hit(d.name));
  const shared = live.shared.filter((d) => hit(d.name));
  const templates = live.templates.filter((t) => hit(t.label));
  const questions = live.questions.filter((x) => hit(x.question));
  const card = (d: DashCard, desc: string) => (
    <div key={d.id} className="yx-anl-card">
      <h3>
        <Link href={`#dashboard-${d.id}`} onClick={(e) => (e.preventDefault(), live.onOpen(d.id))}>
          {d.name}
        </Link>
      </h3>
      <span className="yx-prc-small yx-prc-muted">{desc}</span>
      {d.home && <Badge tone="info">Home dashboard</Badge>}
    </div>
  );
  return (
    <AnlFrame page="Dashboards">
      <FillPage>
        {header}
        <div className="yx-prc-row">
          <TextField prefix={<Icon icon={Search} />} placeholder="Search dashboards, reports and metrics" aria-label="Search analytics" value={q} onChange={setQ} />
          <Button onClick={live.onExplorer}>Open the explorer</Button>
          {live.onAsk && <Button onClick={live.onAsk}>Ask a question</Button>}
        </div>
        <FillBody label="Dashboards and reports">
          <section className="yx-prc-stack">
            <h2 className="yx-prc-h">My dashboards</h2>
            {mine.length === 0 ? (
              term ? (
                <p className="yx-prc-muted">No dashboards match.</p>
              ) : (
                <EmptyState compact title="You have no dashboards yet." description="Start from a role template below, or build one from metrics." action={<Button onClick={live.onNew}>New dashboard</Button>} />
              )
            ) : (
              <div className="yx-anl-cards">{mine.map((d) => card(d, `${plural(d.widgets, 'widget')} · ${d.sharedWith ? `shared with ${plural(d.sharedWith, 'person or role')}` : `edited ${edited(d.updatedAt)}`}`))}</div>
            )}
          </section>
          <section className="yx-prc-stack">
            <h2 className="yx-prc-h">Shared with me</h2>
            {shared.length === 0 ? (
              <p className="yx-prc-muted">Nothing shared with you yet.</p>
            ) : (
              <div className="yx-anl-cards">{shared.map((d) => card(d, `From ${d.owner ?? 'a colleague'} · you see your own scope`))}</div>
            )}
          </section>
          <section className="yx-prc-stack">
            <h2 className="yx-prc-h">Templates</h2>
            {templates.length === 0 ? (
              <p className="yx-prc-muted">No template uses only metrics you can open.</p>
            ) : (
              <div className="yx-anl-cards">
                {templates.map((t) => (
                  <div key={t.id} className="yx-anl-card">
                    <h3>{t.label}</h3>
                    <span className="yx-prc-small yx-prc-muted">{plural(t.widgets, 'widget')}</span>
                    <div className="yx-prc-row">
                      <Button size="sm" onClick={() => live.onTemplate(t.id, 'open')}>Open</Button>
                      <Button size="sm" onClick={() => live.onTemplate(t.id, 'clone')}>Clone</Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
          <section className="yx-prc-stack">
            <h2 className="yx-prc-h">From the report library</h2>
            {questions.length === 0 ? (
              <p className="yx-prc-muted">No reports open for you yet.</p>
            ) : (
              <div className="yx-anl-cards">
                {questions.map((x) => (
                  <div key={x.question} className="yx-anl-card">
                    <h3>
                      <Link href="#reports" onClick={(e) => (e.preventDefault(), live.onQuestion(x.question))}>
                        {x.question}
                      </Link>
                    </h3>
                    <span className="yx-prc-small yx-prc-muted">{plural(x.reports, 'report')}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </FillBody>
      </FillPage>
    </AnlFrame>
  );
}

/* ------------------------------------------------------------------ */
/* ANL-03 · Dashboard builder                                          */
/* ------------------------------------------------------------------ */

export interface DashShare {
  /** Who it is shared with now: `r:<roleId>` and `u:<userId>`, with labels. */
  current: { value: string; label: string }[];
  homeRoleIds: string[];
  /** Roles and people (found by the search) who hold every widget's key. */
  options: { value: string; label: string }[];
  onSearch: (q: string) => void;
  onSave: (to: { userIds: string[]; roleIds: string[]; homeRoleIds: string[] }) => Promise<void> | void;
  error?: string;
  saving?: boolean;
}
export interface LiveDashboardBuilder {
  state: 'loading' | 'error' | 'no-access' | 'not-found' | 'ready';
  onRetry: () => void;
  name: string;
  description: string;
  /** The owner (or an unsaved draft): may add, move, remove, save and share. */
  editable: boolean;
  /** Not saved yet (a new dashboard or a template): saving asks for a name. */
  unsaved: boolean;
  dirty: boolean;
  saving: boolean;
  saveError?: string;
  catalogue: MetricCatalogue | null;
  widgets: LiveDashWidget[];
  onArrange: (ids: string[]) => void;
  onAdd: (q: DashWidgetQuery) => void;
  /** The wizard's live preview for the choices so far. */
  preview: DashSeries | null;
  onDraft: (q: DashWidgetQuery | null) => void;
  wizardOpen: boolean;
  onWizard: (open: boolean) => void;
  filters: { entity: string | null; location: string | null; period: DashPeriod | null };
  entities: { value: string; label: string }[];
  locations: { value: string; label: string }[];
  onFilters: (f: LiveDashboardBuilder['filters']) => void;
  onSave: (name?: string) => void;
  /** Sharing: the owner of a saved dashboard only. */
  share: DashShare | null;
}

export const PERIOD_LABEL: Record<DashPeriod, string> = { last_6: 'Last 6 months', last_12: 'Last 12 months', fy: 'This financial year so far' };
const PERIOD_CHOICES = (['last_6', 'last_12', 'fy'] as const).flatMap((p) => [
  { value: p, label: PERIOD_LABEL[p], description: 'No comparison' },
  { value: `${p}|ly`, label: p === 'fy' ? 'This financial year vs last' : `${PERIOD_LABEL[p]} vs same period last year`, description: 'Adds last year as a second line' },
]);
const CHARTS: { value: DashChart | 'stacked' | 'funnel' | 'gauge'; label: string }[] = [
  { value: 'number', label: 'Number' },
  { value: 'trend', label: 'Trend' },
  { value: 'bar', label: 'Bar' },
  { value: 'stacked', label: 'Stacked bar' },
  { value: 'table', label: 'Table' },
  { value: 'funnel', label: 'Funnel' },
  { value: 'gauge', label: 'Gauge' },
];
const SOON = new Set(['stacked', 'funnel', 'gauge']);
const monthWord = (ym: string) => new Date(`${ym}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const fmt = (m: MetricInfo, v: number | null | undefined) => (v == null ? '—' : m.unit === 'percent' ? `${v} %` : String(v));
type Shown = Extract<MetricSeriesView['groups'][number], { hidden: false }>;

/** One widget's body from its figures; never a number the API did not give. */
function widgetBody(q: DashWidgetQuery, m: MetricInfo | null, s: DashSeries, dimWord: string, drillHref: string, onRetry?: () => void) {
  if (!m) return <InlineAlert tone="warning" title="This metric is no longer in the catalogue." />;
  if (s.state === 'loading') return <Skeleton height={160} />;
  if (s.state === 'refused') return <InlineAlert tone="warning" title="This split is not available to you">{s.message}</InlineAlert>;
  if (s.state === 'error' || !s.data) return <ErrorState title="We couldn't load this widget." description="Try again." onRetry={onRetry} />;
  const d = s.data;
  if (d.total.hidden)
    return (
      <InlineAlert tone="info" title={`Fewer than ${d.minGroup} people in this result`}>
        No figures are shown, so no one person can be picked out.
      </InlineAlert>
    );
  const scope = <ScopeChip scope={d.scope.companyWide ? 'Whole company' : 'Your scope'} period={`${monthWord(d.from)} to ${monthWord(d.to)}`} fresh="as of now" />;
  const shown = d.groups.filter((g): g is Shown => !g.hidden);
  if (q.chart === 'number')
    return (
      <StatCard
        label={m.name}
        value={d.total.value ?? 0}
        unit={m.unit === 'percent' ? '%' : undefined}
        empty={d.total.value == null ? "No figure for this period" : undefined}
        // Answer 3315 (2): beside the tile, the same period last year and the change (when the widget compares).
        previous={d.lastYear && !d.lastYear.hidden && d.lastYear.value != null ? d.lastYear.value : undefined}
        previousLabel="the same period last year"
        trend={d.months.every((x) => x.value != null) ? d.months.map((x) => x.value as number) : undefined}
        drill={{ label: 'Open in the explorer', href: drillHref }}
      />
    );
  if (q.chart === 'trend')
    return (
      <LineChart
        height={180}
        title={`${m.name} by month`}
        categories={d.months.map((x) => monthWord(x.month))}
        series={[{ name: 'This period', values: d.months.map((x) => x.value) }, ...(d.compare ? [{ name: 'Same period last year', values: d.compare.map((x) => x.value) }] : [])]}
        footnote={scope}
      />
    );
  if (q.chart === 'bar')
    // Answer 3316 (2): the written findings under the bars.
    return <BarChart height={180} title={`${m.name} by ${dimWord.toLowerCase()}`} categories={shown.map((g) => g.name)} series={[{ name: m.name, values: shown.map((g) => g.value) }]} groupSizes={shown.map((g) => g.size)} minGroupSize={d.minGroup} footnote={[scope, findingsLine(m, d)].filter(Boolean).join(' ')} />;
  return (
    <DataTable
      label={`${m.name} by ${dimWord.toLowerCase()}`}
      columns={[
        { key: 'name', header: dimWord, value: (g: MetricSeriesView['groups'][number]) => g.name, width: 180 },
        { key: 'value', header: m.name, type: 'number', value: (g: MetricSeriesView['groups'][number]) => (g.hidden ? null : g.value), render: (g) => (g.hidden ? 'Not shown' : fmt(m, g.value)), width: 140 },
      ]}
      rows={d.groups}
      getRowId={(g) => g.id ?? 'none'}
      pageSize={5}
    />
  );
}

function AddWidget({ live, cat }: { live: LiveDashboardBuilder; cat: MetricCatalogue }) {
  const steps = ['Metric', 'Dimension', 'Period', 'Chart'] as const;
  const [at, setAt] = useState(0);
  const [metric, setMetric] = useState<string | null>(cat.metrics[0]?.key ?? null);
  const [by, setBy] = useState(cat.dims[0]?.key ?? 'department');
  const [period, setPeriod] = useState('last_6|ly');
  const [chart, setChart] = useState<DashChart>('bar');
  const draft = (over: Partial<DashWidgetQuery> = {}): DashWidgetQuery | null => {
    const [p, ly] = period.split('|');
    return metric ? { metric, by, period: p as DashPeriod, compare: ly === 'ly', chart, ...over } : null;
  };
  const go = (n: number) => {
    setAt(n);
    // The preview runs once the choices reach the chart step.
    live.onDraft(n === 3 ? draft() : null);
  };
  const m = cat.metrics.find((x) => x.key === metric) ?? null;
  const q = draft();
  return (
    <Card title={`Add widget · step ${at + 1} of 4`}>
      <div className="yx-prc-stack">
        <ol className="yx-prc-steps">
          {steps.map((s, i) => (
            <li key={s} data-state={i < at ? 'done' : undefined} aria-current={i === at ? 'step' : undefined}>
              {i + 1}. {s}
            </li>
          ))}
        </ol>
        {at === 0 &&
          (cat.metrics.length === 0 ? (
            <EmptyState compact title="No metrics open for you." />
          ) : (
            <RadioGroup className="yx-anl-wizard" aria-label="Metric" value={metric ?? undefined} onChange={setMetric} options={cat.metrics.map((x) => ({ value: x.key, label: x.name, description: x.definition }))} />
          ))}
        {at === 1 && <RadioGroup aria-label="Dimension" value={by} onChange={setBy} orientation="horizontal" options={cat.dims.map((x) => ({ value: x.key, label: x.label, description: x.governed ? 'Needs field access' : undefined }))} />}
        {at === 2 && <RadioGroup aria-label="Period and comparison" value={period} onChange={setPeriod} options={PERIOD_CHOICES} />}
        {at === 3 && q && (
          <>
            <ButtonGroup aria-label="Chart type">
              {CHARTS.map((c) => (
                <Button
                  key={c.value}
                  size="sm"
                  aria-pressed={chart === c.value}
                  disabled={SOON.has(c.value)}
                  title={SOON.has(c.value) ? 'Coming soon' : undefined}
                  onClick={() => {
                    setChart(c.value as DashChart);
                    live.onDraft(draft({ chart: c.value as DashChart }));
                  }}
                >
                  {c.label}
                  {SOON.has(c.value) && <Badge tone="neutral">Coming soon</Badge>}
                </Button>
              ))}
            </ButtonGroup>
            {live.preview && widgetBody(q, m, live.preview, cat.dims.find((x) => x.key === by)?.label ?? 'Group', '#')}
          </>
        )}
        <div className="yx-prc-row">
          <Button onClick={() => (at === 0 ? live.onWizard(false) : go(at - 1))}>{at === 0 ? 'Cancel' : 'Back'}</Button>
          <Button
            variant="primary"
            disabled={!metric}
            onClick={() => {
              if (at < 3) return go(at + 1);
              if (q) live.onAdd(q);
            }}
          >
            {at === 3 ? 'Add to dashboard' : 'Next'}
          </Button>
        </div>
      </div>
    </Card>
  );
}

function ShareDialog({ name, share, onClose }: { name: string; share: DashShare; onClose: () => void }) {
  const [chosen, setChosen] = useState(share.current.map((c) => c.value));
  const [home, setHome] = useState(share.homeRoleIds);
  const options = useMemo(() => {
    const all = new Map([...share.current, ...share.options].map((o) => [o.value, o]));
    return [...all.values()];
  }, [share.current, share.options]);
  const roles = chosen.filter((v) => v.startsWith('r:')).map((v) => v.slice(2));
  const label = (roleId: string) => options.find((o) => o.value === `r:${roleId}`)?.label ?? 'this role';
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Share ${name}`}
      description="Viewers see only the data their own access allows. Only people and roles who can see every metric here are offered."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            loading={share.saving}
            onClick={async () => {
              try {
                await share.onSave({ userIds: chosen.filter((v) => v.startsWith('u:')).map((v) => v.slice(2)), roleIds: roles, homeRoleIds: home.filter((r) => roles.includes(r)) });
                onClose();
              } catch {
                // The reason is shown in the dialog (share.error).
              }
            }}
          >
            Share
          </Button>
        </>
      }
    >
      <div className="yx-prc-stack">
        {share.error && <InlineAlert tone="danger" title={share.error} />}
        <FormField label="Share with roles or people">
          <MultiSelect aria-label="Share with roles or people" value={chosen} onChange={setChosen} options={options} searchable searchPlaceholder="Search by name or email" onSearchChange={share.onSearch} emptyText="Nobody else here can see every metric on this dashboard." />
        </FormField>
        {roles.map((r) => (
          <Switch key={r} label={`Set as home dashboard for ${label(r)}`} checked={home.includes(r)} onChange={(on) => setHome(on ? [...home, r] : home.filter((x) => x !== r))} />
        ))}
      </div>
    </Dialog>
  );
}

function NameDialog({ initial, onSave, onClose, saving }: { initial: string; onSave: (name: string) => void; onClose: () => void; saving: boolean }) {
  const [name, setName] = useState(initial);
  const ok = name.trim().length > 0 && name.trim().length <= 100;
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Save dashboard"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!ok} loading={saving} onClick={() => onSave(name.trim())}>
            Save dashboard
          </Button>
        </>
      }
    >
      <FormField label="Dashboard name" required error={name.trim().length > 100 ? 'Use 100 characters or fewer.' : undefined}>
        <TextField value={name} onChange={setName} />
      </FormField>
    </Dialog>
  );
}

export function LiveDashboardBuilderScreen({ live }: { live: LiveDashboardBuilder }) {
  const [sharing, setSharing] = useState(false);
  const [naming, setNaming] = useState(false);
  const cat = live.catalogue;
  if (live.state !== 'ready' || !cat)
    return (
      <AnlFrame page="Dashboards">
        <PageHeader title="Dashboard" />
        {live.state === 'loading' && <Skeleton height={320} />}
        {live.state === 'error' && <ErrorState title="We couldn't load this dashboard." description="Check your connection and try again." onRetry={live.onRetry} />}
        {live.state === 'no-access' && <NoAccessState what="dashboards" grantedBy="your System Admin" />}
        {live.state === 'not-found' && <EmptyState title="This dashboard does not exist or is not shared with you." />}
      </AnlFrame>
    );
  const dimWord = (k: string) => cat.dims.find((x) => x.key === k)?.label ?? 'Group';
  const widgets: DashboardWidget[] = live.widgets.map((w) => {
    const m = cat.metrics.find((x) => x.key === w.metric) ?? null;
    return {
      id: w.id,
      title: m?.name ?? 'Metric',
      size: w.chart === 'number' ? 3 : 6,
      content: w.locked ? (
        <EmptyState compact icon={<Icon icon={Lock} />} title={m?.sensitivity === 'Confidential' || /^pay\./.test(w.metric) ? "You don't have access to salary data" : "You don't have access to this metric"} description="The widget shows no figure for you." />
      ) : (
        widgetBody(w, m, w.series, dimWord(w.by), w.drillHref, w.onRetry)
      ),
    };
  });
  const f = live.filters;
  return (
    <AnlFrame page="Dashboards">
      <FillPage>
        <PageHeader
          title={live.name}
          description={live.description}
          actions={
            live.editable ? (
              <>
                {live.share && <Button onClick={() => setSharing(true)}>Share</Button>}
                <Button icon={Plus} onClick={() => live.onWizard(true)} disabled={live.wizardOpen || live.widgets.length >= 24}>
                  Add widget
                </Button>
                <Button variant={live.dirty || live.unsaved ? 'primary' : 'secondary'} loading={live.saving} disabled={!live.dirty && !live.unsaved} onClick={() => (live.unsaved ? setNaming(true) : live.onSave())}>
                  Save dashboard
                </Button>
              </>
            ) : undefined
          }
        />
        {live.saveError && <InlineAlert tone="danger" title={live.saveError} />}
        <div className="yx-prc-row" data-filters>
          <Select aria-label="Entity" size="sm" value={f.entity ?? 'all'} onChange={(v) => live.onFilters({ ...f, entity: v && v !== 'all' ? v : null, location: v && v !== 'all' ? null : f.location })} options={[{ value: 'all', label: 'Entity: all' }, ...live.entities.map((e) => ({ value: e.value, label: `Entity: ${e.label}` }))]} />
          <Select aria-label="Location" size="sm" value={f.location ?? 'all'} onChange={(v) => live.onFilters({ ...f, location: v && v !== 'all' ? v : null, entity: v && v !== 'all' ? null : f.entity })} options={[{ value: 'all', label: 'Location: all' }, ...live.locations.map((e) => ({ value: e.value, label: `Location: ${e.label}` }))]} />
          <Select aria-label="Period" size="sm" value={f.period ?? 'own'} onChange={(v) => live.onFilters({ ...f, period: v && v !== 'own' ? (v as DashPeriod) : null })} options={[{ value: 'own', label: "Period: each widget's own" }, ...(['last_6', 'last_12', 'fy'] as const).map((p) => ({ value: p, label: `Period: ${PERIOD_LABEL[p].toLowerCase()}` }))]} />
        </div>
        <FillBody label="Widgets">
          {live.editable && live.wizardOpen && <AddWidget live={live} cat={cat} />}
          {widgets.length === 0 ? (
            !live.wizardOpen && <EmptyState compact title="This dashboard has no widgets yet." action={live.editable ? <Button onClick={() => live.onWizard(true)}>Add widget</Button> : undefined} />
          ) : (
            <DashboardGrid label={live.name} widgets={widgets} value={live.widgets.map((w) => w.id)} onChange={live.onArrange} customisable={live.editable} defaultEditing={live.editable} editNote={<><strong>Editing this dashboard.</strong> Drag widgets or use ⋯ to move, resize or remove them, then save the dashboard.</>} />
          )}
        </FillBody>
      </FillPage>
      {sharing && live.share && <ShareDialog name={live.name} share={live.share} onClose={() => setSharing(false)} />}
      {naming && (
        <NameDialog
          initial={live.name}
          saving={live.saving}
          onClose={() => setNaming(false)}
          onSave={(n) => {
            live.onSave(n);
            setNaming(false);
          }}
        />
      )}
    </AnlFrame>
  );
}
