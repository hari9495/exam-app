// Proctoring part 4 (answer 3197; proctoring-design.md §3.6, PRC-08): the slot calendar, live. A week of a company's
// test slots, online or at a named place, with seats and how many are booked. Add a slot; change its seats (never below
// the booked count); move its bookings to another slot of the same test, or cancel it, each with a message the
// candidates get by email. Times are India time.
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Badge } from '../../components/display';
import { Button, ButtonGroup } from '../../components/button';
import { EmptyState, ErrorState, InlineAlert, Meter, NoAccessState, Skeleton } from '../../components/feedback';
import { DescriptionList, FillBody, FillPage, PageHeader } from '../../components/shell';
import { Drawer } from '../../components/drawer';
import { FormField } from '../../components/field';
import { NumberField, TextArea, TextField, TimeField } from '../../components/inputs';
import { DatePicker } from '../../components/date';
import { Select } from '../../components/select';
import { RadioGroup } from '../../components/choice';
import { ConfirmDialog, Dialog } from '../../components/overlay';
import { useRun } from '../org/org-kit';
import { useSay } from '../ops/ops-kit';
import { PrcFrame } from './proctoring-shared';
import { slotState } from './proctoring-logic';

/** One slot in the calendar (PRC-08): time, where, seats booked and how full. The designed calendar uses it too. */
export function SlotTile({ time, where, seats, booked, selected, onSelect, shortOfProctors, extra }: { time: string; where: string; seats: number; booked: number; selected: boolean; onSelect: () => void; shortOfProctors?: boolean; extra?: string }) {
  const st = slotState(seats, booked);
  return (
    <button type="button" className="yx-prc-slot" data-state={st} aria-pressed={selected} onClick={onSelect}>
      <strong>{time}</strong>
      <span title={where}>{where}</span>
      {extra && (
        <span className="yx-prc-muted" title={extra}>
          {extra}
        </span>
      )}
      <span className="yx-prc-mono">
        {booked} / {seats} booked
      </span>
      <Badge tone={st === 'full' ? 'neutral' : st === 'filling' ? 'warning' : 'success'}>{st === 'full' ? 'Full' : st === 'filling' ? 'Filling' : 'Open'}</Badge>
      {shortOfProctors && <Badge tone="danger">Short of proctors</Badge>}
    </button>
  );
}

/** GET /asmt/slots?from=. */
export interface LiveSlot {
  id: string;
  examId: string;
  test: string;
  /** Null: online. At a centre: the centre's name. */
  place: string | null;
  /** Proctoring part 5: the centre the slot is at. */
  centreId?: string | null;
  startsAt: string;
  endsAt: string;
  seats: number;
  booked: number;
  /** Proctoring part 6: an online, watched slot with fewer of the company's proctors on shift than it needs. */
  shortOfProctors?: boolean;
}

export interface NewSlotInput {
  examId: string;
  startsAt: string;
  endsAt: string;
  place: string | null;
  centreId?: string | null;
  seats: number;
}

export interface LiveSlotCalendar {
  state: 'loading' | 'ready' | 'error' | 'no-access';
  onRetry: () => void;
  /** The week's Monday (YYYY-MM-DD). */
  from: string;
  tests: { id: string; title: string }[];
  /** Proctoring part 5: the company's centres; a slot can be at one (never more seats than it has). */
  centres?: { id: string; name: string; seats: number }[];
  slots: LiveSlot[];
  onWeek: (step: -1 | 1) => void;
  /** Absent: the person may look but not change (acting for someone else). */
  onAdd?: (slot: NewSlotInput) => Promise<void>;
  onSeats?: (id: string, seats: number) => Promise<void>;
  onMove?: (id: string, toSlotId: string, message: string) => Promise<void>;
  onCancel?: (id: string, message: string) => Promise<void>;
}

const IST = 'Asia/Kolkata';
const part = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', { timeZone: IST, ...o }).format(new Date(iso));
/** "9:30 am" in India time. */
export const slotTime = (iso: string) => part(iso, { hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase().replace(/\u202f/g, ' ');
/** The India date of a moment, YYYY-MM-DD. */
export const slotDay = (iso: string) => part(iso, { year: 'numeric', month: '2-digit', day: '2-digit' }).split('/').reverse().join('-');
const addDays = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** "Mon 7 Dec". */
const dayLabel = (ymd: string) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${ymd}T00:00:00Z`));
const where = (s: LiveSlot) => s.place ?? 'Online';
const MIN_MESSAGE = 10;
const ymdOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Mon to Fri always; Saturday and Sunday when they have slots. */
export function weekDays(from: string, slots: LiveSlot[]): string[] {
  const all = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  return all.filter((d, i) => i < 5 || slots.some((s) => slotDay(s.startsAt) === d));
}

/** Why a new slot cannot be saved yet, or null. */
export function newSlotProblem(f: { examId: string | null; date: Date | null; start: string | null; end: string | null; online: boolean; place: string; seats: number | null; atCentre?: boolean; centre?: { seats: number } | null }): string | null {
  if (!f.examId) return 'Choose the test.';
  if (!f.date || !f.start || !f.end) return 'Give the date, start and end.';
  if (f.end <= f.start) return 'The slot ends after it starts.';
  if (f.atCentre && !f.centre) return 'Choose the centre.';
  if (!f.online && !f.atCentre && !f.place.trim()) return 'Name the place, or choose Online.';
  if (!f.seats || f.seats < 1) return 'Give the number of seats.';
  if (f.atCentre && f.centre && f.seats > f.centre.seats) return `This centre has ${f.centre.seats} seats, so a slot there has at most ${f.centre.seats}.`;
  return null;
}

export function LiveSlotCalendarScreen({ live }: { live: LiveSlotCalendar }) {
  const [sel, setSel] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [dialog, setDialog] = useState<'seats' | 'move' | 'cancel' | null>(null);
  const [seats, setSeats] = useState<number | null>(null);
  const [seatsError, setSeatsError] = useState<string | null>(null);
  // Set on a confirm click: the fields then say what is missing (house rule: confirm buttons stay enabled).
  const [tried, setTried] = useState(false);
  const [message, setMessage] = useState('');
  const [toSlot, setToSlot] = useState<string | null>(null);
  const { busy, run, error, clearError } = useRun();
  const { done } = useSay();
  if (live.state === 'no-access')
    return (
      <PrcFrame page="Slot calendar">
        <NoAccessState grantedBy="your System Admin" what="the slot calendar" />
      </PrcFrame>
    );
  const slot = live.slots.find((s) => s.id === sel) ?? null;
  const days = weekDays(live.from, live.slots);
  const canChange = Boolean(live.onAdd);
  // The test line only when the week mixes tests: the seat count keeps a full line in the narrow day columns.
  const manyTests = new Set(live.slots.map((x) => x.examId)).size > 1;
  const open = (d: 'seats' | 'move' | 'cancel') => {
    clearError();
    setMessage('');
    setToSlot(null);
    setSeats(slot?.seats ?? null);
    setSeatsError(null);
    setTried(false);
    setDialog(d);
  };
  const close = () => setDialog(null);
  const targets = slot ? live.slots.filter((s) => s.id !== slot.id && s.examId === slot.examId && s.seats - s.booked >= slot.booked) : [];
  const shortMessage = message.trim().length < MIN_MESSAGE;
  const act = async (key: string, fn: () => Promise<void>, toast: string) => {
    if (await run(key, fn)) {
      done(toast);
      close();
    }
  };
  return (
    <PrcFrame page="Slot calendar">
      {/* Fits 1278 x 635: a busy week scrolls inside, the header stays (walk-through, part 5). */}
      <FillPage>
      <PageHeader
        title="Slot calendar"
        description={`Week of ${dayLabel(live.from)} · each slot has the seats you set, online or at a place. Times are India time.`}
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
            {canChange && (
              <Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>
                Add slot
              </Button>
            )}
          </>
        }
      />
      <FillBody label="Slots">
      {live.state === 'loading' ? (
        <Skeleton />
      ) : live.state === 'error' ? (
        <ErrorState title="We couldn't load slots." onRetry={live.onRetry} />
      ) : !live.slots.length ? (
        <EmptyState title="No slots this week." description="Tests in slot mode need slots before candidates can book." action={canChange ? <Button onClick={() => setAdding(true)}>Add slot</Button> : undefined} />
      ) : (
        <div className="yx-prc-split">
          <div className="yx-prc-slots" role="group" aria-label="Slots by day">
            {days.map((day) => (
              <div key={day} className="yx-prc-slots__day">
                <h3>{dayLabel(day)}</h3>
                {live.slots
                  .filter((s) => slotDay(s.startsAt) === day)
                  .map((s) => (
                    <SlotTile key={s.id} time={slotTime(s.startsAt)} where={where(s)} extra={manyTests ? s.test : undefined} seats={s.seats} booked={s.booked} shortOfProctors={s.shortOfProctors} selected={sel === s.id} onSelect={() => setSel(s.id)} />
                  ))}
              </div>
            ))}
          </div>
          {slot && (
            <section className="yx-prc-box" aria-label="Slot details">
              <h2 className="yx-prc-h">
                {dayLabel(slotDay(slot.startsAt))}, {slotTime(slot.startsAt)}
              </h2>
              <Meter value={slot.booked} max={slot.seats} label="Booked" valueText={`${slot.booked} of ${slot.seats}`} />
              <DescriptionList
                items={[
                  { label: 'Where', value: where(slot) },
                  { label: 'Test', value: slot.test },
                  { label: 'Time', value: `${slotTime(slot.startsAt)} to ${slotTime(slot.endsAt)}` },
                ]}
              />
              {slot.shortOfProctors && <InlineAlert tone="danger">{`Not enough proctors for ${slot.booked} candidates. Add a proctor shift in the proctor planner.`}</InlineAlert>}
              {canChange && new Date(slot.endsAt).getTime() <= Date.now() && <p className="yx-prc-muted">This slot has ended, so it cannot change.</p>}
              {canChange && new Date(slot.endsAt).getTime() > Date.now() && (
                <div className="yx-prc-row">
                  <Button size="sm" onClick={() => open('seats')}>
                    Change capacity
                  </Button>
                  <Button size="sm" disabled={!slot.booked} onClick={() => open('move')}>
                    Move bookings
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => open('cancel')}>
                    Cancel slot
                  </Button>
                </div>
              )}
            </section>
          )}
        </div>
      )}
      </FillBody>
      </FillPage>
      {slot && (
        <>
          <Dialog
            open={dialog === 'seats'}
            onOpenChange={(o) => !o && close()}
            title="Change capacity"
            footer={
              <>
                <Button onClick={close}>Cancel</Button>
                <Button
                  variant="primary"
                  loading={busy === 'seats'}
                  onClick={() => {
                    // House rule: the button stays enabled; a click with too few seats says why on the field.
                    if (!seats) return setSeatsError('Give the number of seats.');
                    if (seats < slot.booked) return setSeatsError(`${slot.booked} seats are already booked, so the slot needs at least ${slot.booked}.`);
                    void act('seats', () => live.onSeats!(slot.id, seats), 'Capacity changed');
                  }}
                >
                  Save
                </Button>
              </>
            }
          >
            <div className="yx-prc-stack">
              {error && <InlineAlert tone="danger">{error}</InlineAlert>}
              <FormField label="Seats" required helper={seatsError ? undefined : `${slot.booked} are booked, so not fewer than that.`} error={seatsError ?? undefined}>
                <NumberField
                  value={seats}
                  onChange={(v) => {
                    setSeats(v);
                    setSeatsError(null);
                  }}
                  min={1}
                  max={5000}
                />
              </FormField>
            </div>
          </Dialog>
          <Dialog
            open={dialog === 'move'}
            onOpenChange={(o) => !o && close()}
            title="Move bookings"
            description={`All ${slot.booked} bookings move to another slot of ${slot.test}, and the candidates get your message by email.`}
            footer={
              <>
                <Button onClick={close}>Cancel</Button>
                <Button
                  variant="primary"
                  loading={busy === 'move'}
                  onClick={() => {
                    setTried(true);
                    if (toSlot && !shortMessage) void act('move', () => live.onMove!(slot.id, toSlot, message.trim()), 'Bookings moved');
                  }}
                >
                  Move bookings
                </Button>
              </>
            }
          >
            <div className="yx-prc-stack">
              {error && <InlineAlert tone="danger">{error}</InlineAlert>}
              {targets.length ? (
                <FormField label="Move to" required error={tried && !toSlot ? 'Choose the slot to move to.' : undefined}>
                  <Select value={toSlot} onChange={setToSlot} options={targets.map((s) => ({ value: s.id, label: `${dayLabel(slotDay(s.startsAt))}, ${slotTime(s.startsAt)} · ${where(s)} · ${s.seats - s.booked} free` }))} />
                </FormField>
              ) : (
                <InlineAlert tone="info">No slot of this test this week has {slot.booked} free seats. Add a slot or change a slot&apos;s capacity first.</InlineAlert>
              )}
              <FormField label="Message to the candidates" required rule={`At least ${MIN_MESSAGE} characters.`} error={tried && shortMessage ? `Write at least ${MIN_MESSAGE} characters.` : undefined}>
                <TextArea value={message} onChange={setMessage} maxLength={1000} placeholder="Why the slot changed" />
              </FormField>
            </div>
          </Dialog>
          <ConfirmDialog
            open={dialog === 'cancel'}
            onOpenChange={(o) => !o && close()}
            title="Cancel this slot?"
            consequence={slot.booked ? `${slot.booked} booked candidates lose this slot and get your message by email, asking them to book another.` : 'Nobody has booked it yet.'}
            confirmLabel="Cancel slot"
            cancelLabel="Keep the slot"
            destructive
            onConfirm={async () => {
              setTried(true);
              if (shortMessage) return false;
              await live.onCancel!(slot.id, message.trim());
              done('Slot cancelled');
            }}
          >
            <div className="yx-prc-stack">
              <FormField label="Message to the candidates" required rule={`At least ${MIN_MESSAGE} characters.`} error={tried && shortMessage ? `Write at least ${MIN_MESSAGE} characters.` : undefined}>
                <TextArea value={message} onChange={setMessage} maxLength={1000} placeholder="Why the slot is cancelled" />
              </FormField>
            </div>
          </ConfirmDialog>
        </>
      )}
      {live.onAdd && <AddSlotDrawer open={adding} onOpenChange={setAdding} tests={live.tests} centres={live.centres ?? []} onAdd={live.onAdd} />}
    </PrcFrame>
  );
}

function AddSlotDrawer({ open, onOpenChange, tests, centres, onAdd }: { open: boolean; onOpenChange: (o: boolean) => void; tests: LiveSlotCalendar['tests']; centres: NonNullable<LiveSlotCalendar['centres']>; onAdd: NonNullable<LiveSlotCalendar['onAdd']> }) {
  const [examId, setExamId] = useState<string | null>(null);
  const [date, setDate] = useState<Date | null>(null);
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  const [online, setOnline] = useState('online');
  const [place, setPlace] = useState('');
  const [centreId, setCentreId] = useState<string | null>(null);
  const [seats, setSeats] = useState<number | null>(30);
  const [tried, setTried] = useState(false);
  const { busy, run, error } = useRun();
  const { done } = useSay();
  const centre = centres.find((c) => c.id === centreId) ?? null;
  const problem = newSlotProblem({ examId, date, start, end, online: online === 'online', place, seats, atCentre: online === 'centre', centre });
  const save = async () => {
    setTried(true);
    if (problem || !date || !start || !end || !examId || !seats) return;
    const day = ymdOf(date);
    const ok = await run('add', () => onAdd({ examId, startsAt: `${day}T${start}:00+05:30`, endsAt: `${day}T${end}:00+05:30`, place: online === 'place' ? place.trim() : null, centreId: online === 'centre' ? centreId : null, seats }));
    if (ok) {
      done('Slot added');
      onOpenChange(false);
    }
  };
  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title="Add slot"
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" loading={busy === 'add'} onClick={() => void save()}>
            Add slot
          </Button>
        </>
      }
    >
      <div className="yx-prc-stack">
        {(error || (tried && problem)) && <InlineAlert tone="danger">{error ?? problem}</InlineAlert>}
        <FormField label="Test" required>
          <Select value={examId} onChange={setExamId} options={tests.map((t) => ({ value: t.id, label: t.title }))} searchable={tests.length > 12} />
        </FormField>
        <FormField label="Date" required>
          <DatePicker value={date} onChange={setDate} min={new Date()} />
        </FormField>
        <div className="yx-prc-grid2">
          <FormField label="Starts" required helper="India time">
            <TimeField value={start} onChange={setStart} />
          </FormField>
          <FormField label="Ends" required>
            <TimeField value={end} onChange={setEnd} />
          </FormField>
        </div>
        <FormField label="Where" required>
          <RadioGroup aria-label="Where" value={online} onChange={setOnline} orientation="horizontal" options={[{ value: 'online', label: 'Online' }, ...(centres.length ? [{ value: 'centre', label: 'At a centre' }] : []), { value: 'place', label: 'At a place' }]} />
        </FormField>
        {online === 'centre' && (
          <FormField label="Centre" required helper={centre ? `${centre.seats} seats` : undefined}>
            <Select value={centreId} onChange={setCentreId} options={centres.map((c) => ({ value: c.id, label: c.name }))} searchable={centres.length > 12} />
          </FormField>
        )}
        {online === 'place' && (
          <FormField label="Place" required>
            <TextField value={place} onChange={setPlace} maxLength={120} placeholder="e.g. Chennai college hall" />
          </FormField>
        )}
        <FormField label="Seats" required>
          <NumberField value={seats} onChange={setSeats} min={1} max={5000} />
        </FormField>
      </div>
    </Drawer>
  );
}
