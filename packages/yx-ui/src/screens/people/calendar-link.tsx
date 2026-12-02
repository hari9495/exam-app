import { useState } from 'react';
import { CalendarPlus, Copy } from 'lucide-react';
import { Button } from '../../components/button';
import { Card } from '../../components/shell';
import { EmptyState, ErrorState, InlineAlert, Skeleton } from '../../components/feedback';
import { FormField } from '../../components/field';
import { TextField } from '../../components/inputs';
import { ConfirmDialog } from '../../components/overlay';
import { Text } from '../../components/foundations';
import { useToastIfAny } from '../../components/notify';
import { formatDate } from '../../lib/format';
import { MePageFrame } from './people-kit';

// PPL-52 Me › Calendar link (tier 3 item 90, answer 2748): a private, read-only calendar feed (ICS) with my approved
// leave, my holidays, my 1:1s and the training sessions I am booked on, for Google Calendar, Outlook or Apple Calendar.
// The link is a secret: shown once when it is made; making a new one stops the old one at once; it can be turned off.

export interface LiveCalendarLink {
  state: 'ready' | 'loading' | 'error' | 'no-record';
  onRetry: () => void;
  /** The company allows calendar links (setting leave.calendar_feed, on by default). */
  enabled: boolean;
  /** My current link, if any (its secret is never shown again). */
  link: { createdAt: string } | null;
  /** Makes my link or a new one; resolves to the full link, shown once. */
  onMake: () => Promise<{ url: string; regenerated: boolean }>;
  onTurnOff: () => Promise<void>;
}

const WHAT = [
  'Approved leave, shown only as "On leave" (never the type or reason)',
  'Holidays of your location',
  'Your 1:1s with your manager or your team',
  'Training sessions you are booked on',
];

/** Design states (stories): none yet, on, just made (the link shown once), turned off by the company. */
type Sample = 'none' | 'on' | 'made' | 'company-off';
const SAMPLE_URL = 'https://api.example.test/api/v1/calendar-feed/org/user/secret-sample-link.ics';

export function CalendarLinkScreen({ phone, sample = 'none', live }: { phone?: boolean; sample?: Sample; live?: LiveCalendarLink }) {
  const toast = useToastIfAny();
  const [shown, setShown] = useState<string | null>(!live && sample === 'made' ? SAMPLE_URL : null);
  const [ask, setAsk] = useState<'new' | 'off' | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const state = live?.state ?? 'ready';
  const enabled = live ? live.enabled : sample !== 'company-off';
  const link = live ? live.link : sample === 'on' || sample === 'made' ? { createdAt: '2026-12-02T05:30:00Z' } : null;

  const make = async () => {
    if (!live) return void setShown(SAMPLE_URL);
    setBusy(true);
    setFailed(null);
    try {
      const out = await live.onMake();
      setShown(out.url);
      toast?.toast({ tone: 'success', title: out.regenerated ? 'New link made. The old link no longer works.' : 'Calendar link made', description: 'Copy it now: it is shown only this once.' });
    } catch (e) {
      setFailed(e instanceof Error && e.message ? e.message : 'The link was not made. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shown ?? '');
      toast?.toast({ tone: 'success', title: 'Link copied' });
    } catch {
      toast?.toast({ tone: 'error', title: 'Copy did not work. Select the link and copy it.' });
    }
  };

  const body =
    state === 'loading' ? (
      <Skeleton height={220} />
    ) : state === 'error' ? (
      <ErrorState title="We couldn't load your calendar link." description="Try again in a moment." onRetry={live?.onRetry} />
    ) : state === 'no-record' ? (
      <EmptyState title="You have no employee record here." description="A calendar link shows your own leave, holidays and 1:1s, so it needs one. Ask HR to link your login." />
    ) : !enabled ? (
      <EmptyState title="Your company has turned calendar links off." description="Any link you made has stopped working. HR can turn calendar links back on in Settings › Leave types." />
    ) : (
      <Card title="Your private calendar link">
        <div className="yx-ppl__stack">
          <Text as="p">Add these to Google Calendar, Outlook or Apple Calendar. Your calendar app reads the link about once an hour. It is read-only.</Text>
          <ul className="yx-ppl__bullets" aria-label="What the link shows">
            {WHAT.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
          <InlineAlert tone="warning" title="Keep the link to yourself">
            Anyone who has the link sees these items. If you shared it by mistake, make a new link: the old one stops at once.
          </InlineAlert>
          {failed && <InlineAlert tone="danger" title={failed} />}
          {shown ? (
            <>
              <FormField label="Your link" helper="Shown only now. In your calendar app, add a calendar from a URL (subscribe) and paste it.">
                <TextField value={shown} readOnly onFocus={(e) => e.currentTarget.select()} />
              </FormField>
              <div className="yx-ppl__row">
                <Button variant="primary" icon={Copy} fullWidth={phone} onClick={() => void copy()}>
                  Copy link
                </Button>
              </div>
            </>
          ) : link ? (
            <Text as="p">{`Your link is on. Made on ${formatDate(new Date(link.createdAt))}.`}</Text>
          ) : null}
          {link || shown ? (
            <div className="yx-ppl__row">
              <Button fullWidth={phone} loading={busy} onClick={() => setAsk('new')}>
                Make a new link
              </Button>
              <Button variant="danger" fullWidth={phone} onClick={() => setAsk('off')}>
                Turn link off
              </Button>
            </div>
          ) : (
            <div className="yx-ppl__row">
              <Button variant="primary" icon={CalendarPlus} fullWidth={phone} loading={busy} onClick={() => void make()}>
                Make my link
              </Button>
            </div>
          )}
        </div>
      </Card>
    );

  return (
    <MePageFrame phone={phone} active="Calendar link" title="Calendar link" description={phone ? undefined : 'Your own leave, holidays, 1:1s and training in your calendar app.'}>
      {body}
      <ConfirmDialog
        open={ask === 'new'}
        onOpenChange={(o) => !o && setAsk(null)}
        title="Make a new link?"
        consequence="Your current link stops working at once. Add the new link to your calendar app."
        confirmLabel="Make a new link"
        onConfirm={async () => {
          setAsk(null);
          await make();
        }}
      />
      <ConfirmDialog
        open={ask === 'off'}
        onOpenChange={(o) => !o && setAsk(null)}
        destructive
        title="Turn your calendar link off?"
        consequence="It stops working at once and your calendar app gets no more updates. You can make a new link later."
        confirmLabel="Turn link off"
        onConfirm={async () => {
          if (live) await live.onTurnOff();
          setShown(null);
          setAsk(null);
          toast?.toast({ tone: 'success', title: 'Calendar link turned off' });
        }}
      />
    </MePageFrame>
  );
}
