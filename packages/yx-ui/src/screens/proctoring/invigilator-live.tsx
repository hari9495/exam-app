// Proctoring part 5 (answers 3176, 3192, 3196; PRC-30): the invigilator portal, live, on the invigilator's own phone.
// After the email code: today's slots at their centre only. Roll call (present, late, absent) and seat; the photo ID
// check at the desk (ID seen, admit with a reason, or do not admit with a reason; no image is taken: 3196); an incident
// for the reviewer. Search by name or booking reference; no admit-card QR and no candidate photo in version 1 (3192).
import { useState } from 'react';
import { Search } from 'lucide-react';
import { Badge } from '../../components/display';
import { Button, ButtonGroup } from '../../components/button';
import { EmptyState, ErrorState, InlineAlert } from '../../components/feedback';
import { FormField } from '../../components/field';
import { TextArea, TextField } from '../../components/inputs';
import { Select } from '../../components/select';
import { Heading } from '../../components/foundations';
import { FillBody, FillPage } from '../../components/shell';
import { PortalFrame } from '../_kit/frames';
import { useRun } from '../org/org-kit';
import { useSay } from '../ops/ops-kit';
import { deskBadge, type BoardCandidate, type BoardSlot } from './centres-live';
import { slotTime } from './slots-live';

export interface InvigilatorDay {
  company: string;
  you: string;
  centre: { name: string; address: string };
  day: string;
  slots: BoardSlot[];
}

export interface LiveInvigilatorPortal {
  state: 'loading' | 'ready' | 'error' | 'ended';
  onRetry: () => void;
  data: InvigilatorDay | null;
  onMark: (bookingId: string, p: { status?: 'present' | 'late' | 'absent'; seat?: string }) => Promise<void>;
  onIdCheck: (bookingId: string, result: 'seen' | 'admitted' | 'refused', reason?: string) => Promise<void>;
  onIncident: (bookingId: string, p: { type: string; note: string; seat?: string }) => Promise<void>;
  /** Sign out, or sign in again after the session ended. */
  onSignOut: () => void;
}

export const INCIDENT_TYPES = [
  { value: 'talking', label: 'Talking to another candidate' },
  { value: 'device', label: 'Phone or device' },
  { value: 'notes', label: 'Notes or paper' },
  { value: 'health', label: 'Health issue' },
  { value: 'other', label: 'Other' },
];
const MIN = 10;
const nowTime = () => slotTime(new Date().toISOString());

/** Candidates whose name or booking reference matches the search. */
export function findCandidates(list: BoardCandidate[], q: string) {
  const t = q.trim().toLowerCase();
  return t ? list.filter((c) => c.name.toLowerCase().includes(t) || c.ref.toLowerCase().includes(t)) : list;
}

/** The slot to show first: the one running now, else the next, else the last. */
export function currentSlot(slots: BoardSlot[], now = Date.now()) {
  return slots.find((s) => Date.parse(s.endsAt) > now) ?? slots[slots.length - 1] ?? null;
}

export function LiveInvigilatorPortalScreen({ live }: { live: LiveInvigilatorPortal }) {
  const d = live.data;
  const [slotId, setSlotId] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<{ id: string; view: 'id' | 'incident' } | null>(null);
  const { busy, run, error } = useRun();
  if (live.state !== 'ready' || !d)
    return (
      <PortalFrame tenant={d?.company ?? ''} portal="Invigilator portal" user={d?.you}>
        {live.state === 'ended' ? (
          <EmptyState title="Your session has ended." description="It ends when you are signed out, when the day's slots are over, or when the company removes you from the centre's list." action={<Button onClick={live.onSignOut}>Sign in again</Button>} />
        ) : live.state === 'error' ? (
          <ErrorState title="We couldn't load today's slots." onRetry={live.onRetry} />
        ) : (
          <p className="yx-prc-muted">Loading…</p>
        )}
      </PortalFrame>
    );
  const slot = d.slots.find((s) => s.id === slotId) ?? currentSlot(d.slots);
  const people = slot ? findCandidates(slot.candidates, q) : [];
  const person = open && slot ? slot.candidates.find((c) => c.bookingId === open.id) ?? null : null;
  return (
    <PortalFrame tenant={d.company} portal="Invigilator portal" user={d.you}>
      {/* A long roll call scrolls inside on a laptop; the search and Sign out stay in view. */}
      <FillPage>
        <Heading level={1}>{person ? person.name : 'Roll call'}</Heading>
        <p className="yx-prc-muted yx-prc-small">{`${d.centre.name} · ${slot ? `${slotTime(slot.startsAt)} slot · ` : ''}you: ${d.you}`}</p>
        {error && <InlineAlert tone="danger">{error}</InlineAlert>}
        {!slot ? (
          <EmptyState title="No slots at your centre today." action={<Button onClick={live.onSignOut}>Sign out</Button>} />
        ) : person && open ? (
          open.view === 'id' ? (
            <IdCheckPanel key={person.bookingId} person={person} live={live} onBack={() => setOpen(null)} />
          ) : (
            <IncidentPanel key={person.bookingId} person={person} live={live} onBack={() => setOpen(null)} />
          )
        ) : (
          <>
            {d.slots.length > 1 && <Select aria-label="Slot" value={slot.id} onChange={(v) => v && setSlotId(v)} options={d.slots.map((s) => ({ value: s.id, label: `${slotTime(s.startsAt)} · ${s.test}` }))} />}
            <TextField aria-label="Search by name or booking reference" placeholder="Search by name or booking reference" prefix={<Search size={16} aria-hidden />} value={q} onChange={setQ} />
            {!people.length ? (
              <EmptyState compact title={q ? 'Nobody matches.' : 'Nobody has booked this slot.'} />
            ) : (
              <FillBody label="Roll call list">
              <ul className="yx-prc-plain" aria-label={`Candidates, ${slotTime(slot.startsAt)} slot`}>
                {people.map((c) => {
                  const b = deskBadge(c);
                  return (
                    <li key={c.bookingId}>
                      <span className="yx-prc-stack" data-gap="sm">
                        <strong>{c.name}</strong>
                        <span className="yx-prc-small yx-prc-muted">{`${c.seat ? `Seat ${c.seat}` : 'No seat'} · ${c.ref}`}</span>
                        <span className="yx-prc-row">
                          <Badge tone={b.tone}>{b.label}</Badge>
                          {c.idCheck === 'seen' || c.idCheck === 'admitted' ? <Badge tone="success">ID checked</Badge> : null}
                        </span>
                      </span>
                      <span className="yx-prc-stack" data-gap="sm">
                        <ButtonGroup aria-label={`Attendance for ${c.name}`}>
                          {(['present', 'late', 'absent'] as const).map((s) => (
                            <Button key={s} size="sm" aria-pressed={c.status === s} loading={busy === `${c.bookingId}:${s}`} onClick={() => void run(`${c.bookingId}:${s}`, () => live.onMark(c.bookingId, { status: s }))}>
                              {s[0]!.toUpperCase() + s.slice(1)}
                            </Button>
                          ))}
                        </ButtonGroup>
                        <span className="yx-prc-row">
                          <Button size="sm" onClick={() => setOpen({ id: c.bookingId, view: 'id' })}>
                            Check photo ID
                          </Button>
                          <Button size="sm" onClick={() => setOpen({ id: c.bookingId, view: 'incident' })}>
                            Report incident
                          </Button>
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
              </FillBody>
            )}
            <Button onClick={live.onSignOut}>Sign out</Button>
          </>
        )}
      </FillPage>
    </PortalFrame>
  );
}

function IdCheckPanel({ person, live, onBack }: { person: BoardCandidate; live: LiveInvigilatorPortal; onBack: () => void }) {
  const [seat, setSeat] = useState(person.seat ?? '');
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const { busy, run, error } = useRun();
  const { done } = useSay();
  const short = reason.trim().length < MIN;
  const decide = async (result: 'seen' | 'admitted' | 'refused') => {
    if (result !== 'seen') {
      setTried(true);
      if (short) return;
    }
    const ok = await run(result, async () => {
      if (seat.trim() !== (person.seat ?? '')) await live.onMark(person.bookingId, { seat: seat.trim() });
      await live.onIdCheck(person.bookingId, result, result === 'seen' ? undefined : reason.trim());
    });
    if (ok) {
      done(result === 'refused' ? 'Recorded: not admitted' : 'Photo ID recorded');
      onBack();
    }
  };
  return (
    <div className="yx-prc-stack">
      {error && <InlineAlert tone="danger">{error}</InlineAlert>}
      <p className="yx-prc-small yx-prc-muted">{`Booking ${person.ref}. Compare the name with the photo ID they show you. Nothing is photographed.`}</p>
      <FormField label="Seat">
        <TextField value={seat} onChange={setSeat} maxLength={12} placeholder="e.g. C-14" />
      </FormField>
      <Button variant="primary" fullWidth loading={busy === 'seen'} onClick={() => void decide('seen')}>
        ID seen, matches
      </Button>
      <InlineAlert tone="info">If something does not match, you decide. Record why either way.</InlineAlert>
      <FormField label="Reason" required rule={`At least ${MIN} characters.`} error={tried && short ? `Write the reason, at least ${MIN} characters.` : undefined}>
        <TextArea rows={2} value={reason} onChange={setReason} maxLength={500} placeholder="e.g. Photo is 3 years old; checked date of birth in person." />
      </FormField>
      <Button fullWidth loading={busy === 'admitted'} onClick={() => void decide('admitted')}>
        Admit with reason
      </Button>
      <Button fullWidth variant="danger" loading={busy === 'refused'} onClick={() => void decide('refused')}>
        Do not admit
      </Button>
      <Button fullWidth onClick={onBack}>
        Back to roll call
      </Button>
    </div>
  );
}

function IncidentPanel({ person, live, onBack }: { person: BoardCandidate; live: LiveInvigilatorPortal; onBack: () => void }) {
  const [type, setType] = useState<string | null>(null);
  const [seat, setSeat] = useState(person.seat ?? '');
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const [time] = useState(nowTime);
  const { busy, run, error } = useRun();
  const { done } = useSay();
  const short = note.trim().length < MIN;
  const save = async () => {
    setTried(true);
    if (!type || short) return;
    if (await run('save', () => live.onIncident(person.bookingId, { type, note: note.trim(), seat: seat.trim() || undefined }))) {
      done('Saved to the incident log');
      onBack();
    }
  };
  return (
    <div className="yx-prc-stack">
      {error && <InlineAlert tone="danger">{error}</InlineAlert>}
      {!person.started && <InlineAlert tone="info">{`${person.name} has not started the test yet. A report can be saved once they start.`}</InlineAlert>}
      <FormField label="Type" required error={tried && !type ? 'Choose what happened.' : undefined}>
        <Select value={type} onChange={setType} options={INCIDENT_TYPES} />
      </FormField>
      <div className="yx-prc-grid2">
        <FormField label="Seat">
          <TextField value={seat} onChange={setSeat} maxLength={12} />
        </FormField>
        <FormField label="Time">
          <TextField value={time} readOnly />
        </FormField>
      </div>
      <FormField label="What you saw" required rule={`At least ${MIN} characters.`} error={tried && short ? `Write what you saw, at least ${MIN} characters.` : undefined}>
        <TextArea rows={3} value={note} onChange={setNote} maxLength={1000} />
      </FormField>
      <Button variant="primary" fullWidth loading={busy === 'save'} onClick={() => void save()}>
        Save to incident log
      </Button>
      <p className="yx-prc-muted yx-prc-small">Entries are timestamped, carry your name and become evidence for the reviewer.</p>
      <Button fullWidth onClick={onBack}>
        Back to roll call
      </Button>
    </div>
  );
}
