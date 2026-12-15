// Proctoring part 5 (answers 3192, 3198, 3201; proctoring-design.md §2.2 C5): the test centres, live. A centre is a
// room with internet (no centre server, sync or clock tiles: 3198). The board shows one centre's day: each slot's
// candidates by seat with their desk check-in, "Checked in N of M", and the seat plan as CSV. The Centres tab lists the
// company's centres; a centre's drawer edits it and manages its invigilator list by email (they sign in to the
// invigilator portal with a code; never made staff: 3192).
import { useState } from 'react';
import { Download, Plus } from 'lucide-react';
import { Badge } from '../../components/display';
import { Button, ButtonGroup } from '../../components/button';
import { EmptyState, ErrorState, InlineAlert, NoAccessState, Skeleton } from '../../components/feedback';
import { Card, FillBody, FillPage, PageHeader, Tabs, TabsList, TabsTrigger } from '../../components/shell';
import { DataTable, type TableColumn } from '../../components/table';
import { Drawer } from '../../components/drawer';
import { FormField } from '../../components/field';
import { NumberField, TextArea, TextField } from '../../components/inputs';
import { Select } from '../../components/select';
import { ConfirmDialog } from '../../components/overlay';
import { useRun } from '../org/org-kit';
import { useSay } from '../ops/ops-kit';
import { PrcFrame } from './proctoring-shared';
import { slotTime } from './slots-live';

export interface LiveCentre {
  id: string;
  name: string;
  address: string;
  rooms: number;
  seats: number;
  networkNotes: string | null;
  invigilators: { id: string; name: string; email: string }[];
  /** Slots at the centre today (the board opens on one that runs today). */
  slotsToday?: number;
}

export interface CentreInput {
  name: string;
  address: string;
  rooms: number;
  seats: number;
  networkNotes: string | null;
}

/** One booked candidate at the desk: name, booking reference and seat only (no photo, no email: 3192). */
export interface BoardCandidate {
  bookingId: string;
  name: string;
  ref: string;
  seat: string | null;
  status: 'present' | 'late' | 'absent' | null;
  idCheck: 'seen' | 'admitted' | 'refused' | null;
  started: boolean;
}

/** GET /asmt/centres/:id/board?day= (and the invigilator portal's slots). */
export interface BoardSlot {
  id: string;
  test: string;
  startsAt: string;
  endsAt: string;
  seats: number;
  booked: number;
  candidates: BoardCandidate[];
}

export interface LiveTestCentres {
  state: 'loading' | 'ready' | 'error' | 'no-access';
  onRetry: () => void;
  centres: LiveCentre[];
  centreId: string | null;
  onCentre: (id: string) => void;
  /** The board's day, YYYY-MM-DD (India). */
  day: string;
  onDay: (step: -1 | 1) => void;
  board: { state: 'loading' | 'ready' | 'error'; slots: BoardSlot[] };
  onDownload: () => Promise<void>;
  /** Absent: the person may look but not change (acting for someone else). */
  onAdd?: (c: CentreInput) => Promise<void>;
  onEdit?: (id: string, c: CentreInput) => Promise<void>;
  onArchive?: (id: string) => Promise<void>;
  onAddInvigilator?: (centreId: string, p: { name: string; email: string }) => Promise<void>;
  onRemoveInvigilator?: (centreId: string, id: string) => Promise<void>;
}

const dayLabel = (ymd: string) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${ymd}T00:00:00Z`));
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The desk badge of a candidate. */
export function deskBadge(c: Pick<BoardCandidate, 'status' | 'idCheck'>): { tone: 'success' | 'warning' | 'danger' | 'neutral'; label: string } {
  if (c.idCheck === 'refused') return { tone: 'danger', label: 'Not admitted' };
  if (c.status === 'present') return { tone: 'success', label: 'Checked in' };
  if (c.status === 'late') return { tone: 'warning', label: 'Late' };
  if (c.status === 'absent') return { tone: 'neutral', label: 'Absent' };
  return { tone: 'warning', label: 'Not here yet' };
}

/** Checked in (present or late, and not refused) of booked, over the day's slots. */
export function checkedIn(slots: BoardSlot[]) {
  const all = slots.flatMap((s) => s.candidates);
  return { inRoom: all.filter((c) => (c.status === 'present' || c.status === 'late') && c.idCheck !== 'refused').length, booked: all.length };
}

/** Why a centre cannot be saved yet, or null. */
export function centreProblem(f: { name: string; address: string; rooms: number | null; seats: number | null }): string | null {
  if (!f.name.trim()) return 'Give the centre a name.';
  if (!f.address.trim()) return 'Give the address.';
  if (!f.rooms || f.rooms < 1 || f.rooms > 200) return 'Rooms are a whole number from 1 to 200.';
  if (!f.seats || f.seats < 1 || f.seats > 5000) return 'Seats are a whole number from 1 to 5,000.';
  return null;
}

export function LiveTestCentresScreen({ live }: { live: LiveTestCentres }) {
  const [tab, setTab] = useState('board');
  const [editing, setEditing] = useState<LiveCentre | 'new' | null>(null);
  const { busy, run, error } = useRun();
  if (live.state === 'no-access')
    return (
      <PrcFrame page="Test centres">
        <NoAccessState grantedBy="your System Admin" what="test centres" />
      </PrcFrame>
    );
  const centre = live.centres.find((c) => c.id === live.centreId) ?? null;
  const count = checkedIn(live.board.slots);
  const cols: TableColumn<LiveCentre>[] = [
    { key: 'name', header: 'Centre', value: (c) => c.name, width: 200 },
    { key: 'address', header: 'Address', value: (c) => c.address, width: 280 },
    { key: 'rooms', header: 'Rooms', type: 'number', value: (c) => c.rooms, width: 90 },
    { key: 'seats', header: 'Seats', type: 'number', value: (c) => c.seats, width: 90 },
    { key: 'invigilators', header: 'Invigilators', type: 'number', value: (c) => c.invigilators.length, width: 120 },
  ];
  return (
    <PrcFrame page="Test centres">
      <FillPage>
        <PageHeader
          title="Test centres"
          description={centre ? `${centre.name} · ${dayLabel(live.day)} · ${centre.address}` : live.state === 'loading' ? 'Loading…' : 'Rooms with internet where candidates take a slot in person.'}
          actions={
            <>
              {live.centres.length > 1 && (
                <div className="yx-prc-pick">
                  <Select aria-label="Centre" size="sm" value={live.centreId} onChange={(v) => v && live.onCentre(v)} options={live.centres.map((c) => ({ value: c.id, label: c.name }))} />
                </div>
              )}
              {centre && (
                <>
                  <ButtonGroup aria-label="Day">
                    <Button size="sm" onClick={() => live.onDay(-1)}>
                      Previous day
                    </Button>
                    <Button size="sm" onClick={() => live.onDay(1)}>
                      Next day
                    </Button>
                  </ButtonGroup>
                  <Button size="sm" icon={Download} loading={busy === 'csv'} onClick={() => void run('csv', live.onDownload)}>
                    Download seat plan
                  </Button>
                </>
              )}
              {live.onAdd && (
                <Button variant="primary" icon={Plus} onClick={() => setEditing('new')}>
                  Add centre
                </Button>
              )}
            </>
          }
        />
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList aria-label="Test centres">
            <TabsTrigger value="board" aria-controls="yx-centres-body">Check-in board</TabsTrigger>
            <TabsTrigger value="centres" aria-controls="yx-centres-body">{`Centres (${live.centres.length})`}</TabsTrigger>
          </TabsList>
        </Tabs>
        <FillBody id="yx-centres-body" label={tab === 'board' ? 'Check-in board' : 'Centres'}>
          {error && <InlineAlert tone="danger">{error}</InlineAlert>}
          {live.state === 'loading' ? (
            <Skeleton />
          ) : live.state === 'error' ? (
            <ErrorState title="We couldn't load the centres." onRetry={live.onRetry} />
          ) : tab === 'centres' ? (
            <DataTable label="Centres" columns={cols} rows={live.centres} getRowId={(c) => c.id} onRowClick={(c) => setEditing(c)} empty={<EmptyState title="No centres yet." description="Add a centre to run slots in person." />} />
          ) : !centre ? (
            <EmptyState title="No centres yet." description="Add a centre, then add slots at it in the slot calendar." action={live.onAdd ? <Button onClick={() => setEditing('new')}>Add centre</Button> : undefined} />
          ) : live.board.state === 'error' ? (
            <ErrorState title="We couldn't load the board." onRetry={live.onRetry} />
          ) : live.board.state === 'loading' ? (
            <Skeleton />
          ) : (
            <>
              <div className="yx-prc-grid4">
                <div className="yx-prc-box">
                  <span className="yx-prc-muted yx-prc-small">Seats</span>
                  <strong>{`${centre.seats} in ${centre.rooms} ${centre.rooms === 1 ? 'room' : 'rooms'}`}</strong>
                </div>
                <div className="yx-prc-box">
                  <span className="yx-prc-muted yx-prc-small">Slots</span>
                  <strong>{live.board.slots.length}</strong>
                </div>
                <div className="yx-prc-box">
                  <span className="yx-prc-muted yx-prc-small">Invigilators</span>
                  <strong>{centre.invigilators.length}</strong>
                </div>
                <div className="yx-prc-box">
                  <span className="yx-prc-muted yx-prc-small">Checked in</span>
                  <strong>{`${count.inRoom} of ${count.booked}`}</strong>
                </div>
              </div>
              {!live.board.slots.length ? (
                <EmptyState compact title="No slots at this centre on this day." description="Add a slot at this centre in the slot calendar." />
              ) : (
                live.board.slots.map((s) => (
                  <Card key={s.id} title={`${slotTime(s.startsAt)} to ${slotTime(s.endsAt)} · ${s.test} · ${s.booked} of ${s.seats} booked`}>
                    {!s.candidates.length ? (
                      <p className="yx-prc-muted">Nobody has booked this slot yet.</p>
                    ) : (
                      <div className="yx-prc-grid4" role="list" aria-label={`Seats, ${slotTime(s.startsAt)}`}>
                        {s.candidates.map((c) => {
                          const b = deskBadge(c);
                          return (
                            <div key={c.bookingId} role="listitem" className="yx-prc-box">
                              <span className="yx-prc-row" data-between>
                                <strong className="yx-prc-mono">{c.seat ?? 'No seat'}</strong>
                                <Badge tone={b.tone}>{b.label}</Badge>
                              </span>
                              <span className="yx-prc-small">{`${c.name} · ${c.ref}`}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </Card>
                ))
              )}
            </>
          )}
        </FillBody>
      </FillPage>
      {editing && <CentreDrawer key={editing === 'new' ? 'new' : editing.id} centre={editing === 'new' ? null : live.centres.find((c) => c.id === editing.id) ?? editing} live={live} onClose={() => setEditing(null)} />}
    </PrcFrame>
  );
}

function CentreDrawer({ centre, live, onClose }: { centre: LiveCentre | null; live: LiveTestCentres; onClose: () => void }) {
  const [name, setName] = useState(centre?.name ?? '');
  const [address, setAddress] = useState(centre?.address ?? '');
  const [rooms, setRooms] = useState<number | null>(centre?.rooms ?? 1);
  const [seats, setSeats] = useState<number | null>(centre?.seats ?? 40);
  const [notes, setNotes] = useState(centre?.networkNotes ?? '');
  const [personName, setPersonName] = useState('');
  const [personEmail, setPersonEmail] = useState('');
  const [tried, setTried] = useState(false);
  const [triedPerson, setTriedPerson] = useState(false);
  const [removing, setRemoving] = useState<LiveCentre['invigilators'][number] | null>(null);
  const [archiving, setArchiving] = useState(false);
  const { busy, run, error } = useRun();
  const { done } = useSay();
  const canChange = Boolean(centre ? live.onEdit : live.onAdd);
  const problem = centreProblem({ name, address, rooms, seats });
  const save = async () => {
    setTried(true);
    if (problem || !rooms || !seats) return;
    const input = { name: name.trim(), address: address.trim(), rooms, seats, networkNotes: notes.trim() || null };
    if (await run('save', () => (centre ? live.onEdit!(centre.id, input) : live.onAdd!(input)))) {
      done(centre ? 'Centre saved' : 'Centre added');
      onClose();
    }
  };
  const personProblem = !personName.trim() ? 'Give their name.' : !EMAIL.test(personEmail.trim()) ? 'Give a valid email.' : null;
  const addPerson = async () => {
    setTriedPerson(true);
    if (personProblem || !centre) return;
    if (await run('person', () => live.onAddInvigilator!(centre.id, { name: personName.trim(), email: personEmail.trim() }))) {
      done('Invigilator added');
      setPersonName('');
      setPersonEmail('');
      setTriedPerson(false);
    }
  };
  return (
    <>
      <Drawer
        open
        onOpenChange={(o) => !o && onClose()}
        title={centre ? centre.name : 'Add centre'}
        footer={
          canChange ? (
            <>
              {centre && live.onArchive && (
                <Button variant="danger" onClick={() => setArchiving(true)}>
                  Archive centre
                </Button>
              )}
              <Button onClick={onClose}>Cancel</Button>
              <Button variant="primary" loading={busy === 'save'} onClick={() => void save()}>
                {centre ? 'Save' : 'Add centre'}
              </Button>
            </>
          ) : (
            <Button onClick={onClose}>Close</Button>
          )
        }
      >
        <div className="yx-prc-stack">
          {error && <InlineAlert tone="danger">{error}</InlineAlert>}
          <FormField label="Name" required error={tried && !name.trim() ? 'Give the centre a name.' : undefined}>
            <TextField value={name} onChange={setName} maxLength={120} readOnly={!canChange} placeholder="e.g. Chennai college hall" />
          </FormField>
          <FormField label="Address" required error={tried && !address.trim() ? 'Give the address.' : undefined}>
            <TextArea rows={2} value={address} onChange={setAddress} maxLength={500} readOnly={!canChange} />
          </FormField>
          <div className="yx-prc-grid2">
            <FormField label="Rooms" required error={tried && problem?.startsWith('Rooms') ? problem : undefined}>
              <NumberField value={rooms} onChange={setRooms} min={1} max={200} readOnly={!canChange} />
            </FormField>
            <FormField label="Seats" required error={tried && problem?.startsWith('Seats') ? problem : undefined}>
              <NumberField value={seats} onChange={setSeats} min={1} max={5000} readOnly={!canChange} />
            </FormField>
          </div>
          <FormField label="Network notes" helper="Wi-Fi, a backup line, who to call.">
            <TextArea rows={2} value={notes} onChange={setNotes} maxLength={1000} readOnly={!canChange} />
          </FormField>
          {centre && (
            <Card title="Invigilators">
              <p className="yx-prc-small yx-prc-muted">They sign in to the invigilator portal with a code sent to this email, on the days this centre has slots.</p>
              {centre.invigilators.length ? (
                <ul className="yx-prc-plain" aria-label="Invigilators">
                  {centre.invigilators.map((p) => (
                    <li key={p.id}>
                      <span className="yx-prc-stack" data-gap="sm">
                        <strong>{p.name}</strong>
                        <span className="yx-prc-small yx-prc-muted">{p.email}</span>
                      </span>
                      {live.onRemoveInvigilator && (
                        <Button size="sm" onClick={() => setRemoving(p)}>
                          Remove
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="yx-prc-muted">Nobody yet.</p>
              )}
              {live.onAddInvigilator && (
                <>
                  <div className="yx-prc-grid2">
                    <FormField label="Name" error={triedPerson && !personName.trim() ? 'Give their name.' : undefined}>
                      <TextField value={personName} onChange={setPersonName} maxLength={120} />
                    </FormField>
                    <FormField label="Email" error={triedPerson && personName.trim() && personProblem ? personProblem : undefined}>
                      <TextField type="email" value={personEmail} onChange={setPersonEmail} maxLength={254} />
                    </FormField>
                  </div>
                  <div className="yx-prc-row">
                    <Button size="sm" icon={Plus} loading={busy === 'person'} onClick={() => void addPerson()}>
                      Add invigilator
                    </Button>
                  </div>
                </>
              )}
            </Card>
          )}
        </div>
      </Drawer>
      {centre && removing && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setRemoving(null)}
          title={`Remove ${removing.name}?`}
          consequence="They are signed out of the invigilator portal at once and can no longer sign in for this centre."
          confirmLabel="Remove"
          destructive
          onConfirm={async () => {
            await live.onRemoveInvigilator!(centre.id, removing.id);
            done('Invigilator removed');
            setRemoving(null);
          }}
        />
      )}
      {centre && archiving && (
        <ConfirmDialog
          open
          onOpenChange={setArchiving}
          title={`Archive ${centre.name}?`}
          consequence="It leaves the list and its invigilators are signed out. A centre with slots ahead cannot be archived."
          confirmLabel="Archive centre"
          destructive
          onConfirm={async () => {
            await live.onArchive!(centre.id);
            done('Centre archived');
            onClose();
          }}
        />
      )}
    </>
  );
}
