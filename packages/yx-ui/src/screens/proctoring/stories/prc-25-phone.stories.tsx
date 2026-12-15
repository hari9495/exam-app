import type { Meta, StoryObj } from '@storybook/react-vite';
import { PhoneCheckInScreen, type LivePhoneCheckIn } from '../candidate';
import { CameraFrame } from '../proctoring-kit';

// Answer 3221: the phone's side of the check-in, in the phone's browser (no app, no sign-in).
const meta: Meta<typeof PhoneCheckInScreen> = { title: 'Screens/Proctoring/PRC-25 · Phone check-in (phone)', component: PhoneCheckInScreen, parameters: { layout: 'fullscreen', viewport: { defaultViewport: 'mobile1' } } };
export default meta;
type S = StoryObj<typeof PhoneCheckInScreen>;

const LIVE: LivePhoneCheckIn = { state: 'ready', candidateName: 'Arjun Nair', companyName: 'Kaveri Software', step: 'selfie', room: 0, camera: <CameraFrame state="live" label="Camera" size="lg" />, hint: 'Look at the camera with your face in good light.', busy: false, complete: false, onCapture: () => undefined, onFinish: () => undefined };
export const Selfie: S = { name: 'Selfie', args: { live: LIVE } };
export const IdFront: S = { name: 'ID front (Aadhaar note)', args: { live: { ...LIVE, step: 'id_front', hint: 'Hold the front of your photo ID flat inside the frame, in good light.' } } };
export const IdBlurry: S = { name: 'ID photo blurry: not sent', args: { live: { ...LIVE, step: 'id_back', hint: 'The photo is blurry. Hold the card still and flat, in good light, then try again.' } } };
export const Room: S = { name: 'Room photos, 2 of 4', args: { live: { ...LIVE, step: 'room', room: 2, camera: <CameraFrame kind="room" state="live" label="Room" size="lg" /> } } };
export const Finish: S = { name: 'All taken: Finish', args: { live: { ...LIVE, step: 'room', room: 4, complete: true, hint: 'All photos taken. Send them with Finish.' } } };
export const Done: S = { name: 'Done: put the phone away', args: { live: { ...LIVE, state: 'done' } } };
export const Used: S = { name: 'Code used or expired', args: { live: { ...LIVE, state: 'invalid', message: 'This code has expired or was already used. Make a new one on your laptop.' } } };
