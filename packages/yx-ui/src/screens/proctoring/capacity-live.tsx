// Proctoring part 6 (PRC-09; answer 3231): a drive's capacity plan, live. The company sets the expected candidates, the
// wave size, the gap and when the first wave starts; the waves are worked out as it types. Nothing is approved or
// blocked: a wave above the capacity YukthiX reserves shows here, and a plan above the platform threshold alerts YukthiX
// support when it is saved. "Create sessions from waves" makes the drive's sessions, one per wave.
import { useState } from 'react';
import { Button } from '../../components/button';
import { Badge } from '../../components/display';
import { EmptyState, ErrorState, InlineAlert, NoAccessState, Skeleton } from '../../components/feedback';
import { Card, DescriptionList, FillBody, FillPage, PageHeader } from '../../components/shell';
import { FormField } from '../../components/field';
import { NumberField, TimeField } from '../../components/inputs';
import { DatePicker } from '../../components/date';
import { Select } from '../../components/select';
import { BarChart } from '../../components/charts';
import { useRun } from '../org/org-kit';
import { useSay } from '../ops/ops-kit';
import { PrcFrame } from './proctoring-shared';
import { planWaves } from './proctoring-logic';
import { slotTime } from './slots-live';

export interface CapacityPlanInput {
  expected: number;
  perWave: number;
  gapMinutes: number;
  /** ISO with the India offset. */
  firstWaveAt: string;
}

/** GET /asmt/drives/:id/capacity. */
export interface CapacityPlanView {
  drive: { id: string; name: string };
  plan: CapacityPlanInput | null;
  limits: { threshold: number; waveCapacity: number };
  sessions: number;
  staffing: { slots: number; short: number };
}

export interface LiveCapacityPlan extends CapacityPlanView {
  state: 'loading' | 'ready' | 'error' | 'no-access' | 'not-found';
  onRetry: () => void;
  /** Absent: the person may look but not change. */
  onSave?: (p: CapacityPlanInput) => Promise<void>;
  onCreateSessions?: () => Promise<number>;
}

export const GAP_OPTIONS = [60, 90, 120] as const;
const n = (v: number) => v.toLocaleString('en-IN');
const istYmd = (iso: string) => new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(0, 10);
const istHm = (iso: string) => new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(11, 16);
const ymdOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dateLabel = (iso: string) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));

/** Field messages for the plan (the API checks the same). */
export function capacityProblems(f: { expected: number | null; perWave: number | null; date: Date | null; time: string | null }): Record<string, string> {
  const e: Record<string, string> = {};
  if (!f.expected || f.expected < 1 || f.expected > 100000) e.expected = 'Give a whole number from 1 to 1,00,000.';
  if (!f.perWave || f.perWave < 1) e.perWave = 'Give the candidates per wave.';
  else if (f.expected && f.perWave > f.expected) e.perWave = 'A wave cannot be bigger than the expected candidates.';
  if (!f.date || !f.time) e.first = 'Give the date and time the first wave starts.';
  return e;
}

export function LiveCapacityPlanScreen({ live }: { live: LiveCapacityPlan }) {
  if (live.state === 'no-access')
    return (
      <PrcFrame page="Capacity planner">
        <NoAccessState grantedBy="your System Admin" what="drive capacity plans" />
      </PrcFrame>
    );
  return (
    <PrcFrame page="Capacity planner">
      {live.state === 'loading' ? (
        <Skeleton />
      ) : live.state === 'error' ? (
        <ErrorState title="We couldn't load the plan." onRetry={live.onRetry} />
      ) : live.state === 'not-found' ? (
        <EmptyState title="This drive is not here." description="It may have been deleted, or it belongs to another company." />
      ) : (
        <PlanForm key={live.plan ? `${live.plan.expected}-${live.plan.perWave}-${live.plan.gapMinutes}-${live.plan.firstWaveAt}` : 'new'} live={live} />
      )}
    </PrcFrame>
  );
}

function PlanForm({ live }: { live: LiveCapacityPlan }) {
  const p = live.plan;
  const [expected, setExpected] = useState<number | null>(p?.expected ?? null);
  const [perWave, setPerWave] = useState<number | null>(p?.perWave ?? null);
  const [gap, setGap] = useState<string>(String(p?.gapMinutes ?? 90));
  const [date, setDate] = useState<Date | null>(p ? new Date(`${istYmd(p.firstWaveAt)}T00:00:00`) : null);
  const [time, setTime] = useState<string | null>(p ? istHm(p.firstWaveAt) : '09:00');
  const [tried, setTried] = useState(false);
  const [needPlan, setNeedPlan] = useState(false);
  const { busy, run, error } = useRun();
  const { done } = useSay();
  const cap = live.limits.waveCapacity;
  const errors = capacityProblems({ expected, perWave, date, time });
  const waves = expected && perWave && !errors.perWave && !errors.expected ? planWaves(expected, perWave) : [];
  const first = date && time ? `${ymdOf(date)}T${time}:00+05:30` : null;
  const startOf = (i: number) => (first ? slotTime(new Date(Date.parse(first) + i * Number(gap) * 60_000).toISOString()) : `Wave ${i + 1}`);
  const over = waves.filter((w) => w > cap).length;
  const big = Boolean(expected && expected > live.limits.threshold);
  const save = async () => {
    setTried(true);
    if (Object.keys(errors).length || !expected || !perWave || !first) return;
    if (await run('save', () => live.onSave!({ expected, perWave, gapMinutes: Number(gap), firstWaveAt: first }))) done(big ? 'Plan saved. YukthiX support has the waves.' : 'Plan saved');
  };
  const sessions = async () => {
    // House rule: never a disabled button; without a saved plan it says why.
    if (!p) return setNeedPlan(true);
    setNeedPlan(false);
    let made = 0;
    if (await run('sessions', async () => void (made = await live.onCreateSessions!()))) done(`${made} ${made === 1 ? 'session' : 'sessions'} created`);
  };
  const checks = [
    { label: `Every wave within the ${n(cap)} YukthiX reserves at once`, ok: waves.length > 0 && !over },
    { label: live.staffing.slots ? `Proctor staffing: ${live.staffing.slots} online ${live.staffing.slots === 1 ? 'slot' : 'slots'} of this drive's tests, ${live.staffing.short} short` : "Proctor staffing: no watched online slots for this drive's tests", ok: live.staffing.short === 0 },
  ];
  return (
    <FillPage>
      <PageHeader
        title="Drive capacity plan"
        description={`${live.drive.name}${first ? ` · first wave ${dateLabel(first)}` : ''}. YukthiX support is told about drives of more than ${n(live.limits.threshold)} candidates.`}
        status={live.sessions ? <Badge tone="success">{`${live.sessions} ${live.sessions === 1 ? 'session' : 'sessions'}`}</Badge> : undefined}
        actions={
          live.onSave && (
            <>
              <Button loading={busy === 'sessions'} onClick={() => void sessions()}>
                Create sessions from waves
              </Button>
              <Button variant="primary" loading={busy === 'save'} onClick={() => void save()}>
                Save plan
              </Button>
            </>
          )
        }
      />
      {error && <InlineAlert tone="danger">{error}</InlineAlert>}
      {needPlan && <InlineAlert tone="danger">Save the plan first.</InlineAlert>}
      {over > 0 && (
        <InlineAlert tone="danger" title="A wave is over capacity">
          {`Wave size ${n(perWave ?? 0)} is above the ${n(cap)} YukthiX reserves at once. Use smaller waves; support can tell you if more is possible.`}
        </InlineAlert>
      )}
      <FillBody label="Plan">
        <div className="yx-prc-split">
          <div className="yx-prc-stack">
            {waves.length ? (
              <BarChart
                title="Expected load vs capacity per wave"
                description={`${n(expected ?? 0)} expected candidates in ${waves.length} ${waves.length === 1 ? 'wave' : 'staggered waves'}, ${gap} minutes apart`}
                categories={waves.map((_, i) => `Wave ${i + 1} · ${startOf(i)}`)}
                series={[
                  { name: 'Candidates', values: waves },
                  { name: 'Reserved capacity', values: waves.map(() => cap) },
                ]}
                valueLabels
              />
            ) : (
              <EmptyState compact title="No waves yet." description="Give the expected candidates and the wave size." />
            )}
            <Card title="Go-live checklist">
              <ul className="yx-prc-plain">
                {checks.map((c) => (
                  <li key={c.label}>
                    <span>{c.label}</span>
                    <Badge tone={c.ok ? 'success' : 'warning'}>{c.ok ? 'Done' : 'Pending'}</Badge>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
          <section className="yx-prc-box" aria-label="Plan settings">
            <FormField label="Expected candidates" required error={tried ? errors.expected : undefined}>
              <NumberField value={expected} onChange={setExpected} min={1} max={100000} readOnly={!live.onSave} />
            </FormField>
            <FormField label="Candidates per wave" required error={tried ? errors.perWave : undefined} helper={`YukthiX reserves ${n(cap)} at once per wave`}>
              <NumberField value={perWave} onChange={setPerWave} min={1} readOnly={!live.onSave} />
            </FormField>
            <FormField label="Gap between waves">
              <Select value={gap} onChange={(v) => v && setGap(v)} options={GAP_OPTIONS.map((g) => ({ value: String(g), label: `${g} minutes` }))} disabled={!live.onSave} />
            </FormField>
            <div className="yx-prc-grid2">
              <FormField label="First wave" required error={tried ? errors.first : undefined}>
                <DatePicker value={date} onChange={setDate} min={new Date()} />
              </FormField>
              <FormField label="Starts" helper="India time">
                <TimeField value={time} onChange={setTime} />
              </FormField>
            </div>
            <DescriptionList
              items={[
                { label: 'Waves', value: waves.length || '—' },
                { label: 'Largest wave', value: waves.length ? n(Math.max(...waves)) : '—' },
                { label: 'Reserved per wave', value: `${n(cap)} at once` },
              ]}
            />
          </section>
        </div>
      </FillBody>
    </FillPage>
  );
}
