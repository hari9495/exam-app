import { useState } from 'react';
import { Button } from '../../components/button';
import { EmptyState, ErrorState, InlineAlert } from '../../components/feedback';
import { Card } from '../../components/shell';
import { FormField } from '../../components/field';
import { TextArea } from '../../components/inputs';
import { Segment } from '../../components/segment';
import { Heading, Spinner } from '../../components/foundations';
import { CandidateFrame } from './proctoring-shared';

// W-020 (founder answer 3213): the three pages a candidate opens from an email link: guardian or sourced-profile
// consent, the company's survey, and unsubscribe. No account; the link is the key. Only kit parts.

const Loading = () => <EmptyState icon={<Spinner size="md" label="Loading" />} title="Loading" description="This only takes a moment." />;
/** What a page shows when saving an answer fails (the answer stays on screen to send again). */
export const EMAIL_LINK_SAVE_FAILED = "We couldn't save your answer. Check your connection and try again.";

export type LiveEmailConsent =
  | { state: 'loading' }
  | { state: 'invalid' }
  | {
      state: 'ask';
      kind: 'guardian' | 'sourced';
      orgName: string;
      /** Guardian consent: the applicant under 18. */
      candidateName?: string;
      /** Sourced profile: the company's published talent-pool notice, word for word. */
      notice?: string;
      /** The answer being saved now (its button shows the spinner; neither sends again). */
      saving: boolean | null;
      error?: string | null;
      onAnswer: (agree: boolean) => void;
    }
  | { state: 'answered'; kind: 'guardian' | 'sourced'; orgName: string; agree: boolean };

/** HIR-05 guardian consent and HIR-20 sourced-profile consent, from the one consent email. */
export function EmailConsentScreen({ live }: { live: LiveEmailConsent }) {
  if (live.state === 'loading' || live.state === 'invalid')
    return (
      <CandidateFrame company="" user="">
        {live.state === 'loading' ? <Loading /> : <ErrorState title="This link is not valid" description="It may have been used already, or it has expired." />}
      </CandidateFrame>
    );
  const sourced = live.kind === 'sourced';
  if (live.state === 'answered')
    return (
      <CandidateFrame company={live.orgName} user="">
        {live.agree ? (
          <EmptyState title="Thank you" description={sourced ? 'Your details are kept for suitable jobs; you can withdraw at any time from any email we send.' : 'Your consent is recorded and the application can go ahead.'} />
        ) : (
          <EmptyState title="Your answer is recorded" description={sourced ? 'Your details have been deleted. You will not hear from us again.' : 'The application will not go further without your consent.'} />
        )}
      </CandidateFrame>
    );
  const send = (agree: boolean) => {
    if (live.saving === null) live.onAnswer(agree);
  };
  return (
    <CandidateFrame company={live.orgName} user="">
      <Card
        title={sourced ? 'Keep your details?' : 'Consent for an applicant under 18'}
        footer={
          <div className="yx-prc-row">
            <Button variant="primary" loading={live.saving === true} onClick={() => send(true)}>
              {sourced ? 'Keep my details' : 'I consent'}
            </Button>
            <Button loading={live.saving === false} onClick={() => send(false)}>
              {sourced ? 'Delete my details' : 'I do not consent'}
            </Button>
          </div>
        }
      >
        <p className="yx-prc-p">
          {sourced
            ? `${live.orgName} would like to keep your details to tell you about suitable jobs. Nothing more happens unless you agree.`
            : `${live.candidateName} has applied for a job at ${live.orgName}. As they are under 18, the application goes further only with the consent of a parent or lawful guardian.`}
        </p>
        {sourced && live.notice && <p className="yx-prc-small yx-prc-muted yx-prc-prewrap">{live.notice}</p>}
        {live.error && <InlineAlert tone="danger" title="Not saved">{live.error}</InlineAlert>}
      </Card>
    </CandidateFrame>
  );
}

export interface SurveyQuestion {
  type: 'rating' | 'text';
  prompt: string;
}
export type LiveSurveyLink =
  | { state: 'loading' | 'invalid' | 'thanks'; orgName?: string }
  | {
      state: 'ask';
      orgName: string;
      surveyName: string;
      questions: SurveyQuestion[];
      saving: boolean;
      error?: string | null;
      onSubmit: (answers: (number | string | null)[]) => void;
    };

const SCALE = [1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }));

/** The company's own survey (Settings › Surveys), from the survey email. Every question is optional. */
export function SurveyLinkScreen({ live }: { live: LiveSurveyLink }) {
  const questions = live.state === 'ask' ? live.questions : [];
  const [answers, setAnswers] = useState<(number | string | null)[]>(() => questions.map(() => null));
  const set = (i: number, v: number | string | null) => setAnswers((a) => questions.map((_, j) => (j === i ? v : (a[j] ?? null))));
  return (
    <CandidateFrame company={live.orgName ?? ''} user="">
      {live.state === 'loading' && <Loading />}
      {live.state === 'invalid' && <ErrorState title="Invalid link" description="This survey link isn't valid." />}
      {live.state === 'thanks' && <EmptyState title="Thank you" description="Your feedback has been recorded. You can close this page." />}
      {live.state === 'ask' && (
        <>
          <Heading level={1}>{live.surveyName}</Heading>
          <p className="yx-prc-muted">{live.orgName} would value your feedback. It only takes a minute.</p>
          <Card
            footer={
              <Button variant="primary" loading={live.saving} onClick={() => live.onSubmit(questions.map((_, i) => answers[i] ?? null))}>
                Submit feedback
              </Button>
            }
          >
            <div className="yx-prc-stack">
              {questions.map((q, i) => (
                <FormField key={i} label={q.prompt} optional>
                  {q.type === 'rating' ? (
                    <Segment label={q.prompt} options={SCALE} value={(answers[i] as number | null) ?? null} onChange={(v) => set(i, v)} />
                  ) : (
                    <TextArea rows={3} maxLength={5000} value={(answers[i] as string | null) ?? ''} onChange={(v) => set(i, v || null)} placeholder="Your answer (optional)" />
                  )}
                </FormField>
              ))}
              {live.error && <InlineAlert tone="danger" title="Not sent">{live.error}</InlineAlert>}
            </div>
          </Card>
        </>
      )}
    </CandidateFrame>
  );
}

export type LiveUnsubscribe =
  | { state: 'loading' | 'invalid' }
  | {
      state: 'ready';
      orgName: string;
      optedOut: boolean;
      /** True: gets WhatsApp messages about jobs; false: does not; null: never asked (no WhatsApp card). */
      whatsappOptedIn: boolean | null;
      saving: 'email' | 'whatsapp' | null;
      error?: string | null;
      onToggleEmail: () => void;
      onStopWhatsapp: () => void;
    };

/** The unsubscribe link in every email: stop or restart the company's emails, and stop WhatsApp messages (answer 561). */
export function UnsubscribeScreen({ live }: { live: LiveUnsubscribe }) {
  if (live.state !== 'ready')
    return (
      <CandidateFrame company="" user="">
        {live.state === 'loading' ? <Loading /> : <ErrorState title="Invalid link" description="This unsubscribe link isn't valid." />}
      </CandidateFrame>
    );
  const on = !live.optedOut;
  const idle = live.saving === null;
  return (
    <CandidateFrame company={live.orgName} user="">
      {live.error && <InlineAlert tone="danger" title="Not saved">{live.error}</InlineAlert>}
      <Card
        title="Emails from this organization"
        footer={
          <Button variant={on ? 'primary' : 'secondary'} loading={live.saving === 'email'} onClick={() => idle && live.onToggleEmail()}>
            {on ? 'Unsubscribe' : 'Re-subscribe'}
          </Button>
        }
      >
        <p className="yx-prc-p">{on ? 'You are subscribed to emails from this organization.' : 'You are unsubscribed and will not receive further emails from this organization.'}</p>
      </Card>
      {live.whatsappOptedIn !== null && (
        <Card
          title="WhatsApp messages about jobs"
          footer={
            live.whatsappOptedIn ? (
              <Button loading={live.saving === 'whatsapp'} onClick={() => idle && live.onStopWhatsapp()}>
                Stop WhatsApp messages about jobs
              </Button>
            ) : undefined
          }
        >
          <p className="yx-prc-p">{live.whatsappOptedIn ? 'You get WhatsApp messages about jobs from this organization.' : 'You get no WhatsApp messages about jobs from this organization.'}</p>
        </Card>
      )}
    </CandidateFrame>
  );
}
