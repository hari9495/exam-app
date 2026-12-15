import type { Meta, StoryObj } from '@storybook/react-vite';
import { EmailConsentScreen, SurveyLinkScreen, UnsubscribeScreen, EMAIL_LINK_SAVE_FAILED } from '../email-links';

// W-020 (founder answer 3213): the pages a candidate opens from an email link.
const ORG = 'Kaveri Foods';
const noop = () => {};
const NOTICE = 'Kaveri Foods keeps your name, contact details and work history in its talent pool for 12 months to contact you about suitable jobs.\nYou can withdraw at any time from any email we send.';
const QUESTIONS = [
  { type: 'rating' as const, prompt: 'How was the test overall? (1 = poor, 5 = very good)' },
  { type: 'rating' as const, prompt: 'How easy were the instructions to follow?' },
  { type: 'text' as const, prompt: 'Anything we could do better?' },
];

const meta: Meta = { title: 'Screens/Proctoring/W-020 · Email-link pages', parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj;

export const ConsentGuardianAsk: S = { name: 'Guardian consent · asked', render: () => <EmailConsentScreen live={{ state: 'ask', kind: 'guardian', orgName: ORG, candidateName: 'Arjun Nair', saving: null, onAnswer: noop }} /> };
export const ConsentGuardianSaving: S = { name: 'Guardian consent · saving', render: () => <EmailConsentScreen live={{ state: 'ask', kind: 'guardian', orgName: ORG, candidateName: 'Arjun Nair', saving: true, onAnswer: noop }} /> };
export const ConsentGuardianYes: S = { name: 'Guardian consent · given', render: () => <EmailConsentScreen live={{ state: 'answered', kind: 'guardian', orgName: ORG, agree: true }} /> };
export const ConsentGuardianNo: S = { name: 'Guardian consent · refused', render: () => <EmailConsentScreen live={{ state: 'answered', kind: 'guardian', orgName: ORG, agree: false }} /> };
export const ConsentSourcedAsk: S = { name: 'Sourced profile · asked', render: () => <EmailConsentScreen live={{ state: 'ask', kind: 'sourced', orgName: ORG, notice: NOTICE, saving: null, onAnswer: noop }} /> };
export const ConsentSourcedFailed: S = { name: 'Sourced profile · saving failed', render: () => <EmailConsentScreen live={{ state: 'ask', kind: 'sourced', orgName: ORG, notice: NOTICE, saving: null, error: EMAIL_LINK_SAVE_FAILED, onAnswer: noop }} /> };
export const ConsentSourcedYes: S = { name: 'Sourced profile · kept', render: () => <EmailConsentScreen live={{ state: 'answered', kind: 'sourced', orgName: ORG, agree: true }} /> };
export const ConsentSourcedNo: S = { name: 'Sourced profile · deleted', render: () => <EmailConsentScreen live={{ state: 'answered', kind: 'sourced', orgName: ORG, agree: false }} /> };
export const ConsentLoading: S = { name: 'Consent · loading', render: () => <EmailConsentScreen live={{ state: 'loading' }} /> };
export const ConsentInvalid: S = { name: 'Consent · link not valid', render: () => <EmailConsentScreen live={{ state: 'invalid' }} /> };

export const SurveyAsk: S = { name: 'Survey · questions', render: () => <SurveyLinkScreen live={{ state: 'ask', orgName: ORG, surveyName: 'Assessment feedback', questions: QUESTIONS, saving: false, onSubmit: noop }} /> };
export const SurveyFailed: S = { name: 'Survey · sending failed', render: () => <SurveyLinkScreen live={{ state: 'ask', orgName: ORG, surveyName: 'Assessment feedback', questions: QUESTIONS, saving: false, error: EMAIL_LINK_SAVE_FAILED, onSubmit: noop }} /> };
export const SurveyThanks: S = { name: 'Survey · thank you', render: () => <SurveyLinkScreen live={{ state: 'thanks', orgName: ORG }} /> };
export const SurveyLoading: S = { name: 'Survey · loading', render: () => <SurveyLinkScreen live={{ state: 'loading' }} /> };
export const SurveyInvalid: S = { name: 'Survey · link not valid', render: () => <SurveyLinkScreen live={{ state: 'invalid' }} /> };

const unsub = { state: 'ready' as const, orgName: ORG, saving: null, onToggleEmail: noop, onStopWhatsapp: noop };
export const UnsubSubscribed: S = { name: 'Unsubscribe · subscribed, WhatsApp on', render: () => <UnsubscribeScreen live={{ ...unsub, optedOut: false, whatsappOptedIn: true }} /> };
export const UnsubUnsubscribed: S = { name: 'Unsubscribe · unsubscribed, WhatsApp off', render: () => <UnsubscribeScreen live={{ ...unsub, optedOut: true, whatsappOptedIn: false }} /> };
export const UnsubNoWhatsapp: S = { name: 'Unsubscribe · subscribed, never asked about WhatsApp', render: () => <UnsubscribeScreen live={{ ...unsub, optedOut: false, whatsappOptedIn: null }} /> };
export const UnsubFailed: S = { name: 'Unsubscribe · saving failed', render: () => <UnsubscribeScreen live={{ ...unsub, optedOut: false, whatsappOptedIn: null, error: EMAIL_LINK_SAVE_FAILED }} /> };
export const UnsubLoading: S = { name: 'Unsubscribe · loading', render: () => <UnsubscribeScreen live={{ state: 'loading' }} /> };
export const UnsubInvalid: S = { name: 'Unsubscribe · link not valid', render: () => <UnsubscribeScreen live={{ state: 'invalid' }} /> };
