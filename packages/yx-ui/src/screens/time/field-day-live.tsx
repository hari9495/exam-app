// TIM-31 phone, live (founder answer 2991): the employee's own field day on the existing /time/me/field endpoints. The
// designed FieldVisitPhone with `live`: today's beat plan, location tracking consent (give and withdraw), check in at a
// visit with the phone's location, check out with an outcome and notes, and an unplanned visit. The photo and the
// distance / mileage views have no API yet, so they are left out (the visit and attendance work without them).
import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { PhoneFrame } from '../_kit/frames';
import { Button, IconButton } from '../../components/button';
import { Badge, type BadgeTone } from '../../components/display';
import { EmptyState, ErrorState, InlineAlert, NoAccessState, Skeleton } from '../../components/feedback';
import { FormField } from '../../components/field';
import { Select } from '../../components/select';
import { TextArea, TextField } from '../../components/inputs';
import { Card } from '../../components/shell';
import { useToastIfAny } from '../../components/notify';
import { WithdrawConsentDialog } from './field';
import { fmt12, toHHMM } from './time-logic';
import type { LoadState, Pin } from './live/types';

export interface MyFieldVisit {
  id: string;
  place: string;
  plannedMinute: number | null;
  planned: boolean;
  status: 'upcoming' | 'on_site' | 'done' | 'missed' | string;
  checkInAt: string | null;
  checkOutAt: string | null;
  inside: boolean | null;
  distanceM: number | null;
  outcome: string | null;
  note: string | null;
}
/** GET /time/me/field. */
export interface MyFieldDay {
  today: string;
  notice: { version: string; purpose: string; collected: string; retention: string; withdraw: string };
  consent: { noticeVersion: string; givenAt: string; current: boolean } | null;
  withdrawnAt: string | null;
  /** The company tracks this person's group in the field (field.tracking). */
  tracking: boolean;
  visits: MyFieldVisit[];
}
export interface LiveFieldDay {
  state: LoadState;
  onRetry?: () => void;
  data: MyFieldDay | null;
  /** The phone's location, or the plain reason it is missing. */
  getLocation: () => Promise<{ pin: Pin | null; problem?: string }>;
  onConsent: (noticeVersion: string) => Promise<unknown>;
  onWithdraw: () => Promise<unknown>;
  onCheckIn: (visitId: string, pin: Pin) => Promise<unknown>;
  onCheckOut: (visitId: string, input: { outcome: string; note?: string }) => Promise<unknown>;
  onUnplanned: (input: Pin & { clientRef: string; place: string; note?: string }) => Promise<unknown>;
}

const OUTCOMES = ['Order taken', 'Follow-up', 'Demo given', 'Shop closed'].map((v) => ({ value: v, label: v }));
const STATUS: Record<string, [string, BadgeTone]> = { upcoming: ['Upcoming', 'neutral'], on_site: ['On site', 'info'], done: ['Done', 'success'], missed: ['Missed', 'danger'] };
const clock = (iso: string) => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(iso)).toLowerCase();
const uuid = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (Number(c) ^ (Math.random() * 16) >> (Number(c) / 4)).toString(16)));
const errText = (e: unknown) => (e instanceof Error && e.message ? e.message : 'That did not work. Try again.');

type View = { kind: 'beat' } | { kind: 'consent' } | { kind: 'visit'; id: string } | { kind: 'unplanned' };

export function LiveFieldVisitPhone({ live }: { live: LiveFieldDay }) {
  const toast = useToastIfAny();
  const [v, setV] = useState<View>({ kind: 'beat' });
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [shop, setShop] = useState('');
  const [tried, setTried] = useState(false);
  const d = live.data;
  const open = d?.visits.find((x) => x.status === 'on_site');
  const back = (title: string) => <IconButton icon={ArrowLeft} label={title} onClick={() => (setV({ kind: 'beat' }), setProblem(null), setTried(false))} />;
  const run = async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    setProblem(null);
    try {
      await fn();
      if (done) toast?.toast({ tone: 'success', title: done });
      return true;
    } catch (e) {
      setProblem(errText(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const located = async () => {
    const r = await live.getLocation();
    if (!r.pin) throw new Error(r.problem ?? 'Your location could not be found. Move outdoors and try again.');
    return r.pin;
  };

  if (live.state !== 'ready' || !d)
    return (
      <PhoneFrame tab="time" title="Beat plan">
        {live.state === 'loading' || live.state === 'ready' ? (
          <Skeleton height={200} />
        ) : live.state === 'no-record' ? (
          <EmptyState compact title="You have no employee record here." description="Field visits are for employees. Ask HR to link your login." />
        ) : live.state === 'no-access' ? (
          <NoAccessState what="your field day" grantedBy="HR" />
        ) : (
          <ErrorState title="Your field day didn't load." description="Check your connection and try again." onRetry={live.onRetry} />
        )}
      </PhoneFrame>
    );

  if (v.kind === 'consent')
    return (
      <PhoneFrame tab="time" title="Field tracking" back={back('Back to beat plan')}>
        <Card title="Location tracking during duty">
          <div className="yx-tim-stack">
            <ul className="yx-tim-steps">
              <li>{`Why: ${d.notice.purpose}`}</li>
              <li>{`What: ${d.notice.collected}`}</li>
              <li>{`How long: ${d.notice.retention}`}</li>
            </ul>
            <p className="yx-tim-note">{d.notice.withdraw} Without it you can still check in and log visits.</p>
            {problem && <InlineAlert tone="danger" title={problem} />}
            <Button variant="primary" fullWidth loading={busy} onClick={() => void run(() => live.onConsent(d.notice.version), 'Location tracking is on').then((ok) => ok && setV({ kind: 'beat' }))}>
              I agree, turn on tracking
            </Button>
            <Button fullWidth onClick={() => setV({ kind: 'beat' })}>
              Not now
            </Button>
          </div>
        </Card>
      </PhoneFrame>
    );

  if (v.kind === 'visit' || v.kind === 'unplanned') {
    const x = v.kind === 'visit' ? d.visits.find((y) => y.id === v.id) : undefined;
    const onSite = x?.status === 'on_site';
    return (
      <PhoneFrame tab="time" title={x ? x.place.split(',')[0] : 'Unplanned visit'} back={back('Back to beat plan')} hideTabs>
        <div className="yx-tim-stack">
          {problem && <InlineAlert tone="danger" title={problem} />}
          {x && onSite ? (
            <>
              <p className="yx-tim-muted">{`Checked in ${x.checkInAt ? clock(x.checkInAt) : ''}${x.planned ? '' : ' · Unplanned'}`}</p>
              {x.inside !== null && <div className="yx-tim-row"><Badge tone={x.inside ? 'success' : 'warning'}>{x.inside ? 'Inside site' : `Outside site${x.distanceM !== null ? ` · ${x.distanceM} m` : ''}`}</Badge></div>}
              <FormField id="fv-outcome" label="Outcome" required error={tried && !outcome ? 'Choose how the visit went.' : undefined}>
                <Select value={outcome} onChange={setOutcome} placeholder="Pick an outcome" options={OUTCOMES} />
              </FormField>
              <FormField label="Notes" optional>
                <TextArea rows={2} value={note} maxLength={500} onChange={setNote} />
              </FormField>
              <Button
                variant="primary"
                fullWidth
                loading={busy}
                onClick={() => {
                  setTried(true);
                  if (!outcome) return;
                  void run(() => live.onCheckOut(x.id, { outcome, ...(note.trim() ? { note: note.trim() } : {}) }), 'Checked out of the visit').then((ok) => ok && (setV({ kind: 'beat' }), setOutcome(null), setNote(''), setTried(false)));
                }}
              >
                Check out of visit
              </Button>
            </>
          ) : x ? (
            <>
              <p className="yx-tim-muted">{x.plannedMinute !== null ? `Planned ${fmt12(toHHMM(x.plannedMinute))}` : 'Planned today'}</p>
              <Button variant="primary" fullWidth loading={busy} onClick={() => void run(async () => live.onCheckIn(x.id, await located()), 'Checked in')}>
                Check in here
              </Button>
              <p className="yx-tim-note">Your location is checked against the site. Outside it you can still check in; your manager sees the visit marked outside site.</p>
            </>
          ) : (
            <>
              <FormField id="fv-shop" label="Shop name" required error={tried && !shop.trim() ? 'Type the shop name.' : undefined}>
                <TextField value={shop} maxLength={150} onChange={setShop} />
              </FormField>
              <FormField label="Purpose" optional>
                <TextField value={note} maxLength={500} onChange={setNote} />
              </FormField>
              <Button
                variant="primary"
                fullWidth
                loading={busy}
                onClick={() => {
                  setTried(true);
                  if (!shop.trim()) return;
                  void run(async () => live.onUnplanned({ ...(await located()), clientRef: uuid(), place: shop.trim(), ...(note.trim() ? { note: note.trim() } : {}) }), 'Checked in').then((ok) => ok && (setV({ kind: 'beat' }), setShop(''), setNote(''), setTried(false)));
                }}
              >
                Check in here
              </Button>
            </>
          )}
        </div>
      </PhoneFrame>
    );
  }

  const done = d.visits.filter((x) => x.status === 'done').length;
  const consented = Boolean(d.consent?.current);
  return (
    <PhoneFrame tab="time" title="Beat plan">
      <WithdrawConsentDialog open={asking} onOpenChange={setAsking} kind="field" onConfirm={async () => { await live.onWithdraw(); toast?.toast({ tone: 'success', title: 'Consent withdrawn', description: 'Location tracking has stopped and your location trail is deleted.' }); }} />
      {d.tracking && consented && (
        <InlineAlert tone="info" title="Location tracking is on" actions={<Button size="sm" onClick={() => setAsking(true)}>Withdraw consent</Button>}>
          Your location is recorded only while you are checked in on a duty day.
        </InlineAlert>
      )}
      {d.tracking && !consented && (
        <InlineAlert tone="info" title="Tracking is off" actions={<Button size="sm" onClick={() => setV({ kind: 'consent' })}>{d.withdrawnAt ? 'Turn tracking back on' : 'Turn tracking on'}</Button>}>
          {d.withdrawnAt ? `You withdrew consent at ${clock(d.withdrawnAt)}. ` : ''}Visits are still logged as field check-ins, without a trail.
        </InlineAlert>
      )}
      {problem && <InlineAlert tone="danger" title={problem} />}
      {d.visits.length === 0 ? (
        <EmptyState compact title="No visits planned for today." description="Your manager plans your beat. You can still add an unplanned visit." />
      ) : (
        <p className="yx-tim-muted">{`${done} of ${d.visits.length} visits done`}</p>
      )}
      <ul className="yx-tim-list" aria-label="Today's visits">
        {d.visits.map((x) => {
          const [label, tone] = STATUS[x.status] ?? [x.status, 'neutral' as BadgeTone];
          const line = [x.checkInAt ? `${clock(x.checkInAt)}${x.checkOutAt ? ` – ${clock(x.checkOutAt)}` : ''}` : x.plannedMinute !== null ? fmt12(toHHMM(x.plannedMinute)) : null, !x.planned && 'Unplanned', x.outcome].filter(Boolean).join(' · ');
          return (
            <li key={x.id} style={{ flexWrap: 'nowrap' }}>
              <span className="yx-tim-list__main"><strong>{x.place}</strong><span className="yx-tim-muted">{line}</span></span>
              {x.status === 'on_site' ? (
                <Button size="sm" onClick={() => setV({ kind: 'visit', id: x.id })}>Return to visit</Button>
              ) : x.status === 'upcoming' && !open ? (
                <Button size="sm" onClick={() => setV({ kind: 'visit', id: x.id })}>Check in</Button>
              ) : (
                <Badge tone={tone}>{label}</Badge>
              )}
            </li>
          );
        })}
      </ul>
      <Button fullWidth onClick={() => (open ? setProblem(`Check out of ${open.place.split(',')[0]} first.`) : setV({ kind: 'unplanned' }))}>
        Add unplanned visit
      </Button>
    </PhoneFrame>
  );
}
