import { useEffect, useState } from 'react';
import { Button } from '../../components/button';
import { InlineAlert, Skeleton } from '../../components/feedback';
import { AssistantPanel, useToast, type AssistantMessage } from '../../components/notify';
import { ConfirmDialog } from '../../components/overlay';

/** One message of a copilot chat, as `GET copilot` gives it. */
export interface CopilotMessageView {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  outcome: string | null;
  /** "Data used" (PLT-47): the look-ups the answer is based on, in words. */
  dataUsed: string[];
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
}

const UNSURE: Record<string, string> = {
  limit: 'The copilot stopped before it had a full answer. Ask a narrower question.',
  error: 'The answer did not come through.',
};

function toPanel(messages: CopilotMessageView[]): AssistantMessage[] {
  return messages.map((m) => ({
    id: m.id,
    role: m.role,
    text: m.dataUsed.length ? (
      <>
        {m.text}
        <span className="yx-ops-muted"> Data used: {m.dataUsed.join(' · ')}</span>
      </>
    ) : (
      m.text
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
  useEffect(() => {
    setConversation(props.state?.conversation ?? null);
    setRemaining(props.state?.remaining ?? { hour: 0, day: 0 });
  }, [props.state]);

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

  return (
    <div className="yx-ops-stack">
      {error && <InlineAlert tone="danger" title="That did not work">{error}</InlineAlert>}
      {noCredits && (
        <InlineAlert tone="warning" title="No AI allowance left this month">
          Your company has used this month's AI allowance. You can still do this in the app; nothing you asked for is lost.
        </InlineAlert>
      )}
      <AssistantPanel title="Copilot" placeholder="Ask about your leave, attendance, requests or policies" messages={toPanel(messages)} onSend={(t) => void send(t)} generating={Boolean(pending)} />
      <p className="yx-ops-muted">
        Answers come from your own records, through your company's AI, and never change anything. {remaining.hour} of {s.limits.hour} questions left this hour, {remaining.day} of {s.limits.day} today. Conversations are deleted {s.keepDays} days after the last message. For how to use YukthiX, use Ask YukthiX.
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
