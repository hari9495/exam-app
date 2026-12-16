// Answer 3319 (3) and (4): ENG-13 Ideas box and ENG-14 Ask leadership. Both are boards of "asks" (an idea, or a
// question in a session) that people upvote; HR sets a status with a reply; anonymous asks (a company setting, off)
// show no name to anyone. A blocked word holds an ask for a moderator, who publishes or hides it here.
import { useState } from 'react';
import { CalendarDays, Lightbulb, MessageCircleQuestion, Plus, ThumbsUp } from 'lucide-react';
import { Button } from '../../components/button';
import { Badge, type BadgeTone } from '../../components/display';
import { Icon, Text } from '../../components/foundations';
import { EmptyState, ErrorState, InlineAlert, Skeleton } from '../../components/feedback';
import { Card, FillBody, FillPage, PageHeader } from '../../components/shell';
import { Drawer } from '../../components/drawer';
import { FieldRow, FormField, useTooEarly } from '../../components/field';
import { TextArea, TextField } from '../../components/inputs';
import { RadioGroup, Switch } from '../../components/choice';
import { DatePicker } from '../../components/date';
import { Segment } from '../../components/segment';
import { useToast } from '../../components/notify';
import { formatDate } from '../../lib/format';
import { errorText } from '../org/org-kit';
import { GrowthFrame } from './growth-kit';
import { moderate } from './growth-logic';

export type IdeaStatus = 'new' | 'under_review' | 'planned' | 'done' | 'not_now';
export type QuestionStatus = 'new' | 'answered' | 'not_now';
export interface LiveAsk {
  id: string;
  /** Ideas have a title; questions don't. */
  title: string | null;
  body: string;
  /** Null: posted anonymously. */
  author: string | null;
  mine: boolean;
  at: string;
  votes: number;
  voted: boolean;
  status: IdeaStatus | QuestionStatus;
  reply: { text: string; by: string; at: string } | null;
  state: 'published' | 'held' | 'hidden';
}
export interface AskInput {
  title?: string;
  body: string;
  anonymous: boolean;
}
type Posted = { state: 'published' | 'held' };

const STATUS: Record<IdeaStatus | QuestionStatus, { label: string; tone: BadgeTone }> = {
  new: { label: 'New', tone: 'neutral' },
  under_review: { label: 'Under review', tone: 'info' },
  planned: { label: 'Planned', tone: 'info' },
  done: { label: 'Done', tone: 'success' },
  not_now: { label: 'Not now', tone: 'warning' },
  answered: { label: 'Answered', tone: 'success' },
};
const IDEA_STATUSES: IdeaStatus[] = ['new', 'under_review', 'planned', 'done', 'not_now'];
const QUESTION_STATUSES: QuestionStatus[] = ['new', 'answered', 'not_now'];

/** One ask: who and when, the status, the votes (a toggle), HR's reply, and HR's / a moderator's actions. */
export function AskCard({ ask, onVote, onRespond, onModerate }: { ask: LiveAsk; onVote?: () => void; onRespond?: () => void; onModerate?: (action: 'publish' | 'hide') => void }) {
  const s = STATUS[ask.status];
  return (
    <Card>
      <article className="yx-growth-stack" aria-label={ask.title ?? ask.body.slice(0, 60)}>
        <div className="yx-growth-row">
          {ask.title && <strong>{ask.title}</strong>}
          <Badge tone={s.tone}>{s.label}</Badge>
          {ask.state !== 'published' && <Badge tone="warning">{ask.state === 'held' ? 'Held for review' : 'Hidden'}</Badge>}
        </div>
        <Text className="yx-growth-pre">{ask.body}</Text>
        <Text size="sm" tone="secondary">
          {ask.author ?? 'Anonymous'}
          {ask.mine ? ' (you)' : ''} · {formatDate(new Date(ask.at))}
        </Text>
        {ask.reply && (
          <InlineAlert tone="info" title={`Reply from ${ask.reply.by}`}>
            <span className="yx-growth-pre">{ask.reply.text}</span>
          </InlineAlert>
        )}
        <div className="yx-growth-row">
          <Button size="sm" icon={ThumbsUp} aria-pressed={ask.voted} disabled={!onVote} onClick={onVote}>
            {ask.voted ? 'Upvoted' : 'Upvote'} · {ask.votes}
          </Button>
          {onRespond && ask.state === 'published' && (
            <Button size="sm" onClick={onRespond}>
              {ask.reply ? 'Change the reply' : 'Reply and set status'}
            </Button>
          )}
          {onModerate && ask.state !== 'published' && (
            <>
              <Button size="sm" onClick={() => onModerate('publish')}>Publish</Button>
              {ask.state === 'held' && <Button size="sm" onClick={() => onModerate('hide')}>Hide</Button>}
            </>
          )}
        </div>
      </article>
    </Card>
  );
}

/** Write an idea or a question: the anonymous switch shows only when the company allows it; blocked words warn first. */
function AskDrawer({ kind, canAnonymous, blockedWords, onSubmit, onClose }: { kind: 'idea' | 'question'; canAnonymous: boolean; blockedWords: string[]; onSubmit: (i: AskInput) => Promise<Posted>; onClose: () => void }) {
  const { toast } = useToast();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [anonymous, setAnonymous] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const check = moderate(`${title} ${body}`, 0, blockedWords);
  const early = useTooEarly([
    ...(kind === 'idea' && title.trim().length < 3 ? [{ fieldId: 'ask-title', message: 'Give the idea a short title.' }] : []),
    ...(!body.trim() ? [{ fieldId: 'ask-body', message: kind === 'idea' ? 'Say what the idea is.' : 'Write your question.' }] : []),
  ]);
  const send = async () => {
    if (early.stop()) return;
    setBusy(true);
    setFailed(null);
    try {
      const out = await onSubmit({ ...(kind === 'idea' ? { title: title.trim() } : {}), body: body.trim(), anonymous });
      toast({ tone: out.state === 'published' ? 'success' : 'warning', title: out.state === 'published' ? (kind === 'idea' ? 'Idea shared.' : 'Question asked.') : 'Held for review: it has a word on the blocked list. A moderator will check it.' });
      onClose();
    } catch (e) {
      setFailed(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Drawer
      open
      onOpenChange={(o) => !o && onClose()}
      title={kind === 'idea' ? 'Share an idea' : 'Ask a question'}
      dirty={body.length > 0 || title.length > 0}
      footer={
        <div className="yx-growth-foot">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} onClick={() => void send()}>
            {kind === 'idea' ? 'Share idea' : 'Ask'}
          </Button>
        </div>
      }
    >
      <div className="yx-growth-stack">
        {failed && <InlineAlert tone="danger" title="Not sent">{failed}</InlineAlert>}
        {kind === 'idea' && (
          <FormField id="ask-title" label="Title" required error={early.errorOf('ask-title')}>
            <TextField value={title} onChange={setTitle} maxLength={150} />
          </FormField>
        )}
        <FormField id="ask-body" label={kind === 'idea' ? 'The idea' : 'Your question'} required error={early.errorOf('ask-body')}>
          <TextArea value={body} onChange={setBody} rows={5} maxLength={3000} />
        </FormField>
        {canAnonymous && <Switch checked={anonymous} onChange={setAnonymous} label="Post anonymously" description="No name is kept with it, so nobody, not even HR, can see who posted it. You can't change it later." />}
        {check.state === 'Held' && (
          <InlineAlert tone="warning" title="This will be held for review">
            It contains a word on the company’s blocked list ({check.reason?.replace('Blocked word ', '')}). Edit it, or send it and a moderator will decide.
          </InlineAlert>
        )}
      </div>
    </Drawer>
  );
}

/** HR sets the status and writes the reply people see. */
function RespondDrawer({ ask, statuses, onSave, onClose }: { ask: LiveAsk; statuses: (IdeaStatus | QuestionStatus)[]; onSave: (status: string, reply: string) => Promise<unknown>; onClose: () => void }) {
  const { toast } = useToast();
  const [status, setStatus] = useState<string>(ask.status);
  const [reply, setReply] = useState(ask.reply?.text ?? '');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const early = useTooEarly([...(status !== 'new' && !reply.trim() ? [{ fieldId: 'ask-reply', message: 'Write a reply so people know why.' }] : [])]);
  const save = async () => {
    if (early.stop()) return;
    setBusy(true);
    setFailed(null);
    try {
      await onSave(status, reply.trim());
      toast({ tone: 'success', title: 'Saved. The author is told.' });
      onClose();
    } catch (e) {
      setFailed(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Drawer
      open
      onOpenChange={(o) => !o && onClose()}
      title={ask.title ?? 'Answer the question'}
      dirty={reply !== (ask.reply?.text ?? '') || status !== ask.status}
      footer={
        <div className="yx-growth-foot">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} onClick={() => void save()}>
            Save
          </Button>
        </div>
      }
    >
      <div className="yx-growth-stack">
        {failed && <InlineAlert tone="danger" title="Not saved">{failed}</InlineAlert>}
        <Text className="yx-growth-pre">{ask.body}</Text>
        <FormField label="Status">
          <RadioGroup aria-label="Status" value={status} onChange={setStatus} options={statuses.map((s) => ({ value: s, label: STATUS[s].label }))} />
        </FormField>
        <FormField id="ask-reply" label="Reply" required={status !== 'new'} error={early.errorOf('ask-reply')} helper="Everyone who can see it reads the reply.">
          <TextArea value={reply} onChange={setReply} rows={5} maxLength={3000} />
        </FormField>
      </div>
    </Drawer>
  );
}

/** The shared board: sort, the list, and the drawers. */
function AskBoard({ kind, asks, canAnonymous, canManage, blockedWords, open, onSubmit, onVote, onRespond, onModerate, emptyTitle, emptyText, start }: {
  kind: 'idea' | 'question';
  asks: LiveAsk[];
  canAnonymous: boolean;
  canManage: boolean;
  blockedWords: string[];
  open: boolean;
  onSubmit?: (i: AskInput) => Promise<Posted>;
  onVote: (id: string) => Promise<unknown>;
  onRespond?: (id: string, status: string, reply: string) => Promise<unknown>;
  onModerate?: (id: string, action: 'publish' | 'hide') => Promise<unknown>;
  emptyTitle: string;
  emptyText: string;
  start?: { writing?: boolean };
}) {
  const { toast } = useToast();
  const [sort, setSort] = useState<'top' | 'new'>('top');
  const [writing, setWriting] = useState(Boolean(start?.writing));
  const [responding, setResponding] = useState<LiveAsk | null>(null);
  const fail = (e: unknown) => toast({ tone: 'error', title: errorText(e) });
  const shown = [...asks].sort((a, b) => (sort === 'top' ? b.votes - a.votes : 0) || b.at.localeCompare(a.at));
  return (
    <>
      <div className="yx-growth-row" data-between>
        <Segment label="Sort" options={[{ value: 'top', label: 'Most upvoted' }, { value: 'new', label: 'Newest' }]} value={sort} onChange={setSort} />
        {open && onSubmit && (
          <Button variant="primary" icon={Plus} onClick={() => setWriting(true)}>
            {kind === 'idea' ? 'Share an idea' : 'Ask a question'}
          </Button>
        )}
      </div>
      <FillBody label={kind === 'idea' ? 'Ideas' : 'Questions'}>
        {shown.length === 0 ? (
          <EmptyState icon={<Icon icon={kind === 'idea' ? Lightbulb : MessageCircleQuestion} />} title={emptyTitle} description={emptyText} />
        ) : (
          shown.map((a) => (
            <AskCard
              key={a.id}
              ask={a}
              onVote={a.state === 'published' ? () => void onVote(a.id).catch(fail) : undefined}
              onRespond={canManage && onRespond ? () => setResponding(a) : undefined}
              onModerate={canManage && onModerate ? (act) => void onModerate(a.id, act).then(() => toast({ tone: 'success', title: act === 'publish' ? 'Published.' : 'Hidden.' }), fail) : undefined}
            />
          ))
        )}
      </FillBody>
      {writing && onSubmit && <AskDrawer kind={kind} canAnonymous={canAnonymous} blockedWords={blockedWords} onSubmit={onSubmit} onClose={() => setWriting(false)} />}
      {responding && onRespond && <RespondDrawer ask={responding} statuses={kind === 'idea' ? IDEA_STATUSES : QUESTION_STATUSES} onSave={(s, r) => onRespond(responding.id, s, r)} onClose={() => setResponding(null)} />}
    </>
  );
}

/* ------------------------------------------------------------------ ENG-13 Ideas box */

export interface LiveIdeas {
  state: 'ready' | 'loading' | 'error';
  onRetry?: () => void;
  ideas: LiveAsk[];
  /** Company setting (off by default). */
  canAnonymous: boolean;
  /** engage.moderate: sets statuses, replies, publishes held ideas. */
  canManage: boolean;
  blockedWords: string[];
  onSubmit: (i: AskInput) => Promise<Posted>;
  onVote: (id: string) => Promise<unknown>;
  onRespond?: (id: string, status: string, reply: string) => Promise<unknown>;
  onModerate?: (id: string, action: 'publish' | 'hide') => Promise<unknown>;
  /** Stories and tests only. */
  start?: { writing?: boolean };
}

export function IdeasScreen({ live }: { live: LiveIdeas }) {
  return (
    <GrowthFrame area="engage" active="Ideas" persona={live.canManage ? 'hr' : 'emp'}>
      <FillPage>
        <PageHeader title="Ideas" description="Share an idea to make work better, and upvote the ones you like. HR replies with what happens next." />
        {live.state === 'error' ? (
          <ErrorState title="We couldn't load the ideas." description="Retry in a moment." onRetry={live.onRetry} />
        ) : live.state === 'loading' ? (
          <Skeleton height={240} />
        ) : (
          <AskBoard kind="idea" asks={live.ideas} canAnonymous={live.canAnonymous} canManage={live.canManage} blockedWords={live.blockedWords} open onSubmit={live.onSubmit} onVote={live.onVote} onRespond={live.onRespond} onModerate={live.onModerate} emptyTitle="No ideas yet." emptyText="Be the first to share one." start={live.start} />
        )}
      </FillPage>
    </GrowthFrame>
  );
}

/* ------------------------------------------------------------------ ENG-14 Ask leadership */

export interface LiveQaSession {
  id: string;
  title: string;
  about: string | null;
  opensOn: string;
  closesOn: string;
  open: boolean;
  questions: number;
}
export interface QaSessionInput {
  title: string;
  about?: string;
  opensOn: string;
  closesOn: string;
}
export interface LiveQaSessions {
  state: 'ready' | 'loading' | 'error';
  onRetry?: () => void;
  sessions: LiveQaSession[];
  /** engage.announce: plans sessions. */
  canPlan: boolean;
  onCreate?: (s: QaSessionInput) => Promise<unknown>;
  onOpen: (id: string) => void;
  today?: Date;
  /** Stories and tests only. */
  start?: { planning?: boolean };
}

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function PlanDrawer({ today, onCreate, onClose }: { today: Date; onCreate: (s: QaSessionInput) => Promise<unknown>; onClose: () => void }) {
  const { toast } = useToast();
  const [title, setTitle] = useState('');
  const [about, setAbout] = useState('');
  const [opens, setOpens] = useState<Date | null>(today);
  const [closes, setCloses] = useState<Date | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const early = useTooEarly([
    ...(title.trim().length < 3 ? [{ fieldId: 'qa-title', message: 'Give the session a title.' }] : []),
    ...(!opens ? [{ fieldId: 'qa-opens', message: 'Choose the day questions open.' }] : []),
    ...(!closes ? [{ fieldId: 'qa-closes', message: 'Choose the day questions close.' }] : opens && closes < opens ? [{ fieldId: 'qa-closes', message: 'Questions close on or after the day they open.' }] : []),
  ]);
  const save = async () => {
    if (early.stop()) return;
    setBusy(true);
    setFailed(null);
    try {
      await onCreate({ title: title.trim(), ...(about.trim() ? { about: about.trim() } : {}), opensOn: isoDay(opens!), closesOn: isoDay(closes!) });
      toast({ tone: 'success', title: 'Session planned.' });
      onClose();
    } catch (e) {
      setFailed(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Drawer
      open
      onOpenChange={(o) => !o && onClose()}
      title="Plan a session"
      dirty={title.length > 0 || about.length > 0}
      footer={
        <div className="yx-growth-foot">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} onClick={() => void save()}>
            Plan session
          </Button>
        </div>
      }
    >
      <div className="yx-growth-stack">
        {failed && <InlineAlert tone="danger" title="Not planned">{failed}</InlineAlert>}
        <FormField id="qa-title" label="Title" required error={early.errorOf('qa-title')} helper="For example: Ask the CEO, March 2027">
          <TextField value={title} onChange={setTitle} maxLength={150} />
        </FormField>
        <FormField label="About" optional>
          <TextArea value={about} onChange={setAbout} rows={3} maxLength={1000} />
        </FormField>
        <FieldRow>
          <FormField id="qa-opens" label="Questions open" required error={early.errorOf('qa-opens')}>
            <DatePicker value={opens} onChange={setOpens} min={today} />
          </FormField>
          <FormField id="qa-closes" label="Questions close" required error={early.errorOf('qa-closes')}>
            <DatePicker value={closes} onChange={setCloses} min={opens ?? today} />
          </FormField>
        </FieldRow>
      </div>
    </Drawer>
  );
}

export function QaSessionsScreen({ live }: { live: LiveQaSessions }) {
  const [planning, setPlanning] = useState(Boolean(live.start?.planning));
  return (
    <GrowthFrame area="engage" active="Ask leadership" persona={live.canPlan ? 'hr' : 'emp'}>
      <FillPage>
        <PageHeader
          title="Ask leadership"
          description="Ask the leadership team a question in an open session. Upvote the questions you want answered most."
          actions={live.canPlan && live.onCreate ? <Button variant="primary" icon={Plus} onClick={() => setPlanning(true)}>Plan a session</Button> : undefined}
        />
        {live.state === 'error' ? (
          <ErrorState title="We couldn't load the sessions." description="Retry in a moment." onRetry={live.onRetry} />
        ) : live.state === 'loading' ? (
          <Skeleton height={240} />
        ) : (
          <FillBody label="Sessions">
            {live.sessions.length === 0 ? (
              <EmptyState icon={<Icon icon={MessageCircleQuestion} />} title="No sessions yet." description={live.canPlan ? 'Plan one so people can send their questions.' : 'HR will announce the next one.'} />
            ) : (
              live.sessions.map((s) => (
                <Card key={s.id}>
                  <div className="yx-growth-stack">
                    <div className="yx-growth-row">
                      <strong>{s.title}</strong>
                      <Badge tone={s.open ? 'success' : 'neutral'}>{s.open ? 'Open for questions' : s.opensOn > isoDay(live.today ?? new Date()) ? 'Opens soon' : 'Closed'}</Badge>
                    </div>
                    {s.about && <Text>{s.about}</Text>}
                    <Text size="sm" tone="secondary">
                      <Icon icon={CalendarDays} /> {formatDate(new Date(`${s.opensOn}T00:00:00`))} to {formatDate(new Date(`${s.closesOn}T00:00:00`))} · {s.questions} {s.questions === 1 ? 'question' : 'questions'}
                    </Text>
                    <div>
                      <Button size="sm" onClick={() => live.onOpen(s.id)}>
                        {s.open ? 'Ask or upvote' : 'See the questions'}
                      </Button>
                    </div>
                  </div>
                </Card>
              ))
            )}
          </FillBody>
        )}
      </FillPage>
      {planning && live.onCreate && <PlanDrawer today={live.today ?? new Date()} onCreate={live.onCreate} onClose={() => setPlanning(false)} />}
    </GrowthFrame>
  );
}

export interface LiveQaSessionBoard {
  state: 'ready' | 'loading' | 'error' | 'not-found';
  onRetry?: () => void;
  session: LiveQaSession | null;
  questions: LiveAsk[];
  canAnonymous: boolean;
  canManage: boolean;
  blockedWords: string[];
  onAsk: (i: AskInput) => Promise<Posted>;
  onVote: (id: string) => Promise<unknown>;
  onRespond?: (id: string, status: string, reply: string) => Promise<unknown>;
  onModerate?: (id: string, action: 'publish' | 'hide') => Promise<unknown>;
  onBack: () => void;
  /** Stories and tests only. */
  start?: { writing?: boolean };
}

export function QaSessionScreen({ live }: { live: LiveQaSessionBoard }) {
  const s = live.session;
  return (
    <GrowthFrame area="engage" active="Ask leadership" persona={live.canManage ? 'hr' : 'emp'}>
      <FillPage>
        <PageHeader title={s?.title ?? 'Ask leadership'} description={s ? `${s.open ? 'Open for questions' : 'Closed'} · ${formatDate(new Date(`${s.opensOn}T00:00:00`))} to ${formatDate(new Date(`${s.closesOn}T00:00:00`))}` : undefined} actions={<Button onClick={live.onBack}>All sessions</Button>} />
        {live.state === 'not-found' ? (
          <EmptyState title="Not found" description="This session doesn't exist or isn't open to you." />
        ) : live.state === 'error' ? (
          <ErrorState title="We couldn't load the questions." description="Retry in a moment." onRetry={live.onRetry} />
        ) : live.state === 'loading' || !s ? (
          <Skeleton height={240} />
        ) : (
          <AskBoard kind="question" asks={live.questions} canAnonymous={live.canAnonymous} canManage={live.canManage} blockedWords={live.blockedWords} open={s.open} onSubmit={live.onAsk} onVote={live.onVote} onRespond={live.onRespond} onModerate={live.onModerate} emptyTitle="No questions yet." emptyText={s.open ? 'Ask the first one.' : 'Nobody asked a question in this session.'} start={live.start} />
        )}
      </FillPage>
    </GrowthFrame>
  );
}
