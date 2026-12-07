// Workflow runner part 5, live (PLT-62; workflow-runner-design.md §8): Settings › Workflows › Draft with AI. The admin
// says what the workflow is about (and the desk) and describes it; the assistant drafts it through the same checks as a
// person's draft. A refused draft comes back in the assistant's words with the reason. A valid draft is saved as a
// draft only and shown on the canvas, read-only here: the person reviews it in the studio and publishes it themselves.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, PenLine } from 'lucide-react';
import { Button } from '../../components/button';
import { BuilderCanvas } from '../../components/builder';
import { EmptyState, InlineAlert, NoAccessState, ErrorState, Skeleton } from '../../components/feedback';
import { FormField } from '../../components/field';
import { AiBadge } from '../../components/display';
import { AssistantPanel, type AssistantMessage } from '../../components/notify';
import { Select } from '../../components/select';
import { PageHeader } from '../../components/shell';
import { definitionToFlow } from '../../lib/workflow-flow';
import { SettingsFrame } from './platform-b-kit';
import { studioSchema, type WorkflowRecord, type WorkflowRecordType } from './workflows-live';

type LoadState = 'ready' | 'loading' | 'error' | 'no-access';

export interface LiveAiBuild {
  state: LoadState;
  onRetry: () => void;
  recordTypes: WorkflowRecordType[];
  /** Drafts a workflow; resolves with the saved draft (as the studio loads it) and the assistant's explanation. */
  onDraft: (input: { recordType: string; scopeId: string | null; description: string }) => Promise<{ draft: WorkflowRecord; explanation: string }>;
  /** Opens the draft in the studio (review, save, publish). */
  onOpen: (id: string) => void;
  onBack: () => void;
}

const EXAMPLE = 'When an urgent ticket is raised, tell the desk leads; if it is still open 4 hours later, tell them again.';

export function AiBuildLive({ live }: { live: LiveAiBuild }) {
  const [about, setAbout] = useState<{ recordType: string | null; scopeId: string | null }>({ recordType: null, scopeId: null });
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ draft: WorkflowRecord; explanation: string } | null>(null);
  const draft = result?.draft ?? null;
  // The panel takes what the window leaves below it (fits 1278 x 635), like the studio's canvas.
  const boxEl = useRef<HTMLDivElement | null>(null);
  const [boxH, setBoxH] = useState<number | null>(null);
  const fit = useCallback(() => {
    const el = boxEl.current;
    if (!el || typeof window === 'undefined') return;
    const bottom = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--yx-space-6')) || 24;
    setBoxH(Math.max(320, Math.floor(window.innerHeight - el.getBoundingClientRect().top - bottom)));
  }, []);
  const boxRef = useCallback((el: HTMLDivElement | null) => {
    boxEl.current = el;
    fit();
  }, [fit]);
  // Measured again when anything above it changes (a bar shown above the page, a note above the panel).
  useLayoutEffect(fit);
  useEffect(() => {
    window.addEventListener('resize', fit);
    const main = boxEl.current?.closest('main');
    const ro = main && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    if (main) ro?.observe(main);
    return () => {
      window.removeEventListener('resize', fit);
      ro?.disconnect();
    };
  }, [fit]);
  const schema = useMemo(() => (draft ? studioSchema(draft.schema, draft.approval?.words ?? 'the approval policy') : null), [draft]);
  const flow = useMemo(() => (draft && schema ? definitionToFlow(draft.definition, draft.layout, schema.fields) : null), [draft, schema]);
  if (live.state === 'no-access') return <NoAccessState grantedBy="your System Admin" what="workflows" />;
  if (live.state === 'error') return <ErrorState title="We couldn't load what a workflow can be about." description="Try again." onRetry={live.onRetry} />;
  if (live.state === 'loading') return <Skeleton height={360} />;
  const rt = live.recordTypes.find((r) => r.key === about.recordType) ?? null;
  const say = (role: AssistantMessage['role'], text: string) => setMessages((m) => [...m, { id: `m${m.length + 1}`, role, text }]);
  const send = async (text: string) => {
    say('user', text);
    if (!rt) return say('assistant', 'Choose what the workflow is about first (on the left), then describe it again.');
    if (rt.scopes && !about.scopeId) return say('assistant', 'Choose the desk it is for first (on the left), then describe it again.');
    setBusy(true);
    try {
      const out = await live.onDraft({ recordType: rt.key, scopeId: rt.scopes ? about.scopeId : null, description: text });
      setResult(out);
      say('assistant', `I drafted "${out.draft.name}". ${out.explanation} It is saved as a draft and nothing runs. Review it in the studio, then publish it yourself.`);
    } catch (e) {
      say('assistant', e instanceof Error && e.message ? e.message : 'That did not go through. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <SettingsFrame active="Workflow Studio">
      <PageHeader
        title="Draft a workflow with AI"
        description="Describe it in your words. The assistant sees only what a workflow can use (triggers, fields, actions), never your records; it drafts, you publish."
        actions={
          <Button icon={ArrowLeft} onClick={live.onBack}>
            Workflows
          </Button>
        }
      />
      <div ref={boxRef} className="yxp-studio-ai yxp-studio-ai--fill" style={boxH ? { height: boxH } : undefined}>
        <div className="yxp-stack">
          {draft && flow && schema ? (
            <>
              <InlineAlert
                tone="info"
                title={
                  <span className="yxp-row">
                    Draft by the assistant <AiBadge />
                  </span>
                }
              >
                Review each step. The assistant can't publish or switch it on.{' '}
                <Button size="sm" variant="primary" icon={PenLine} onClick={() => live.onOpen(draft.id)}>
                  Review in the studio
                </Button>
              </InlineAlert>
              <div className="yxp-canvas">
                <BuilderCanvas layout="read" preview name={draft.name} schema={schema} defaultValue={flow} statusText="Draft by the assistant · not published" samples={[]} />
              </div>
            </>
          ) : (
            <>
              <div className="yxp-row">
                <FormField label="About" required>
                  <Select options={live.recordTypes.map((r) => ({ value: r.key, label: r.label }))} value={about.recordType} onChange={(recordType) => setAbout({ recordType, scopeId: null })} placeholder="Choose" />
                </FormField>
                {rt?.scopes && (
                  <FormField label="Desk" required helper={rt.scopes.length ? undefined : 'Set up a desk first.'}>
                    <Select options={rt.scopes.map((s) => ({ value: s.id, label: s.name }))} value={about.scopeId} onChange={(scopeId) => setAbout({ ...about, scopeId })} placeholder="Choose" />
                  </FormField>
                )}
              </div>
              <EmptyState title="Describe the automation you need." description="The assistant drafts the workflow here and explains it. It is saved as a draft; you review it and publish it yourself." />
            </>
          )}
        </div>
        <AssistantPanel messages={messages} onSend={(t) => void send(t)} generating={busy} defaultDraft={messages.length ? '' : EXAMPLE} placeholder="Describe the workflow you need" />
      </div>
    </SettingsFrame>
  );
}
