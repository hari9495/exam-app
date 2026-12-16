// HLP-01 Help centre, live (round 1 of the Helpdesk design wiring): the designed screen in helpdesk.tsx renders this
// when the page passes `live`. Same layout as the design (Find an answer, the resolved-ticket card, My tickets, the
// assistant rail, the raise drawer or the phone's bottom sheet) with the real records: the company's help articles,
// the person's own tickets with their resolution promise, known issues with "Me too", reading aids, "My data", the
// chat offer and WhatsApp / SMS help. Every call is checked again on the server (own records only).
import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft, Lock, Plus, Search } from 'lucide-react';
import { PhoneFrame } from '../_kit/frames';
import { Button, IconButton, Link } from '../../components/button';
import { Badge, Tag } from '../../components/display';
import { EmptyState, ErrorState, InlineAlert, NoAccessState, Skeleton } from '../../components/feedback';
import { Drawer } from '../../components/drawer';
import { FormField, useTooEarly } from '../../components/field';
import { TextField } from '../../components/inputs';
import { RichTextEditor, richTextIsEmpty, richTextLength, richTextPlain } from '../../components/editor';
import { Checkbox, RadioGroup } from '../../components/choice';
import { Select } from '../../components/select';
import { Segment } from '../../components/segment';
import { FileUpload, type UploadItem } from '../../components/upload';
import { Card, FillBody, FillPage, PageHeader } from '../../components/shell';
import { BottomSheet } from '../../components/overlay';
import { useNarrow } from '../../components/stepper';
import { formatDate } from '../../lib/format';
import { useRun } from '../org/org-kit';
import { BannerList } from '../desk/help';
import { ArticleDrawer, DeskClosedNotice, useSuggestions, type KbArticleView, type KbHome, type KbSuggestion } from '../desk/help-kb';
import { ReadingAidsCard, ReadingAidsFrame, useReadingAids } from '../desk/reading-aids';
import { PrivacyRequestCard, type PortalScreenProps } from '../desk/portal';
import { ChatPromptBanner } from '../desk/chat';
import { MyChannelsCard, type MyChannelsCardProps } from '../desk/esm3';
import { StatusBadge } from '../desk/desk-kit';
import { LivePicker } from '../desk/service-form';
import { RaiseFields, fieldErrorsOf, raiseFieldValues } from '../desk/ticket-fields';
import type { Answers } from '../../lib/forms';
import type { PickOption } from '../desk/esm-types';
import type { LoadState, MyTicketRow, PublicBanner, RaiseDesk, RaiseInput } from '../desk/types';
import { Actions, OpsDesk, SlaBadge, Workspace, useSay } from './ops-kit';
import { useYxT } from '../../i18n';

export interface LiveHelp {
  state: LoadState;
  onRetry: () => void;
  desks: RaiseDesk[];
  tickets: MyTicketRow[];
  onRaise: (input: RaiseInput) => Promise<{ id: string; number: string }>;
  /** Files chosen in the raise form go to the new ticket once it is made (they are virus-checked there). */
  onUpload: (ticketId: string, file: File) => Promise<unknown>;
  onOpen: (ticketId: string) => void;
  onRate: (ticketId: string, score: number, reason?: string) => Promise<unknown>;
  /** The company's help articles (null while loading or when there is no knowledge base). */
  kb: {
    home: KbHome | null;
    onSearch: (q: string) => Promise<KbSuggestion[]>;
    onArticle: (number: number, language?: string) => Promise<KbArticleView>;
    onFeedback: (articleId: string, helpful: boolean) => Promise<unknown>;
    onSolved: (articleId: string) => Promise<unknown>;
    /** Opened from a link (?article=12). */
    openNumber?: number | null;
    /** Answer 3310 (4): is this article in my Saved list, and save or unsave it. */
    isSaved?: (articleId: string) => boolean;
    onSave?: (articleId: string, saved: boolean) => Promise<unknown>;
  };
  articleHref: (number: number) => string;
  banners: PublicBanner[];
  onMeToo: (id: string) => Promise<unknown>;
  privacy?: PortalScreenProps['privacy'];
  chatPrompt?: { prompt: { text: string; desk: string; afterSeconds: number } | null; onChat: () => void; onDismiss: () => void } | null;
  channels?: MyChannelsCardProps | null;
  /** ?new=1 opens the raise form. */
  startRaise?: boolean;
  /** Copilot part 2 Edit: the raise form opens with the card's desk, subject and details; the person raises it. */
  startDraft?: { deskId: string; subject: string; description: string } | null;
  /** Phone: the back arrow goes to Me. */
  onBack?: () => void;
  /** Answers 1662, 1685: the devices of the person a ticket is for, for "Which device?" on an IT desk. */
  onPickDevice?: (q: string, forPersonId?: string) => Promise<PickOption[]>;
  /** Answer 1911: buildings, and the areas of one, for a facilities ticket. */
  onPickPlace?: (kind: 'locations' | 'areas', q: string, locationId?: string) => Promise<PickOption[]>;
  /**
   * Answer 1801: for people who may raise tickets for others (request.raise_on_behalf): find a colleague, and the
   * desks as they apply to that colleague (whether "Which device?" is asked for them).
   */
  onBehalf?: { onPickPeople: (q: string) => Promise<PickOption[]>; onDesksFor: (personId: string) => Promise<RaiseDesk[]> } | null;
}

const DONE = ['solved', 'closed'];
const day = (iso: string | null | undefined) => (iso ? formatDate(new Date(iso)) : '');

/** The topic list of the design: every desk's categories, each saying which team gets it (and when it is private). */
export function topicOptions(desks: RaiseDesk[]) {
  return desks.flatMap((d) => {
    const own = d.categories.map((c) => ({ value: `${d.id}|${c.id}`, label: c.name, description: `${d.name}${c.sensitive ? ' · private to this team’s agents' : ''}` }));
    return own.length ? [...own, { value: `${d.id}|`, label: `Something else for ${d.name}`, description: d.name }] : [{ value: `${d.id}|`, label: d.name, description: 'Anything for this team' }];
  });
}

/** The ticket whose "resolved" card shows: the newest solved or closed one that can still be rated or reopened. */
export function rateCandidate(tickets: MyTicketRow[], now = new Date()): MyTicketRow | null {
  return [...tickets]
    .filter((t) => DONE.includes(t.systemState) && (t.canRate || (t.reopenUntil && new Date(t.reopenUntil) >= now)))
    .sort((a, b) => (b.resolvedAt ?? b.updatedAt).localeCompare(a.resolvedAt ?? a.updatedAt))[0] ?? null;
}

export function LiveHelpCentre({ live }: { live: LiveHelp }) {
  // T2-G 84b: the page's words in the reader's language.
  const t = useYxT('helpCentre');
  const phone = useNarrow();
  const [aids, setAids] = useReadingAids();
  const [raising, setRaising] = useState(Boolean(live.startRaise));
  const [query, setQuery] = useState('');
  const [article, setArticle] = useState<KbArticleView | null>(null);
  const { toast } = useSay();
  const kb = live.kb;
  const openArticle = (n: number, lang?: string) => void kb.onArticle(n, lang).then(setArticle, () => toast({ tone: 'default', title: 'That article is not available. It may have been taken down.' }));
  useEffect(() => {
    if (kb.openNumber) openArticle(kb.openNumber);
    // Only when the link changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kb.openNumber]);
  useEffect(() => {
    if (live.startRaise || live.startDraft) setRaising(true);
  }, [live.startRaise, live.startDraft]);
  // Answer 1647: where the ticket came from: the article being read, else the words searched.
  const [origin, setOrigin] = useState<Pick<RaiseInput, 'originArticleId' | 'originQuery'>>({});
  const raise = (from: { articleId?: string } = {}) => {
    if (!live.desks.length) return toast({ tone: 'default', title: 'No team takes tickets here yet. Ask your HR or IT admin.' });
    setOrigin({ ...(from.articleId ? { originArticleId: from.articleId } : {}), ...(query.trim() ? { originQuery: query.trim().slice(0, 200) } : {}) });
    setRaising(true);
  };

  if (live.state === 'no-access')
    return (
      <OpsDesk area="helpdesk" active="Help centre" member={false}>
        <PageHeader title="Help centre" />
        <NoAccessState what="the Help centre" grantedBy="the person you act for to sign in themselves" note="It shows only your own tickets, so it is closed while you act for someone else." />
      </OpsDesk>
    );

  const search = <ArticleSearch home={kb.home} query={query} onQuery={setQuery} onSearch={kb.onSearch} onOpen={openArticle} hrefOf={live.articleHref} />;
  const candidate = live.state === 'ready' ? rateCandidate(live.tickets) : null;
  const rating = candidate && <ResolvedCard key={candidate.id} ticket={candidate} onRate={(s, r) => live.onRate(candidate.id, s, r)} onReopen={() => live.onOpen(candidate.id)} />;
  const tickets = <MyTickets live={live} />;
  const form = (
    <RaiseForm
      key={live.startDraft ? `draft-${live.startDraft.deskId}-${live.desks.length}` : 'form'}
      draft={live.startDraft ?? undefined}
      desks={live.desks}
      onPickDevice={live.onPickDevice}
      onPickPlace={live.onPickPlace}
      onBehalf={live.onBehalf}
      onSuggest={kb.onSearch}
      onOpenArticle={(a) => openArticle(a.number)}
      onDeflected={(a) => {
        void kb.onSolved(a.id).catch(() => undefined);
        toast({ tone: 'success', title: 'Glad that helped', description: `We didn't raise a ticket. Find “${a.title}” again in Find an answer.` });
        setRaising(false);
      }}
      onRaise={async (input, files) => {
        const r = await live.onRaise({ ...input, ...origin });
        const failed: string[] = [];
        for (const f of files) await live.onUpload(r.id, f).catch(() => failed.push(f.name));
        toast({ tone: 'success', title: 'Ticket raised', description: `Your ticket number is ${r.number}. The team will reply in My tickets.${failed.length ? ` ${failed.join(', ')} could not be added: open the ticket and add ${failed.length === 1 ? 'it' : 'them'} there.` : ''}` });
        setRaising(false);
      }}
      onCancel={() => setRaising(false)}
      sheet={phone}
      open={raising}
      onOpenChange={setRaising}
    />
  );
  const reader = article && (
    <ArticleDrawer
      open
      onOpenChange={(o) => !o && setArticle(null)}
      article={article}
      onLanguage={(l) => openArticle(article.number, l)}
      onFeedback={(h) => kb.onFeedback(article.id, h)}
      onSolved={() => kb.onSolved(article.id)}
      saved={kb.isSaved?.(article.id)}
      onSave={kb.onSave ? (s) => kb.onSave!(article.id, s) : undefined}
      onStillNeedHelp={() => {
        setArticle(null);
        if (raising) setOrigin((o) => ({ ...o, originArticleId: article.id }));
        else raise({ articleId: article.id });
      }}
    />
  );
  const offer = live.chatPrompt ? <ChatPromptBanner {...live.chatPrompt} /> : null;
  const issues = live.banners.length ? <BannerList banners={live.banners} onMeToo={live.onMeToo} onOpenTicket={live.onOpen} /> : null;

  if (phone)
    return (
      <ReadingAidsFrame value={aids}>
        <PhoneFrame tab="me" title="Help" back={<IconButton icon={ArrowLeft} label="Back to Me" onClick={live.onBack} />}>
          {offer}
          {issues}
          {search}
          <Button variant="primary" icon={Plus} fullWidth onClick={() => raise()}>
            Raise a ticket
          </Button>
          {rating}
          <h2 className="yx-ops-card__title">My tickets</h2>
          {tickets}
          {form}
          {reader}
        </PhoneFrame>
      </ReadingAidsFrame>
    );

  return (
    <ReadingAidsFrame value={aids}>
      <OpsDesk area="helpdesk" active="Help centre" member={false}>
        {/* Rule 1278 x 635: the header stays put, the cards scroll inside the page. */}
        <FillPage>
        <PageHeader
          title={t('title')}
          description={t('description')}
          actions={
            <Button variant="primary" icon={Plus} onClick={() => raise()}>
              {t('raise')}
            </Button>
          }
        />
        <FillBody label={t('title')}>
        <Workspace
          main={
            <>
              {offer}
              {issues}
              <Card title={t('find')}>{search}</Card>
              {rating}
              <Card title={t('tickets')}>{tickets}</Card>
            </>
          }
          rail={
            <>
              <Card title={t('assistant')}>
                <EmptyState compact title={t('assistantOff')} description={t('assistantOffText')} />
              </Card>
              {live.channels && <MyChannelsCard {...live.channels} />}
              <ReadingAidsCard value={aids} onChange={setAids} />
              {live.privacy && <PrivacyRequestCard {...live.privacy} />}
            </>
          }
        />
        </FillBody>
        </FillPage>
        {form}
        {reader}
      </OpsDesk>
    </ReadingAidsFrame>
  );
}

function ArticleSearch({ home, query, onQuery, onSearch, onOpen, hrefOf }: { home: KbHome | null; query: string; onQuery: (q: string) => void; onSearch: (q: string) => Promise<KbSuggestion[]>; onOpen: (n: number) => void; hrefOf: (n: number) => string }) {
  const found = useSuggestions(query, onSearch);
  const searching = query.trim().length >= 3;
  const category = useMemo(() => {
    const names = new Map((home?.spaces ?? []).flatMap((s) => s.categories.map((c) => [c.id, c.name] as const)));
    return new Map((home?.articles ?? []).map((a) => [a.id, a.categoryId ? names.get(a.categoryId) : undefined]));
  }, [home]);
  const popular = home ? (home.featured.length ? home.featured : home.articles).slice(0, 4) : [];
  const results = searching ? found : popular;
  const t = useYxT('helpCentre');
  return (
    <div className="yx-ops-stack" data-gap="sm">
      <TextField value={query} onChange={onQuery} placeholder={t('search')} aria-label={t('searchLabel')} prefix={<Search aria-hidden size={16} />} maxLength={100} />
      <section aria-label={searching ? t('results') : t('popular')} className="yx-ops-stack" data-gap="sm">
        {searching ? (
          <p className="yx-ops-muted">{t('found', { n: results.length, q: query.trim() })}</p>
        ) : popular.length ? (
          <p className="yx-ops-muted">{t('popular')}</p>
        ) : null}
        {results.length === 0 ? (
          searching ? (
            <EmptyState compact title={t('noMatch')} description={t('noMatchText')} />
          ) : (
            <EmptyState compact title={t('noArticles')} description={t('noArticlesText')} />
          )
        ) : (
          <ul className="yx-ops-list">
            {results.map((a) => (
              <li key={a.id} className="yx-ops-list__item">
                <span className="yx-ops-list__main">
                  <Link className="yx-ops-list__title" href={hrefOf(a.number)} onClick={(e) => (e.preventDefault(), onOpen(a.number))}>
                    {a.title}
                  </Link>
                  {a.summary && <span className="yx-ops-list__sub">{a.summary}</span>}
                </span>
                {category.get(a.id) && <Tag>{category.get(a.id)}</Tag>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function MyTickets({ live }: { live: LiveHelp }) {
  const t = useYxT('helpCentre');
  if (live.state === 'loading')
    return (
      <div className="yx-ops-stack" role="status" aria-busy="true" aria-label={t('loading')}>
        <Skeleton height={48} />
        <Skeleton height={48} />
        <Skeleton height={48} />
      </div>
    );
  if (live.state === 'error') return <ErrorState title={t('loadError')} description={t('loadErrorText')} onRetry={live.onRetry} />;
  if (!live.tickets.length) return <EmptyState compact title={t('none')} description={t('noneText')} />;
  return (
    <ul className="yx-ops-stack yx-ops-plain" data-gap="sm" aria-label={t('tickets')}>
      {live.tickets.map((tk) => (
        <li key={tk.id} className="yx-ops-tile">
          <div className="yx-ops-tile__row">
            <Link className="yx-ops-tile__title" href={`/yx/desk/help/${encodeURIComponent(tk.id)}`} onClick={(e) => (e.preventDefault(), live.onOpen(tk.id))}>
              {tk.subject}
            </Link>
            <StatusBadge label={tk.status} state={tk.systemState} />
          </div>
          <div className="yx-ops-tile__row">
            <span className="yx-ops-muted">
              <span className="yx-ops-mono">{tk.number}</span> · {tk.desk} · {t('raised', { date: day(tk.createdAt) })}
              {tk.role === 'requested_for' ? t('raisedFor') : tk.role === 'watcher' ? t('follow') : ''}
            </span>
            {!DONE.includes(tk.systemState) && tk.clock && <SlaBadge label={t('resolve')} elapsedMin={tk.clock.usedMinutes} targetMin={tk.clock.targetMinutes} paused={tk.clock.paused} atRiskPercent={tk.clock.atRiskPercent} />}
            {tk.private ? (
              <Badge tone="neutral">
                <Lock aria-hidden size={12} /> {t('private')}
              </Badge>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** The design's resolved-ticket card: when it closes, until when a reply reopens it, and the 1–5 rating. */
function ResolvedCard({ ticket: t, onRate, onReopen }: { ticket: MyTicketRow; onRate: (score: number, reason?: string) => Promise<unknown>; onReopen: () => void }) {
  // T2-G 2913: the rating card in the reader's language.
  const tr = useYxT('rating');
  const [score, setScore] = useState('');
  const [reason, setReason] = useState<string | null>(null);
  const reasons = t.ratingReasons ?? [];
  const [sent, setSent] = useState<number | null>(t.rating ?? null);
  const { busy, error, run } = useRun();
  const { toast } = useSay();
  const id = useId();
  const early = useTooEarly(score ? [] : [{ fieldId: id, message: tr('eRate') }]);
  const canReopen = Boolean(t.reopenUntil && new Date(t.reopenUntil) >= new Date());
  const closing = t.systemState === 'closed' ? tr('closed', { date: day(t.closedAt ?? t.updatedAt) }) : t.closesOn ? tr('closes', { date: day(t.closesOn) }) : '';
  return (
    <Card title={tr('title', { subject: t.subject })}>
      <div className="yx-ops-stack">
        <p className="yx-ops-muted">
          {closing} {canReopen ? tr('reopen', { date: day(t.reopenUntil) }) : tr('noReopen')}
        </p>
        {error && <InlineAlert tone="danger" title={tr('notSaved')}>{error}</InlineAlert>}
        {sent ? (
          <p>{tr('rated', { n: sent })}</p>
        ) : t.canRate ? (
          <FormField id={id} label={tr('how')} error={early.errorOf(id)}>
            <RadioGroup
              orientation="horizontal"
              value={score}
              onChange={setScore}
              options={[
                { value: '1', label: tr('poor') },
                { value: '2', label: '2' },
                { value: '3', label: '3' },
                { value: '4', label: '4' },
                { value: '5', label: tr('good') },
              ]}
            />
          </FormField>
        ) : null}
        {!sent && t.canRate && reasons.length > 0 && (
          <FormField label={tr('reason')} optional>
            <Select value={reason} onChange={setReason} clearable placeholder={tr('chooseReason')} options={reasons.map((r) => ({ value: r, label: r }))} />
          </FormField>
        )}
        <Actions>
          {!sent && t.canRate && (
            <Button
              loading={busy === 'rate'}
              onClick={() =>
                !early.stop() &&
                void run('rate', async () => {
                  await onRate(Number(score), reason ?? undefined);
                  setSent(Number(score));
                  toast({ tone: 'success', title: tr('saved') });
                })
              }
            >
              {tr('send')}
            </Button>
          )}
          {canReopen && <Button onClick={onReopen}>{tr('reopenButton')}</Button>}
        </Actions>
      </div>
    </Card>
  );
}

interface RaiseFormProps {
  desks: RaiseDesk[];
  /** A copilot card sent to the app: the form starts from it. */
  draft?: { deskId: string; subject: string; description: string };
  onPickDevice?: LiveHelp['onPickDevice'];
  onPickPlace?: LiveHelp['onPickPlace'];
  onBehalf?: LiveHelp['onBehalf'];
  onSuggest: (q: string) => Promise<KbSuggestion[]>;
  onOpenArticle: (a: KbSuggestion) => void;
  onDeflected: (a: KbSuggestion) => void;
  onRaise: (input: RaiseInput, files: File[]) => Promise<void>;
  onCancel: () => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Phone: a bottom sheet instead of the drawer. */
  sheet: boolean;
}

/** The design's raise form: topic (which says the team), subject, articles that may answer it, details, files, private. */
function RaiseForm(p: RaiseFormProps) {
  // T2-G 84b (2911): the form in the reader's language.
  const tr = useYxT('raiseTicket');
  const options = topicOptions(p.desks);
  const drafted = p.draft && options.some((o) => o.value === `${p.draft!.deskId}|`) ? `${p.draft.deskId}|` : null;
  const [topic, setTopic] = useState<string | null>(drafted ?? (options.length === 1 ? options[0].value : null));
  const [subject, setSubject] = useState(p.draft?.subject ?? '');
  const [details, setDetails] = useState(p.draft?.description ?? '');
  const [isPrivate, setPrivate] = useState(false);
  const [assetId, setAssetId] = useState<string | null>(null);
  // Answer 1911: the building and area of a facilities ticket.
  const [building, setBuilding] = useState<string | null>(null);
  const [area, setArea] = useState<string | null>(null);
  const [appId, setAppId] = useState<string | null>(null);
  // Answer 1801: raising for a colleague (the server checks the on-behalf right).
  const [forOther, setForOther] = useState(false);
  const [forPerson, setForPerson] = useState<string | null>(null);
  const [desksFor, setDesksFor] = useState<RaiseDesk[] | null>(null);
  useEffect(() => {
    setAssetId(null);
    setDesksFor(null);
    if (forOther && forPerson && p.onBehalf) void p.onBehalf.onDesksFor(forPerson).then(setDesksFor, () => setDesksFor(null));
  }, [forOther, forPerson]); // eslint-disable-line react-hooks/exhaustive-deps
  const whom = forOther && forPerson ? forPerson : undefined;
  const [files, setFiles] = useState<UploadItem[]>([]);
  const [formKey, setFormKey] = useState(0);
  // Answer 1842: the desk's fields everyone sees (cleared when the topic changes desk).
  const [fieldValues, setFieldValues] = useState<Answers>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const { busy, error, run } = useRun();
  const uid = useId();
  const fid = (k: string) => `${uid}-${k}`;
  const [deskId, categoryId] = (topic ?? '|').split('|');
  const desk = p.desks.find((d) => d.id === deskId);
  const deskFields = desk?.fields ?? [];
  const askPlace = Boolean(desk?.askPlace && p.onPickPlace);
  // "Which device?" follows the person the ticket is for (1685).
  const askDevice = forOther ? Boolean(desksFor?.find((d) => d.id === deskId)?.askDevice) : Boolean(desk?.askDevice);
  const appChoices = desk?.apps ?? [];
  const category = desk?.categories.find((c) => c.id === categoryId);
  const suggestions = useSuggestions(`${subject} ${richTextPlain(details).slice(0, 200)}`, p.onSuggest);
  const early = useTooEarly([
    ...(forOther && !forPerson ? [{ fieldId: fid('for'), message: tr('eFor') }] : []),
    ...(topic ? [] : [{ fieldId: fid('topic'), message: tr('eTopic') }]),
    ...(subject.trim() ? [] : [{ fieldId: fid('subject'), message: tr('eSubject') }]),
    ...(richTextIsEmpty(details) ? [{ fieldId: fid('details'), message: tr('eDetails') }] : richTextLength(details) > 20000 ? [{ fieldId: fid('details'), message: tr('eDetailsLong') }] : []),
  ]);
  const clear = () => {
    setSubject('');
    setDetails('');
    setPrivate(false);
    setFiles([]);
    setFieldValues({});
    setFieldErrors({});
    setBuilding(null);
    setArea(null);
    setFormKey((k) => k + 1);
  };
  const submit = () =>
    !early.stop() &&
    void run('raise', async () => {
      const fields = raiseFieldValues(deskFields, fieldValues);
      try {
        await p.onRaise({ deskId, categoryId: categoryId || undefined, subject: subject.trim(), description: details, impact: 3, urgency: 3, private: (isPrivate && !category?.sensitive) || undefined, ...(assetId && askDevice ? { assetId } : {}), ...(appId && appChoices.some((x) => x.id === appId) ? { appId } : {}), ...(whom ? { requestedForPersonId: whom } : {}), ...(fields ? { fields } : {}), ...(askPlace && building ? { locationId: building, ...(area ? { areaId: area } : {}) } : {}) }, files.map((f) => f.file));
      } catch (e) {
        setFieldErrors(fieldErrorsOf(e) ?? {});
        throw e;
      }
      clear();
    });
  const accept = desk?.attachmentTypes.length ? desk.attachmentTypes.map((x) => (x.startsWith('.') ? x : `.${x}`)) : ['.pdf', '.jpg', '.png'];
  const body: ReactNode = (
    <div className="yx-ops-stack">
      {error && <InlineAlert tone="danger" title={tr('notRaised')}>{error}</InlineAlert>}
      {p.onBehalf && (
        <FormField id={fid('for')} label={tr('forWho')} error={early.errorOf(fid('for'))} helper={forOther ? tr('forHelp') : undefined}>
          <div className="yx-ops-stack" data-gap="sm">
            <Segment label={tr('forWho')} options={[{ value: 'me', label: tr('forMe') }, { value: 'other', label: tr('forOther') }]} value={forOther ? 'other' : 'me'} onChange={(v) => { setForOther(v === 'other'); if (v === 'me') setForPerson(null); }} />
            {forOther && <LivePicker kind="people" label={tr('colleague')} value={forPerson} onChange={setForPerson} onPick={(_k, q) => p.onBehalf!.onPickPeople(q)} />}
          </div>
        </FormField>
      )}
      <FormField id={fid('topic')} label={tr('topic')} required error={early.errorOf(fid('topic'))}>
        <Select value={topic} onChange={(v) => { if ((v ?? '|').split('|')[0] !== deskId) { setFieldValues({}); setFieldErrors({}); setBuilding(null); setArea(null); } setTopic(v); }} options={options} placeholder={tr('chooseTopic')} />
      </FormField>
      {desk?.closed && <DeskClosedNotice closed={desk.closed} />}
      <FormField id={fid('subject')} label={tr('subject')} required helper={tr('subjectHelp')} error={early.errorOf(fid('subject'))}>
        <TextField value={subject} onChange={setSubject} maxLength={200} />
      </FormField>
      {suggestions.length > 0 && (
        <section className="yx-ops-stack" data-gap="sm" aria-live="polite" aria-label={tr('mayAnswerLabel')}>
          <p className="yx-ops-muted">{tr('mayAnswer')}</p>
          <ul className="yx-ops-list">
            {suggestions.slice(0, 3).map((a) => (
              <li key={a.id} className="yx-ops-list__item">
                <span className="yx-ops-list__main">
                  <Link className="yx-ops-list__title" href={`#article-${a.number}`} onClick={(e) => (e.preventDefault(), p.onOpenArticle(a))}>
                    {a.title}
                  </Link>
                  {a.summary && <span className="yx-ops-list__sub">{a.summary}</span>}
                </span>
                <Button size="sm" onClick={() => p.onDeflected(a)}>
                  {tr('answers')}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {askPlace && (
        <FormField label={tr('where')} optional helper={tr('whereHelp')}>
          <div className="yx-ops-stack" data-gap="sm">
            <LivePicker kind="locations" label={tr('building')} value={building} onChange={(v) => { setBuilding(v); setArea(null); }} onPick={(_k, q) => p.onPickPlace!('locations', q)} />
            {building && <LivePicker key={building} kind="areas" label={tr('area')} value={area} onChange={setArea} onPick={(_k, q) => p.onPickPlace!('areas', q, building)} />}
          </div>
        </FormField>
      )}
      {appChoices.length > 0 && (
        <FormField label={tr('app')} optional helper={tr('appHelp')}>
          <Select value={appId} onChange={setAppId} clearable placeholder={tr('choose')} options={appChoices.map((x) => ({ value: x.id, label: x.name }))} />
        </FormField>
      )}
      {askDevice && p.onPickDevice && (
        <FormField label={tr('device')} optional helper={tr('deviceHelp')}>
          <LivePicker key={whom ?? 'me'} kind="assets" label={tr('device')} value={assetId} onChange={setAssetId} onPick={(_k, q) => p.onPickDevice!(q, whom)} />
        </FormField>
      )}
      <RaiseFields key={deskId} fields={deskFields} values={fieldValues} onChange={setFieldValues} errors={fieldErrors} />
      <FormField id={fid('details')} label={tr('details')} required helper={tr('detailsHelp')} error={early.errorOf(fid('details'))}>
        {/* Answer 3328: formatting only; files go in the Attachments box below. */}
        <RichTextEditor value={details} onChange={setDetails} mergeFields={[]} />
      </FormField>
      <FormField label={tr('attachments')} optional helper={tr('attachmentsHelp')}>
        <FileUpload key={formKey} accept={accept} maxSize={(desk?.attachmentMaxMb ?? 10) * 1024 * 1024} multiple upload={async () => undefined} onItemsChange={(items) => setFiles(items.filter((i) => i.status === 'done'))} />
      </FormField>
      {category?.sensitive ? (
        <InlineAlert tone="info" title={tr('privateDefault')}>
          {tr('privateText', { desk: desk?.name ?? '', topic: category.name.toLowerCase() })}
        </InlineAlert>
      ) : (
        <Checkbox checked={isPrivate} onChange={setPrivate} label={tr('keepPrivate')} description={tr('keepPrivateText')} />
      )}
    </div>
  );
  const footer = (
    <>
      <Button onClick={p.onCancel}>{tr('cancel')}</Button>
      <Button variant="primary" loading={busy === 'raise'} onClick={submit}>
        {tr('raise')}
      </Button>
    </>
  );
  return p.sheet ? (
    <BottomSheet open={p.open} onOpenChange={p.onOpenChange} title={tr('title')} footer={footer}>
      {body}
    </BottomSheet>
  ) : (
    <Drawer open={p.open} onOpenChange={p.onOpenChange} title={tr('title')} subtitle={tr('subtitle')} dirty={Boolean(subject || details)} footer={footer}>
      {body}
    </Drawer>
  );
}
