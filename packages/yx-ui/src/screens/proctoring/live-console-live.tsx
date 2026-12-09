// AS-5 part 2 (PRC-13, answer 2006): the designed live console with a real test's attempts. Tiles come from the
// monitoring socket (the page); pausing, resuming and ending each take a reason the attempt's record keeps; ending also
// asks for the second factor (the page's API call asks and retries). Only kit parts.
// W-022b: unblocking a blocked attempt and excusing one candidate from proctoring, each with a reason and the second
// factor; excusing only for the people the company's setting allows (the page leaves onBypass out for anyone else).
import { useEffect, useMemo, useRef, useState } from 'react';
import { MessageSquare, Pause, Play, ShieldOff, Unlock, XOctagon } from 'lucide-react';
import { Button, ButtonGroup } from '../../components/button';
import { Badge } from '../../components/display';
import { Drawer } from '../../components/drawer';
import { EmptyState, ErrorState, InlineAlert } from '../../components/feedback';
import { PageHeader } from '../../components/shell';
import { FormField } from '../../components/field';
import { TextArea } from '../../components/inputs';
import { ConfirmDialog } from '../../components/overlay';
import { formatClock } from '../../components/exam';
import { SYSTEM_ACTOR, Timeline } from '../../components/timeline';
import { PrcFrame } from './proctoring-shared';
import { ProctorTile } from './proctoring-kit';
import { filterByRisk, proctorActionError, sortByConcern, tileLevel, type LiveTileData } from './proctoring-logic';

export interface LiveConsole {
  testName: string;
  connection: 'connecting' | 'connected' | 'reconnecting' | 'disconnected';
  state: 'loading' | 'error' | 'ready';
  error?: string | null;
  onRetry: () => void;
  /** One tile per attempt (id = the attempt), level from its flags so far. */
  tiles: LiveTileData[];
  /** Each attempt's flags so far (from the monitoring socket). */
  events: Record<string, { id: string; type: string; severity: string; at: string }[]>;
  onPause: (id: string, reason: string, message: string | null) => Promise<unknown>;
  onResume: (id: string, reason: string) => Promise<unknown>;
  /** Asks for the second factor first (the page). */
  onEnd: (id: string, reason: string) => Promise<unknown>;
  onMessage: (id: string, text: string) => Promise<unknown>;
  /** W-022b: lets a blocked attempt carry on (asks for the second factor first, the page). */
  onUnblock?: (id: string, reason: string) => Promise<unknown>;
  /** W-022b: excuses this candidate from proctoring for the rest of the attempt. Left out for people who may not. */
  onBypass?: (id: string, reason: string) => Promise<unknown>;
  /** Answer 2269: the attempt's messages both ways (the drawer reloads it every 10 seconds while open). */
  onThread?: (id: string) => Promise<LiveThreadMessage[]>;
}

export interface LiveThreadMessage {
  id: string;
  fromCandidate: boolean;
  body: string;
  sentAt: string;
  readAt: string | null;
}

const at = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });

const CONNECTION = { connecting: { label: 'Connecting…', tone: 'neutral' }, connected: { label: 'Live', tone: 'success' }, reconnecting: { label: 'Reconnecting…', tone: 'warning' }, disconnected: { label: 'Offline', tone: 'danger' } } as const;

export function LiveConsoleLiveScreen({ live }: { live: LiveConsole }) {
  const [risk, setRisk] = useState<'all' | 'high' | 'review' | 'clear'>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<null | 'pause' | 'resume' | 'end' | 'unblock' | 'bypass'>(null);
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState('');
  const [touched, setTouched] = useState(false);
  const [draft, setDraft] = useState('');
  // Leftover (b): Send stays active; pressing it with nothing typed shows the field's error.
  const [draftTried, setDraftTried] = useState(false);
  const [sent, setSent] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const [thread, setThread] = useState<LiveThreadMessage[]>([]);
  // The page builds `live` on every render; keep the loader in a ref so the timer is set once per opened tile.
  const threadOf = useRef(live.onThread);
  threadOf.current = live.onThread;
  const loadThread = (id: string) => threadOf.current?.(id).then((t) => setThread(t), () => undefined);
  useEffect(() => {
    setThread([]);
    if (!openId || !threadOf.current) return;
    let on = true;
    const load = () => void threadOf.current?.(openId).then((t) => on && setThread(t), () => undefined);
    load();
    const timer = setInterval(load, 10_000);
    return () => {
      on = false;
      clearInterval(timer);
    };
  }, [openId]);
  const shown = useMemo(() => sortByConcern(filterByRisk(live.tiles, risk)), [live.tiles, risk]);
  const open = live.tiles.find((t) => t.id === openId) ?? null;
  const counts = { all: live.tiles.length, high: filterByRisk(live.tiles, 'high').length, review: filterByRisk(live.tiles, 'review').length, clear: filterByRisk(live.tiles, 'clear').length };
  const err = touched ? proctorActionError(reason) : null;
  const close = () => {
    setDialog(null);
    setTouched(false);
    setReason('');
    setMessage('');
  };
  const run = (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setError(null);
    return fn()
      .then(() => {
        setSaid(done);
        close();
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Try again in a moment.'))
      .finally(() => setBusy(false));
  };
  const events = open ? live.events[open.id] ?? [] : [];

  return (
    <PrcFrame page="Live console">
      <div className="yx-prc-stack">
        <PageHeader
          title="Live console"
          description={live.testName}
          facts={<Badge tone={CONNECTION[live.connection].tone}>{CONNECTION[live.connection].label}</Badge>}
        />
        <p className="yx-visually-hidden" role="status" aria-live="polite">
          {said}
        </p>
        <ButtonGroup aria-label="Filter by risk">
          {(['all', 'high', 'review', 'clear'] as const).map((r) => (
            <Button key={r} size="sm" aria-pressed={risk === r} onClick={() => setRisk(r)}>
              {`${r === 'all' ? 'All' : r === 'high' ? 'High concern' : r === 'review' ? 'Review' : 'Clear'} ${counts[r]}`}
            </Button>
          ))}
        </ButtonGroup>
        {live.state === 'error' ? (
          <ErrorState title={live.error ?? "We couldn't open the live console."} onRetry={live.onRetry} />
        ) : live.state === 'loading' ? (
          <EmptyState title="Connecting to the test…" />
        ) : shown.length === 0 ? (
          <EmptyState title={live.tiles.length ? 'No candidates match this filter.' : 'No candidates in this test yet.'} description={live.tiles.length ? 'Choose "All" to see everyone.' : 'Tiles appear as candidates start.'} />
        ) : (
          <div className="yx-prc-tiles">
            {shown.map((t, i) => (
              <ProctorTile key={t.id} tile={t} index={i} selected={t.id === openId} onOpen={setOpenId} />
            ))}
          </div>
        )}
      </div>
      {open && (
        <Drawer
          open
          size="lg"
          onOpenChange={(o) => !o && (setOpenId(null), setDraftTried(false))}
          title={open.name}
          subtitle={`${open.question} · ${formatClock(open.secondsLeft)} left`}
          meta={<Badge tone={tileLevel(open) === 'high' ? 'danger' : tileLevel(open) === 'review' ? 'warning' : 'success'}>{tileLevel(open) === 'high' ? 'High concern' : tileLevel(open) === 'review' ? 'Review' : 'Clear'}</Badge>}
          footer={
            <>
              {open.blocked && live.onUnblock ? (
                <Button icon={Unlock} onClick={() => setDialog('unblock')}>
                  Unblock
                </Button>
              ) : open.status === 'paused' ? (
                <Button icon={Play} onClick={() => setDialog('resume')}>
                  Resume
                </Button>
              ) : (
                <Button icon={Pause} onClick={() => setDialog('pause')} disabled={open.status !== 'in-progress'}>
                  Pause
                </Button>
              )}
              {live.onBypass && !open.bypassed && (open.status === 'in-progress' || open.status === 'paused') && (
                <Button icon={ShieldOff} onClick={() => setDialog('bypass')}>
                  Excuse from proctoring
                </Button>
              )}
              <Button variant="danger" icon={XOctagon} onClick={() => setDialog('end')} disabled={open.status !== 'in-progress' && open.status !== 'paused'}>
                End attempt
              </Button>
            </>
          }
        >
          <div className="yx-prc-stack">
            {error && <InlineAlert tone="danger" title="That did not work">{error}</InlineAlert>}
            {open.blocked && (
              <InlineAlert tone="warning" title="Blocked after repeated flags">
                {live.onUnblock ? 'The candidate waits until someone unblocks the test. Check the flags first.' : 'The candidate waits until a proctor unblocks the test.'}
              </InlineAlert>
            )}
            {open.bypassed && <InlineAlert tone="info" title="Excused from proctoring">No camera or activity flags are raised for this candidate for the rest of this attempt.</InlineAlert>}
            {open.status === 'terminated' && <InlineAlert tone="info">Attempt ended. It is not a fail: answers and evidence go to the integrity review, and the candidate can appeal.</InlineAlert>}
            <section className="yx-prc-stack" aria-label="Flags so far">
              {events.length ? (
                <Timeline aria-label="Flags so far" items={events.map((e) => ({ id: e.id, actor: { name: SYSTEM_ACTOR }, action: `${e.type.replace(/_/g, ' ')} (${e.severity})`, at: new Date(e.at) }))} />
              ) : (
                <p className="yx-prc-muted">No flags so far.</p>
              )}
            </section>
            <FormField label="Message to the candidate" helper="Shown to the candidate in the test" error={draftTried && !draft.trim() ? 'Type a message first.' : null}>
              <TextArea value={draft} onChange={setDraft} rows={2} maxLength={1000} />
            </FormField>
            {live.onThread ? (
              thread.length ? (
                <ul className="yx-prc-plain" aria-label="Messages with the candidate" aria-live="polite">
                  {thread.map((m) => (
                    <li key={m.id}>
                      <span>{m.fromCandidate ? open.name : 'Proctor'}</span> <span>{m.body}</span>{' '}
                      <span className="yx-prc-muted yx-prc-small">{`${at(m.sentAt)}${!m.fromCandidate && m.readAt ? ' · read' : ''}`}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="yx-prc-muted yx-prc-small">No messages yet.</p>
              )
            ) : (
              sent.length > 0 && <p className="yx-prc-muted yx-prc-small">{`Sent: ${sent[sent.length - 1]}`}</p>
            )}
            <div className="yx-prc-row">
              <Button
                icon={MessageSquare}
                loading={busy && dialog === null}
                onClick={() => {
                  const text = draft.trim();
                  setDraftTried(true);
                  if (!text) return;
                  void run(() => live.onMessage(open.id, text), `Message sent to ${open.name}`).then(() => {
                    setSent((x) => [...x, text]);
                    setDraft('');
                    setDraftTried(false);
                    void loadThread(open.id);
                  });
                }}
              >
                Send
              </Button>
            </div>
          </div>
        </Drawer>
      )}
      <ConfirmDialog
        open={dialog != null && open != null}
        onOpenChange={(o) => !o && close()}
        title={
          dialog === 'end'
            ? `End ${open?.name ?? 'this candidate'}'s attempt?`
            : dialog === 'resume'
              ? `Resume ${open?.name ?? 'this candidate'}?`
              : dialog === 'unblock'
                ? `Unblock ${open?.name ?? 'this candidate'}?`
                : dialog === 'bypass'
                  ? `Excuse ${open?.name ?? 'this candidate'} from proctoring?`
                  : `Pause ${open?.name ?? 'this candidate'}?`
        }
        consequence={
          dialog === 'end'
            ? 'The candidate can no longer answer. Answers and evidence are kept for review and appeal; this is not a fail. You will be asked for your second factor.'
            : dialog === 'resume'
              ? 'The timer starts again for the candidate.'
              : dialog === 'unblock'
                ? 'The candidate can carry on from where they stopped. The flags so far stay for the integrity review. You will be asked for your second factor.'
                : dialog === 'bypass'
                  ? 'For this candidate only, for the rest of this attempt: no camera or activity flags, and a block is lifted. Answers are still recorded. You will be asked for your second factor.'
                  : 'The timer stops and the candidate sees your message until you resume.'
        }
        confirmLabel={dialog === 'end' ? 'End attempt' : dialog === 'resume' ? 'Resume test' : dialog === 'unblock' ? 'Unblock' : dialog === 'bypass' ? 'Excuse from proctoring' : 'Pause test'}
        destructive={dialog === 'end'}
        onConfirm={() => {
          setTouched(true);
          if (proctorActionError(reason) || !open) return false;
          const id = open.id;
          const name = open.name;
          const why = reason.trim();
          void run(
            () =>
              dialog === 'end'
                ? live.onEnd(id, why)
                : dialog === 'resume'
                  ? live.onResume(id, why)
                  : dialog === 'unblock' && live.onUnblock
                    ? live.onUnblock(id, why)
                    : dialog === 'bypass' && live.onBypass
                      ? live.onBypass(id, why)
                      : live.onPause(id, why, message.trim() || null),
            dialog === 'end' ? `${name}'s attempt ended.` : dialog === 'resume' ? `${name} resumed.` : dialog === 'unblock' ? `${name} unblocked.` : dialog === 'bypass' ? `${name} excused from proctoring.` : `${name} paused. Timer stopped.`,
          );
          return false;
        }}
      >
        <div className="yx-prc-stack">
          <FormField label="Reason" required error={err} helper="Kept on the candidate's record and in the audit log with your name">
            <TextArea value={reason} onChange={setReason} onBlur={() => setTouched(true)} rows={3} maxLength={500} />
          </FormField>
          {dialog === 'pause' && (
            <FormField label="Message to the candidate" optional helper="Shown while the test is paused">
              <TextArea value={message} onChange={setMessage} rows={2} maxLength={300} />
            </FormField>
          )}
        </div>
      </ConfirmDialog>
    </PrcFrame>
  );
}
