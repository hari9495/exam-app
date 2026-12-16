// Answer 3336, live (ANL-09 Ask analytics): a question in plain words, answered only from a governed metric the person
// may open, run with their own access. The answer's words, chart and "Metric used / Filters / Scope" are written from
// the figures the metric layer returned (no number comes from the AI). Without the AI provider the page says so.
import { BarChart3 } from 'lucide-react';
import { AiBadge } from '../../components/display';
import { EmptyState, ErrorState, NoAccessState, Skeleton } from '../../components/feedback';
import { Icon } from '../../components/foundations';
import { LineChart } from '../../components/charts';
import { AssistantPanel, type AssistantMessage } from '../../components/notify';
import { DescriptionList, FillBody, FillPage, PageHeader } from '../../components/shell';
import { findingsLine, type MetricSeriesView } from './metric-explorer-live';
import { AnlFrame } from './proctoring-shared';

export type AskAnswer = { kind: 'answer'; byLabel: string; series: MetricSeriesView } | { kind: 'refused' | 'error'; message: string };
export interface AskTurn {
  id: string;
  question: string;
  /** Null while it is being answered. */
  answer: AskAnswer | null;
}
export interface LiveAskAnalytics {
  /** 'off': the AI provider is not set up, so Ask cannot answer. */
  state: 'loading' | 'error' | 'no-access' | 'off' | 'ready';
  onRetry: () => void;
  turns: AskTurn[];
  onAsk: (question: string) => void;
  /** Where the metric's definition opens (the explorer). */
  metricHref: (key: string) => string;
}

const monthWord = (ym: string) => new Date(`${ym}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const fmt = (s: MetricSeriesView, v: number | null) => (v == null ? 'not available' : s.metric.unit === 'percent' ? `${v} %` : String(v));

function answerText(a: Extract<AskAnswer, { kind: 'answer' }>) {
  const s = a.series;
  const when = `${monthWord(s.from)} to ${monthWord(s.to)}`;
  const scope = s.scope.companyWide ? 'the whole company' : 'the people in your scope';
  if (s.total.hidden)
    return `${s.metric.name} for ${scope}, ${when}, covers fewer than ${s.minGroup} people, so no figure is shown and no one person can be picked out.`;
  // Answers 3315 (2) and 3316 (2): last year's figure and the change, and the written findings.
  const ly = findingsLine(s.metric, s);
  return `${s.metric.name} for ${scope} was ${fmt(s, s.total.value)} from ${when} (${s.total.size} people on average).${ly ? ` ${ly}` : ''}`;
}

function toMessages(turns: AskTurn[], metricHref: (key: string) => string): AssistantMessage[] {
  return turns.flatMap((t): AssistantMessage[] => {
    const q: AssistantMessage = { id: `${t.id}-q`, role: 'user', text: t.question };
    const a = t.answer;
    if (!a) return [q];
    if (a.kind !== 'answer') return [q, { id: `${t.id}-a`, role: 'assistant', text: a.message, uncertain: 'Answers use only governed metrics, with your own permissions.', noFeedback: true }];
    const s = a.series;
    return [
      q,
      {
        id: `${t.id}-a`,
        role: 'assistant',
        noFeedback: true,
        sources: [{ label: 'Metric definition', href: metricHref(s.metric.key) }],
        text: (
          <div className="yx-prc-stack">
            <p className="yx-prc-p">{answerText(a)}</p>
            {!s.total.hidden && (
              <LineChart
                title={`${s.metric.name} by month`}
                categories={s.months.map((m) => monthWord(m.month))}
                series={[{ name: 'This period', values: s.months.map((m) => m.value) }, ...(s.compare ? [{ name: 'Same period last year', values: s.compare.map((m) => m.value) }] : [])]}
                footnote={s.months.some((m) => m.hidden) ? `Months with fewer than ${s.minGroup} people show no figure.` : undefined}
              />
            )}
            <DescriptionList
              items={[
                { label: 'Metric used', value: `${s.metric.key} v${s.metric.version}`, mono: true },
                { label: 'Filters', value: `Split by ${a.byLabel.toLowerCase()} · ${monthWord(s.from)} to ${monthWord(s.to)}${s.compare ? ' · against last year' : ''}` },
                { label: 'Scope', value: s.scope.companyWide ? 'Your access: the whole company' : 'Your access: the people in your scope' },
              ]}
            />
          </div>
        ),
      },
    ];
  });
}

export function LiveAskAnalyticsScreen({ live }: { live: LiveAskAnalytics }) {
  const header = (
    <PageHeader
      title={<span className="yx-prc-row">Ask analytics <AiBadge /></span>}
      description="Answers come only from governed metrics with your permissions. The definition and filters are shown with every answer; no free-form queries run."
    />
  );
  const generating = live.turns.some((t) => !t.answer);
  return (
    <AnlFrame page="Ask (AI)">
      <FillPage>
        {header}
        {live.state === 'loading' && <Skeleton height={320} />}
        {live.state === 'error' && <ErrorState title="We couldn't open Ask." description="Check your connection and try again." onRetry={live.onRetry} />}
        {live.state === 'no-access' && <NoAccessState what="analytics" grantedBy="your System Admin" />}
        {live.state === 'off' && (
          <EmptyState
            title="Ask needs the AI provider"
            description="YukthiX's AI provider is not switched on for this service yet, so questions cannot be answered here. The metric explorer shows the same figures meanwhile."
          />
        )}
        {live.state === 'ready' && (
          <FillBody label="Conversation">
            <AssistantPanel
              title="Ask analytics"
              messages={toMessages(live.turns, live.metricHref)}
              onSend={(text) => !generating && text.trim() && live.onAsk(text.trim())}
              generating={generating}
              placeholder="Ask about headcount, attrition, leave or other metrics"
              empty={{ title: 'Ask a question about your data.', description: 'For example: How many people left in the last 6 months? What was leave taken by department this year?' }}
            />
          </FillBody>
        )}
        <p className="yx-prc-muted yx-prc-small">
          <Icon icon={BarChart3} /> Uses AI credits: each question counts toward your daily Ask YukthiX questions.
        </p>
      </FillPage>
    </AnlFrame>
  );
}
