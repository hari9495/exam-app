import { type CSSProperties, type ReactNode, createContext, useContext, useEffect, useState } from 'react';
import { LogOut, Send } from 'lucide-react';
import { Button } from '../../components/button';
import { EmptyState, InlineAlert } from '../../components/feedback';
import { FormField, useTooEarly } from '../../components/field';
import { useToast } from '../../components/notify';
import { CodeField, TextArea, TextField } from '../../components/inputs';
import { Select } from '../../components/select';
import { Segment } from '../../components/segment';
import { Card } from '../../components/shell';
import { RichTextEditor, richTextIsEmpty, richTextLength, richTextPlain } from '../../components/editor';
import { useRun } from '../org/org-kit';
import { DeskPage, MessageBody, StatusBadge, browserTimeZone, when } from './desk-kit';
import { BannerList } from './help';
import { ReadingAidsCard, ReadingAidsFrame, useReadingAids } from './reading-aids';
import { ArticleDrawer, DeskClosedNotice, RateTicketCard, SuggestList, useSuggestions, type KbArticleView, type KbSuggestion } from './help-kb';
import { RaiseFields, RequesterFields, fieldErrorsOf, raiseFieldValues } from './ticket-fields';
import type { Answers } from '../../lib/forms';
import type { LoadState, PortalHome, PortalMe, PortalRaiseInput, PortalTicket, PortalTicketRow } from './types';

// The outside help page (§9.3, US-G-021): a company's customers sign in with a 6-digit email code (no password, no
// YukthiX account), follow their tickets and raise new ones. With open requests on, anyone may ask without an account
// and confirms the request by opening a link we email. Works at phone width.

export interface PortalScreenProps {
  state: LoadState | 'not-found';
  onRetry?: () => void;
  home: PortalHome | null;
  /** Signed in: the person, their tickets and, when one is open, that ticket. */
  me: PortalMe | null;
  tickets: PortalTicketRow[];
  ticket: PortalTicket | null;
  ticketState?: LoadState;
  /** A success line to show once, e.g. "Ticket CS-1004 is open." */
  notice?: string | null;
  timeZone?: string;
  onSendCode: (email: string) => Promise<void>;
  onVerify: (email: string, code: string) => Promise<void>;
  onAsk: (input: PortalRaiseInput & { name: string; email: string }) => Promise<void>;
  onMeToo: (id: string) => Promise<unknown>;
  onRaise: (input: PortalRaiseInput) => Promise<{ id: string; number: string }>;
  onOpenTicket: (id: string) => void;
  onBack: () => void;
  onReply: (text: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  /** Batch 4: help articles (public ones before sign-in; the desk's own after), suggestions while typing. */
  kb?: PortalKbProps;
  /** SD-1.26: rate a solved ticket. */
  onRate?: (score: number, comment?: string, reason?: string) => Promise<unknown>;
  /** SD-1.30: ask for a copy of one's data, or its erasure. */
  privacy?: { requests: { id: string; kind: string; status: string; createdAt: string; decisionNote: string | null }[]; onAsk: (kind: 'access' | 'erasure', note?: string) => Promise<unknown>; onDownload: (id: string) => Promise<void> };
}

export interface PortalKbProps {
  onSearch: (q: string) => Promise<KbSuggestion[]>;
  onArticle: (number: number, language?: string) => Promise<KbArticleView>;
  onFeedback: (articleId: string, helpful: boolean) => Promise<unknown>;
  onSolved: (articleId: string) => Promise<unknown>;
  /** Opened from a link (?article=12). */
  openNumber?: number | null;
}

const ACCENT = /^#[0-9a-fA-F]{6}$/;
type Origin = Pick<PortalRaiseInput, 'originArticleId' | 'originQuery'>;
/** Answer 1647: what the person read or searched in "Find an answer" before raising, for the raise forms. */
const OriginCtx = createContext<Origin>({});

export function PortalScreen(props: PortalScreenProps) {
  const [aids, setAids] = useReadingAids();
  const h = props.home;
  const style = h?.portal.accentColour && ACCENT.test(h.portal.accentColour) ? ({ '--yx-portal-accent': h.portal.accentColour } as CSSProperties) : undefined;
  const { busy, run } = useRun();
  const [origin, setOrigin] = useState<Origin>({});
  let body: ReactNode;
  if (props.state === 'not-found') body = <EmptyState title="No such help page" description="Check the web address, or ask the company for the right link." />;
  else if (props.state !== 'ready' || !h) body = <DeskPage state={props.state} onRetry={props.onRetry} what="this help page">{null}</DeskPage>;
  else if (!props.me) body = <PortalSignIn {...props} home={h} />;
  else if (props.ticket || props.ticketState) body = <PortalTicketView {...props} />;
  else body = <PortalHomeView {...props} home={h} me={props.me} />;
  return (
    <ReadingAidsFrame value={h?.portal.readingAids ? aids : { font: false, mask: false, large: false, focus: false }}>
      <div className="yx-desk-portal" style={style}>
        <header className="yx-desk-portal__bar">
          <span className="yx-desk-portal__brand">
            <span className="yx-desk-portal__company">{h?.company ?? 'Help'}</span>
            {h && <span className="yx-ops-muted">{h.portal.name}</span>}
          </span>
          {props.me && (
            <Button size="sm" icon={LogOut} loading={busy === 'out'} onClick={() => void run('out', props.onSignOut)}>
              Sign out
            </Button>
          )}
        </header>
        <main className="yx-desk-portal__main">
          {props.kb && props.state === 'ready' && h && !props.ticket && !props.ticketState && <PortalKbCard kb={props.kb} onOrigin={setOrigin} />}
          <OriginCtx.Provider value={origin}>{body}</OriginCtx.Provider>
          {h?.portal.readingAids && <ReadingAidsCard value={aids} onChange={setAids} />}
        </main>
      </div>
    </ReadingAidsFrame>
  );
}

/** "Find an answer": search the help articles; an article opens in a side panel with "This solved it". */
function PortalKbCard({ kb, onOrigin }: { kb: PortalKbProps; onOrigin: (o: Origin) => void }) {
  const [q, setQ] = useState('');
  const query = (): Origin => (q.trim() ? { originQuery: q.trim().slice(0, 200) } : {});
  useEffect(() => onOrigin(query()), [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const found = useSuggestions(q, kb.onSearch);
  const [article, setArticle] = useState<KbArticleView | null>(null);
  const open = (n: number, lang?: string) => void kb.onArticle(n, lang).then(setArticle, () => setArticle(null));
  useEffect(() => {
    if (kb.openNumber) open(kb.openNumber);
    // Only when the link changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kb.openNumber]);
  return (
    <Card title="Find an answer">
      <div className="yx-ops-stack" data-gap="sm">
        <FormField label="Search help articles" hideLabel>
          <TextField value={q} onChange={setQ} placeholder="Search help articles" maxLength={100} />
        </FormField>
        {q.trim().length >= 3 && !found.length && <p className="yx-ops-muted">No article matches. Ask us below.</p>}
        <SuggestList items={found} onOpen={(a) => open(a.number)} />
      </div>
      {article && (
        <ArticleDrawer
          open
          onOpenChange={(o) => !o && setArticle(null)}
          article={article}
          onLanguage={(l) => open(article.number, l)}
          onFeedback={(h) => kb.onFeedback(article.id, h)}
          onSolved={() => kb.onSolved(article.id)}
          onStillNeedHelp={() => {
            onOrigin({ ...query(), originArticleId: article.id });
            setArticle(null);
          }}
        />
      )}
    </Card>
  );
}

/** Team, topic, product, subject and details: shared by "Ask without an account" and the signed-in raise form. */
function usePortalRaiseForm(desks: PortalHome['desks'], onSuggest: ((q: string) => Promise<KbSuggestion[]>) | undefined, idp: string, before: { fieldId: string; message: string }[] = []) {
  const [deskId, setDeskId] = useState<string | null>(desks.length === 1 ? desks[0].id : null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [productId, setProductId] = useState<string | null>(null);
  const [subject, setSubject] = useState('');
  const [details, setDetails] = useState('');
  // Answer 1842: the team's fields everyone sees.
  const [fieldValues, setFieldValues] = useState<Answers>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const desk = desks.find((d) => d.id === deskId);
  const origin = useContext(OriginCtx);
  const suggestions = useSuggestions(`${subject} ${richTextPlain(details).slice(0, 200)}`, onSuggest);
  const early = useTooEarly([
    ...before,
    ...(deskId ? [] : [{ fieldId: `${idp}-team`, message: 'Choose a team.' }]),
    ...(subject.trim() ? [] : [{ fieldId: `${idp}-subject`, message: 'Write a subject.' }]),
    ...(richTextIsEmpty(details) ? [{ fieldId: `${idp}-details`, message: 'Say what you need help with.' }] : []),
    ...(richTextLength(details) > 20000 ? [{ fieldId: `${idp}-details`, message: 'Keep the details to 20,000 characters.' }] : []),
  ]);
  return {
    /** True when something is missing (now shown, focus on the first); the caller stops there. */
    stop: early.stop,
    errorOf: early.errorOf,
    input: (): PortalRaiseInput => {
      const fields = raiseFieldValues(desk?.fields, fieldValues);
      return { deskId: deskId!, ...(categoryId ? { categoryId } : {}), ...(productId ? { productId } : {}), subject: subject.trim(), description: details, ...origin, ...(fields ? { fields } : {}) };
    },
    /** Shows the server's per-field messages of a refused raise (400 FIELD_ERRORS). */
    refused: (e: unknown) => setFieldErrors(fieldErrorsOf(e) ?? {}),
    clear: () => {
      setSubject('');
      setDetails('');
      setFieldValues({});
      setFieldErrors({});
      early.reset();
    },
    fields: (
      <>
        {desks.length > 1 && (
          <FormField id={`${idp}-team`} label="Team" required error={early.errorOf(`${idp}-team`)}>
            <Select
              value={deskId}
              onChange={(v) => {
                setDeskId(v);
                setCategoryId(null);
                setProductId(null);
                setFieldValues({});
                setFieldErrors({});
              }}
              options={desks.map((d) => ({ value: d.id, label: d.name }))}
              placeholder="Choose a team"
            />
          </FormField>
        )}
        {desk?.closed && <DeskClosedNotice closed={desk.closed} />}
        {desk && desk.categories.length > 0 && (
          <FormField label="What is it about?" optional>
            <Select value={categoryId} onChange={setCategoryId} clearable options={desk.categories.map((c) => ({ value: c.id, label: c.parentId ? `· ${c.name}` : c.name }))} placeholder="Choose a topic" />
          </FormField>
        )}
        {desk && desk.products.length > 0 && (
          <FormField label="Product" optional>
            <Select value={productId} onChange={setProductId} clearable options={desk.products.map((p) => ({ value: p.id, label: p.name }))} placeholder="Choose a product" />
          </FormField>
        )}
        <FormField id={`${idp}-subject`} label="Subject" required error={early.errorOf(`${idp}-subject`)}>
          <TextField value={subject} onChange={setSubject} maxLength={200} />
        </FormField>
        <SuggestList items={suggestions} />
        <RaiseFields key={deskId ?? ''} fields={desk?.fields} values={fieldValues} onChange={setFieldValues} errors={fieldErrors} />
        <FormField id={`${idp}-details`} label="Details" required error={early.errorOf(`${idp}-details`)} helper="Dates, error messages and steps help us answer faster.">
          <RichTextEditor value={details} onChange={setDetails} mergeFields={[]} />
        </FormField>
      </>
    ),
  };
}

export function PortalSignIn(props: PortalScreenProps & { home: PortalHome }) {
  const h = props.home;
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [asking, setAsking] = useState(false);
  const [askName, setAskName] = useState('');
  const [askEmail, setAskEmail] = useState('');
  const [asked, setAsked] = useState(false);
  const form = usePortalRaiseForm(h.desks, props.kb?.onSearch, 'ask', [
    ...(askName.trim() ? [] : [{ fieldId: 'ask-name', message: 'Write your name.' }]),
    ...(askEmail.includes('@') ? [] : [{ fieldId: 'ask-email', message: 'Enter your email, like name@company.com.' }]),
  ]);
  const emailEarly = useTooEarly(email.includes('@') ? [] : [{ fieldId: 'portal-email', message: 'Enter your email, like name@company.com.' }]);
  const codeEarly = useTooEarly(code.length === 6 ? [] : [{ fieldId: 'portal-code', message: 'Enter the 6-digit code from the email.' }]);
  const { busy, error, run } = useRun();
  return (
    <>
      <Card title={h.portal.loginTitle || `Get help from ${h.company}`}>
        <div className="yx-ops-stack">
          {h.portal.loginText && <p>{h.portal.loginText}</p>}
          {error && <InlineAlert tone="danger">{error}</InlineAlert>}
          {step === 'email' ? (
            <>
              <FormField id="portal-email" label="Your email" required error={emailEarly.errorOf('portal-email')} helper="We send a 6-digit code. No password needed.">
                <TextField type="email" autoComplete="email" value={email} onChange={setEmail} maxLength={254} />
              </FormField>
              <div className="yx-ops-row">
                <Button variant="primary" loading={busy === 'send'} onClick={() => !emailEarly.stop() && void run('send', async () => { await props.onSendCode(email.trim().toLowerCase()); setStep('code'); })}>
                  Send me a code
                </Button>
              </div>
            </>
          ) : (
            <>
              <InlineAlert tone="info">If this email can use the help page, a 6-digit code is on its way.</InlineAlert>
              <FormField id="portal-code" label="6-digit code" required error={codeEarly.errorOf('portal-code')} helper={`Sent to ${email}.`}>
                <CodeField value={code} onChange={setCode} />
              </FormField>
              <div className="yx-ops-row">
                <Button variant="primary" loading={busy === 'verify'} onClick={() => !codeEarly.stop() && void run('verify', () => props.onVerify(email.trim().toLowerCase(), code))}>
                  Sign in
                </Button>
                <Button onClick={() => { setStep('email'); setCode(''); }}>Use another email</Button>
                <Button loading={busy === 'send'} onClick={() => void run('send', () => props.onSendCode(email.trim().toLowerCase()))}>
                  Send a new code
                </Button>
              </div>
            </>
          )}
        </div>
      </Card>
      {h.portal.openRequests && (
        <Card title="Ask without an account">
          {asked ? (
            <InlineAlert tone="info" title="Check your email">
              Check your email and open the link to send your request.
            </InlineAlert>
          ) : !asking ? (
            <div className="yx-ops-stack" data-gap="sm">
              <p className="yx-ops-muted">No account? Send us a request. We email you a link to confirm it is you.</p>
              <div className="yx-ops-row">
                <Button onClick={() => setAsking(true)}>Ask without an account</Button>
              </div>
            </div>
          ) : (
            <div className="yx-ops-stack">
              <FormField id="ask-name" label="Your name" required error={form.errorOf('ask-name')}>
                <TextField value={askName} onChange={setAskName} maxLength={100} autoComplete="name" />
              </FormField>
              <FormField id="ask-email" label="Your email" required error={form.errorOf('ask-email')}>
                <TextField type="email" value={askEmail} onChange={setAskEmail} maxLength={254} autoComplete="email" />
              </FormField>
              {form.fields}
              <div className="yx-ops-row">
                <Button
                  variant="primary"
                  icon={Send}
                  loading={busy === 'ask'}
                  onClick={() =>
                    !form.stop() &&
                    void run('ask', async () => {
                      await props.onAsk({ ...form.input(), name: askName.trim(), email: askEmail.trim().toLowerCase() }).catch((e: unknown) => {
                        form.refused(e);
                        throw e;
                      });
                      setAsked(true);
                    })
                  }
                >
                  Send request
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}
    </>
  );
}

export function PortalHomeView(props: PortalScreenProps & { home: PortalHome; me: PortalMe }) {
  const [show, setShow] = useState<'open' | 'all'>('open');
  const [raising, setRaising] = useState(false);
  const { toast } = useToast();
  const form = usePortalRaiseForm(props.home.desks, props.kb?.onSearch, 'raise');
  const { busy, error, run } = useRun();
  const tz = props.timeZone || browserTimeZone();
  const rows = props.tickets.filter((t) => show === 'all' || !['solved', 'closed'].includes(t.systemState));
  return (
    <>
      <p className="yx-ops-muted">
        Signed in as {props.me.name || props.me.email}
        {props.me.account ? ` · ${props.me.account}` : ''}
      </p>
      {props.notice && <InlineAlert tone="info">{props.notice}</InlineAlert>}
      <BannerList banners={props.home.banners} onMeToo={props.onMeToo} />
      <Card title="My tickets" actions={<Segment label="Which tickets" options={[{ value: 'open', label: 'Open' }, { value: 'all', label: 'All' }]} value={show} onChange={setShow} />}>
        {rows.length === 0 ? (
          <EmptyState compact title={show === 'open' ? 'You have no open tickets.' : 'You have no tickets yet.'} />
        ) : (
          <ul className="yx-ops-list" aria-label="My tickets">
            {rows.map((t) => (
              <li key={t.id} className="yx-ops-list__item">
                <span className="yx-ops-list__main">
                  <button type="button" className="yx-desk-link" onClick={() => props.onOpenTicket(t.id)}>
                    {t.subject}
                  </button>
                  <span className="yx-ops-list__sub">
                    <span className="yx-ops-mono">{t.number}</span> · raised {when(t.createdAt, tz)}
                    {!t.mine && t.raisedBy ? ` · raised by ${t.raisedBy}` : ''}
                  </span>
                </span>
                <StatusBadge label={t.status} state={t.systemState} />
              </li>
            ))}
          </ul>
        )}
        <p className="yx-ops-muted">Times are in your time zone: {tz}.</p>
      </Card>
      <Card title="Ask for help">
        {!raising ? (
          <div className="yx-ops-row">
            <Button variant="primary" onClick={() => setRaising(true)}>
              Raise a ticket
            </Button>
          </div>
        ) : (
          <div className="yx-ops-stack">
            {error && <InlineAlert tone="danger" title="The ticket was not raised">{error}</InlineAlert>}
            {form.fields}
            <div className="yx-ops-row">
              <Button onClick={() => setRaising(false)}>Cancel</Button>
              <Button
                variant="primary"
                icon={Send}
                loading={busy === 'raise'}
                onClick={() =>
                  !form.stop() &&
                  void run('raise', async () => {
                    const r = await props.onRaise(form.input()).catch((e: unknown) => {
                      form.refused(e);
                      throw e;
                    });
                    toast({ tone: 'success', title: `Ticket ${r.number} is open`, description: 'The team will reply here.' });
                    form.clear();
                    setRaising(false);
                  })
                }
              >
                Send
              </Button>
            </div>
          </div>
        )}
      </Card>
      {props.privacy && <PrivacyRequestCard {...props.privacy} />}
    </>
  );
}

/** SD-1.30: a copy of my data, or its erasure (the company decides; a copy is downloaded here once ready). */
export function PrivacyRequestCard({ requests, onAsk, onDownload }: NonNullable<PortalScreenProps['privacy']>) {
  const [kind, setKind] = useState<'access' | 'erasure'>('access');
  const { busy, error, run } = useRun();
  return (
    <Card title="My data">
      <div className="yx-ops-stack" data-gap="sm">
        {error && <InlineAlert tone="danger">{error}</InlineAlert>}
        <Segment label="What do you want?" options={[{ value: 'access', label: 'A copy of my data' }, { value: 'erasure', label: 'Delete my data' }]} value={kind} onChange={setKind} />
        {kind === 'erasure' && <p className="yx-ops-muted">Your words and files are removed from your tickets; the tickets stay as facts. The company may keep data the law asks it to keep.</p>}
        <div className="yx-ops-row">
          <Button loading={busy === 'ask'} onClick={() => void run('ask', () => onAsk(kind))}>
            Send request
          </Button>
        </div>
        {requests.length > 0 && (
          <ul className="yx-ops-list" aria-label="My requests">
            {requests.map((r) => (
              <li key={r.id} className="yx-ops-list__item">
                <span className="yx-ops-list__main">
                  <span>{r.kind === 'access' ? 'A copy of my data' : 'Delete my data'}</span>
                  <span className="yx-ops-list__sub">
                    {r.status === 'open' ? 'Waiting for the company' : r.status === 'done' ? 'Done' : 'Refused'}
                    {r.decisionNote ? ` · ${r.decisionNote}` : ''}
                  </span>
                </span>
                {r.kind === 'access' && r.status === 'done' && (
                  <Button size="sm" loading={busy === r.id} onClick={() => void run(r.id, () => onDownload(r.id))}>
                    Download
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

const WHO = { agent: 'Support team', requester: 'You', system: 'Update' } as const;

export function PortalTicketView(props: PortalScreenProps) {
  const t = props.ticket;
  const [text, setText] = useState('');
  const { busy, error, run } = useRun();
  const replyEarly = useTooEarly(text.trim() ? [] : [{ fieldId: 'portal-reply', message: 'Write your reply.' }]);
  const tz = props.timeZone || browserTimeZone();
  return (
    <>
      <div className="yx-ops-row">
        <Button onClick={props.onBack}>Back to my tickets</Button>
      </div>
      {!t ? (
        <DeskPage state={props.ticketState === 'ready' ? 'loading' : (props.ticketState ?? 'loading')} what="this ticket">
          {null}
        </DeskPage>
      ) : (
        <>
          <Card title={t.subject}>
            <div className="yx-ops-stack" data-gap="sm">
              <span className="yx-ops-row">
                <span className="yx-ops-mono">{t.number}</span>
                <StatusBadge label={t.status} state={t.systemState} />
              </span>
              <p className="yx-ops-muted">
                {t.desk} · raised {when(t.createdAt, tz)}
                {!t.mine && t.raisedBy ? ` by ${t.raisedBy}` : ''}
              </p>
              {t.resolveBy && <p>We aim to resolve it by {when(t.resolveBy, tz)} ({tz}).</p>}
            </div>
          </Card>
          <Card title="Conversation">
            <ol className="yx-ops-conv" aria-label="Conversation">
              {t.messages.map((m) => (
                <li key={m.id} className="yx-ops-msg" data-kind={m.mine ? 'mine' : undefined}>
                  <span className="yx-ops-msg__meta">
                    <span className="yx-ops-msg__who">{m.mine ? 'You' : m.side === 'agent' ? `${m.author} · ${WHO.agent}` : m.side === 'system' ? WHO.system : m.author}</span>
                    <span>{when(m.createdAt, tz)}</span>
                  </span>
                  <MessageBody html={m.bodyHtml} />
                </li>
              ))}
            </ol>
            {t.files.length > 0 && <p className="yx-ops-muted">Files on this ticket: {t.files.map((f) => f.fileName).join(', ')}</p>}
          </Card>
          {(t.deskFields ?? []).length > 0 && (
            <Card title="Details">
              <RequesterFields fields={t.deskFields} />
            </Card>
          )}
          {props.onRate && (t.canRate || t.rating) && <RateTicketCard rating={t.rating ?? null} reasons={t.ratingReasons} onRate={props.onRate} />}
          {t.canReply ? (
            <Card title="Reply">
              <div className="yx-ops-stack">
                {error && <InlineAlert tone="danger" title="Your reply was not sent">{error}</InlineAlert>}
                <FormField id="portal-reply" label="Your reply" hideLabel error={replyEarly.errorOf('portal-reply')}>
                  <TextArea value={text} onChange={setText} rows={4} maxLength={20000} placeholder="Write to the support team" />
                </FormField>
                <div className="yx-ops-row">
                  <Button variant="primary" icon={Send} loading={busy === 'reply'} onClick={() => !replyEarly.stop() && void run('reply', async () => { await props.onReply(text.trim()); setText(''); replyEarly.reset(); })}>
                    Send reply
                  </Button>
                </div>
              </div>
            </Card>
          ) : (
            <InlineAlert tone="info" title="This ticket is closed">
              Raise a new ticket if you still need help.
            </InlineAlert>
          )}
        </>
      )}
    </>
  );
}
