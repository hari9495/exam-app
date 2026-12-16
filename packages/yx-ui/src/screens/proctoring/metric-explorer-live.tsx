// Report builder part 1, live (ANL-04 Metric explorer; report-builder-design.md §2, §5): any governed metric the person
// may open, split by an allowed dimension, over a period, against last year. Every figure comes from the API already
// cut to the person's scope, through field access, and suppressed under the company's minimum: the screen shows what it
// is given and says why a number is missing ("Fewer than 5 people", or the refusal for a split it may not use).
import { useState } from 'react';
import { Button, ButtonGroup } from '../../components/button';
import { BarChart, LineChart } from '../../components/charts';
import { Badge } from '../../components/display';
import { EmptyState, ErrorState, InlineAlert, NoAccessState, Skeleton } from '../../components/feedback';
import { FormField } from '../../components/field';
import { Select } from '../../components/select';
import { Card, FillBody, FillPage, PageHeader } from '../../components/shell';
import { DataTable } from '../../components/table';
import { changeInWords } from '../../lib/chart';
import { AnlFrame, ScopeChip } from './proctoring-shared';

export interface MetricInfo {
  key: string;
  name: string;
  domain: string;
  definition: string;
  formula: string;
  unit: 'people' | 'count' | 'percent' | 'days' | 'number';
  version: number;
  sensitivity: 'Internal' | 'Confidential';
  owner: string;
}
export interface MetricCatalogue {
  minGroup: number;
  metrics: MetricInfo[];
  /** `metrics`: a split only some figures have (answer 3317: leaving reason, regrettable, leave type). */
  dims: { key: string; label: string; governed: boolean; metrics?: string[] }[];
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
  /** Answer 3315 (2): the same period last year (with "Compare with: Same period last year"); null when not asked. */
  lastYear?: { hidden: true } | { hidden: false; size: number; value: number | null } | null;
  /** `lastYear`: the group's figure a year before (null: not shown then); absent without the comparison. */
  groups: ({ id: string | null; name: string; hidden: true } | { id: string | null; name: string; hidden: false; size: number; value: number | null; lastYear?: number | null })[];
  /** Answer 3316 (2): plain sentences worked out from the figures shown (never a hidden group). */
  findings?: string[];
  /** Set when last year was left out so this view could still be shown (it would have shown a small group). */
  compareNote?: string | null;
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

const UNIT: Record<MetricInfo['unit'], string> = { people: '', count: '', percent: '%', days: '', number: '' };
const SENS_TONE = { Internal: 'neutral', Confidential: 'warning' } as const;
const monthWord = (ym: string) => new Date(`${ym}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const fmt = (m: MetricInfo, v: number | null | undefined) => (v == null ? '—' : m.unit === 'percent' ? `${v} %` : String(v));
/** Answer 3315 (2): the change against the same period last year, in words (a rate changes in points). */
export const changeFromLastYear = (m: Pick<MetricInfo, 'unit'>, now: number | null | undefined, before: number | null | undefined) =>
  now == null || before == null ? null : changeInWords(now, before, 'the same period last year', { unit: m.unit === 'percent' ? 'points' : undefined }).text;
/** The line beside a figure: last year's figure and the change, or why there is none. */
export function lastYearLine(m: MetricInfo, d: Pick<MetricSeriesView, 'lastYear' | 'minGroup' | 'total'>): string | null {
  if (!d.lastYear) return null;
  if (d.lastYear.hidden) return `Same period last year: fewer than ${d.minGroup} people, so no figure.`;
  const change = changeFromLastYear(m, d.total.hidden ? null : d.total.value, d.lastYear.value);
  return `Same period last year: ${fmt(m, d.lastYear.value)}${change ? ` · ${change}` : ''}.`;
}
/** Answer 3316 (2): the written findings under a chart; last year's line when there are none or it was hidden. */
export function findingsLine(m: MetricInfo, d: Pick<MetricSeriesView, 'lastYear' | 'minGroup' | 'total' | 'findings' | 'compareNote'>): string | null {
  const found = d.findings ?? [];
  const parts = [d.compareNote, ...(d.lastYear?.hidden || !found.length ? [lastYearLine(m, d), ...found] : found)];
  return parts.filter(Boolean).join(' ') || null;
}

/** The splits a metric offers (answer 3317: an event-only split only for the figures it belongs to). */
export const splitsFor = (cat: MetricCatalogue, metric: string | null) => cat.dims.filter((x) => !x.metrics || (metric !== null && x.metrics.includes(metric)));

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
  const small = d ? `Groups under ${d.minGroup} people show no figure; with one group hidden, the next smallest is hidden too.` : undefined;
  // Answer check 3103: a whole company under its minimum sees its own figures, never a split.
  const noSplit = d && !d.total.hidden && d.total.size < d.minGroup ? `Your company has fewer than ${d.minGroup} people on average, so it is not split.` : undefined;
  // The period's figure rides on the scope line (whose figures, how many people), so the chart keeps the room.
  const scopeWord = d && m ? (d.total.hidden ? 'Fewer than the minimum of people in your scope' : `${m.name} ${fmt(m, d.total.value)} · ${d.scope.companyWide ? 'Whole company' : 'Your scope'} · ${d.scope.people} people on average`) : '';
  return (
    <AnlFrame page="Explorer">
      {/* Rule 1278 x 635: header and pickers stay put; the result scrolls inside the page, whatever its size. */}
      <FillPage>
      {header}
      <div className="yx-prc-grid4">
        <FormField label="Metric">
          <Select value={live.metric} onChange={(v) => v && live.onMetric(v)} options={cat.metrics.map((x) => ({ value: x.key, label: x.name, description: x.key }))} placeholder="Choose" />
        </FormField>
        <FormField label="Split by">
          <Select value={live.by} onChange={(v) => v && live.onBy(v)} options={splitsFor(cat, live.metric).map((x) => ({ value: x.key, label: x.label }))} />
        </FormField>
        <FormField label="Period">
          <Select value={live.period} onChange={(v) => v && live.onPeriod(v)} options={live.periods} />
        </FormField>
        <FormField label="Compare with">
          <Select value={live.compare ? 'ly' : 'none'} onChange={(v) => live.onCompare(v === 'ly')} options={[{ value: 'ly', label: 'Same period last year' }, { value: 'none', label: 'No comparison' }]} />
        </FormField>
      </div>
      <FillBody label="Result">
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
          {findingsLine(m, d) && <p className="yx-prc-small">{findingsLine(m, d)}</p>}
          <div className="yx-prc-split" data-narrow-aside>
            <div className="yx-prc-stack">
              {d.total.hidden ? (
                <InlineAlert tone="info" title={`Fewer than ${d.minGroup} people in this result`}>
                  No figures are shown, so no one person can be picked out. Widen the period or choose another split.
                </InlineAlert>
              ) : view === 'trend' ? (
                <LineChart
                  height={200}
                  title={`${m.name} by month`}
                  categories={d.months.map((x) => monthWord(x.month))}
                  series={[{ name: 'This period', values: d.months.map((x) => x.value) }, ...(d.compare ? [{ name: 'Same period last year', values: d.compare.map((x) => x.value) }] : [])]}
                  footnote={d.months.some((x) => x.hidden) ? `Months with fewer than ${d.minGroup} people show no figure.` : small}
                />
              ) : view === 'breakdown' ? (
                <BarChart height={200} title={`${m.name} by ${dimWord.toLowerCase()}`} categories={shown.map((g) => g.name)} series={[{ name: m.name, values: shown.map((g) => g.value) }]} groupSizes={shown.map((g) => g.size)} minGroupSize={d.minGroup} footnote={noSplit ? undefined : small} emptyText={noSplit} />
              ) : (
                <DataTable
                  label={`${m.name} by ${dimWord.toLowerCase()}`}
                  columns={[
                    { key: 'name', header: dimWord, value: (g: MetricSeriesView['groups'][number]) => g.name, width: d.lastYear ? 160 : 200 },
                    { key: 'value', header: m.name, type: 'number', value: (g: MetricSeriesView['groups'][number]) => (g.hidden ? null : g.value), render: (g) => (g.hidden ? 'Not shown' : `${fmt(m, g.value)}${UNIT[m.unit] && m.unit !== 'percent' ? ` ${UNIT[m.unit]}` : ''}`), width: 220 },
                    { key: 'size', header: 'People (average)', type: 'number', value: (g: MetricSeriesView['groups'][number]) => (g.hidden ? null : g.size), render: (g) => (g.hidden ? '' : String(g.size)), width: 160 },
                    ...(d.lastYear
                      ? [
                          { key: 'ly', header: 'Last year', type: 'number' as const, value: (g: MetricSeriesView['groups'][number]) => (g.hidden ? null : (g.lastYear ?? null)), render: (g: MetricSeriesView['groups'][number]) => (g.hidden ? '' : g.lastYear == null ? 'Not shown' : fmt(m, g.lastYear)), width: 120 },
                          { key: 'change', header: 'Change', value: (g: MetricSeriesView['groups'][number]) => (g.hidden ? '' : (changeFromLastYear(m, g.value, g.lastYear) ?? '')), width: 220 },
                        ]
                      : []),
                  ]}
                  rows={d.groups}
                  getRowId={(g) => g.id ?? 'none'}
                  pageSize={3}
                  empty={noSplit ? <EmptyState compact title={noSplit} /> : undefined}
                />
              )}
              {view === 'table' && !d.total.hidden && !noSplit && <p className="yx-prc-small">{small}</p>}
            </div>
            <Card title="Definition">
              <div className="yx-prc-stack">
                <p className="yx-prc-p">{m.definition}</p>
                <code className="yx-anl-formula" tabIndex={0} role="region" aria-label={`Formula for ${m.name}`}>
                  {m.formula}
                </code>
                {/* Key, version, sensitivity and owner on one line, so the page fits 1278 x 635. */}
                <p className="yx-prc-small">
                  <code className="yx-prc-mono">{m.key}</code> · v{m.version} · <Badge tone={SENS_TONE[m.sensitivity]}>{m.sensitivity}</Badge> · Owner {m.owner}
                </p>
              </div>
            </Card>
          </div>
        </>
      )}
      </FillBody>
      </FillPage>
    </AnlFrame>
  );
}
