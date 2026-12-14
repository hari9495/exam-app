// Proctoring part 6 (PRC-14; answers 3231, 3232): the proctor planner, live. The company's own proctors on shift against
// its online slots for a week: each slot needs one proctor per `ratio` booked candidates. A slot at a centre has
// invigilators; an Open test is not watched. No YukthiX proctor pool and no request or buy buttons (3232: a paid service
// later). A missed start (nobody on shift opened the live console within 10 minutes) shows at the top.
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button, ButtonGroup } from '../../components/button';
import { EmptyState, ErrorState, InlineAlert, NoAccessState, Skeleton } from '../../components/feedback';
import { DescriptionList, FillBody, FillPage, PageHeader } from '../../components/shell';
import { Drawer } from '../../components/drawer';
import { FormField } from '../../components/field';
import { Select } from '../../components/select';
import { useRun } from '../org/org-kit';
import { useSay } from '../ops/ops-kit';
import { PrcFrame } from './proctoring-shared';
import { slotDay, slotTime } from './slots-live';

/** GET /asmt/proctor-planner?from= (one slot). */
export interface PlannerSlot {
  id: string;
  examId: string;
  test: string;
  startsAt: string;
  endsAt: string;
  seats: number;
  booked: number;
  /** The centre's name when the slot is at one. */
  centre: string | null;
  needsProctors: boolean;
  need: number;
  shifts: { id: string; userId: string; name: string }[];
  missedStart: boolean;
}

export interface LiveProctorPlanner {
  state: 'loading' | 'ready' | 'error' | 'no-access';
  onRetry: () => void;
  /** The Monday of the week, YYYY-MM-DD (India). */
  from: string;
  onWeek: (step: -1 | 1) => void;
  ratio: number;
  /** The company's people who may proctor. */
  proctors: { id: string; name: string }[];
  slots: PlannerSlot[];
  /** Absent: the person may look but not change. */
  onAddShift?: (slotId: string, userId: string) => Promise<void>;
  onRemoveShift?: (shiftId: string) => Promise<void>;
}

const addDays = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const dayLabel = (ymd: string) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${ymd}T00:00:00Z`));
const ended = (s: PlannerSlot) => new Date(s.endsAt).getTime() <= Date.now();

/** Proctors still needed on a slot (0 when covered or not watched online). */
export const shortBy = (s: Pick<PlannerSlot, 'needsProctors' | 'need' | 'shifts'>) => (s.needsProctors ? Math.max(0, s.need - s.shifts.length) : 0);

/** The grid: Mon to Fri always, Saturday and Sunday when they have slots; one row per start time, in time order. */
export function plannerGrid(from: string, slots: PlannerSlot[]) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i)).filter((d, i) => i < 5 || slots.some((s) => slotDay(s.startsAt) === d));
  const hm = (iso: string) => new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(11, 16); // India time of day
  const times = [...new Set([...slots].sort((a, b) => hm(a.startsAt).localeCompare(hm(b.startsAt))).map((s) => slotTime(s.startsAt)))];
  const cell = (day: string, time: string) => slots.filter((s) => slotDay(s.startsAt) === day && slotTime(s.startsAt) === time);
  return { days, times, cell };
}

export function LiveProctorPlannerScreen({ live }: { live: LiveProctorPlanner }) {
  const [open, setOpen] = useState<string | 'new' | null>(null);
  if (live.state === 'no-access')
    return (
      <PrcFrame page="Proctor planner">
        <NoAccessState grantedBy="your System Admin" what="the proctor planner" />
      </PrcFrame>
    );
  const g = plannerGrid(live.from, live.slots);
  const missed = live.slots.filter((s) => s.missedStart);
  const manyTests = new Set(live.slots.map((s) => s.examId)).size > 1;
  const atCentre = live.slots.some((s) => s.centre);
  return (
    <PrcFrame page="Proctor planner">
      <FillPage>
        <PageHeader
          title="Proctor planner"
          description={`Your proctors on shift against booked online slots · 1 proctor for ${live.ratio} candidates · week of ${dayLabel(live.from)}`}
          actions={
            <>
              <ButtonGroup aria-label="Week">
                <Button size="sm" onClick={() => live.onWeek(-1)}>
                  Previous week
                </Button>
                <Button size="sm" onClick={() => live.onWeek(1)}>
                  Next week
                </Button>
              </ButtonGroup>
              {live.onAddShift && (
                <Button variant="primary" icon={Plus} onClick={() => setOpen('new')}>
                  Add shift
                </Button>
              )}
            </>
          }
        />
        {missed.map((s) => (
          <InlineAlert key={s.id} tone="warning" title={`Missed start on ${dayLabel(slotDay(s.startsAt))}, ${slotTime(s.startsAt)}`}>
            {`No proctor on shift opened the live console within 10 minutes of the start of ${s.test}.`}
          </InlineAlert>
        ))}
        <FillBody label="Proctors needed and staffed">
          {live.state === 'loading' ? (
            <Skeleton />
          ) : live.state === 'error' ? (
            <ErrorState title="We couldn't load the planner." onRetry={live.onRetry} />
          ) : !live.slots.length ? (
            <EmptyState title="No slots this week." description="Add slots in the slot calendar, then put your proctors on shift here." />
          ) : (
            <>
              <div className="yx-prc-scroll">
                <table className="yx-prc-table" aria-label="Proctors needed and staffed">
                  <thead>
                    <tr>
                      <th scope="col">Slot</th>
                      {g.days.map((d) => (
                        <th key={d} scope="col">
                          {dayLabel(d)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {g.times.map((t) => (
                      <tr key={t}>
                        <th scope="row">{t}</th>
                        {g.days.map((d) => {
                          const here = g.cell(d, t);
                          if (!here.length)
                            return (
                              <td key={d} className="yx-prc-cell" data-state="none">
                                —
                              </td>
                            );
                          const short = here.some((s) => shortBy(s) > 0);
                          const watched = here.some((s) => s.needsProctors);
                          return (
                            <td key={d} className="yx-prc-cell" data-state={!watched ? 'none' : short ? 'short' : 'good'}>
                              <div className="yx-prc-stack" data-gap="sm">
                                {here.map((s) => (
                                  <div key={s.id} className="yx-prc-stack" data-gap="sm">
                                    {manyTests && <span className="yx-prc-small yx-prc-muted">{s.test}</span>}
                                    {s.centre ? (
                                      <span>{`At ${s.centre}: invigilators`}</span>
                                    ) : !s.needsProctors ? (
                                      <span>Open test: not watched</span>
                                    ) : (
                                      <>
                                        <strong>{`${s.booked} booked · need ${s.need}`}</strong>
                                        <span>{`Own staff ${s.shifts.length}`}</span>
                                        <span>{shortBy(s) > 0 ? `Short by ${shortBy(s)}` : 'Covered'}</span>
                                        <Button size="sm" onClick={() => setOpen(s.id)} aria-label={`Staff ${s.test} on ${dayLabel(d)} at ${t}`}>
                                          Staff
                                        </Button>
                                      </>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {atCentre && <p className="yx-prc-muted yx-prc-small">A slot at a test centre has invigilators, so it needs no online proctors.</p>}
            </>
          )}
        </FillBody>
      </FillPage>
      {open && <ShiftDrawer key={open} live={live} slotId={open === 'new' ? null : open} onClose={() => setOpen(null)} />}
    </PrcFrame>
  );
}

function ShiftDrawer({ live, slotId, onClose }: { live: LiveProctorPlanner; slotId: string | null; onClose: () => void }) {
  const choices = live.slots.filter((s) => s.needsProctors && !ended(s));
  const [picked, setPicked] = useState<string | null>(slotId);
  const [person, setPerson] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const { busy, run, error } = useRun();
  const { done } = useSay();
  const slot = live.slots.find((s) => s.id === picked) ?? null;
  const free = live.proctors.filter((p) => !slot?.shifts.some((x) => x.userId === p.id));
  const canAdd = Boolean(live.onAddShift && slot && !ended(slot));
  const add = async () => {
    setTried(true);
    if (!slot || !person) return;
    if (await run('add', () => live.onAddShift!(slot.id, person))) {
      done('Proctor added to the shift');
      setPerson(null);
      setTried(false);
    }
  };
  return (
    <Drawer
      open
      onOpenChange={(o) => !o && onClose()}
      title={slot ? `${slot.test} · ${dayLabel(slotDay(slot.startsAt))}, ${slotTime(slot.startsAt)}` : 'Add shift'}
      footer={
        <>
          <Button onClick={onClose}>Close</Button>
          {(canAdd || !slot) && live.onAddShift && (
            <Button variant="primary" loading={busy === 'add'} onClick={() => void add()}>
              Add to shift
            </Button>
          )}
        </>
      }
    >
      <div className="yx-prc-stack">
        {error && <InlineAlert tone="danger">{error}</InlineAlert>}
        {!slotId && (
          <FormField label="Slot" required error={tried && !slot ? 'Choose the slot.' : undefined}>
            <Select value={picked} onChange={(v) => setPicked(v)} options={choices.map((s) => ({ value: s.id, label: `${dayLabel(slotDay(s.startsAt))}, ${slotTime(s.startsAt)} · ${s.test}` }))} placeholder={choices.length ? 'Select' : 'No online slots ahead this week'} />
          </FormField>
        )}
        {slot && (
          <>
            <DescriptionList
              items={[
                { label: 'Booked', value: `${slot.booked} of ${slot.seats}` },
                { label: 'Needs', value: `${slot.need} ${slot.need === 1 ? 'proctor' : 'proctors'} (1 for ${live.ratio})` },
                { label: 'On shift', value: shortBy(slot) > 0 ? `${slot.shifts.length}, short by ${shortBy(slot)}` : `${slot.shifts.length}, covered` },
              ]}
            />
            {slot.shifts.length ? (
              <ul className="yx-prc-plain" aria-label="On shift">
                {slot.shifts.map((x) => (
                  <li key={x.id}>
                    <strong>{x.name}</strong>
                    {live.onRemoveShift && !ended(slot) && (
                      <Button size="sm" loading={busy === x.id} onClick={() => void run(x.id, () => live.onRemoveShift!(x.id)).then((ok) => ok && done('Shift removed'))}>
                        Remove
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="yx-prc-muted">Nobody on shift yet.</p>
            )}
            {ended(slot) && <p className="yx-prc-muted">This slot has ended, so its shifts cannot change.</p>}
          </>
        )}
        {(canAdd || !slot) && live.onAddShift && (
          <FormField label="Proctor" required error={tried && !person ? 'Choose a proctor.' : undefined} helper="People in your company who may proctor.">
            <Select value={person} onChange={(v) => setPerson(v)} options={free.map((p) => ({ value: p.id, label: p.name }))} placeholder={free.length ? 'Select' : 'Everyone is on this shift'} />
          </FormField>
        )}
      </div>
    </Drawer>
  );
}
