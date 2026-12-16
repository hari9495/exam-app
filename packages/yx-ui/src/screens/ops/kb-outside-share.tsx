import { useState } from 'react';
import '../platform-b/platform-b.css';
import { Button } from '../../components/button';
import { EmptyState, ErrorState, InlineAlert } from '../../components/feedback';
import { FormField } from '../../components/field';
import { PasswordField, TextField } from '../../components/inputs';
import { useToast } from '../../components/notify';
import { Drawer } from '../../components/drawer';
import { Segment } from '../../components/segment';
import { Card, PageHeader } from '../../components/shell';
import { Text } from '../../components/foundations';
import { formatDate } from '../../lib/format';
import { errorText } from '../org/org-kit';
import { MessageBody } from '../desk/desk-kit';

/** Answer 3310 (1): an outside link to one published help article or policy (1, 7 or 30 days; password or email code). */
export type ShareGate = 'password' | 'email';
export type ShareDays = 1 | 7 | 30;
export interface OutsideLink {
  id: string;
  gate: ShareGate;
  /** Masked, e.g. a••••@firm.test, for an email-code link. */
  email: string | null;
  expiresAt: string;
  opens: number;
  lastOpenedAt: string | null;
  createdAt: string;
  mine: boolean;
}
export interface LiveOutsideShare {
  /** The company's longest link (Help settings). */
  maxDays: number;
  links: OutsideLink[] | null;
  onCreate: (input: { days: ShareDays; password?: string; email?: string }) => Promise<{ url: string; expiresAt: string }>;
  onStop: (id: string) => Promise<unknown>;
}

const DAYS: ShareDays[] = [1, 7, 30];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The "Share outside" card shown with an article or policy to the people who write them. */
export function OutsideShareCard({ share, what }: { share: LiveOutsideShare; what: 'article' | 'policy' }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [stopping, setStopping] = useState<string | null>(null);
  const stop = async (id: string) => {
    setStopping(id);
    try {
      await share.onStop(id);
      toast({ tone: 'success', title: 'Link stopped', description: 'It no longer opens, from now on.' });
    } catch (e) {
      toast({ tone: 'error', title: errorText(e) });
    } finally {
      setStopping(null);
    }
  };
  return (
    <div className="yxp-stack">
      <Text tone="muted">Share this {what} with someone outside the company. The link opens only with a password or an emailed code, and every open is recorded.</Text>
      {share.links?.length ? (
        <ul className="yxp-stack" aria-label="Links that work now">
          {share.links.map((l) => (
            <li key={l.id} className="yxp-row yxp-row--between">
              <Text>
                {l.gate === 'email' ? `Code to ${l.email}` : 'Password'} · until {formatDate(new Date(l.expiresAt))} · opened {l.opens} time{l.opens === 1 ? '' : 's'}
              </Text>
              <Button size="sm" loading={stopping === l.id} onClick={() => void stop(l.id)}>
                Stop sharing
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <div>
        <Button onClick={() => setOpen(true)}>Share outside</Button>
      </div>
      {open && <ShareDrawer share={share} what={what} onClose={() => setOpen(false)} />}
    </div>
  );
}

function ShareDrawer({ share, what, onClose }: { share: LiveOutsideShare; what: string; onClose: () => void }) {
  const { toast } = useToast();
  const allowed = DAYS.filter((d) => d <= share.maxDays);
  const [days, setDays] = useState<ShareDays>(allowed[allowed.length - 1] ?? 1);
  const [gate, setGate] = useState<ShareGate>('password');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [made, setMade] = useState<{ url: string; expiresAt: string } | null>(null);
  const passwordBad = gate === 'password' && (password.length < 10 || password.length > 128) ? 'Use 10 to 128 characters' : null;
  const emailBad = gate === 'email' && !EMAIL.test(email.trim()) ? 'Enter the email address of the person you share with' : null;
  const create = async () => {
    setTried(true);
    if (passwordBad || emailBad) return;
    setBusy(true);
    setFailed(null);
    try {
      setMade(await share.onCreate({ days, ...(gate === 'password' ? { password } : { email: email.trim() }) }));
      toast({ tone: 'success', title: 'Link made', description: 'Copy it now: it is shown only once.' });
    } catch (e) {
      setFailed(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(made!.url);
      toast({ tone: 'success', title: 'Link copied' });
    } catch {
      toast({ tone: 'error', title: 'Copy did not work. Select the link and copy it.' });
    }
  };
  return (
    <Drawer
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Share this ${what} outside`}
      description="Only the published text is shared: no files and no people's details."
      dirty={!made && (password !== '' || email !== '')}
      footer={
        made ? (
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        ) : (
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" loading={busy} onClick={() => void create()}>
              Make link
            </Button>
          </>
        )
      }
    >
      {made ? (
        <div className="yxp-stack">
          <InlineAlert tone="info" title="Copy the link now">
            It is shown only once and works until {formatDate(new Date(made.expiresAt))}. {gate === 'password' ? 'Send the password separately, not in the same message.' : 'The person gets a code by email when they open it.'}
          </InlineAlert>
          <FormField id="share-url" label="Link">
            <TextField value={made.url} readOnly onFocus={(e) => e.currentTarget.select()} />
          </FormField>
          <div>
            <Button onClick={() => void copy()}>Copy link</Button>
          </div>
        </div>
      ) : (
        <div className="yxp-stack">
          {failed && <InlineAlert tone="danger" title={failed} />}
          <FormField id="share-days" label="The link works for" helper={share.maxDays < 30 ? `Your company allows at most ${share.maxDays} day${share.maxDays === 1 ? '' : 's'}.` : undefined}>
            <Segment label="The link works for" value={days} onChange={(v) => setDays(v)} options={allowed.map((d) => ({ value: d, label: d === 1 ? '1 day' : `${d} days` }))} />
          </FormField>
          <FormField id="share-gate" label="It opens with">
            <Segment
              label="It opens with"
              value={gate}
              onChange={(v) => setGate(v)}
              options={[
                { value: 'password', label: 'A password' },
                { value: 'email', label: 'A code by email' },
              ]}
            />
          </FormField>
          {gate === 'password' ? (
            <FormField id="share-password" label="Password" helper="At least 10 characters. Send it separately." error={tried ? passwordBad : null}>
              <PasswordField value={password} onChange={setPassword} maxLength={128} autoComplete="new-password" />
            </FormField>
          ) : (
            <FormField id="share-email" label="Their email" helper="Only this address gets the code." error={tried ? emailBad : null}>
              <TextField type="email" value={email} onChange={setEmail} maxLength={320} />
            </FormField>
          )}
        </div>
      )}
    </Drawer>
  );
}

/** What the visitor sees before opening. */
export interface ShareGateView {
  title: string;
  gate: ShareGate;
  email: string | null;
  expiresAt: string;
}
export interface SharedItem {
  title: string;
  bodyHtml: string;
  kind: 'article' | 'policy';
  expiresAt: string;
}
export interface SharedItemProps {
  state: 'loading' | 'ready' | 'not-found' | 'error';
  view: ShareGateView | null;
  onCode: () => Promise<unknown>;
  onOpen: (proof: { password?: string; code?: string }) => Promise<SharedItem>;
}

/** Answer 3310 (1): the outsider's page (no sign-in): password or emailed code, then the published text, read-only. */
export function SharedItemScreen({ state, view, onCode, onOpen }: SharedItemProps) {
  const [item, setItem] = useState<SharedItem | null>(null);
  const [secret, setSecret] = useState('');
  const [sent, setSent] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  if (state === 'loading') return <main className="yxp-webform" aria-busy="true" />;
  if (state === 'not-found') return <main className="yxp-webform"><EmptyState title="This link has expired or was stopped." description="Ask the person who shared it for a new one." /></main>;
  if (state === 'error' || !view) return <main className="yxp-webform"><ErrorState title="We couldn't open this link." description="Reload the page in a minute." /></main>;
  if (item)
    return (
      <main className="yxp-webform">
        <div className="yxp-stack">
          <PageHeader title={item.title} description={`Shared with you until ${formatDate(new Date(item.expiresAt))}. Please don't pass it on.`} />
          <Card>
            <MessageBody html={item.bodyHtml} />
          </Card>
        </div>
      </main>
    );
  const isCode = view.gate === 'email';
  const bad = isCode ? (/^\d{6}$/.test(secret) ? null : 'Enter the 6-digit code') : secret ? null : 'Enter the password';
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setFailed(null);
    try {
      await fn();
    } catch (e) {
      setFailed(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const open = () => {
    setTried(true);
    if (bad) return;
    void run(async () => setItem(await onOpen(isCode ? { code: secret } : { password: secret })));
  };
  return (
    <main className="yxp-webform">
      <div className="yxp-stack">
        <PageHeader title={view.title} description={isCode ? `Shared with ${view.email}. We email a code there to open it.` : 'Enter the password you were given to open it.'} />
        <Card>
          <div className="yxp-stack">
            {failed && <InlineAlert tone="danger" title={failed} />}
            {isCode && !sent ? (
              <div>
                <Button variant="primary" loading={busy} onClick={() => void run(async () => (await onCode(), setSent(true)))}>
                  Email me a code
                </Button>
              </div>
            ) : (
              <>
                {isCode && <InlineAlert tone="info" title={`Code sent to ${view.email}`}>It works for 5 minutes.</InlineAlert>}
                <FormField id="share-secret" label={isCode ? 'Code' : 'Password'} error={tried ? bad : null}>
                  {isCode ? (
                    <TextField value={secret} onChange={setSecret} inputMode="numeric" autoComplete="one-time-code" maxLength={6} />
                  ) : (
                    <PasswordField value={secret} onChange={setSecret} maxLength={128} autoComplete="off" />
                  )}
                </FormField>
                <div>
                  <Button variant="primary" loading={busy} onClick={open}>
                    Open
                  </Button>
                </div>
              </>
            )}
            <Text tone="muted">This link works until {formatDate(new Date(view.expiresAt))}.</Text>
          </div>
        </Card>
      </div>
    </main>
  );
}
