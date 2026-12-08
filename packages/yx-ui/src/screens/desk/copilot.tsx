import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '../../components/button';
import { InlineAlert, Skeleton } from '../../components/feedback';
import { AssistantPanel, useToast, type AssistantMessage } from '../../components/notify';
import { ChatLauncher, ChatWindow } from '../../components/chat-window';
import { MenuItem } from '../../components/menu';
import { ConfirmDialog } from '../../components/overlay';
import { CopilotActionCard } from '../platform-b/region-agent-screens';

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
  /** Edit: open the app's own form. */
  onOpen?: (href: string) => void;
  /**
   * The floating chat (founder 8 Dec 2026): a launcher at the bottom right and the chat window it opens. Without it the
   * copilot shows in place (the Help drawer's tab). The caller keeps `open` so the window survives page changes.
   */
  window?: { open: boolean; onOpenChange: (open: boolean) => void };
}

const UNSURE: Record<string, string> = {
  limit: 'The copilot stopped before it had a full answer. Ask a narrower question.',
  error: 'The answer did not come through.',
};

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

function toPanel(messages: CopilotMessageView[], card: (p: CopilotProposalView) => ReactNode): AssistantMessage[] {
  return messages.map((m) => ({
    id: m.id,
    role: m.role,
    text: (
      <>
        {m.text}
        {m.dataUsed.length > 0 && <span className="yx-ops-muted"> Data used: {m.dataUsed.join(' · ')}</span>}
        {m.proposals?.map(card)}
      </>
    ),
    uncertain: m.outcome && UNSURE[m.outcome] ? UNSURE[m.outcome] : undefined,
  }));
}

const statusOf = (e: unknown) => (e as { status?: number } | null)?.status;
const messageOf = (e: unknown) => (e instanceof Error && e.message ? e.message : 'That did not work. Try again.');

/**
 * Copilot part 1, in the Help drawer: answers about the person's own leave, attendance, requests and the company's
 * policies, from their own records through the company's AI. It never changes anything; "Data used" says what each
 * answer looked at. Off: says why. Credits used up: the drawn "no credits" message (PLT-47).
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
  useEffect(() => {
    setConversation(props.state?.conversation ?? null);
    setRemaining(props.state?.remaining ?? { hour: 0, day: 0 });
  }, [props.state]);

  // The floating chat shows only when the copilot is on for the person (the caller leaves it out otherwise).
  if (props.window && (props.loadError || !props.state?.on)) return null;
  if (props.loadError) return <InlineAlert tone="danger" title="The copilot did not load">{props.loadError}</InlineAlert>;
  if (!props.state) return <Skeleton height={240} />;
  const s = props.state;
  if (!s.on) return <InlineAlert tone="info" title="The copilot is off">{s.reason}</InlineAlert>;

  const messages = [...(conversation?.messages ?? []), ...(pending ? [{ id: 'pending', role: 'user' as const, text: pending, outcome: null, dataUsed: [] }] : [])];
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
  const about = `Answers come from your own records, through your company's AI. It can prepare leave, attendance fixes, requests and draft claims, but nothing is submitted until you press Confirm. ${remaining.hour} of ${s.limits.hour} questions left this hour, ${remaining.day} of ${s.limits.day} today. Conversations are deleted ${s.keepDays} days after the last message. For how to use YukthiX, use Ask YukthiX.`;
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
        <ChatLauncher label="Ask the copilot" open={w.open} onOpen={() => w.onOpenChange(true)} />
        <ChatWindow
          open={w.open}
          onMinimise={() => w.onOpenChange(false)}
          onClose={() => {
            w.onOpenChange(false);
            setConversation(null);
          }}
          title="Copilot"
          placeholder="Ask about your leave, attendance, requests or policies"
          messages={toPanel(messages, card)}
          onSend={(t) => void send(t)}
          generating={Boolean(pending)}
          empty={{ title: 'Ask about your leave, attendance, requests or policies', description: 'I can prepare a leave request, an attendance fix, a request or a draft claim for you to check.' }}
          note={`Nothing is submitted until you confirm · ${remaining.hour} of ${s.limits.hour} left this hour`}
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
      <AssistantPanel title="Copilot" placeholder="Ask about your leave, attendance, requests or policies" messages={toPanel(messages, card)} onSend={(t) => void send(t)} generating={Boolean(pending)} />
      <p className="yx-ops-muted">
        Answers come from your own records, through your company's AI. It can prepare leave, attendance fixes, requests and draft claims, but nothing is submitted until you press Confirm. {remaining.hour} of {s.limits.hour} questions left this hour, {remaining.day} of {s.limits.day} today. Conversations are deleted {s.keepDays} days after the last message. For how to use YukthiX, use Ask YukthiX.
      </p>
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
