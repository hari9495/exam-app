import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useWalkInExams, useWalkInRegister } from '../../../lib/hooks/useWalkIn';
import WalkInPage from './page';

let mockSearchParams = new URLSearchParams();
jest.mock('next/navigation', () => ({
  useParams: () => ({ orgSlug: 'demo-org' }),
  useRouter: () => ({ push: jest.fn() }),
  useSearchParams: () => mockSearchParams,
}));
jest.mock('../../../lib/hooks/useWalkIn', () => ({ useWalkInExams: jest.fn(), useWalkInRegister: jest.fn() }));

// GET /public/walk-in/:orgSlug/exams now returns { exams, applyConsentText, applyConsentVersion }
// (Task 2, Zoho #21) instead of a bare array -- every mock below wraps its exam list accordingly.
function examsData(exams: unknown[], consent: { applyConsentText?: string | null; applyConsentVersion?: number } = {}) {
  return { exams, applyConsentText: consent.applyConsentText ?? null, applyConsentVersion: consent.applyConsentVersion ?? 1 };
}

describe('WalkInPage', () => {
  beforeEach(() => {
    mockSearchParams = new URLSearchParams();
    (useWalkInRegister as jest.Mock).mockReturnValue({ mutate: jest.fn(), isPending: false });
  });

  it('shows the no-exams message and no form when zero exams are open for walk-in', () => {
    (useWalkInExams as jest.Mock).mockReturnValue({ data: examsData([]), isLoading: false, isError: false });

    render(<WalkInPage />);

    expect(screen.getByText('No exams are currently open for walk-in registration.')).toBeInTheDocument();
    expect(screen.queryByLabelText('First Name')).not.toBeInTheDocument();
  });

  it('shows an error message when the exam list fails to load', () => {
    (useWalkInExams as jest.Mock).mockReturnValue({ data: undefined, isLoading: false, isError: true });

    render(<WalkInPage />);

    expect(screen.getByRole('alert')).toHaveTextContent("isn't available right now");
  });

  it('shows the form without an exam picker when exactly one exam is open', () => {
    (useWalkInExams as jest.Mock).mockReturnValue({
      data: examsData([{ id: 'exam-1', title: 'Backend Round', durationMinutes: 60, walkInListed: true }]),
      isLoading: false,
      isError: false,
    });

    render(<WalkInPage />);

    expect(screen.getByLabelText('First Name')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Exam' })).not.toBeInTheDocument();
  });

  it('collects First/Middle/Last Name (middle optional) and submits them composed into one name', async () => {
    const mutate = jest.fn();
    (useWalkInRegister as jest.Mock).mockReturnValue({ mutate, isPending: false });
    (useWalkInExams as jest.Mock).mockReturnValue({
      data: examsData([{ id: 'exam-1', title: 'Backend Round', durationMinutes: 60, walkInListed: true }]),
      isLoading: false,
      isError: false,
    });

    render(<WalkInPage />);

    expect(screen.getByLabelText('First Name')).toBeRequired();
    expect(screen.getByLabelText('Middle Name')).not.toBeRequired();
    expect(screen.getByLabelText('Last Name')).toBeRequired();

    await userEvent.type(screen.getByLabelText('First Name'), 'Priya');
    await userEvent.type(screen.getByLabelText('Middle Name'), 'K');
    await userEvent.type(screen.getByLabelText('Last Name'), 'Sharma');
    await userEvent.type(screen.getByLabelText('Email'), 'priya@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Email me my exam link' }));

    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Priya K Sharma', email: 'priya@example.com', examId: 'exam-1' }),
      expect.anything(),
    );
  });

  // Security review (8 Dec 2026): one wording whether or not the email was already registered (or a new link was sent).
  it('says the link is on its way, the same for every registration', async () => {
    const mutate = jest.fn((_body: unknown, opts: { onSuccess: (res: { token: null }) => void }) => opts.onSuccess({ token: null }));
    (useWalkInRegister as jest.Mock).mockReturnValue({ mutate, isPending: false });
    (useWalkInExams as jest.Mock).mockReturnValue({
      data: examsData([{ id: 'exam-1', title: 'Backend Round', durationMinutes: 60, walkInListed: true }]),
      isLoading: false,
      isError: false,
    });
    render(<WalkInPage />);
    await userEvent.type(screen.getByLabelText('First Name'), 'Priya');
    await userEvent.type(screen.getByLabelText('Last Name'), 'Sharma');
    await userEvent.type(screen.getByLabelText('Email'), 'priya@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Email me my exam link' }));
    expect(await screen.findByText(/Your exam link is on its way to/)).toHaveTextContent(
      'Your exam link is on its way to priya@example.com. Not there in 15 minutes? Check spam, or ask the desk to resend it.',
    );
    expect(screen.queryByText(/we.ve sent your exam link/i)).not.toBeInTheDocument();
  });

  it('blocks submission and shows an inline error for a malformed email', async () => {
    const mutate = jest.fn();
    (useWalkInRegister as jest.Mock).mockReturnValue({ mutate, isPending: false });
    (useWalkInExams as jest.Mock).mockReturnValue({
      data: examsData([{ id: 'exam-1', title: 'Backend Round', durationMinutes: 60, walkInListed: true }]),
      isLoading: false,
      isError: false,
    });

    render(<WalkInPage />);
    await userEvent.type(screen.getByLabelText('First Name'), 'Priya');
    await userEvent.type(screen.getByLabelText('Last Name'), 'Sharma');
    await userEvent.type(screen.getByLabelText('Email'), 'gfddt');
    await userEvent.click(screen.getByRole('button', { name: 'Email me my exam link' }));

    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument();
    expect(mutate).not.toHaveBeenCalled();
  });

  it('strips non-digit characters from Phone as they are typed, and caps it at 10 digits', async () => {
    (useWalkInExams as jest.Mock).mockReturnValue({
      data: examsData([{ id: 'exam-1', title: 'Backend Round', durationMinutes: 60, walkInListed: true }]),
      isLoading: false,
      isError: false,
    });

    render(<WalkInPage />);
    // 11 digits (one past the cap) interleaved with letters and punctuation.
    await userEvent.type(screen.getByLabelText('Phone'), 'ab-9123456789xyz0');

    expect(screen.getByLabelText('Phone')).toHaveValue('9123456789');
  });

  it('validates Email and Phone on blur, before the candidate ever reaches the submit button', async () => {
    (useWalkInExams as jest.Mock).mockReturnValue({
      data: examsData([{ id: 'exam-1', title: 'Backend Round', durationMinutes: 60, walkInListed: true }]),
      isLoading: false,
      isError: false,
    });

    render(<WalkInPage />);
    await userEvent.type(screen.getByLabelText('Email'), 'not-an-email');
    await userEvent.tab();
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Phone'), '12345');
    await userEvent.tab();
    expect(screen.getByText('Enter a valid 10-digit phone number.')).toBeInTheDocument();
  });

  it('blocks submission and shows an inline error for a phone number that is not 10 digits', async () => {
    const mutate = jest.fn();
    (useWalkInRegister as jest.Mock).mockReturnValue({ mutate, isPending: false });
    (useWalkInExams as jest.Mock).mockReturnValue({
      data: examsData([{ id: 'exam-1', title: 'Backend Round', durationMinutes: 60, walkInListed: true }]),
      isLoading: false,
      isError: false,
    });

    render(<WalkInPage />);
    await userEvent.type(screen.getByLabelText('First Name'), 'Priya');
    await userEvent.type(screen.getByLabelText('Last Name'), 'Sharma');
    await userEvent.type(screen.getByLabelText('Email'), 'priya@example.com');
    await userEvent.type(screen.getByLabelText('Phone'), '12345');
    await userEvent.click(screen.getByRole('button', { name: 'Email me my exam link' }));

    expect(screen.getByText('Enter a valid 10-digit phone number.')).toBeInTheDocument();
    expect(mutate).not.toHaveBeenCalled();
  });

  it('allows submission with no phone number at all, since the field is optional', async () => {
    const mutate = jest.fn();
    (useWalkInRegister as jest.Mock).mockReturnValue({ mutate, isPending: false });
    (useWalkInExams as jest.Mock).mockReturnValue({
      data: examsData([{ id: 'exam-1', title: 'Backend Round', durationMinutes: 60, walkInListed: true }]),
      isLoading: false,
      isError: false,
    });

    render(<WalkInPage />);
    await userEvent.type(screen.getByLabelText('First Name'), 'Priya');
    await userEvent.type(screen.getByLabelText('Last Name'), 'Sharma');
    await userEvent.type(screen.getByLabelText('Email'), 'priya@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Email me my exam link' }));

    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ phone: undefined }), expect.anything());
  });

  it('clears a field error as soon as the candidate starts fixing it', async () => {
    (useWalkInExams as jest.Mock).mockReturnValue({
      data: examsData([{ id: 'exam-1', title: 'Backend Round', durationMinutes: 60, walkInListed: true }]),
      isLoading: false,
      isError: false,
    });

    render(<WalkInPage />);
    await userEvent.type(screen.getByLabelText('Email'), 'not-an-email');
    await userEvent.click(screen.getByRole('button', { name: 'Email me my exam link' }));
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Email'), 'x');

    expect(screen.queryByText('Enter a valid email address.')).not.toBeInTheDocument();
  });

  it('shows the form with an exam picker listing every exam when two or more are open', async () => {
    (useWalkInExams as jest.Mock).mockReturnValue({
      data: examsData([
        { id: 'exam-1', title: 'Backend Round', durationMinutes: 60, walkInListed: true },
        { id: 'exam-2', title: 'Frontend Round', durationMinutes: 45, walkInListed: true },
      ]),
      isLoading: false,
      isError: false,
    });

    render(<WalkInPage />);

    expect(screen.getByLabelText('First Name')).toBeInTheDocument();
    const combobox = screen.getByRole('combobox', { name: 'Exam' });
    await userEvent.click(combobox);

    expect(screen.getByRole('option', { name: 'Backend Round' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Frontend Round' })).toBeInTheDocument();
  });

  it('skips the exam picker when a shared link/QR code names one of the open exams via ?exam=', () => {
    mockSearchParams = new URLSearchParams('exam=exam-2');
    (useWalkInExams as jest.Mock).mockReturnValue({
      data: examsData([
        { id: 'exam-1', title: 'Backend Round', durationMinutes: 60, walkInListed: true },
        { id: 'exam-2', title: 'Frontend Round', durationMinutes: 45, walkInListed: true },
      ]),
      isLoading: false,
      isError: false,
    });

    render(<WalkInPage />);

    expect(screen.getByLabelText('First Name')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Exam' })).not.toBeInTheDocument();
  });

  it('still shows the picker when ?exam= names an exam that is not actually open for walk-in', () => {
    mockSearchParams = new URLSearchParams('exam=not-a-real-exam');
    (useWalkInExams as jest.Mock).mockReturnValue({
      data: examsData([
        { id: 'exam-1', title: 'Backend Round', durationMinutes: 60, walkInListed: true },
        { id: 'exam-2', title: 'Frontend Round', durationMinutes: 45, walkInListed: true },
      ]),
      isLoading: false,
      isError: false,
    });

    render(<WalkInPage />);

    expect(screen.getByRole('combobox', { name: 'Exam' })).toBeInTheDocument();
  });

  it('excludes a walkInListed=false exam from the shared picker', async () => {
    (useWalkInExams as jest.Mock).mockReturnValue({
      data: examsData([
        { id: 'exam-1', title: 'Backend Round', durationMinutes: 60, walkInListed: true },
        { id: 'exam-2', title: 'Frontend Round', durationMinutes: 45, walkInListed: true },
        { id: 'exam-3', title: 'Internal Only', durationMinutes: 30, walkInListed: false },
      ]),
      isLoading: false,
      isError: false,
    });

    render(<WalkInPage />);

    const combobox = screen.getByRole('combobox', { name: 'Exam' });
    await userEvent.click(combobox);

    expect(screen.getByRole('option', { name: 'Backend Round' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Frontend Round' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Internal Only' })).not.toBeInTheDocument();
  });

  it('still resolves and submits a walkInListed=false exam via its own ?exam= link', () => {
    mockSearchParams = new URLSearchParams('exam=exam-3');
    (useWalkInExams as jest.Mock).mockReturnValue({
      data: examsData([
        { id: 'exam-1', title: 'Backend Round', durationMinutes: 60, walkInListed: true },
        { id: 'exam-3', title: 'Internal Only', durationMinutes: 30, walkInListed: false },
      ]),
      isLoading: false,
      isError: false,
    });

    render(<WalkInPage />);

    expect(screen.getByLabelText('First Name')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Exam' })).not.toBeInTheDocument();
  });

  it('auto-selects the sole listed exam even when an unlisted exam is also open, skipping the picker', () => {
    (useWalkInExams as jest.Mock).mockReturnValue({
      data: examsData([
        { id: 'exam-1', title: 'Backend Round', durationMinutes: 60, walkInListed: true },
        { id: 'exam-3', title: 'Internal Only', durationMinutes: 30, walkInListed: false },
      ]),
      isLoading: false,
      isError: false,
    });

    render(<WalkInPage />);

    expect(screen.getByLabelText('First Name')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Exam' })).not.toBeInTheDocument();
  });

  it('shows the no-exams message when every open exam is unlisted and there is no ?exam= link', () => {
    (useWalkInExams as jest.Mock).mockReturnValue({
      data: examsData([{ id: 'exam-3', title: 'Internal Only', durationMinutes: 30, walkInListed: false }]),
      isLoading: false,
      isError: false,
    });

    render(<WalkInPage />);

    expect(screen.getByText('No exams are currently open for walk-in registration.')).toBeInTheDocument();
    expect(screen.queryByLabelText('First Name')).not.toBeInTheDocument();
  });

  it('passes the ?group= id through to useWalkInExams', () => {
    mockSearchParams = new URLSearchParams('group=group-1');
    (useWalkInExams as jest.Mock).mockReturnValue({ data: examsData([]), isLoading: false, isError: false });

    render(<WalkInPage />);

    expect(useWalkInExams).toHaveBeenCalledWith('demo-org', 'group-1');
  });

  it('shows every exam the server returns for a ?group= link, ignoring walkInListed entirely', async () => {
    mockSearchParams = new URLSearchParams('group=group-1');
    (useWalkInExams as jest.Mock).mockReturnValue({
      data: examsData([
        { id: 'exam-1', title: 'ServiceNow Fresher Drive', durationMinutes: 60, walkInListed: false },
        { id: 'exam-2', title: 'Salesforce Fresher Drive', durationMinutes: 60, walkInListed: false },
      ]),
      isLoading: false,
      isError: false,
    });

    render(<WalkInPage />);

    const combobox = screen.getByRole('combobox', { name: 'Exam' });
    await userEvent.click(combobox);

    expect(screen.getByRole('option', { name: 'ServiceNow Fresher Drive' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Salesforce Fresher Drive' })).toBeInTheDocument();
  });

  it('auto-selects a group of exactly one exam without a picker', () => {
    mockSearchParams = new URLSearchParams('group=group-1');
    (useWalkInExams as jest.Mock).mockReturnValue({
      data: examsData([{ id: 'exam-1', title: 'Solo Group Exam', durationMinutes: 60, walkInListed: false }]),
      isLoading: false,
      isError: false,
    });

    render(<WalkInPage />);

    expect(screen.getByLabelText('First Name')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Exam' })).not.toBeInTheDocument();
  });

  // --- Zoho #21 candidate consent capture ---

  it('renders no consent checkbox when the org has not configured apply-consent text', () => {
    (useWalkInExams as jest.Mock).mockReturnValue({
      data: examsData([{ id: 'exam-1', title: 'Backend Round', durationMinutes: 60, walkInListed: true }]),
      isLoading: false,
      isError: false,
    });

    render(<WalkInPage />);

    expect(screen.queryByText('I have read and agree to the above.')).not.toBeInTheDocument();
  });

  it('requires the consent checkbox and blocks submission until checked, then sends consentAccepted', async () => {
    const mutate = jest.fn();
    (useWalkInRegister as jest.Mock).mockReturnValue({ mutate, isPending: false });
    (useWalkInExams as jest.Mock).mockReturnValue({
      data: examsData(
        [{ id: 'exam-1', title: 'Backend Round', durationMinutes: 60, walkInListed: true }],
        { applyConsentText: 'We will process your data per our privacy policy.' },
      ),
      isLoading: false,
      isError: false,
    });

    render(<WalkInPage />);

    expect(screen.getByText('We will process your data per our privacy policy.')).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('First Name'), 'Priya');
    await userEvent.type(screen.getByLabelText('Last Name'), 'Sharma');
    await userEvent.type(screen.getByLabelText('Email'), 'priya@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Email me my exam link' }));

    expect(screen.getByText('You must accept to continue.')).toBeInTheDocument();
    expect(mutate).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('checkbox', { name: 'I have read and agree to the above.' }));
    await userEvent.click(screen.getByRole('button', { name: 'Email me my exam link' }));

    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ consentAccepted: true }), expect.anything());
  });
});

// AS-3 part 2 (PRC-29): a campus drive asks its own fields and a college from the company's list.
describe('WalkInPage campus drive', () => {
  const campus = {
    fields: { phone: 'optional', branch: 'required', graduationYear: 'required', cgpa: 'required' },
    institutions: [
      { id: 'n1', name: 'Coromandel Institute', code: 'CIT-14' },
      { id: 'n2', name: 'Kongu Valley College', code: 'KVEC-22' },
    ],
  };
  const fill = async () => {
    await userEvent.type(screen.getByLabelText('First Name'), 'Priya');
    await userEvent.type(screen.getByLabelText('Last Name'), 'Sharma');
    await userEvent.type(screen.getByLabelText('Email'), 'priya@example.com');
  };

  beforeEach(() => {
    mockSearchParams = new URLSearchParams('group=g1&college=cit-14');
    (useWalkInExams as jest.Mock).mockReturnValue({ data: { ...examsData([{ id: 'exam-1', title: 'Campus aptitude', durationMinutes: 60, walkInListed: false }]), campus }, isLoading: false, isError: false });
  });

  it('sends the college chosen by the link, the roll number, branch, year and CGPA', async () => {
    const mutate = jest.fn();
    (useWalkInRegister as jest.Mock).mockReturnValue({ mutate, isPending: false });
    render(<WalkInPage />);
    await fill();
    await userEvent.type(screen.getByLabelText('Roll Number'), '21CS140');
    await userEvent.type(screen.getByLabelText('Degree And Branch'), 'CSE');
    await userEvent.type(screen.getByLabelText('Graduation Year'), '2027');
    await userEvent.type(screen.getByLabelText('CGPA / %'), '8.1');
    await userEvent.click(screen.getByRole('button', { name: 'Email me my exam link' }));
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ campus: { institutionId: 'n1', rollNumber: '21CS140', branch: 'CSE', graduationYear: 2027, cgpa: 8.1 } }), expect.anything());
  });

  it('negative: required campus fields are asked for; an ineligible student is told why, with no link', async () => {
    const mutate = jest.fn((_input, opts: { onSuccess: (r: unknown) => void }) => opts.onSuccess({ token: null, eligible: false, reason: 'CGPA below 6.5' }));
    (useWalkInRegister as jest.Mock).mockReturnValue({ mutate, isPending: false });
    render(<WalkInPage />);
    await fill();
    await userEvent.click(screen.getByRole('button', { name: 'Email me my exam link' }));
    expect(mutate).not.toHaveBeenCalled();
    expect(screen.getAllByText('Complete this field.').length).toBeGreaterThanOrEqual(4);
    await userEvent.type(screen.getByLabelText('Roll Number'), '21CS141');
    await userEvent.type(screen.getByLabelText('Degree And Branch'), 'CSE');
    await userEvent.type(screen.getByLabelText('Graduation Year'), '2027');
    await userEvent.type(screen.getByLabelText('CGPA / %'), '5.9');
    await userEvent.click(screen.getByRole('button', { name: 'Email me my exam link' }));
    expect(await screen.findByRole('status')).toHaveTextContent('You are not eligible for this drive: CGPA below 6.5.');
  });
});
