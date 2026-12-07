// Report builder part 1, live (ANL-04 Metric explorer; report-builder-design.md §2, §5): any governed metric the person
// may open, split by an allowed dimension, over a period, against last year. Every figure comes from the API already
// cut to the person's scope, through field access, and suppressed under the company's minimum: the screen shows what it
// is given and says why a number is missing ("Fewer than 5 people", or the refusal for a split it may not use).
import { useState } from 'react';
import { Button, ButtonGroup } from '../../components/button';
import { BarChart, LineChart, StatCard } from '../../components/charts';
import { Badge } from '../../components/display';
import { ErrorState, InlineAlert, NoAccessState, Skeleton } from '../../components/feedback';
import { FormField } from '../../components/field';
import { Select } from '../../components/select';
import { Card, DescriptionList, PageHeader } from '../../components/shell';
import { DataTable } from '../../components/table';
import { AnlFrame, ScopeChip } from './proctoring-shared';

export interface MetricInfo {
  key: string;
  name: string;
  domain: string;
  definition: string;
  formula: string;
  unit: 'people' | 'count' | 'percent' | 'days';
  version: number;
  sensitivity: 'Internal' | 'Confidential';
  owner: string;
}
export interface MetricCatalogue {
  minGroup: number;
  metrics: MetricInfo[];
  dims: { key: string; label: string; governed: boolean }[];
}
type Point = { month: string; value: number | null; hidden: boolean };
export interface MetricSeriesView {
  metric: MetricInfo;
  from: string;
  to: string;
  by: string;
  minGroup: number;
  scope: { people: number | null; companyWide: boolean };
  total: { hidden: true } | { hidden: false; size: number; value: number | null };
  months: Point[];
  compare: Point[] | null;
  groups: ({ id: string | null; name: string; hidden: true } | { id: string | null; name: string; hidden: false; size: number; value: number | null })[];
}
export interface LiveMetrics {
  state: 'loading' | 'error' | 'no-access' | 'ready';
  onRetry: () => void;
  catalogue: MetricCatalogue | null;
  metric: string | null;
  onMetric: (key: string) => void;
  by: string;
  onBy: (key: string) => void;
  /** Period choices; value is "from|to" (YYYY-MM). */
  periods: { value: string; label: string }[];
  period: string;
  onPeriod: (value: string) => void;
  compare: boolean;
  onCompare: (on: boolean) => void;
  /** The figures for the choices above; `refused` carries the API's reason (a split the person may not use). */
  series: { state: 'loading' | 'ready' | 'error' | 'refused'; data: MetricSeriesView | null; message?: string };
  onRetrySeries: () => void;
}

const UNIT: Record<MetricInfo['unit'], string> = { people: '', count: '', percent: '%', days: '' };
const SENS_TONE = { Internal: 'neutral', Confidential: 'warning' } as const;
const monthWord = (ym: string) => new Date(`${ym}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const fmt = (m: MetricInfo, v: number | null | undefined) => (v == null ? '—' : m.unit === 'percent' ? `${v} %` : String(v));

export function LiveMetricExplorer({ live }: { live: LiveMetrics }) {
  const [view, setView] = useState<'trend' | 'breakdown' | 'table'>('breakdown');
  const header = <PageHeader title="Metric explorer" description="Any metric by any allowed dimension and period" />;
  const cat = live.catalogue;
  if (live.state !== 'ready' || !cat)
    return (
      <AnlFrame page="Explorer">
        {header}
        {live.state === 'loading' && <Skeleton height={320} />}
        {live.state === 'error' && <ErrorState title="We couldn't load the metrics." description="Check your connection and try again." onRetry={live.onRetry} />}
        {live.state === 'no-access' && <NoAccessState what="metrics" grantedBy="your System Admin" />}
      </AnlFrame>
    );
  const m = cat.metrics.find((x) => x.key === live.metric) ?? null;
  const s = live.series;
  const d = s.state === 'ready' ? s.data : null;
  const dimWord = cat.dims.find((x) => x.key === live.by)?.label ?? 'Group';
  const shown = d ? d.groups.filter((g): g is Extract<MetricSeriesView['groups'][number], { hidden: false }> => !g.hidden) : [];
  // Each number drills to the view that explains it (§22: no number without a drill).
  const go = (v: typeof view, label: string) => ({ label, href: `#${v}`, onClick: (e: { preventDefault: () => void }) => (e.preventDefault(), setView(v)) });
  const scopeWord = d ? (d.total.hidden ? 'Fewer than the minimum of people in your scope' : `${d.scope.companyWide ? 'Whole company' : 'Your scope'} · ${d.scope.people} people on average`) : '';
  return (
    <AnlFrame page="Explorer">
      {header}
      <div className="yx-prc-grid4">
        <FormField label="Metric">
          <Select value={live.metric} onChange={(v) => v && live.onMetric(v)} options={cat.metrics.map((x) => ({ value: x.key, label: x.name, description: x.key }))} placeholder="Choose" />
        </FormField>
        <FormField label="Split by">
          <Select value={live.by} onChange={(v) => v && live.onBy(v)} options={cat.dims.map((x) => ({ value: x.key, label: x.label }))} />
        </FormField>
        <FormField label="Period">
          <Select value={live.period} onChange={(v) => v && live.onPeriod(v)} options={live.periods} />
        </FormField>
        <FormField label="Compare with">
          <Select value={live.compare ? 'ly' : 'none'} onChange={(v) => live.onCompare(v === 'ly')} options={[{ value: 'ly', label: 'Same period last year' }, { value: 'none', label: 'No comparison' }]} />
        </FormField>
      </div>
      {!m ? (
        <InlineAlert tone="info" title="Choose a metric to see it." />
      ) : s.state === 'refused' ? (
        <InlineAlert tone="warning" title="This split is not available to you">
          {s.message}
        </InlineAlert>
      ) : s.state === 'error' ? (
        <ErrorState title="We couldn't load this metric." description="Try again." onRetry={live.onRetrySeries} />
      ) : !d ? (
        <Skeleton height={320} />
      ) : (
        <>
          <div className="yx-prc-row">
            <ButtonGroup aria-label="View">
              {(['trend', 'breakdown', 'table'] as const).map((x) => (
                <Button key={x} size="sm" aria-pressed={view === x} onClick={() => setView(x)}>
                  {x[0]!.toUpperCase() + x.slice(1)}
                </Button>
              ))}
            </ButtonGroup>
            <ScopeChip scope={scopeWord} period={`${monthWord(d.from)} to ${monthWord(d.to)}`} fresh="as of now" />
          </div>
          <div className="yx-prc-split">
            <div className="yx-prc-stack">
              {d.total.hidden ? (
                <InlineAlert tone="info" title={`Fewer than ${d.minGroup} people in this result`}>
                  No figures are shown, so no one person can be picked out. Widen the period or choose another split.
                </InlineAlert>
              ) : view === 'trend' ? (
                <LineChart
                  title={`${m.name} by month`}
                  categories={d.months.map((x) => monthWord(x.month))}
                  series={[{ name: 'This period', values: d.months.map((x) => x.value) }, ...(d.compare ? [{ name: 'Same period last year', values: d.compare.map((x) => x.value) }] : [])]}
                  footnote={d.months.some((x) => x.hidden) ? `Months with fewer than ${d.minGroup} people show no figure.` : undefined}
                />
              ) : view === 'breakdown' ? (
                <BarChart title={`${m.name} by ${dimWord.toLowerCase()}`} categories={shown.map((g) => g.name)} series={[{ name: m.name, values: shown.map((g) => g.value) }]} groupSizes={shown.map((g) => g.size)} minGroupSize={d.minGroup} />
              ) : (
                <DataTable
                  label={`${m.name} by ${dimWord.toLowerCase()}`}
                  columns={[
                    { key: 'name', header: dimWord, value: (g: MetricSeriesView['groups'][number]) => g.name, width: 200 },
                    { key: 'value', header: m.name, type: 'number', value: (g: MetricSeriesView['groups'][number]) => (g.hidden ? null : g.value), render: (g) => (g.hidden ? `Fewer than ${d.minGroup} people` : `${fmt(m, g.value)}${UNIT[m.unit] && m.unit !== 'percent' ? ` ${UNIT[m.unit]}` : ''}`), width: 220 },
                    { key: 'size', header: 'People (average)', type: 'number', value: (g: MetricSeriesView['groups'][number]) => (g.hidden ? null : g.size), render: (g) => (g.hidden ? '' : String(g.size)), width: 160 },
                  ]}
                  rows={d.groups}
                  getRowId={(g) => g.id ?? 'none'}
                  pageSize={5}
                />
              )}
              {!d.total.hidden && (
                <div className="yx-prc-grid4">
                  <StatCard label={m.name} value={d.total.value ?? 0} unit={m.unit === 'percent' ? '%' : undefined} drill={go('trend', 'See it by month')} />
                  <StatCard label="People (average)" value={d.total.size} drill={go('table', `By ${dimWord.toLowerCase()}`)} />
                </div>
              )}
            </div>
            <Card title="Definition">
              <div className="yx-prc-stack">
                <p className="yx-prc-p">{m.definition}</p>
                <code className="yx-anl-formula" tabIndex={0} role="region" aria-label={`Formula for ${m.name}`}>
                  {m.formula}
                </code>
                <DescriptionList items={[{ label: 'Key', value: m.key, mono: true }, { label: 'Version', value: `v${m.version}` }, { label: 'Sensitivity', value: <Badge tone={SENS_TONE[m.sensitivity]}>{m.sensitivity}</Badge> }, { label: 'Owner', value: m.owner }]} />
                <p className="yx-prc-small">Groups under {d.minGroup} people show no figure, and with one group hidden the next smallest is hidden too.</p>
              </div>
            </Card>
          </div>
        </>
      )}
    </AnlFrame>
  );
}
