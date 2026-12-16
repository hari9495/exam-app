// Answers 3316 (1) and 3317 (4): metric alerts, live. HR (the metrics manage key) sets a rule on a governed metric: a
// level, the months it reads, the check day and hour, and whether to alert only when the figure changed. People who see
// the metric follow it themselves. Each follower is checked with their own access; a hidden figure never alerts.
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '../../components/button';
import { Checkbox } from '../../components/choice';
import { EmptyState, ErrorState, InlineAlert, Skeleton } from '../../components/feedback';
import { FormField } from '../../components/field';
import { TextField } from '../../components/inputs';
import { ConfirmDialog, Dialog } from '../../components/overlay';
import { MultiSelect, Select } from '../../components/select';
import { Segment } from '../../components/segment';
import { FillBody, FillPage, PageHeader } from '../../components/shell';
import { DataTable } from '../../components/table';
import { useToast } from '../../components/notify';
import { formatDate } from '../../lib/format';
import { AnlFrame } from './proctoring-shared';

export type AlertDay = 'daily' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
export interface MetricAlertInput {
  name: string;
  metric: string;
  period: 'last_1' | 'last_3';
  operator: 'above' | 'below';
  threshold: number;
  checkDay: AlertDay;
  checkHour: number;
  onlyIfChanged: boolean;
  userIds?: string[];
  active?: boolean;
}
export interface MetricAlertRow extends Omit<MetricAlertInput, 'userIds'> {
  id: string;
  metricName: string;
  active: boolean;
  /** "last month, checked every day at 08:00". */
  when: string;
  nextCheckAt: string;
  subscribed: boolean;
  lastAlertedAt: string | null;
  /** HR only. */
  subscribers?: number;
}
export interface LiveMetricAlerts {
  state: 'ready' | 'loading' | 'error';
  onRetry?: () => void;
  enabled: boolean;
  canManage: boolean;
  metrics: { key: string; name: string; unit: string }[];
  rules: MetricAlertRow[];
  /** People HR may put on a rule (the API checks each holds the metric). */
  people: { id: string; name: string }[];
  settingsHref: string;
  onSave: (input: MetricAlertInput, id?: string) => Promise<void>;
  onEnd: (id: string) => Promise<void>;
  onFollow: (id: string, follow: boolean) => Promise<void>;
}

const DAYS: { value: AlertDay; label: string }[] = [
  { value: 'daily', label: 'Every day' },
  { value: 'mon', label: 'Mondays' },
  { value: 'tue', label: 'Tuesdays' },
  { value: 'wed', label: 'Wednesdays' },
  { value: 'thu', label: 'Thursdays' },
  { value: 'fri', label: 'Fridays' },
  { value: 'sat', label: 'Saturdays' },
  { value: 'sun', label: 'Sundays' },
];
const HOURS = Array.from({ length: 24 }, (_, h) => ({ value: String(h), label: `${String(h).padStart(2, '0')}:00` }));
const errorText = (e: unknown) => (e instanceof Error && e.message ? e.message : 'That did not work. Try again.');
const ruleWord = (r: Pick<MetricAlertRow, 'operator' | 'threshold' | 'onlyIfChanged'>, unit?: string) =>
  `${r.operator === 'above' ? 'Above' : 'Below'} ${r.threshold}${unit === 'percent' ? ' %' : ''}${r.onlyIfChanged ? ', only if it changed' : ''}`;

export function LiveMetricAlertsScreen({ live }: { live: LiveMetricAlerts }) {
  const { toast } = useToast();
  const [editing, setEditing] = useState<MetricAlertRow | 'new' | null>(null);
  const unitOf = (k: string) => live.metrics.find((m) => m.key === k)?.unit;
  const follow = async (r: MetricAlertRow) => {
    try {
      await live.onFollow(r.id, !r.subscribed);
      toast({ tone: 'success', title: r.subscribed ? `You no longer follow ${r.name}.` : `You follow ${r.name}.` });
    } catch (e) {
      toast({ tone: 'error', title: errorText(e) });
    }
  };
  const body =
    live.state === 'error' ? (
      <ErrorState title="We couldn't load the alerts." description="Try again in a moment." onRetry={live.onRetry} />
    ) : live.state === 'loading' ? (
      <Skeleton height={300} />
    ) : (
      <div className="yx-prc-stack">
        {!live.enabled && (
          <InlineAlert tone="info" title="Metric alerts are off">
            {live.canManage ? (
              <>
                Turn them on in <a href={live.settingsHref}>Settings › Transparency and analytics</a>; nothing is checked until then.
              </>
            ) : (
              'HR can turn them on in Settings. Nothing is checked until then.'
            )}
          </InlineAlert>
        )}
        <DataTable
          label="Metric alerts"
          rows={live.rules}
          getRowId={(r) => r.id}
          pageSize={live.rules.length > 6 ? 6 : undefined}
          columns={[
            { key: 'name', header: 'Alert', value: (r) => r.name, width: 200 },
            { key: 'metric', header: 'Metric', value: (r) => r.metricName, width: 180 },
            { key: 'rule', header: 'Alert when', value: (r) => ruleWord(r, unitOf(r.metric)), width: 200 },
            { key: 'when', header: 'Reads and checks', value: (r) => r.when, width: 240 },
            { key: 'state', header: 'State', type: 'status', value: (r) => (r.active ? 'On' : 'Paused'), statusTone: (v) => (v === 'On' ? 'success' : 'neutral'), width: 90 },
            { key: 'you', header: 'You', value: (r) => (r.subscribed ? (r.lastAlertedAt ? `Following · last alert ${formatDate(new Date(r.lastAlertedAt))}` : 'Following') : ''), width: 200 },
            ...(live.canManage ? [{ key: 'people', header: 'Followers', type: 'number' as const, value: (r: MetricAlertRow) => r.subscribers ?? 0, width: 100 }] : []),
          ]}
          rowButtons={(r) => (
            <>
              {live.enabled && (
                <Button size="sm" onClick={() => void follow(r)}>
                  {r.subscribed ? 'Stop following' : 'Follow'}
                </Button>
              )}
              {live.canManage && (
                <Button size="sm" onClick={() => setEditing(r)}>
                  Edit
                </Button>
              )}
              {live.canManage && (
                <ConfirmDialog
                  trigger={<Button size="sm">End</Button>}
                  title={`End the ${r.name} alert?`}
                  consequence="No one gets it any more, and its followers are removed."
                  confirmLabel="End alert"
                  onConfirm={async () => {
                    await live.onEnd(r.id);
                    toast({ tone: 'success', title: 'Alert ended.' });
                  }}
                />
              )}
            </>
          )}
          empty={<EmptyState compact title="No metric alerts yet" description={live.canManage ? 'Set a level on a metric, and the people who follow it hear when it is crossed.' : 'HR sets alerts on metrics; you can follow the ones you can see.'} />}
        />
        <p className="yx-prc-small">
          Each follower is checked with their own access. A figure they cannot see, or one covering fewer people than the company's minimum group, never sends an alert.
        </p>
      </div>
    );
  return (
    <AnlFrame page="Alerts">
      <FillPage>
        <PageHeader
          title="Metric alerts"
          description="Hear when a metric you can see crosses a level."
          actions={
            live.canManage && live.enabled && live.metrics.length > 0 ? (
              <Button variant="primary" icon={Plus} onClick={() => setEditing('new')}>
                New alert
              </Button>
            ) : undefined
          }
        />
        <FillBody label="Metric alerts">{body}</FillBody>
      </FillPage>
      {editing && <AlertDialog live={live} row={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </AnlFrame>
  );
}

function AlertDialog({ live, row, onClose }: { live: LiveMetricAlerts; row: MetricAlertRow | null; onClose: () => void }) {
  const { toast } = useToast();
  const [name, setName] = useState(row?.name ?? '');
  const [metric, setMetric] = useState<string | null>(row?.metric ?? null);
  const [operator, setOperator] = useState<'above' | 'below'>(row?.operator ?? 'above');
  const [level, setLevel] = useState(row ? String(row.threshold) : '');
  const [period, setPeriod] = useState<'last_1' | 'last_3'>(row?.period ?? 'last_1');
  const [day, setDay] = useState<AlertDay>(row?.checkDay ?? 'daily');
  const [hour, setHour] = useState(String(row?.checkHour ?? 8));
  const [changed, setChanged] = useState(row?.onlyIfChanged ?? false);
  const [active, setActive] = useState<'on' | 'paused'>(row && !row.active ? 'paused' : 'on');
  const [who, setWho] = useState<string[]>([]);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const n = Number(level);
  const levelOk = level.trim() !== '' && Number.isFinite(n);
  const save = async () => {
    setTried(true);
    if (!name.trim() || !metric || !levelOk) return;
    setBusy(true);
    setFailed(null);
    try {
      await live.onSave({ name: name.trim(), metric, operator, threshold: n, period, checkDay: day, checkHour: Number(hour), onlyIfChanged: changed, ...(row ? { active: active === 'on' } : { userIds: who }) }, row?.id);
      toast({ tone: 'success', title: row ? 'Alert saved.' : 'Alert set.' });
      onClose();
    } catch (e) {
      setFailed(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={row ? `Edit ${row.name}` : 'New metric alert'}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} onClick={() => void save()}>
            {row ? 'Save alert' : 'Set alert'}
          </Button>
        </>
      }
    >
      <div className="yx-prc-stack">
        {failed && <InlineAlert tone="danger" title="Not saved">{failed}</InlineAlert>}
        <FormField label="Name" required error={tried && !name.trim() ? 'Name the alert.' : null}>
          <TextField value={name} onChange={setName} maxLength={100} placeholder="For example: Attrition over 2 %" />
        </FormField>
        <FormField label="Metric" required error={tried && !metric ? 'Choose the metric.' : null}>
          <Select value={metric} onChange={setMetric} options={live.metrics.map((m) => ({ value: m.key, label: m.name }))} />
        </FormField>
        <div className="yx-prc-row">
          <FormField label="Alert when the figure is">
            <Segment label="Alert when the figure is" value={operator} onChange={(v) => setOperator(v)} options={[{ value: 'above', label: 'Above' }, { value: 'below', label: 'Below' }]} />
          </FormField>
          <FormField label="Level" required error={tried && !levelOk ? 'Enter a number.' : null}>
            <TextField value={level} onChange={setLevel} inputMode="decimal" />
          </FormField>
        </div>
        <FormField label="Reads">
          <Segment label="Reads" value={period} onChange={(v) => setPeriod(v)} options={[{ value: 'last_1', label: 'Last month' }, { value: 'last_3', label: 'Last 3 months' }]} />
        </FormField>
        <div className="yx-prc-row">
          <FormField label="Check on">
            <Select<AlertDay> value={day} onChange={(v) => v && setDay(v)} options={DAYS} />
          </FormField>
          <FormField label="At (India time)">
            <Select value={hour} onChange={(v) => v && setHour(v)} options={HOURS} />
          </FormField>
        </div>
        <Checkbox checked={changed} onChange={setChanged} label="Only alert if the figure changed since the last check" />
        {row ? (
          <FormField label="State">
            <Segment label="State" value={active} onChange={(v) => setActive(v)} options={[{ value: 'on', label: 'On' }, { value: 'paused', label: 'Paused' }]} />
          </FormField>
        ) : (
          <FormField label="Followers" helper="Only people who can see this metric; each can stop following. Others can follow it themselves.">
            <MultiSelect value={who} onChange={setWho} options={live.people.map((p) => ({ value: p.id, label: p.name }))} />
          </FormField>
        )}
      </div>
    </Dialog>
  );
}
