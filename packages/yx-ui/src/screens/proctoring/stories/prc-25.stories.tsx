import type { Meta, StoryObj } from '@storybook/react-vite';
import { IdentityCheckScreen } from '../candidate';
import { LIVE_SELFIE } from '../runner-live-samples';

const meta: Meta<typeof IdentityCheckScreen> = { title: 'Screens/Proctoring/PRC-25 · ID check, room scan, phone pairing', component: IdentityCheckScreen, parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj<typeof IdentityCheckScreen>;

export const IdCard: S = { name: 'ID card capture' };
export const IdBlurry: S = { name: 'ID photo blurry', args: { step: 'id-blurry' } };
export const Selfie: S = { name: 'Selfie and liveness', args: { step: 'selfie' } };
export const LivenessFailed: S = { name: 'Liveness failed: retry', args: { step: 'liveness-fail' } };
export const ManualReview: S = { name: 'Manual review by proctor', args: { step: 'manual' } };
export const RoomScan: S = { name: 'Room scan', args: { step: 'room' } };
export const PhonePairing: S = { name: 'Companion phone pairing', args: { step: 'phone' } };
export const WaitingRoom: S = { name: 'Live waiting room (10-minute fall-back)', args: { step: 'waiting' } };

// Answer 2201: the selfie on the candidate's own camera (the page passes its video).
export const LiveSelfieTryFailed: S = { name: 'Live · selfie, a try failed', args: { live: { ...LIVE_SELFIE, tries: 1, failed: true, hint: 'We could not get a clear photo in time. Face the camera in good light, then blink.' } } };
export const LiveSelfieBlocked: S = { name: 'Live · photo required and not taken: manual check asked', args: { live: { ...LIVE_SELFIE, tries: 3, blocked: true, manual: { state: 'asked', onAsk: async () => undefined } } } };

// Answers 3221, 3222: the phone check-in. The laptop's QR code (a real code in the app) and the ID review's answer.
const PAIRING = { candidateName: 'Arjun Nair', companyName: 'Kaveri Software', mode: 'required' as const, qr: null, link: '#phone-check-in', state: 'waiting' as const, review: null, onNewCode: () => undefined };
export const LivePairingWaiting: S = { name: 'Live · phone check-in: waiting for the phone', args: { pairing: PAIRING } };
export const LivePairingChecking: S = { name: 'Live · phone check-in: a person is checking (required)', args: { pairing: { ...PAIRING, state: 'done', review: 'pending' } } };
export const LivePairingRetake: S = { name: 'Live · phone check-in: asked to take the photos again', args: { pairing: { ...PAIRING, review: 'retake' } } };
export const LivePairingCleared: S = { name: 'Live · phone check-in: approved', args: { pairing: { ...PAIRING, state: 'done', review: 'cleared', onContinue: () => undefined } } };
