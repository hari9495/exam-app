// 3016: My team (desk) › a person: the team member summary in a side drawer, from the same call as the phone page
// (GET /time/team/:employeeId/summary: the manager chain only; anyone else gets "not found"). No pay or personal fields.
import { Button } from '../../components/button';
import { Badge, type BadgeTone } from '../../components/display';
import { Drawer } from '../../components/drawer';
import { EmptyState, ErrorState, Skeleton } from '../../components/feedback';
import { PlainTable } from '../../components/plain-table';
import { Card, DescriptionList } from '../../components/shell';
import { Text } from '../../components/foundations';
import { formatDate } from '../../lib/format';
import type { TeamMemberSummary } from '../settings/mobile-home';

export interface LiveTeamMemberDrawer {
  /** The person shown (the drawer is open while set). */
  id: string | null;
  state: 'ready' | 'loading' | 'error' | 'not-found';
  data: TeamMemberSummary | null;
  onRetry: () => void;
  onClose: () => void;
  /** The person's full record (what the manager's grant reaches there). */
  onOpenRecord?: (id: string) => void;
}

const TODAY: Record<string, { label: string; tone: BadgeTone }> = {
  in: { label: 'In', tone: 'success' },
  late: { label: 'Late', tone: 'warning' },
  not_in: { label: 'Not in yet', tone: 'neutral' },
  leave: { label: 'On leave', tone: 'info' },
  off: { label: 'Off today', tone: 'neutral' },
  wfh: { label: 'Working from home', tone: 'info' },
  on_duty: { label: 'On duty', tone: 'info' },
};
const REQUEST: Record<string, string> = { regularise: 'Attendance fix', wfh: 'Work from home', on_duty: 'On duty', permission: 'Hourly permission' };
const day = (iso: string) => formatDate(new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))));

export function TeamMemberDrawer({ live }: { live: LiveTeamMemberDrawer }) {
  const d = live.state === 'ready' ? live.data : null;
  const w = d ? (TODAY[d.todayState.state] ?? { label: d.todayState.state, tone: 'neutral' as BadgeTone }) : null;
  return (
    <Drawer
      open={live.id !== null}
      onOpenChange={(open) => !open && live.onClose()}
      title={d?.person.name ?? 'Team member'}
      subtitle={d ? [d.person.role, d.person.team, d.person.location].filter(Boolean).join(' · ') : undefined}
      footer={d && live.onOpenRecord ? <Button onClick={() => live.onOpenRecord!(d.person.id)}>Open full record</Button> : undefined}
    >
      {live.state === 'loading' && <Skeleton height={200} />}
      {live.state === 'error' && <ErrorState title="We couldn't load this person." description="Try again in a moment." onRetry={live.onRetry} />}
      {live.state === 'not-found' && <EmptyState compact title="This person is not in your team." description="You see the people who report to you, directly or through your managers." />}
      {d && w && (
        <div className="yx-ppl__stack">
          <DescriptionList
            items={[
              { label: 'Today', value: <Badge tone={w.tone}>{d.todayState.lateMinutes ? `Late ${d.todayState.lateMinutes} min` : w.label}</Badge> },
              ...(d.todayState.firstIn ? [{ label: 'Checked in', value: new Date(d.todayState.firstIn).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }) }] : []),
              ...(!d.person.direct && d.person.manager ? [{ label: 'Reports to', value: d.person.manager }] : []),
              { label: 'This month', value: `${d.month.present} present · ${d.month.late} late · ${d.month.missing} missing punch${d.month.missing === 1 ? '' : 'es'}${d.month.leave ? ` · ${d.month.leave} on leave` : ''}` },
              { label: 'Leave balance', value: d.balances.length ? d.balances.map((b) => `${b.name} ${b.available}`).join(' · ') : 'No balances' },
            ]}
          />
          <Card title={`Open requests (${d.requests.length})`}>
            {d.requests.length ? (
              <PlainTable
                label="Open requests"
                columns={[
                  { key: 'what', header: 'Request', cell: (r: TeamMemberSummary['requests'][number]) => (r.kind === 'leave' ? r.title : (REQUEST[r.kind] ?? r.title)), rowHeader: true },
                  { key: 'when', header: 'When', cell: (r) => (r.from === r.to ? day(r.from) : `${day(r.from)} to ${day(r.to)}`), date: true },
                ]}
                rows={d.requests}
                getRowId={(r) => r.id}
              />
            ) : (
              <Text size="sm" tone="secondary">Nothing waiting.</Text>
            )}
          </Card>
          <Text size="sm" tone="secondary">Salary and personal details are not shown to managers (P02 Q3).</Text>
        </div>
      )}
    </Drawer>
  );
}
