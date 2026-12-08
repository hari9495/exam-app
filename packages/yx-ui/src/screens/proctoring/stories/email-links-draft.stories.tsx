import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../../../components/button';
import { EmptyState, ErrorState } from '../../../components/feedback';
import { Card } from '../../../components/shell';
import { FormField } from '../../../components/field';
import { TextArea } from '../../../components/inputs';
import { Segment } from '../../../components/segment';
import { Heading, Spinner } from '../../../components/foundations';
import { CandidateFrame } from '../proctoring-shared';

// W-020: drafts for the three pages opened from an email link (consent/[kind]/[token], survey/[token],
// unsubscribe/[token]). Built only from existing kit parts, with the live pages' own wording. Story-only until the
// founder approves them; then they move into a screen file and the pages are wired.
const ORG = 'Kaveri Foods';
const Loading = () => <EmptyState icon={<Spinner size="md" label="Loading" />} title="Loading" description="This only takes a moment." />;

type ConsentState = 'loading' | 'ask' | 'yes' | 'no' | 'invalid';
function ConsentDraft({ kind, state }: { kind: 'guardian' | 'sourced'; state: ConsentState }) {
  const sourced = kind === 'sourced';
  return (
    <CandidateFrame company={state === 'invalid' || state === 'loading' ? '' : ORG} user="">
      {state === 'loading' && <Loading />}
      {state === 'invalid' && <ErrorState title="This link is not valid" description="It may have been used already, or it has expired." />}
      {state === 'yes' && (
        <EmptyState
          title="Thank you"
          description={sourced ? 'Your details are kept for suitable jobs; you can withdraw at any time from any email we send.' : 'Your consent is recorded and the application can go ahead.'}
        />
      )}
      {state === 'no' && (
        <EmptyState
          title="Your answer is recorded"
          description={sourced ? 'Your details have been deleted. You will not hear from us again.' : 'The application will not go further without your consent.'}
        />
      )}
      {state === 'ask' && (
        <Card
          title={sourced ? 'Keep your details?' : 'Consent for an applicant under 18'}
          footer={
            <div className="yx-prc-row">
              <Button variant="primary">{sourced ? 'Keep my details' : 'I consent'}</Button>
              <Button>{sourced ? 'Delete my details' : 'I do not consent'}</Button>
            </div>
          }
        >
          <p className="yx-prc-p">
            {sourced
              ? `${ORG} would like to keep your details to tell you about suitable jobs. Nothing more happens unless you agree.`
              : `Arjun Nair has applied for a job at ${ORG}. As they are under 18, the application goes further only with the consent of a parent or lawful guardian.`}
          </p>
          {/* Live: the company's published talent-pool notice (Hiring › Careers site › Consent notices). */}
          {sourced && <p className="yx-prc-small yx-prc-muted">[The company's published talent-pool notice is shown here, word for word.]</p>}
        </Card>
      )}
    </CandidateFrame>
  );
}

type SurveyState = 'loading' | 'ask' | 'thanks' | 'invalid';
function SurveyDraft({ state }: { state: SurveyState }) {
  const [rating, setRating] = useState<number | null>(null);
  const [ease, setEase] = useState<number | null>(4);
  const [comment, setComment] = useState('');
  const scale = [1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }));
  return (
    <CandidateFrame company={state === 'ask' || state === 'thanks' ? ORG : ''} user="">
      {state === 'loading' && <Loading />}
      {state === 'invalid' && <ErrorState title="Invalid link" description="This survey link isn't valid." />}
      {state === 'thanks' && <EmptyState title="Thank you" description="Your feedback has been recorded. You can close this page." />}
      {state === 'ask' && (
        <>
          <Heading level={1}>Assessment feedback</Heading>
          <p className="yx-prc-muted">{ORG} would value your feedback. It only takes a minute.</p>
          <Card footer={<Button variant="primary">Submit feedback</Button>}>
            <div className="yx-prc-stack">
              <FormField label="How was the test overall? (1 = poor, 5 = very good)" optional>
                <Segment label="How was the test overall?" options={scale} value={rating} onChange={setRating} />
              </FormField>
              <FormField label="How easy were the instructions to follow?" optional>
                <Segment label="How easy were the instructions to follow?" options={scale} value={ease} onChange={setEase} />
              </FormField>
              <FormField label="Anything we could do better?" optional>
                <TextArea rows={3} maxLength={5000} value={comment} onChange={setComment} placeholder="Your answer (optional)" />
              </FormField>
            </div>
          </Card>
        </>
      )}
    </CandidateFrame>
  );
}

type UnsubState = 'loading' | 'subscribed' | 'unsubscribed' | 'invalid';
function UnsubscribeDraft({ state, whatsapp }: { state: UnsubState; whatsapp?: boolean }) {
  const on = state === 'subscribed';
  return (
    <CandidateFrame company={on || state === 'unsubscribed' ? ORG : ''} user="">
      {state === 'loading' && <Loading />}
      {state === 'invalid' && <ErrorState title="Invalid link" description="This unsubscribe link isn't valid." />}
      {(on || state === 'unsubscribed') && (
        <Card title="Emails from this organization" footer={<Button variant={on ? 'primary' : 'secondary'}>{on ? 'Unsubscribe' : 'Re-subscribe'}</Button>}>
          <p className="yx-prc-p">{on ? 'You are subscribed to emails from this organization.' : 'You are unsubscribed and will not receive further emails from this organization.'}</p>
        </Card>
      )}
      {(on || state === 'unsubscribed') && whatsapp !== undefined && (
        <Card title="WhatsApp messages about jobs" footer={whatsapp ? <Button>Stop WhatsApp messages about jobs</Button> : undefined}>
          <p className="yx-prc-p">{whatsapp ? 'You get WhatsApp messages about jobs from this organization.' : 'You get no WhatsApp messages about jobs from this organization.'}</p>
        </Card>
      )}
    </CandidateFrame>
  );
}

const meta: Meta = { title: 'Screens/Proctoring/W-020 · Email-link pages (DRAFT - founder approval pending)', parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj;

export const ConsentGuardianAsk: S = { name: 'DRAFT · Guardian consent · asked', render: () => <ConsentDraft kind="guardian" state="ask" /> };
export const ConsentGuardianYes: S = { name: 'DRAFT · Guardian consent · given', render: () => <ConsentDraft kind="guardian" state="yes" /> };
export const ConsentGuardianNo: S = { name: 'DRAFT · Guardian consent · refused', render: () => <ConsentDraft kind="guardian" state="no" /> };
export const ConsentSourcedAsk: S = { name: 'DRAFT · Sourced profile · asked', render: () => <ConsentDraft kind="sourced" state="ask" /> };
export const ConsentSourcedYes: S = { name: 'DRAFT · Sourced profile · kept', render: () => <ConsentDraft kind="sourced" state="yes" /> };
export const ConsentSourcedNo: S = { name: 'DRAFT · Sourced profile · deleted', render: () => <ConsentDraft kind="sourced" state="no" /> };
export const ConsentLoading: S = { name: 'DRAFT · Consent · loading', render: () => <ConsentDraft kind="guardian" state="loading" /> };
export const ConsentInvalid: S = { name: 'DRAFT · Consent · link not valid', render: () => <ConsentDraft kind="guardian" state="invalid" /> };

export const SurveyAsk: S = { name: 'DRAFT · Survey · questions', render: () => <SurveyDraft state="ask" /> };
export const SurveyThanks: S = { name: 'DRAFT · Survey · thank you', render: () => <SurveyDraft state="thanks" /> };
export const SurveyLoading: S = { name: 'DRAFT · Survey · loading', render: () => <SurveyDraft state="loading" /> };
export const SurveyInvalid: S = { name: 'DRAFT · Survey · link not valid', render: () => <SurveyDraft state="invalid" /> };

export const UnsubSubscribed: S = { name: 'DRAFT · Unsubscribe · subscribed, WhatsApp on', render: () => <UnsubscribeDraft state="subscribed" whatsapp /> };
export const UnsubUnsubscribed: S = { name: 'DRAFT · Unsubscribe · unsubscribed, WhatsApp off', render: () => <UnsubscribeDraft state="unsubscribed" whatsapp={false} /> };
export const UnsubNoWhatsapp: S = { name: 'DRAFT · Unsubscribe · subscribed, never asked about WhatsApp', render: () => <UnsubscribeDraft state="subscribed" /> };
export const UnsubLoading: S = { name: 'DRAFT · Unsubscribe · loading', render: () => <UnsubscribeDraft state="loading" /> };
export const UnsubInvalid: S = { name: 'DRAFT · Unsubscribe · link not valid', render: () => <UnsubscribeDraft state="invalid" /> };
