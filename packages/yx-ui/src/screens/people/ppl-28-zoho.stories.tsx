import type { Meta, StoryObj } from '@storybook/react-vite';
import { ToastProvider } from '../../components/notify';
import { userEvent, within } from 'storybook/test';
import { IssuedLettersRegister, type LiveLetters } from './documents';
import { AcceptDialog } from './live/joining';
import type { Letter } from './live/types';

// PPL-28 after the Zoho Sign hands-on (answers 3318, 3325, 3327): letters waiting for acceptance with their accept-by
// date and the overdue state.
const meta: Meta = { title: 'Screens/People/PPL-28 · Letters waiting for acceptance', parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj;

const L = (over: Partial<Letter>): Letter => ({ id: 'l1', title: 'Appointment letter: Arjun Kulkarni', letterType: 'appointment', personId: 'p1', person: 'Arjun Kulkarni', referenceNo: 'KFPL/APT/2026/000031', verifyCode: 'Q7K2M9', status: 'issued', renderError: null, issuedAt: '2026-12-01T09:30:00Z', personSigns: true, acceptedAt: null, acceptBy: '2026-12-15', overdue: false, signature: { status: 'open', signedAt: null }, supersededById: null, ...over });
const WAITING_ROWS: Letter[] = [
  L({}),
  L({ id: 'l2', title: 'Appointment letter: Meera Pillai', person: 'Meera Pillai', personId: 'p2', referenceNo: 'KFPL/APT/2026/000029', acceptBy: '2026-12-10', overdue: true }),
  L({ id: 'l3', title: 'Appointment letter: Thomas George', person: 'Thomas George', personId: 'p3', referenceNo: 'KFPL/APT/2026/000027', acceptBy: '2026-12-08', acceptedAt: '2026-12-05T10:00:00Z', signature: { status: 'signed', signedAt: '2026-12-05T10:00:00Z' } }),
];
const live = (over: Partial<LiveLetters> = {}): LiveLetters => ({ state: 'ready', onRetry: () => {}, rows: WAITING_ROWS, verifyUrl: (c) => `https://verify.example/${c}`, onDownload: () => {}, ...over });

export const Waiting: S = { name: 'Live · accept-by dates, one overdue, one accepted', render: () => <ToastProvider><IssuedLettersRegister rows={[]} live={live()} /></ToastProvider> };

/** Answer 3318 (2): the company sends the acceptance code by text message to the verified mobile. */
export const CodeByText: S = {
  name: 'Me · accept a letter, code sent by text message',
  render: () => <AcceptDialog letter={WAITING_ROWS[0]} disclosureNeeded={false} onClose={() => {}} onCode={async () => ({ sent: true, channel: 'sms', to: '••••••3210' })} onSign={async () => {}} />,
  play: async ({ canvasElement }) => {
    await userEvent.click(await within(canvasElement.ownerDocument.body).findByRole('button', { name: 'Send me a code' }));
  },
};

/** Answer 3325 (1): HR recalls a letter nobody has accepted yet, with the reason; a recalled one says why. */
const RECALL_ROWS: Letter[] = [WAITING_ROWS[0], L({ id: 'l4', title: 'Appointment letter: Ravi Rao', person: 'Ravi Rao', personId: 'p4', referenceNo: 'KFPL/APT/2026/000025', status: 'recalled', signature: { status: 'cancelled', signedAt: null }, recall: { reason: 'Issued with the wrong grade', by: 'Lakshmi Venkatesan', at: '2026-12-06T10:00:00Z' } })];
export const Recall: S = {
  name: 'Live · recall a waiting letter, with the reason',
  render: () => <ToastProvider><IssuedLettersRegister rows={[]} live={live({ rows: RECALL_ROWS, onRecall: async () => {} })} /></ToastProvider>,
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(within(await body.findByRole('row', { name: /Arjun Kulkarni/ })).getByRole('button', { name: /More actions/ }));
    await userEvent.click(await body.findByRole('menuitem', { name: 'Recall letter' }));
  },
};

/** Answer 3325 (3): HR keeps a scanned paper-signed copy; the register says "Signed on paper". */
const PAPER_ROWS: Letter[] = [WAITING_ROWS[0], L({ id: 'l5', title: 'Appointment letter: Sneha Iyer', person: 'Sneha Iyer', personId: 'p5', referenceNo: 'KFPL/APT/2026/000027', paperAt: '2026-12-07T10:00:00Z', acceptedAt: '2026-12-07T10:00:00Z', signature: { status: 'signed', signedAt: '2026-12-07T10:00:00Z' } })];
export const PaperCopy: S = {
  name: 'Live · keep a paper-signed copy',
  render: () => <ToastProvider><IssuedLettersRegister rows={[]} live={live({ rows: PAPER_ROWS, onPaperCopy: async () => {}, onDownloadPaper: async () => {} })} /></ToastProvider>,
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(within(await body.findByRole('row', { name: /Arjun Kulkarni/ })).getByRole('button', { name: /More actions/ }));
    await userEvent.click(await body.findByRole('menuitem', { name: 'Add paper-signed copy' }));
  },
};
