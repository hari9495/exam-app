import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '../../components/button';
import { InlineAlert, Skeleton } from '../../components/feedback';
import { ASSISTANT_NAME, AssistantPanel, useToast, type AssistantMessage } from '../../components/notify';
import { ChatLauncher, ChatWindow } from '../../components/chat-window';
import { MenuItem } from '../../components/menu';
import { ConfirmDialog } from '../../components/overlay';
import { CopilotActionCard } from '../platform-b/region-agent-screens';
import { AgentPlanCard, type PlanStepState } from '../platform-b/platform-b-kit';

/** One message of a copilot chat, as `GET copilot` gives it. */
export interface CopilotMessageView {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  outcome: string | null;
  /** "Data used" (PLT-47): the look-ups the answer is based on, in words. */
  dataUsed: string[];
  /** Copilot part 2: what the answer prepared for the person to check and confirm. */
  proposals?: CopilotProposalView[];
  /** A how-to answer from YukthiX help: its articles, and the help chat's ids for thumbs and a feature request. */
  help?: CopilotHelpView | null;
  /** Copilot part 4 (PLT-63 / PLT-64): a plan of several steps the person approves as a whole. */
  plan?: CopilotPlanView | null;
}

/** One step of a plan: a prepared action with its place, the screen it uses and whether its module can undo it. */
export interface CopilotPlanStepView extends Omit<CopilotProposalView, 'status'> {
  status: CopilotProposalView['status'] | 'skipped' | 'undone';
  step: number;
  screen: string;
  undoable: boolean;
}

/** A plan, as the API gives it; after Undo, how many steps were taken back and which the module refused. */
export interface CopilotPlanView {
  id: string;
  status: 'proposed' | 'running' | 'finished' | 'cancelled' | 'expired';
  expiresAt: string;
  steps: CopilotPlanStepView[];
  undone?: number;
  refused?: { step: number; reason: string }[];
}

/** The help assistant's part of an answer (answers 2101 to 2108): grounded in YukthiX help articles. */
export interface CopilotHelpView {
  conversationId: string;
  answerId: string;
  /** answered, not_covered, needs_person, feature_request, buying, refused, error. */
  outcome: string;
  sources: { title: string; href: string | null }[];
}

/** A prepared action (PLT-47 "Check and confirm"), as the API gives it. */
export interface CopilotProposalView {
  id: string;
  tool: string;
  title: string;
  changes: { field: string; value: string; masked?: boolean }[];
  dataUsed: string[];
  status: 'proposed' | 'running' | 'confirmed' | 'failed' | 'cancelled' | 'edited' | 'expired';
  expiresAt: string;
  ref: string | null;
  reason: string | null;
  /** After Confirm: the app's own words. */
  message?: string | null;
  /** After Edit: the app's own form to open. */
  href?: string | null;
}

export interface CopilotConversationView {
  id: string;
  turns: number;
  messages: CopilotMessageView[];
}

/** `GET copilot`. */
export interface CopilotState {
  on: boolean;
  /** "help": the company's AI is off, so only how-to questions are answered (from YukthiX help). */
  mode?: 'full' | 'help';
  /** Why it is off, in words (the company has not switched it on; its AI provider is not approved). */
  reason: string | null;
  provider: { host: string; region: string } | null;
  keepDays: number;
  limits: { hour: number; day: number };
  remaining: { hour: number; day: number };
  conversation: CopilotConversationView | null;
}

export interface CopilotProps {
  /** Null while loading. */
  state: CopilotState | null;
  loadError?: string | null;
  onAsk: (question: string, conversationId?: string) => Promise<{ remaining: { hour: number; day: number }; conversation: CopilotConversationView }>;
  onDelete: (conversationId: string) => Promise<unknown>;
  /** Confirm, Cancel or Edit a prepared action (the person's own click). */
  onProposal?: (id: string, how: 'confirm' | 'cancel' | 'edit') => Promise<CopilotProposalView>;
  /** Part 4: approve, cancel or undo a whole plan (the person's own click). */
  onPlan?: (id: string, how: 'approve' | 'cancel' | 'undo') => Promise<CopilotPlanView>;
  /** Edit: open the app's own form. */
  onOpen?: (href: string) => void;
  /** Thumbs on a how-to answer (kept with YukthiX help's answers, for its staff review). */
  onFeedback?: (answerId: string, value: 'up' | 'down') => Promise<unknown>;
  /** Answer 2105: "Send feature request" from a how-to answer about something YukthiX does not do. */
  onFeatureRequest?: (helpConversationId: string, title: string) => Promise<{ number: number }>;
  /**
   * The floating chat (founder 8 Dec 2026): a launcher at the bottom right and the chat window it opens. Without it the
   * copilot shows in place (the Help drawer's tab). The caller keeps `open` so the window survives page changes.
   */
  window?: { open: boolean; onOpenChange: (open: boolean) => void };
}

const UNSURE: Record<string, string> = {
  limit: `${ASSISTANT_NAME} stopped before it had a full answer. Ask a narrower question.`,
  error: 'The answer did not come through.',
};

/** A how-to answer's own words for what it could not do (as in the Help tab before the merge). */
const HELP_UNSURE: Record<string, string> = {
  not_covered: 'YukthiX help does not cover this. A person can answer it: raise a ticket from Help.',
  needs_person: 'Someone needs to look at your account. Raise a ticket from Help.',
  refused: `This is not something ${ASSISTANT_NAME} can help with.`,
  error: 'The answer did not come through.',
};

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

const STEP_STATE: Record<CopilotPlanStepView['status'], PlanStepState> = { proposed: 'waiting', running: 'running', confirmed: 'done', failed: 'failed', edited: 'handed-off', skipped: 'skipped', undone: 'undone', cancelled: 'skipped', expired: 'skipped' };

/** What a step did, in the app's words. */
function stepResult(s: CopilotPlanStepView, failedAt: number | undefined): string | undefined {
  if (s.status === 'confirmed') return s.ref ?? 'Done';
  if (s.status === 'failed') return s.reason ?? 'It could not be done.';
  if (s.status === 'undone') return s.reason ?? 'Undone';
  if (s.status === 'edited') return 'Not run here: open it and confirm it on its own screen.';
  if (s.status === 'skipped') return failedAt ? `Not run: step ${failedAt} failed.` : 'Not run.';
  return undefined;
}

/** The plan's last line: what was done, what waits on its own screen, where it stopped, what was undone. */
function planSummary(p: CopilotPlanView): string | undefined {
  if (p.status === 'cancelled') return 'Cancelled. Nothing was run.';
  if (p.status === 'expired') return 'It expired before it was approved. Nothing was run. Ask again, or do it in the app.';
  if (p.status !== 'finished') return undefined;
  const n = (st: string) => p.steps.filter((s) => s.status === st).length;
  const failed = p.steps.find((s) => s.status === 'failed');
  return [
    `${n('confirmed')} of ${p.steps.length} steps done.`,
    n('edited') ? `${n('edited')} to confirm on its own screen.` : '',
    failed ? `Stopped at step ${failed.step}; the rest did not run.` : '',
    n('undone') ? `${n('undone')} undone.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

function toPanel(messages: CopilotMessageView[], card: (p: CopilotProposalView) => ReactNode, plan: (m: CopilotMessageView) => ReactNode, extra: (m: CopilotMessageView) => ReactNode, rated: Record<string, 'up' | 'down'>): AssistantMessage[] {
  return messages.map((m) => ({
    id: m.id,
    role: m.role,
    text: (
      <>
        {m.text}
        {/* A how-to answer cites its articles instead (the sources under it). */}
        {!m.help && m.dataUsed.length > 0 && <span className="yx-ops-muted"> Data used: {m.dataUsed.join(' · ')}</span>}
        {m.proposals?.map(card)}
        {m.plan && plan(m)}
        {extra(m)}
      </>
    ),
    sources: m.help?.sources.filter((x): x is { title: string; href: string } => Boolean(x.href)).map((x) => ({ label: x.title, href: x.href })),
    uncertain: m.help && HELP_UNSURE[m.help.outcome] ? HELP_UNSURE[m.help.outcome] : m.outcome && UNSURE[m.outcome] ? UNSURE[m.outcome] : undefined,
    // Thumbs only on how-to answers: their rating goes to YukthiX help's staff review (answer 2132).
    noFeedback: !m.help,
    feedback: m.help ? rated[m.help.answerId] : undefined,
  }));
}

const statusOf = (e: unknown) => (e as { status?: number } | null)?.status;
const messageOf = (e: unknown) => (e instanceof Error && e.message ? e.message : 'That did not work. Try again.');

/**
 * Ask YukthiX (founder 8 Dec 2026: one bot): how-to questions answered from YukthiX help, citing its articles; and,
 * when the company's AI is on, the person's own leave, attendance, requests and the company's policies from their own
 * records, with actions prepared for them to confirm. "Data used" says what each answer looked at. Off: says why.
 * Credits used up: the drawn "no credits" message (PLT-47).
 */
export function Copilot(props: CopilotProps) {
  const { toast } = useToast();
  const [conversation, setConversation] = useState<CopilotConversationView | null>(props.state?.conversation ?? null);
  const [remaining, setRemaining] = useState(props.state?.remaining ?? { hour: 0, day: 0 });
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [noCredits, setNoCredits] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [rated, setRated] = useState<Record<string, 'up' | 'down'>>({});
  const [requested, setRequested] = useState<Record<string, number>>({});
  useEffect(() => {
    setConversation(props.state?.conversation ?? null);
    setRemaining(props.state?.remaining ?? { hour: 0, day: 0 });
  }, [props.state]);

  // The floating chat shows only when the copilot is on for the person (the caller leaves it out otherwise).
  if (props.window && (props.loadError || !props.state?.on)) return null;
  if (props.loadError) return <InlineAlert tone="danger" title={`${ASSISTANT_NAME} did not load`}>{props.loadError}</InlineAlert>;
  if (!props.state) return <Skeleton height={240} />;
  const s = props.state;
  if (!s.on) return <InlineAlert tone="info" title={`${ASSISTANT_NAME} is off`}>{s.reason}</InlineAlert>;
  const full = s.mode !== 'help';

  const messages: CopilotMessageView[] = [...(conversation?.messages ?? []), ...(pending ? [{ id: 'pending', role: 'user' as const, text: pending, outcome: null, dataUsed: [] }] : [])];
  const send = async (text: string) => {
    setPending(text);
    setError(null);
    try {
      const r = await props.onAsk(text, conversation?.id);
      setConversation(r.conversation);
      setRemaining(r.remaining);
      setNoCredits(false);
    } catch (e) {
      if (statusOf(e) === 402) setNoCredits(true);
      else setError(messageOf(e));
    } finally {
      setPending(null);
    }
  };

  // A card's Confirm, Cancel or Edit: the card shows what happened (the app's own words); Edit opens the app's form.
  const decide = async (p: CopilotProposalView, how: 'confirm' | 'cancel' | 'edit') => {
    if (!props.onProposal || busy) return;
    setBusy(p.id);
    setError(null);
    try {
      const next = await props.onProposal(p.id, how);
      setConversation((c) => (c ? { ...c, messages: c.messages.map((m) => ({ ...m, proposals: m.proposals?.map((x) => (x.id === p.id ? next : x)) })) } : c));
      if (how === 'confirm' && next.status === 'confirmed') toast({ tone: 'success', title: next.message ?? 'Submitted' });
      if (how === 'edit' && next.href) props.onOpen?.(next.href);
    } catch (e) {
      setError(messageOf(e));
      // 410: the server closed it as expired; the card says so instead of still offering Confirm.
      if (statusOf(e) === 410) setConversation((c) => (c ? { ...c, messages: c.messages.map((m) => ({ ...m, proposals: m.proposals?.map((x) => (x.id === p.id ? { ...x, status: 'expired' as const } : x)) })) } : c));
    } finally {
      setBusy(null);
    }
  };
  const card = (p: CopilotProposalView) => (
    <CopilotActionCard
      key={p.id}
      action={{ title: p.title, changes: p.changes, dataUsed: p.dataUsed }}
      compact={Boolean(props.window)}
      live={{ status: p.status, message: p.message, reason: p.reason, expiresText: `Confirm by ${timeOf(p.expiresAt)}`, busy: busy === p.id, onConfirm: () => void decide(p, 'confirm'), onCancel: () => void decide(p, 'cancel'), onEdit: () => void decide(p, 'edit') }}
    />
  );
  // Part 4: approve, cancel or undo a plan; the card shows each step's result in the app's own words.
  const decidePlan = async (p: CopilotPlanView, how: 'approve' | 'cancel' | 'undo') => {
    if (!props.onPlan || busy) return;
    setBusy(p.id);
    setError(null);
    try {
      const next = await props.onPlan(p.id, how);
      setConversation((c) => (c ? { ...c, messages: c.messages.map((m) => (m.plan?.id === p.id ? { ...m, plan: next } : m)) } : c));
      const failed = next.steps.find((s) => s.status === 'failed');
      if (how === 'approve') toast(failed ? { tone: 'error', title: `Stopped at step ${failed.step}`, description: failed.reason ?? undefined } : { tone: 'success', title: 'Plan done', description: planSummary(next) });
      if (how === 'cancel') toast({ tone: 'success', title: 'Plan cancelled' });
      if (how === 'undo') {
        if (next.refused?.length) setError(next.refused.map((r) => `Step ${r.step}: ${r.reason}`).join(' '));
        toast(next.undone ? { tone: 'success', title: `${next.undone} ${next.undone === 1 ? 'step' : 'steps'} undone` } : { tone: 'warning', title: 'Nothing was undone' });
      }
    } catch (e) {
      setError(messageOf(e));
      if (statusOf(e) === 410) setConversation((c) => (c ? { ...c, messages: c.messages.map((m) => (m.plan?.id === p.id ? { ...m, plan: { ...p, status: 'expired' as const } } : m)) } : c));
    } finally {
      setBusy(null);
    }
  };
  const planCard = (m: CopilotMessageView) => {
    const p = m.plan!;
    const sending = busy === p.id;
    const phase = p.status === 'running' || (sending && p.status === 'proposed') ? 'progress' : p.status === 'proposed' ? 'plan' : p.status === 'finished' ? 'summary' : 'cancelled';
    const failedAt = p.steps.find((s) => s.status === 'failed')?.step;
    return (
      <AgentPlanCard
        key={p.id}
        compact={Boolean(props.window)}
        request={question(m)}
        actingAs="as you, with your own permissions"
        phase={phase}
        busy={sending}
        steps={p.steps.map((s) => ({
          id: s.id,
          action: s.title,
          records: s.changes.slice(0, 2).map((c) => c.value).join(' · '),
          api: s.screen,
          irreversible: !s.undoable,
          alwaysConfirm: s.undoable ? undefined : 'no-undo',
          state: sending && s.status === 'proposed' ? 'running' : STEP_STATE[s.status],
          result: stepResult(s, failedAt),
          screen: 'the form',
        }))}
        summary={planSummary(p)}
        onApprove={() => void decidePlan(p, 'approve')}
        onCancel={() => void decidePlan(p, 'cancel')}
        onUndo={() => void decidePlan(p, 'undo')}
        onOpenScreen={(st) => {
          const href = p.steps.find((x) => x.id === st.id)?.href;
          if (href) props.onOpen?.(href);
        }}
      />
    );
  };
  const feedback = (id: string, value: 'up' | 'down') => {
    const h = messages.find((m) => m.id === id)?.help;
    if (!h || !props.onFeedback) return;
    props.onFeedback(h.answerId, value).then(() => setRated((r) => ({ ...r, [h.answerId]: value })), (e) => setError(messageOf(e)));
  };
  // Answer 2105: the person's own question becomes the request's title (5 to 200 characters), once per answer.
  const question = (m: CopilotMessageView) => messages[messages.indexOf(m) - 1]?.text ?? '';
  const extra = (m: CopilotMessageView) => {
    const h = m.help;
    if (!h || h.outcome !== 'feature_request' || !props.onFeatureRequest) return null;
    if (requested[h.conversationId]) return <span className="yx-ops-muted"> Feature request {requested[h.conversationId]} sent.</span>;
    const title = question(m).replace(/\s+/g, ' ').trim().slice(0, 200).padEnd(5, '.');
    const send = () =>
      props.onFeatureRequest!(h.conversationId, title).then(
        (r) => {
          setRequested((x) => ({ ...x, [h.conversationId]: r.number }));
          toast({ tone: 'success', title: 'Feature request sent', description: `Request ${r.number}. You will be told when it is done.` });
        },
        (e) => setError(messageOf(e)),
      );
    return (
      <span className="yx-ops-row">
        <Button size="sm" onClick={() => void send()}>Send feature request</Button>
      </span>
    );
  };
  const about = full
    ? `How-to answers come from YukthiX help. Answers about your leave, attendance, requests and policies come from your own records, through your company's AI. It can prepare leave, attendance fixes, requests and draft claims, but nothing is submitted until you press Confirm. ${remaining.hour} of ${s.limits.hour} questions left this hour, ${remaining.day} of ${s.limits.day} today. Conversations are deleted ${s.keepDays} days after the last message.`
    : `Answers come from YukthiX help, never from your company's records. ${s.reason ?? ''} ${remaining.hour} of ${s.limits.hour} questions left this hour, ${remaining.day} of ${s.limits.day} today. Conversations are deleted ${s.keepDays} days after the last message.`;
  const asks = full ? 'Ask how to do something, or about your leave, attendance, requests or policies' : 'Ask how to do something in YukthiX';
  const removeChat = async () => {
    await props.onDelete(conversation!.id);
    setConversation(null);
    toast({ tone: 'success', title: 'Conversation deleted' });
  };

  if (props.window) {
    const w = props.window;
    const used = remaining.hour <= 0 || remaining.day <= 0;
    return (
      <>
        <ChatLauncher label={`Open ${ASSISTANT_NAME}`} open={w.open} onOpen={() => w.onOpenChange(true)} />
        <ChatWindow
          open={w.open}
          onMinimise={() => w.onOpenChange(false)}
          onClose={() => {
            w.onOpenChange(false);
            setConversation(null);
          }}
          title={ASSISTANT_NAME}
          placeholder={asks}
          messages={toPanel(messages, card, planCard, extra, rated)}
          onSend={(t) => void send(t)}
          onFeedback={feedback}
          generating={Boolean(pending)}
          empty={{ title: asks, description: full ? 'Answers to how-to questions come from YukthiX help. I can also prepare a leave request, an attendance fix, a request or a draft claim for you to check.' : 'Answers come from YukthiX help articles.' }}
          note={full ? `Nothing is submitted until you confirm · ${remaining.hour} of ${s.limits.hour} left this hour` : `Answers from YukthiX help · ${remaining.hour} of ${s.limits.hour} left this hour`}
          about={about}
          menu={
            <>
              <MenuItem onSelect={() => setConversation(null)}>New conversation</MenuItem>
              <MenuItem destructive disabled={!conversation} onSelect={() => setDeleting(true)}>
                Delete conversation
              </MenuItem>
            </>
          }
          alert={
            error ? (
              <InlineAlert tone="danger" title="That did not work">{error}</InlineAlert>
            ) : noCredits ? (
              <InlineAlert tone="warning" title="No AI allowance left this month">You can still do this in the app; nothing you asked for is lost.</InlineAlert>
            ) : used ? (
              <InlineAlert tone="info" title={remaining.day <= 0 ? 'No questions left today' : 'No questions left this hour'}>
                You have asked {remaining.day <= 0 ? `${s.limits.day} questions today` : `${s.limits.hour} questions this hour`}. You can still do it in the app.
              </InlineAlert>
            ) : undefined
          }
        />
        <ConfirmDialog
          open={deleting}
          onOpenChange={setDeleting}
          title="Delete this conversation?"
          consequence="The questions and answers are deleted now and cannot be brought back. The record that you asked stays, without the words."
          confirmLabel="Delete conversation"
          destructive
          onConfirm={removeChat}
        />
      </>
    );
  }

  return (
    <div className="yx-ops-stack">
      {error && <InlineAlert tone="danger" title="That did not work">{error}</InlineAlert>}
      {noCredits && (
        <InlineAlert tone="warning" title="No AI allowance left this month">
          Your company has used this month's AI allowance. You can still do this in the app; nothing you asked for is lost.
        </InlineAlert>
      )}
      <AssistantPanel title={ASSISTANT_NAME} placeholder={asks} messages={toPanel(messages, card, planCard, extra, rated)} onSend={(t) => void send(t)} onFeedback={feedback} generating={Boolean(pending)} />
      <p className="yx-ops-muted">{about}</p>
      {conversation && (
        <div className="yx-ops-row">
          <Button onClick={() => setConversation(null)}>New conversation</Button>
          <ConfirmDialog
            trigger={<Button>Delete conversation</Button>}
            title="Delete this conversation?"
            consequence="The questions and answers are deleted now and cannot be brought back. The record that you asked stays, without the words."
            confirmLabel="Delete conversation"
            destructive
            onConfirm={async () => {
              await props.onDelete(conversation.id);
              setConversation(null);
              toast({ tone: 'success', title: 'Conversation deleted' });
            }}
          />
        </div>
      )}
    </div>
  );
}

/**
 * The Help drawer's Ask YukthiX tab on desk widths (founder 8 Dec 2026): one chat, so the tab opens the floating
 * window instead of holding a second one. Under 768px the tab holds the chat itself (`Copilot` without `window`).
 */
export function AskYukthixOpen({ onOpen }: { onOpen: () => void }) {
  return (
    <div className="yx-ops-stack">
      <p className="yx-ops-muted">Ask how to do something in YukthiX, or about your own leave, attendance, requests and policies. {ASSISTANT_NAME} opens at the bottom right and stays open as you move between pages.</p>
      <span>
        <Button variant="primary" onClick={onOpen}>Open {ASSISTANT_NAME}</Button>
      </span>
    </div>
  );
}
