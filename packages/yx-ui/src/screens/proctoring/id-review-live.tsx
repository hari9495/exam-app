// Proctoring part 3 (answers 3195, 3196, 3222; proctoring-design.md §3.3): the ID review queue. One reviewer clears a
// check; refusing needs a second, different reviewer (proposed, then confirmed or sent back), as integrity invalidation.
// Stored: who decided, when, and the decision -- never a document number, a face score or an ID photo. The phone
// check-in (3221/3222) may hand a photo to `photo` while the check is open; it is shown here and never kept.
import { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { Button } from '../../components/button';
import { EmptyState, ErrorState, InlineAlert } from '../../components/feedback';
import { DescriptionList, FillBody, FillPage, PageHeader } from '../../components/shell';
import { FormField } from '../../components/field';
import { TextArea } from '../../components/inputs';
import { useRun } from '../org/org-kit';
import { useSay } from '../ops/ops-kit';
import { PrcFrame } from './proctoring-shared';
import { CameraFrame } from './proctoring-kit';

export interface LiveIdReviewItem {
  id: string;
  candidate: string;
  test: string;
  /** Why it is here, in plain words (e.g. "Asked for a manual identity check"). */
  reason: string;
  since: string;
  status: 'pending' | 'refusal_proposed';
  /** A proposed refusal: who proposed it, why, and whether that was the person looking now. */
  proposal?: { by: string; reason: string; mine: boolean } | null;
  /** Answer 3222: a transient ID photo from the phone check-in, while the check is open; never stored. */
  photo?: string | null;
  /** manual (the candidate asked) or phone (the phone check-in, answer 3221: it may be asked again). */
  source?: string;
}

export interface LiveIdReview {
  state: 'loading' | 'ready' | 'error';
  onRetry: () => void;
  items: LiveIdReviewItem[];
  /** Absent: the person may look but not decide. */
  onClear?: (id: string, reason: string) => Promise<void>;
  onPropose?: (id: string, reason: string) => Promise<void>;
  onConfirm?: (id: string) => Promise<void>;
  onSendBack?: (id: string, reason: string) => Promise<void>;
  /** Answer 3221: a phone check-in whose photos can't be judged goes back to the candidate to take again. */
  onAskAgain?: (id: string, reason: string) => Promise<void>;
}

/** As the design: how long the candidate has been waiting ("6 min", "3 h", "2 days"). */
export const waiting = (iso: string, now = Date.now()) => {
  const m = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
  return m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h` : `${Math.floor(m / 1440)} day${m < 2880 ? '' : 's'}`;
};

export function LiveIdReviewQueueScreen({ live }: { live: LiveIdReview }) {
  const [sel, setSel] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const { busy, run, error, clearError } = useRun();
  const { done } = useSay();
  const item = live.items.find((x) => x.id === sel) ?? live.items[0] ?? null;
  // House rule: no disabled confirm buttons. A short reason is named under the field on click.
  const [tooShort, setTooShort] = useState(false);
  const short = reason.trim().length < 10;
  const act = (key: string, fn: () => Promise<void>, message: string, needsReason = true) => {
    if (needsReason && short) return setTooShort(true);
    setTooShort(false);
    void run(key, fn).then((ok) => {
      if (!ok) return;
      setReason('');
      setSel(null);
      done(message);
    });
  };
  if (live.state === 'error')
    return (
      <PrcFrame page="ID review queue">
        <ErrorState title="We couldn't load the ID review queue." onRetry={live.onRetry} />
      </PrcFrame>
    );
  return (
    <PrcFrame page="ID review queue">
      <FillPage>
        <PageHeader title="ID review" description={live.state === 'loading' ? 'Loading…' : "Identity checks wait here. The candidate sees 'A proctor is checking your ID' and is not refused."} />
        <FillBody label="ID review">
          {error && <InlineAlert tone="danger" title={error} actions={<Button size="sm" onClick={clearError}>Dismiss</Button>} />}
          {live.state === 'ready' && !item && <EmptyState title="No identity checks waiting." description="Manual identity checks candidates ask for appear here." />}
          {item && (
            <div className="yx-prc-split" data-wide-aside>
              <ul className="yx-prc-plain" aria-label="Waiting for ID review">
                {live.items.map((x) => (
                  <li key={x.id}>
                    <span className="yx-prc-stack" data-gap="sm">
                      <strong>{x.candidate}</strong>
                      <span className="yx-prc-small yx-prc-muted">
                        {x.status === 'refusal_proposed' ? 'Refusal proposed' : x.reason} · waiting {waiting(x.since)}
                      </span>
                    </span>
                    <Button variant="review" size="sm" aria-pressed={item.id === x.id} onClick={() => (setSel(x.id), setReason(''))}>
                      Review
                    </Button>
                  </li>
                ))}
              </ul>
              <section className="yx-prc-box" aria-label={`ID check for ${item.candidate}`}>
                {item.photo ? <CameraFrame kind="id" state="captured" src={item.photo} label="ID photo (deleted when you decide)" /> : null}
                <DescriptionList
                  items={[
                    { label: 'Test', value: item.test },
                    { label: 'Why', value: item.reason },
                    { label: 'Kept', value: 'Who checked, when, and the decision. ID photos and numbers are never kept.' },
                  ]}
                />
                {item.status === 'refusal_proposed' && item.proposal && (
                  <InlineAlert tone="warning" title={`${item.proposal.by} proposed refusing this check`}>
                    {item.proposal.reason}
                    {item.proposal.mine ? ' A second reviewer must confirm or send it back.' : ''}
                  </InlineAlert>
                )}
                {item.status === 'pending' && (live.onClear || live.onPropose) && (
                  <>
                    <FormField label="Reason" required rule="At least 10 characters." error={tooShort ? 'Write at least 10 characters.' : null}>
                      <TextArea value={reason} onChange={(v) => (setReason(v), setTooShort(false))} rows={2} placeholder="What you checked" />
                    </FormField>
                    <div className="yx-prc-row">
                      {live.onAskAgain && item.source === 'phone' && (
                        <Button loading={busy === 'again'} onClick={() => act('again', () => live.onAskAgain!(item.id, reason.trim()), 'Asked to take the photos again')}>
                          Ask again
                        </Button>
                      )}
                      {live.onPropose && (
                        <Button loading={busy === 'propose'} onClick={() => act('propose', () => live.onPropose!(item.id, reason.trim()), 'Refusal proposed: a second reviewer decides')}>
                          Propose refusal
                        </Button>
                      )}
                      {live.onClear && (
                        <Button variant="primary" icon={ShieldAlert} loading={busy === 'clear'} onClick={() => act('clear', () => live.onClear!(item.id, reason.trim()), 'Identity cleared')}>
                          Clear identity
                        </Button>
                      )}
                    </div>
                  </>
                )}
                {item.status === 'refusal_proposed' && item.proposal && !item.proposal.mine && (live.onConfirm || live.onSendBack) && (
                  <>
                    <FormField label="Reason to send back" rule="At least 10 characters, to send it back." error={tooShort ? 'Write at least 10 characters to send it back.' : null}>
                      <TextArea value={reason} onChange={(v) => (setReason(v), setTooShort(false))} rows={2} />
                    </FormField>
                    <div className="yx-prc-row">
                      {live.onSendBack && (
                        <Button loading={busy === 'back'} onClick={() => act('back', () => live.onSendBack!(item.id, reason.trim()), 'Sent back to the queue')}>
                          Send back
                        </Button>
                      )}
                      {live.onConfirm && (
                        <Button variant="danger" loading={busy === 'confirm'} onClick={() => act('confirm', () => live.onConfirm!(item.id), 'Refusal confirmed', false)}>
                          Confirm refusal
                        </Button>
                      )}
                    </div>
                  </>
                )}
              </section>
            </div>
          )}
        </FillBody>
      </FillPage>
    </PrcFrame>
  );
}
