// Tier 3 items 88 and 89 (Keka A5, C3). Metrics demoted (AGENTS.md design voice): a quiet strip beside the month or the
// balances, never KPI tiles; the year's leave as a stacked bar chart (kit charts: tokens, a table view, accessible).
// Only averages and totals reach here: the team's average is null when the team is too small to hide one person.
import { useState } from 'react';
import { BarChart } from '../../components/charts';
import { Segment } from '../../components/segment';
import type { MyInsights, TeamCompare } from './live/types';
import { useYxT } from '../../i18n';
import './time.css';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** 3014: the leave year's months in order, from its first month (1 = January). */
export const leaveYearMonths = (startMonth = 1) => Array.from({ length: 12 }, (_, i) => MONTHS[(startMonth - 1 + i) % 12]);
const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** "Hours a day, last 30 days: you 8.4 h · team average 8.1 h (6 others)", in the reader's language (3013: also on the phone). */
export function MeVsTeamStrip({ kind, data }: { kind: 'hours' | 'leave'; data: TeamCompare }) {
  const t = useYxT('meVsTeam');
  const label = t(kind === 'hours' ? 'hoursLabel' : 'leaveLabel');
  // Days take the plural form ("1 day", "4.5 days"); hours stay "8.4 h".
  const amount = (n: number) => (kind === 'hours' ? t('hours', { n: num(n) }) : t('days', { n: Number(num(n)) }));
  return (
    <p className="yx-tim-mvt" aria-label={label}>
      <span className="yx-tim-mvt__label">{label}</span>
      <span>
        {t('you')} <strong>{amount(data.me)}</strong>
      </span>
      {data.team === null ? (
        <span className="yx-tim-muted">{t('tooSmall')}</span>
      ) : (
        <span>
          {t('teamAverage')} <strong>{amount(data.team)}</strong> <span className="yx-tim-muted">{t('others', { n: data.teamSize })}</span>
        </span>
      )}
    </p>
  );
}

/** My leave over a year by type (and, for a manager, the team's totals), month by month. */
export function LeaveUsageChart({ data }: { data: MyInsights }) {
  const [who, setWho] = useState<'me' | 'team'>('me');
  const team = data.usage.team;
  const u = who === 'team' && team ? team : data.usage.me;
  const empty = u.types.length === 0;
  return (
    <BarChart
      title={`Leave taken in ${data.label ?? data.year}`}
      description={who === 'team' && team ? `Your team of ${team.size}, all of them together, by type.` : 'Your approved leave, by type.'}
      xLabel="Month"
      categories={leaveYearMonths(data.startMonth)}
      series={u.types.map((t, i) => ({ name: t.name, values: u.months[i] }))}
      stacked
      height={180}
      emptyText={empty ? (who === 'team' ? 'No leave taken by your team this year.' : 'No leave taken this year.') : undefined}
      actions={team ? <Segment label="Whose leave" value={who} onChange={setWho} options={[{ value: 'me', label: 'You' }, { value: 'team', label: 'Your team' }]} /> : undefined}
    />
  );
}
