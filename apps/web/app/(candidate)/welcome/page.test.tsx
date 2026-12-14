import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRouter } from 'next/navigation';
import { useAskForHelp, useAttemptQuery, useBeginPhoneCheckin, useCandidateHelp, useFaceEnrolment, usePhoneCheckin, useReuseOffer, useSlots, useStartAttempt, type PhoneCheckinStatus } from '../../../lib/hooks/useAttempt';
import { useCandidateAuth } from '../../../lib/candidate-auth-context';
import CandidateWelcomePage from './page';

jest.mock('next/navigation', () => ({ useRouter: jest.fn() }));
jest.mock('../../../lib/hooks/useAttempt', () => ({
  useAttemptQuery: jest.fn(),
  useStartAttempt: jest.fn(),
  useFaceEnrolment: jest.fn(),
  useReuseOffer: jest.fn(),
  // Proctoring part 4: no slots by default.
  useSlots: jest.fn(() => ({ data: { uses: false, booked: null, slots: [], changesLeft: 0, maxChanges: 2, cutoffHours: 24 } })),
  waitsForSlot: jest.requireActual('../../../lib/hooks/useAttempt').waitsForSlot,
  // AS-4b: help before the test (none asked by default).
  useCandidateHelp: jest.fn(() => ({ data: { request: null, approved: [], extraTimePercent: 0 } })),
  useAskForHelp: jest.fn(() => ({ mutateAsync: jest.fn() })),
  // Answer 3221: no ID check unless a test says so.
  usePhoneCheckin: jest.fn(() => ({ data: { mode: 'off', checkin: null, review: null, blocksStart: false } })),
  useBeginPhoneCheckin: jest.fn(() => ({ mutateAsync: jest.fn(), isPending: false })),
}));
jest.mock('../../../lib/candidate-auth-context', () => ({ useCandidateAuth: jest.fn() }));

const mockToast = jest.fn();
// Answer 3193: the server sends the consent rows; the page shows them as they are.
const AGREEMENT = 'I agree to camera, screen and activity recording for this test';
const CONSENT_ROWS = [
  { what: 'Camera', how: 'Snapshots and checks that your face is in view', on: true },
  { what: 'Browser activity', how: 'Tab switches, leaving full screen, copy and paste, right-click, developer tools', on: true },
];
jest.mock('../../../components/ui', () => {
  const actual = jest.requireActual('../../../components/ui');
  return { ...actual, useToast: () => ({ toast: mockToast }) };
});

function mockCameraGranted() {
  const getUserMedia = jest.fn().mockResolvedValue({ getTracks: () => [{ stop: jest.fn() }] });
  Object.defineProperty(global.navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true });
}

// Answer 2201: consent is the designed step (PRC-24), the first on /welcome (practice is optional, answer 3215). Ticks what it asks for and agrees.
async function agreeConsent({ face = false }: { face?: boolean } = {}) {
  await userEvent.click(screen.getByRole('checkbox', { name: /camera, screen and activity recording/i }));
  if (face) await userEvent.click(screen.getByRole('checkbox', { name: /face checks/i }));
  await userEvent.click(screen.getByRole('checkbox', { name: /i have closed all other applications/i }));
  await userEvent.click(screen.getByRole('button', { name: 'Agree and continue' }));
}


// Answer 3221: the phone check-in between consent and the start.
describe('CandidateWelcomePage: phone check-in', () => {
  const EXAM = { exam: { title: 'Backend Screening', instructions: null, durationMinutes: 45, consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: [] } }, sections: [] };
  const phone = (s: Partial<PhoneCheckinStatus>) => (usePhoneCheckin as jest.Mock).mockReturnValue({ data: { mode: 'required', checkin: null, review: null, blocksStart: true, ...s } });
  beforeEach(() => {
    (useRouter as jest.Mock).mockReturnValue({ push: jest.fn() });
    (useCandidateAuth as jest.Mock).mockReturnValue({ accessToken: 'token-1', isLoading: false });
    (useFaceEnrolment as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });
    (useReuseOffer as jest.Mock).mockReturnValue({ data: { offer: null, reused: null } });
    (useAttemptQuery as jest.Mock).mockReturnValue({ data: EXAM, isLoading: false });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });
    (useBeginPhoneCheckin as jest.Mock).mockReturnValue({ mutateAsync: jest.fn().mockResolvedValue({ token: 't'.repeat(43), expiresAt: new Date(Date.now() + 900_000).toISOString() }), isPending: false });
  });
  afterEach(() => (usePhoneCheckin as jest.Mock).mockReturnValue({ data: { mode: 'off', checkin: null, review: null, blocksStart: false } }));

  it('after consent the laptop shows the QR code, the Aadhaar note and the no-phone link', async () => {
    phone({});
    render(<CandidateWelcomePage />);
    await agreeConsent();
    expect(await screen.findByRole('img', { name: /Scan with your phone camera/ })).toBeInTheDocument();
    expect(screen.getByText(/cover the first 8 digits/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: "No phone? Use this computer's camera" }).getAttribute('href')).toMatch(/\/phone-check-in#t=t{43}$/);
  });

  it('negative: required mode waits while a person checks: no Continue, no start', async () => {
    phone({ review: 'pending', checkin: { status: 'done', expiresAt: new Date().toISOString() } });
    render(<CandidateWelcomePage />);
    await agreeConsent();
    expect(await screen.findByText('A person is checking your ID')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Start test' })).toBeNull();
  });

  it('person mode: once the phone is done the candidate goes on while a person checks', async () => {
    phone({ mode: 'person', blocksStart: false, review: 'pending', checkin: { status: 'done', expiresAt: new Date().toISOString() } });
    render(<CandidateWelcomePage />);
    await agreeConsent();
    expect(await screen.findByRole('button', { name: 'Turn on camera' })).toBeInTheDocument();
  });

  it('negative: a refused check says so and offers no way on', async () => {
    phone({ review: 'refused' });
    render(<CandidateWelcomePage />);
    await agreeConsent();
    expect(await screen.findByText('Your ID check was refused')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
  });

  it('an approved check continues to the start', async () => {
    phone({ review: 'cleared', blocksStart: false });
    render(<CandidateWelcomePage />);
    await agreeConsent();
    expect(await screen.findByRole('button', { name: 'Turn on camera' })).toBeInTheDocument();
  });
});

describe('CandidateWelcomePage', () => {
  const push = jest.fn();

  beforeEach(() => {
    push.mockClear();
    mockToast.mockClear();
    (useRouter as jest.Mock).mockReturnValue({ push });
    (useCandidateAuth as jest.Mock).mockReturnValue({ accessToken: 'token-1', isLoading: false });
    (useFaceEnrolment as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });
    (useCandidateHelp as jest.Mock).mockReturnValue({ data: { request: null, approved: [], extraTimePercent: 0 } });
    (useAskForHelp as jest.Mock).mockReturnValue({ mutateAsync: jest.fn() });
    (useReuseOffer as jest.Mock).mockReturnValue({ data: { offer: null, reused: null } });
    (useSlots as jest.Mock).mockReturnValue({ data: { uses: false, booked: null, slots: [], changesLeft: 0, maxChanges: 2, cutoffHours: 24 } });
    window.history.replaceState(null, '', '/welcome');
  });

  // AS-3 (PRC-32): an earlier result on the same test is offered first; the candidate may choose to retake instead.
  it('sends a candidate with an earlier result to the choice, or one already using it; negative: not after choosing to retake, not without one', async () => {
    (useAttemptQuery as jest.Mock).mockReturnValue({ data: { candidateName: 'Ada', exam: { title: 'Java', instructions: null, durationMinutes: 45, consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: [] } }, sections: [] }, isLoading: false });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });
    const offer = { attemptId: 'a1', testTitle: 'Java', takenAt: '2026-06-12T00:00:00Z', passed: true, validUntil: '2026-12-12T00:00:00Z', months: 6 };
    (useReuseOffer as jest.Mock).mockReturnValue({ data: { offer, reused: null } });
    const { unmount } = render(<CandidateWelcomePage />);
    await waitFor(() => expect(push).toHaveBeenCalledWith('/reuse'));
    unmount();
    push.mockClear();
    window.history.replaceState(null, '', '/welcome?retake=1');
    const r2 = render(<CandidateWelcomePage />);
    await agreeConsent();
    expect(push).not.toHaveBeenCalledWith('/reuse');
    r2.unmount();
    (useReuseOffer as jest.Mock).mockReturnValue({ data: { offer: null, reused: { takenAt: '2026-06-12T00:00:00Z' } } });
    render(<CandidateWelcomePage />);
    await waitFor(() => expect(push).toHaveBeenCalledWith('/reuse'));
  });

  // Proctoring part 4 (PRC-21): a test with slots is booked on My tests and started in the booked slot.
  it('sends a candidate who still has to book, or whose slot has not started, to My tests; negative: not in the slot', async () => {
    (useAttemptQuery as jest.Mock).mockReturnValue({ data: { candidateName: 'Ada', exam: { title: 'Java', instructions: null, durationMinutes: 45, consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: [] } }, sections: [] }, isLoading: false });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });
    const base = { uses: true, slots: [], changesLeft: 2, maxChanges: 2, cutoffHours: 24 };
    (useSlots as jest.Mock).mockReturnValue({ data: { ...base, booked: null } });
    const r1 = render(<CandidateWelcomePage />);
    await waitFor(() => expect(push).toHaveBeenCalledWith('/my-tests'));
    r1.unmount();
    push.mockClear();
    (useSlots as jest.Mock).mockReturnValue({ data: { ...base, booked: { slotId: 's1', startsAt: '2099-01-01T04:30:00Z', endsAt: '2099-01-01T06:00:00Z', place: null } } });
    const r2 = render(<CandidateWelcomePage />);
    await waitFor(() => expect(push).toHaveBeenCalledWith('/my-tests'));
    r2.unmount();
    push.mockClear();
    (useSlots as jest.Mock).mockReturnValue({ data: { ...base, booked: { slotId: 's1', startsAt: '2020-01-01T04:30:00Z', endsAt: '2099-01-01T06:00:00Z', place: null } } });
    render(<CandidateWelcomePage />);
    await agreeConsent();
    expect(push).not.toHaveBeenCalledWith('/my-tests');
  });

  it('shows what is recorded before start (designed consent), then the title, duration and instructions', async () => {
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: { exam: { title: 'Backend Screening', instructions: 'Answer all questions.', durationMinutes: 45, consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: [] } }, sections: [] },
      isLoading: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });

    render(<CandidateWelcomePage />);

    expect(screen.getByRole('heading', { name: 'What we record and why' })).toBeInTheDocument();
    expect(screen.getByText('Tab switches, leaving full screen, copy and paste, right-click, developer tools')).toBeInTheDocument();
    expect(screen.getByText('Deleted 30 days after your result, unless you ask for a review')).toBeInTheDocument();
    await agreeConsent();

    expect(screen.getByText('Backend Screening')).toBeInTheDocument();
    expect(screen.getByText(/45 minutes/)).toBeInTheDocument();
    expect(screen.getByText('Answer all questions.')).toBeInTheDocument();
  });

  it('greets the candidate by name so shared devices are not confusing', async () => {
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: { candidateName: 'Ada Lovelace', exam: { title: 'Backend Screening', instructions: null, durationMinutes: 45, consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: [] } }, sections: [] },
      isLoading: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });

    render(<CandidateWelcomePage />);
    await agreeConsent();

    expect(screen.getByText(/Hi Ada Lovelace/)).toBeInTheDocument();
  });

  it('starts the attempt and navigates to /exam', async () => {
    const mutateAsync = jest.fn().mockResolvedValue({ id: 'attempt-1', status: 'in_progress' });
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: { exam: { title: 'Backend Screening', instructions: null, durationMinutes: 45, consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: [] } }, sections: [] },
      isLoading: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync, isPending: false });
    mockCameraGranted();

    render(<CandidateWelcomePage />);
    await agreeConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Turn on camera' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Start test' }));

    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    await waitFor(() => expect(push).toHaveBeenCalledWith('/exam'));
  });

  it('surfaces the real server error (not a generic connection message) when starting the attempt fails', async () => {
    // Regression: the handler used to swallow this and always show a generic
    // "check your connection" toast, which hid actionable errors like the
    // SEB-lockdown-still-required 403 below behind a misleading message.
    const mutateAsync = jest.fn().mockRejectedValue(new Error('This exam must be started inside Safe Exam Browser.'));
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: { exam: { title: 'Backend Screening', instructions: null, durationMinutes: 45, consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: [] } }, sections: [] },
      isLoading: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync, isPending: false });
    mockCameraGranted();

    render(<CandidateWelcomePage />);
    await agreeConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Turn on camera' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Start test' }));

    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    await waitFor(() => expect(mockToast).toHaveBeenCalledWith('This exam must be started inside Safe Exam Browser.', 'error'));
    expect(push).not.toHaveBeenCalledWith('/exam');
  });

  it('answer 3221: a start refused for an unapproved ID check says so in its own words', async () => {
    const mutateAsync = jest.fn().mockRejectedValue(Object.assign(new Error('You do not have access to this.'), { status: 403, code: 'ID_CHECK_REQUIRED' }));
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: { exam: { title: 'Backend Screening', instructions: null, durationMinutes: 45, consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: [] } }, sections: [] },
      isLoading: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync, isPending: false });
    mockCameraGranted();

    render(<CandidateWelcomePage />);
    await agreeConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Turn on camera' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Start test' }));

    await waitFor(() => expect(mockToast).toHaveBeenCalledWith("Your ID check isn't approved yet. The test starts once it is.", 'error'));
    expect(push).not.toHaveBeenCalledWith('/exam');
  });

  it('redirects straight to /exam if an attempt is already in progress (resume case)', () => {
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: { status: 'in_progress', remainingSeconds: 100, sections: [], answers: [], messages: [] },
      isLoading: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });

    render(<CandidateWelcomePage />);

    expect(push).toHaveBeenCalledWith('/exam');
  });

  it('redirects to /submitted when the attempt is already finished', () => {
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: { status: 'submitted', remainingSeconds: 0, sections: [], answers: [], messages: [] },
      isLoading: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });

    render(<CandidateWelcomePage />);

    expect(push).toHaveBeenCalledWith('/submitted');
    expect(push).not.toHaveBeenCalledWith('/exam');
  });

  it('redirects to /session-ended when the attempt query errors (dead session)', () => {
    (useAttemptQuery as jest.Mock).mockReturnValue({ data: undefined, isLoading: false, isError: true });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });

    render(<CandidateWelcomePage />);

    expect(push).toHaveBeenCalledWith('/session-ended');
  });

  it('redirects to /session-ended when there is no access token', () => {
    (useCandidateAuth as jest.Mock).mockReturnValue({ accessToken: null, isLoading: false });
    (useAttemptQuery as jest.Mock).mockReturnValue({ data: undefined, isLoading: false, isError: false });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });

    render(<CandidateWelcomePage />);

    expect(push).toHaveBeenCalledWith('/session-ended');
  });

  it('shows a waiting message with the open time when schedulingWindowState is not_open', async () => {
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: {
        exam: {
          title: 'Scheduled Exam', instructions: null, durationMinutes: 60,
          schedulingEnabled: true, availabilityWindowStart: '2026-07-20T09:00:00.000Z', availabilityWindowEnd: '2026-07-27T18:00:00.000Z',
          consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: [] },
        },
        schedulingWindowState: 'not_open',
        sections: [],
      },
      isLoading: false, isError: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });

    render(<CandidateWelcomePage />);
    await agreeConsent();

    expect(screen.getByText(/opens on/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start test' })).not.toBeInTheDocument();
  });

  it('shows a closed message when schedulingWindowState is closed', async () => {
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: {
        exam: {
          title: 'Scheduled Exam', instructions: null, durationMinutes: 60,
          schedulingEnabled: true, availabilityWindowStart: '2026-07-01T09:00:00.000Z', availabilityWindowEnd: '2026-07-02T18:00:00.000Z',
          consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: [] },
        },
        schedulingWindowState: 'closed',
        sections: [],
      },
      isLoading: false, isError: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });

    render(<CandidateWelcomePage />);
    await agreeConsent();

    expect(screen.getByText(/window has closed/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start test' })).not.toBeInTheDocument();
  });

  it('shows the normal Start button when schedulingWindowState is open', async () => {
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: {
        exam: {
          title: 'Scheduled Exam', instructions: null, durationMinutes: 60,
          schedulingEnabled: true, availabilityWindowStart: '2026-07-01T09:00:00.000Z', availabilityWindowEnd: '2026-12-31T18:00:00.000Z',
          consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: [] },
        },
        schedulingWindowState: 'open',
        sections: [],
      },
      isLoading: false, isError: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });
    mockCameraGranted();

    render(<CandidateWelcomePage />);
    await agreeConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Turn on camera' }));

    expect(await screen.findByRole('button', { name: 'Start test' })).toBeInTheDocument();
  });

  it('shows the normal Start button when schedulingWindowState is null (non-scheduled exam)', async () => {
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: {
        exam: { title: 'Normal Exam', instructions: null, durationMinutes: 60, schedulingEnabled: false, availabilityWindowStart: null, availabilityWindowEnd: null, consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: [] } },
        schedulingWindowState: null,
        sections: [],
      },
      isLoading: false, isError: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });
    mockCameraGranted();

    render(<CandidateWelcomePage />);
    await agreeConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Turn on camera' }));

    expect(await screen.findByRole('button', { name: 'Start test' })).toBeInTheDocument();
  });

  it('requires camera permission before Start exam is available', async () => {
    const getUserMedia = jest.fn().mockResolvedValue({ getTracks: () => [{ stop: jest.fn() }] });
    Object.defineProperty(global.navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true });
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: { exam: { title: 'Backend Screening', instructions: null, durationMinutes: 45, consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: [] } }, sections: [] },
      isLoading: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });

    render(<CandidateWelcomePage />);
    await agreeConsent();

    expect(screen.queryByRole('button', { name: /start test/i })).not.toBeInTheDocument();
    const enableButton = screen.getByRole('button', { name: /turn on camera/i });
    await userEvent.click(enableButton);

    expect(getUserMedia).toHaveBeenCalledWith({ video: true });
    expect(await screen.findByRole('button', { name: /start test/i })).toBeInTheDocument();
  });

  it('shows a blocked state and a retry action when camera access is denied', async () => {
    const getUserMedia = jest.fn().mockRejectedValue(new Error('denied'));
    Object.defineProperty(global.navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true });
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: { exam: { title: 'Backend Screening', instructions: null, durationMinutes: 45, consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: [] } }, sections: [] },
      isLoading: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });

    render(<CandidateWelcomePage />);
    await agreeConsent();
    await userEvent.click(screen.getByRole('button', { name: /turn on camera/i }));

    expect(await screen.findByText('Camera blocked')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try the camera again' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /start test/i })).not.toBeInTheDocument();
  });

  it('shows Start exam once the camera is granted', async () => {
    mockCameraGranted();
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: { exam: { title: 'Backend Screening', instructions: null, durationMinutes: 45, consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: [] } }, sections: [] },
      isLoading: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });

    render(<CandidateWelcomePage />);
    await agreeConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Turn on camera' }));

    expect(await screen.findByRole('img', { name: 'Your camera: Camera on' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start test' })).toBeInTheDocument();
  });

  it('negative: consent cannot be given without agreeing to the recording', async () => {
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: { exam: { title: 'Backend Screening', instructions: null, durationMinutes: 45, consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: [] } }, sections: [] },
      isLoading: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });

    render(<CandidateWelcomePage />);
    await userEvent.click(screen.getByRole('checkbox', { name: /i have closed all other applications/i }));

    // No disabled confirm button: pressing it says what is missing, on the box, and moves focus there.
    await userEvent.click(screen.getByRole('button', { name: 'Agree and continue' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Tick both boxes to continue');
    const box = screen.getByRole('checkbox', { name: /camera, screen and activity recording/i });
    expect(box).toHaveFocus();
    expect(box).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('heading', { name: 'What we record and why' })).toBeInTheDocument();
  });

  it('the consent box says what the server built: camera off, it never mentions the camera', async () => {
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: { exam: { title: 'Backend Screening', instructions: null, durationMinutes: 45, consentRows: CONSENT_ROWS, consentAgreement: 'I agree to screen and activity recording for this test', proctoring: { webcamEnabled: false, screenCaptureEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: [] } }, sections: [] },
      isLoading: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });

    render(<CandidateWelcomePage />);
    expect(screen.getByRole('checkbox', { name: 'I agree to screen and activity recording for this test' })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /camera/i })).not.toBeInTheDocument();
  });

  it('negative: saying no to the recording explains the test cannot be taken without it', async () => {
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: { exam: { title: 'Backend Screening', instructions: null, durationMinutes: 45, consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: [] } }, sections: [] },
      isLoading: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });

    render(<CandidateWelcomePage />);
    await userEvent.click(screen.getByRole('button', { name: 'Say no and see my options' }));

    expect(screen.getByText(/cannot be taken without the recording/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start test' })).not.toBeInTheDocument();
  });

  it('blocks starting outside Safe Exam Browser when the exam requires lockdown', async () => {
    mockCameraGranted();
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: {
        exam: {
          title: 'Backend Screening', instructions: null, durationMinutes: 45,
          consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: [], lockdownRequired: true },
        },
        sections: [],
      },
      isLoading: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });

    render(<CandidateWelcomePage />);
    await agreeConsent();

    expect(await screen.findByText('Safe Exam Browser required')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /download the configuration/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start test' })).not.toBeInTheDocument();
  });

  it('negative: consent waits for the close-all-apps attestation too', async () => {
    mockCameraGranted();
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: { exam: { title: 'Backend Screening', instructions: null, durationMinutes: 45, consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: [] } }, sections: [] },
      isLoading: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });

    render(<CandidateWelcomePage />);
    // Only the recording consent -- not the apps-closed attestation.
    await userEvent.click(screen.getByRole('checkbox', { name: /camera, screen and activity recording/i }));

    await userEvent.click(screen.getByRole('button', { name: 'Agree and continue' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Tick both boxes to continue');
    expect(screen.getByRole('checkbox', { name: /i have closed all other applications/i })).toHaveFocus();
  });

  it('enables Start exam once both camera is granted and consent is checked', async () => {
    mockCameraGranted();
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: { exam: { title: 'Backend Screening', instructions: null, durationMinutes: 45, consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: [] } }, sections: [] },
      isLoading: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });

    render(<CandidateWelcomePage />);
    await agreeConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Turn on camera' }));

    expect(await screen.findByRole('button', { name: 'Start test' })).toBeEnabled();
  });

  it('shows a section/question-count breakdown when the preview includes sections', async () => {
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: {
        exam: { title: 'Backend Screening', instructions: null, durationMinutes: 45, consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: [] } },
        sections: [{ title: 'Aptitude', questionCount: 5 }, { title: 'Coding', questionCount: 2 }],
      },
      isLoading: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });

    render(<CandidateWelcomePage />);
    await agreeConsent();

    expect(screen.getByText('Aptitude')).toBeInTheDocument();
    expect(screen.getByText('5 questions')).toBeInTheDocument();
    expect(screen.getByText('Coding')).toBeInTheDocument();
    expect(screen.getByText('2 questions')).toBeInTheDocument();
    expect(screen.getByText('7 questions')).toBeInTheDocument();
  });

  it('uses singular "question total" when the breakdown totals exactly one question', async () => {
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: {
        exam: { title: 'Backend Screening', instructions: null, durationMinutes: 45, consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: [] } },
        sections: [{ title: 'General Knowledge', questionCount: 1 }],
      },
      isLoading: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });

    render(<CandidateWelcomePage />);
    await agreeConsent();

    expect(screen.getAllByText('1 question')).toHaveLength(2);
  });

  function setIsExtended(value: boolean | undefined) {
    Object.defineProperty(window.screen, 'isExtended', { value, configurable: true });
  }

  it('blocks start and shows the disconnect message while a second display is detected', async () => {
    setIsExtended(true);
    const mutateAsync = jest.fn().mockResolvedValue({ id: 'attempt-1', status: 'in_progress' });
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: { exam: { title: 'Backend Screening', instructions: null, durationMinutes: 45, consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: [] } }, sections: [] },
      isLoading: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync, isPending: false });
    mockCameraGranted();

    render(<CandidateWelcomePage />);
    await agreeConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Turn on camera' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Start test' }));

    expect(screen.getByText('Please disconnect additional displays before starting the test.')).toBeInTheDocument();
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it('proceeds when clicked again after the display is disconnected', async () => {
    setIsExtended(true);
    const mutateAsync = jest.fn().mockResolvedValue({ id: 'attempt-1', status: 'in_progress' });
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: { exam: { title: 'Backend Screening', instructions: null, durationMinutes: 45, consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: [] } }, sections: [] },
      isLoading: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync, isPending: false });
    mockCameraGranted();

    render(<CandidateWelcomePage />);
    await agreeConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Turn on camera' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Start test' }));
    expect(mutateAsync).not.toHaveBeenCalled();

    setIsExtended(false);
    await userEvent.click(screen.getByRole('button', { name: 'Start test' }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
  });

  it('proceeds normally when isExtended is unsupported (undefined)', async () => {
    setIsExtended(undefined);
    const mutateAsync = jest.fn().mockResolvedValue({ id: 'attempt-1', status: 'in_progress' });
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: { exam: { title: 'Backend Screening', instructions: null, durationMinutes: 45, consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: [] } }, sections: [] },
      isLoading: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync, isPending: false });
    mockCameraGranted();

    render(<CandidateWelcomePage />);
    await agreeConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Turn on camera' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Start test' }));

    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
  });

  it('does not block starting on a second display when the exam has that signal turned off', async () => {
    setIsExtended(true);
    const mutateAsync = jest.fn().mockResolvedValue({ id: 'attempt-1', status: 'in_progress' });
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: {
        exam: {
          title: 'Backend Screening', instructions: null, durationMinutes: 45,
          consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: ['multi_monitor_detected'] },
        },
        sections: [],
      },
      isLoading: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync, isPending: false });
    mockCameraGranted();

    render(<CandidateWelcomePage />);
    await agreeConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Turn on camera' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Start test' }));

    expect(screen.queryByText('Please disconnect additional displays before starting the test.')).not.toBeInTheDocument();
    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
  });

  it('blocks starting and never calls startAttempt when screen capture is on but getDisplayMedia is unsupported', async () => {
    setIsExtended(undefined);
    Object.defineProperty(global.navigator, 'mediaDevices', { value: {}, configurable: true });
    const mutateAsync = jest.fn().mockResolvedValue({ id: 'attempt-1', status: 'in_progress' });
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: {
        exam: {
          title: 'Backend Screening', instructions: null, durationMinutes: 45,
          consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: true, screenCaptureEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: [] },
        },
        sections: [],
      },
      isLoading: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync, isPending: false });
    mockCameraGranted();

    render(<CandidateWelcomePage />);
    await agreeConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Turn on camera' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Start test' }));

    expect(
      screen.getByText('This test records your screen, which this browser does not support. Please use desktop Chrome, Edge or Firefox on a computer.'),
    ).toBeInTheDocument();
    expect(mutateAsync).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalledWith('/exam');
  });

  it('starts normally when screen capture is on and getDisplayMedia exists', async () => {
    setIsExtended(undefined);
    Object.defineProperty(global.navigator, 'mediaDevices', {
      value: { getUserMedia: jest.fn().mockResolvedValue({ getTracks: () => [{ stop: jest.fn() }] }), getDisplayMedia: jest.fn() },
      configurable: true,
    });
    const mutateAsync = jest.fn().mockResolvedValue({ id: 'attempt-1', status: 'in_progress' });
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: {
        exam: {
          title: 'Backend Screening', instructions: null, durationMinutes: 45,
          consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: true, screenCaptureEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: [] },
        },
        sections: [],
      },
      isLoading: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync, isPending: false });

    render(<CandidateWelcomePage />);
    await agreeConsent();
    await userEvent.click(screen.getByRole('button', { name: 'Turn on camera' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Start test' }));

    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    await waitFor(() => expect(push).toHaveBeenCalledWith('/exam'));
  });

  it('starts normally regardless of getDisplayMedia support when screen capture is off', async () => {
    setIsExtended(undefined);
    Object.defineProperty(global.navigator, 'mediaDevices', { value: {}, configurable: true });
    const mutateAsync = jest.fn().mockResolvedValue({ id: 'attempt-1', status: 'in_progress' });
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: {
        exam: {
          title: 'Backend Screening', instructions: null, durationMinutes: 45,
          consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: false, screenCaptureEnabled: false, enforcement: 'block', strikeLimit: 3, disabledSignals: [] },
        },
        sections: [],
      },
      isLoading: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync, isPending: false });

    render(<CandidateWelcomePage />);
    await agreeConsent();
    await userEvent.click(await screen.findByRole('button', { name: 'Start test' }));

    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    expect(screen.queryByText(/does not support/i)).not.toBeInTheDocument();
  });

  // Answer 3193: the AI review row (provider, country, a person reviews every flag) and the corrected Screen row come
  // from the server; the page shows exactly those rows and nothing it made up.
  it('shows the server consent rows, including the AI review row, and no row the server did not send', async () => {
    const withAi = [
      { what: 'Screen', how: 'Screenshots of your whole screen about every minute, and when a rule is broken', on: true },
      { what: 'AI review', how: 'Your screenshots are checked by an AI model from Anthropic (United States). A person reviews every flag before anything is decided.', on: true },
    ];
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: {
        exam: {
          title: 'Backend Screening', instructions: null, durationMinutes: 45, consentRows: withAi,
          proctoring: { webcamEnabled: true, screenCaptureEnabled: true, enforcement: 'block', strikeLimit: 3, disabledSignals: [] },
        },
        sections: [],
      },
      isLoading: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });

    const { rerender } = render(<CandidateWelcomePage />);

    expect(screen.getByText('Screenshots of your whole screen about every minute, and when a rule is broken')).toBeInTheDocument();
    expect(screen.getByText(/checked by an AI model from Anthropic \(United States\)\. A person reviews every flag/)).toBeInTheDocument();

    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: {
        exam: {
          title: 'Backend Screening', instructions: null, durationMinutes: 45, consentRows: [{ what: 'Screen', how: 'Not recorded', on: false }],
          proctoring: { webcamEnabled: true, screenCaptureEnabled: false, enforcement: 'block', strikeLimit: 3, disabledSignals: [] },
        },
        sections: [],
      },
      isLoading: false,
    });
    rerender(<CandidateWelcomePage />);

    expect(screen.queryByText(/checked by an AI model/)).not.toBeInTheDocument();
    expect(screen.getByText('Not recorded')).toBeInTheDocument();
  });

  it('does not request camera permission or show the camera step when webcam proctoring is off for this exam', async () => {
    setIsExtended(undefined);
    const mutateAsync = jest.fn().mockResolvedValue({ id: 'attempt-1', status: 'in_progress' });
    (useAttemptQuery as jest.Mock).mockReturnValue({
      data: {
        exam: {
          title: 'Backend Screening', instructions: null, durationMinutes: 45,
          consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: false, enforcement: 'block', strikeLimit: 3, disabledSignals: [] },
        },
        sections: [],
      },
      isLoading: false,
    });
    (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync, isPending: false });

    render(<CandidateWelcomePage />);
    await agreeConsent();

    expect(screen.queryByRole('button', { name: /turn on camera/i })).not.toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Start test' }));

    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
  });

  // These specs exist because the two sides of face enrolment were each tested against a fiction
  // of the other: the server spec mocked an attempt into existence, the component spec mocked the
  // whole mutation. Nothing rendered the real step inside the real page, so nobody noticed the
  // step sits HERE, in place of the Start button, at a moment when no attempt exists -- which
  // made every enrolment POST a silent 400. These drive the real FaceEnrolmentStep.
  describe('face enrolment', () => {
    function mockFaceExam(faceEnrolmentPolicy: string) {
      (useAttemptQuery as jest.Mock).mockReturnValue({
        data: {
          exam: {
            title: 'Backend Screening', instructions: null, durationMinutes: 45,
            // webcamEnabled false keeps this focused on the face gate: no camera-permission step
            // stands between the settled enrolment and the Start button.
            consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: {
              webcamEnabled: false, enforcement: 'block', strikeLimit: 3, disabledSignals: [],
              faceVerificationEnabled: true, faceEnrolmentPolicy,
            },
          },
          sections: [],
        },
        isLoading: false,
      });
    }

    // The photo is optional under this policy: consent to the recording, but not to face checks.
    async function declineThePhoto() {
      render(<CandidateWelcomePage />);
      await agreeConsent({ face: false });
    }

    it('records the enrolment only after /attempt/start has created the attempt to key it to', async () => {
      const order: string[] = [];
      const start = jest.fn(async () => {
        order.push('start');
        return { id: 'attempt-1', status: 'in_progress' };
      });
      const enrol = jest.fn(async () => {
        order.push('enrol');
        return { status: 'not_verified' };
      });
      mockFaceExam('retry_then_allow');
      (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: start, isPending: false });
      (useFaceEnrolment as jest.Mock).mockReturnValue({ mutateAsync: enrol, isPending: false });

      await declineThePhoto();
      // Nothing may be recorded yet -- there is no attempt.
      expect(enrol).not.toHaveBeenCalled();

      await userEvent.click(await screen.findByRole('button', { name: 'Start test' }));

      await waitFor(() => expect(enrol).toHaveBeenCalled());
      expect(order).toEqual(['start', 'enrol']);
      expect(enrol).toHaveBeenCalledWith({ status: 'not_verified', consentGiven: false });
      await waitFor(() => expect(push).toHaveBeenCalledWith('/exam'));
    });

    it('lets the candidate into the exam unenrolled when the enrolment POST fails after start', async () => {
      mockFaceExam('retry_then_allow');
      (useStartAttempt as jest.Mock).mockReturnValue({
        mutateAsync: jest.fn().mockResolvedValue({ id: 'attempt-1', status: 'in_progress' }),
        isPending: false,
      });
      (useFaceEnrolment as jest.Mock).mockReturnValue({
        mutateAsync: jest.fn().mockRejectedValue(new Error('500')),
        isPending: false,
      });

      await declineThePhoto();
      await userEvent.click(await screen.findByRole('button', { name: 'Start test' }));

      await waitFor(() => expect(push).toHaveBeenCalledWith('/exam'));
      expect(mockToast).not.toHaveBeenCalled();
    });

    it('never records anything when the attempt itself fails to start', async () => {
      const enrol = jest.fn();
      mockFaceExam('retry_then_allow');
      (useStartAttempt as jest.Mock).mockReturnValue({
        mutateAsync: jest.fn().mockRejectedValue(new Error('This exam must be started inside Safe Exam Browser.')),
        isPending: false,
      });
      (useFaceEnrolment as jest.Mock).mockReturnValue({ mutateAsync: enrol, isPending: false });

      await declineThePhoto();
      await userEvent.click(await screen.findByRole('button', { name: 'Start test' }));

      await waitFor(() => expect(mockToast).toHaveBeenCalled());
      expect(enrol).not.toHaveBeenCalled();
      expect(push).not.toHaveBeenCalledWith('/exam');
    });

    it('still gates the Start button behind the photo when the exam requires enrolment', async () => {
      mockFaceExam('require_enrolment');
      (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });

      render(<CandidateWelcomePage />);
      // Without the face checks the test cannot start: Agree waits for them.
      await userEvent.click(screen.getByRole('checkbox', { name: /camera, screen and activity recording/i }));
      await userEvent.click(screen.getByRole('checkbox', { name: /i have closed all other applications/i }));
      await userEvent.click(screen.getByRole('button', { name: 'Agree and continue' }));
      expect(screen.getByRole('checkbox', { name: /face checks/i })).toHaveFocus();
      expect(screen.queryByRole('button', { name: 'Start test' })).not.toBeInTheDocument();

      await userEvent.click(screen.getByRole('button', { name: 'Say no and see my options' }));

      // AS-4b (PRC-24): the manual path is offered instead of a dead end; the Start button stays hidden.
      expect(screen.getByText('This test needs a photo check')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Start test' })).not.toBeInTheDocument();
    });

    it('AS-4b: asking for a manual check sends it; once asked it says so', async () => {
      mockFaceExam('require_enrolment');
      const ask = jest.fn().mockResolvedValue({});
      (useAskForHelp as jest.Mock).mockReturnValue({ mutateAsync: ask });
      const { unmount } = render(<CandidateWelcomePage />);
      await userEvent.click(screen.getByRole('button', { name: 'Say no and see my options' }));
      await userEvent.click(screen.getByRole('button', { name: 'Ask for a manual identity check' }));
      expect(ask).toHaveBeenCalledWith({ kinds: ['identity'], extraTimePercent: null, note: null, evidence: null });
      unmount();
      (useCandidateHelp as jest.Mock).mockReturnValue({ data: { request: null, approved: [], extraTimePercent: 0, identityCheck: 'asked' } });
      render(<CandidateWelcomePage />);
      await userEvent.click(screen.getByRole('button', { name: 'Say no and see my options' }));
      expect(screen.getByText('A proctor is checking your identity')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Ask for a manual identity check' })).not.toBeInTheDocument();
    });

    it('part 3: a check cleared in the ID review queue skips the photo; a refused one says so and keeps the photo check', async () => {
      mockFaceExam('require_enrolment');
      (useCandidateHelp as jest.Mock).mockReturnValue({ data: { request: null, approved: [], extraTimePercent: 0, identityCheck: 'cleared' } });
      const { unmount } = render(<CandidateWelcomePage />);
      expect(screen.getByText('A manual identity check was approved for you')).toBeInTheDocument();
      unmount();
      (useCandidateHelp as jest.Mock).mockReturnValue({ data: { request: null, approved: [], extraTimePercent: 0, identityCheck: 'refused' } });
      render(<CandidateWelcomePage />);
      await userEvent.click(screen.getByRole('button', { name: 'Say no and see my options' }));
      expect(screen.getByText('Your identity could not be confirmed')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Ask for a manual identity check' })).not.toBeInTheDocument();
    });

    it('AS-4b (answer 2164): an approved manual check skips the photo; approved help is shown', async () => {
      mockFaceExam('require_enrolment');
      (useCandidateHelp as jest.Mock).mockReturnValue({ data: { request: null, approved: ['identity', 'reader'], extraTimePercent: 0 } });
      render(<CandidateWelcomePage />);
      // No face checks to agree to: the approved manual check replaces the photo.
      expect(screen.getByText('A manual identity check was approved for you')).toBeInTheDocument();
      expect(screen.queryByRole('checkbox', { name: /face checks/i })).not.toBeInTheDocument();
      await agreeConsent();
      expect(screen.queryByRole('heading', { name: 'Check your identity' })).not.toBeInTheDocument();
      expect(screen.getByText('Approved for you: Screen-reader mode.')).toBeInTheDocument();
      expect(screen.getByText(/A manual identity check was approved for you: no photo/)).toBeInTheDocument();
    });

    it('answer 2201: agreeing to face checks opens the designed selfie step', async () => {
      mockFaceExam('retry_then_allow');
      (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });
      Object.defineProperty(global.navigator, 'mediaDevices', { value: { getUserMedia: jest.fn(() => new Promise(() => undefined)) }, configurable: true });
      render(<CandidateWelcomePage />);
      await agreeConsent({ face: true });

      expect(screen.getByRole('heading', { name: 'Check your identity' })).toBeInTheDocument();
      expect(screen.getByLabelText('Your camera')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Start test' })).not.toBeInTheDocument();
    });

    // The enrolment POST runs after start resolves, so startAttempt.isPending is already false
    // while it is in flight. Without the second guard the button re-enables mid-flight and a
    // second click would start the attempt all over again.
    it('keeps the Start button disabled while the enrolment POST is still in flight', async () => {
      mockFaceExam('retry_then_allow');
      (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });
      (useFaceEnrolment as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: true });

      await declineThePhoto();

      const button = await screen.findByRole('button', { name: 'Start test' });
      expect(button).toHaveAttribute('aria-busy', 'true');
    });

    it('posts no enrolment at all for an exam nobody configured face verification on', async () => {
      const enrol = jest.fn();
      (useAttemptQuery as jest.Mock).mockReturnValue({
        data: {
          exam: {
            title: 'Backend Screening', instructions: null, durationMinutes: 45,
            consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: false, enforcement: 'block', strikeLimit: 3, disabledSignals: [] },
          },
          sections: [],
        },
        isLoading: false,
      });
      (useStartAttempt as jest.Mock).mockReturnValue({
        mutateAsync: jest.fn().mockResolvedValue({ id: 'attempt-1', status: 'in_progress' }),
        isPending: false,
      });
      (useFaceEnrolment as jest.Mock).mockReturnValue({ mutateAsync: enrol, isPending: false });

      render(<CandidateWelcomePage />);
      expect(screen.queryByRole('checkbox', { name: /face checks/i })).not.toBeInTheDocument();
      await agreeConsent();
      expect(screen.queryByRole('heading', { name: 'Check your identity' })).not.toBeInTheDocument();
      await userEvent.click(await screen.findByRole('button', { name: 'Start test' }));

      await waitFor(() => expect(push).toHaveBeenCalledWith('/exam'));
      expect(enrol).not.toHaveBeenCalled();
    });
  });
  // Answer 3215: practice is optional, from the start card; nothing on it reaches the server, and both ways out come back.
  describe('practice', () => {
    const data = { candidateName: 'Ada', organizationName: 'Kaveri Foods', exam: { title: 'Java', instructions: null, durationMinutes: 45, consentRows: CONSENT_ROWS, consentAgreement: AGREEMENT, proctoring: { webcamEnabled: false, enforcement: 'block', strikeLimit: 3, disabledSignals: [] } }, sections: [] };
    let start: jest.Mock;
    let enrol: jest.Mock;
    const realFetch = global.fetch;
    beforeEach(() => {
      start = jest.fn();
      enrol = jest.fn();
      global.fetch = jest.fn() as unknown as typeof fetch;
      (useAttemptQuery as jest.Mock).mockReturnValue({ data, isLoading: false });
      (useStartAttempt as jest.Mock).mockReturnValue({ mutateAsync: start, mutate: start, isPending: false });
      (useFaceEnrolment as jest.Mock).mockReturnValue({ mutateAsync: enrol, isPending: false });
    });
    afterEach(() => {
      global.fetch = realFetch;
    });
    const noServerCalls = () => {
      expect(global.fetch).not.toHaveBeenCalled();
      expect(start).not.toHaveBeenCalled();
      expect(enrol).not.toHaveBeenCalled();
      expect(push).not.toHaveBeenCalled();
    };

    it('opens from the start card, answers, marks and moves, then Continue comes back ready to start, with no attempt or answer sent', async () => {
      render(<CandidateWelcomePage />);
      // Not forced: consent is first, practice is not on the way.
      expect(screen.queryByRole('button', { name: /skip practice/i })).not.toBeInTheDocument();
      await agreeConsent();
      await userEvent.click(await screen.findByRole('button', { name: 'Try the practice test' }));
      expect(screen.getByRole('heading', { name: 'Practice before your test' })).toBeInTheDocument();
      expect(screen.queryByText(/DRAFT/)).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole('radio', { name: 'True' }));
      await userEvent.click(screen.getByRole('checkbox', { name: 'Mark for review' }));
      await userEvent.click(screen.getByRole('button', { name: 'Next' }));
      const q2 = screen.getByRole('article', { name: 'Question 2' });
      expect(q2).toHaveClass('yx-question');
      await userEvent.type(screen.getByRole('textbox', { name: /code/i }), 'x');
      await userEvent.click(screen.getByRole('checkbox', { name: 'Mark for review' }));
      expect(screen.getByRole('checkbox', { name: 'Mark for review' })).toBeChecked();
      await userEvent.click(screen.getByRole('button', { name: 'Continue to the test' }));
      expect(await screen.findByRole('button', { name: 'Start test' })).toBeInTheDocument();
      noServerCalls();
    });

    it('Skip practice comes back to the same place, ready to start, with nothing sent', async () => {
      render(<CandidateWelcomePage />);
      await agreeConsent();
      await userEvent.click(await screen.findByRole('button', { name: 'Try the practice test' }));
      await userEvent.click(screen.getByRole('button', { name: 'Skip practice' }));
      expect(await screen.findByRole('button', { name: 'Start test' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Practice before your test' })).not.toBeInTheDocument();
      noServerCalls();
    });
  });
});
