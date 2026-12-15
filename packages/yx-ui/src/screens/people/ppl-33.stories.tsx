import type { Meta, StoryObj } from '@storybook/react-vite';
import { MyDataScreen, MyDataRequestsPhone, WhoAccessedPhone } from './selfservice';

const meta: Meta = { title: 'Screens/People/PPL-33 · My data and who accessed it', parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj;
const phone = { globals: { viewport: { value: 'mobile2', isRotated: false } } };

export const MyData: S = { name: 'My data (classes, retention, download, correction)', render: () => <MyDataScreen /> };
export const Accessed: S = { name: 'Who accessed my data', render: () => <MyDataScreen tab="access" /> };
export const Off: S = { name: 'Who accessed · turned off by the company', render: () => <MyDataScreen tab="access" viewOff /> };
export const Phone: S = { name: '· phone', ...phone, render: () => <WhoAccessedPhone /> };
export const Correction: S = { name: 'Request a correction · what is wrong, sent to HR', render: () => <MyDataScreen dialog="correct" /> };
export const Nominate: S = { name: 'Nominate someone · who acts for you on your data', render: () => <MyDataScreen dialog="nominate" /> };

// DSAR part 1 (answers 3164-3167): the person's data requests on Privacy, with "Make a data request".
const requestsLive = (enabled: boolean) => ({
  state: 'ready' as const,
  onRetry: () => undefined,
  log: { enabled: true, company: 'Kaveri Textiles', entries: [] },
  onDownload: async () => undefined,
  requests: {
    enabled,
    officerContact: 'privacy@kaveritextiles.in',
    requests: [
      { id: 'r1', ref: 'DSR-26-0031', kind: 'access', status: 'response_ready', outcome: null, receivedAt: '2026-11-02T10:00:00Z', dueOn: '2026-12-02', canConfirm: false, canDownload: true },
      { id: 'r2', ref: 'DSR-26-0034', kind: 'erasure', status: 'verifying_identity', outcome: null, receivedAt: '2026-11-20T09:30:00Z', dueOn: null, canConfirm: true, canDownload: false },
      { id: 'r3', ref: 'DSR-26-0012', kind: 'grievance', status: 'closed', outcome: 'refused', receivedAt: '2026-08-11T12:00:00Z', dueOn: '2026-09-10', canConfirm: false, canDownload: false },
    ],
    onAsk: async () => undefined,
    onConfirm: async () => undefined,
    onAnswer: async () => undefined,
  },
});
export const Requests: S = { name: 'My requests · make a data request, confirm, download the answer', render: () => <MyDataScreen tab="requests" live={requestsLive(true)} /> };
export const RequestsOff: S = { name: 'My requests · company does not take them yet', render: () => <MyDataScreen tab="requests" live={{ ...requestsLive(false), requests: { ...requestsLive(false).requests, requests: [] } }} /> };
export const RequestsPhone: S = { name: 'My requests · phone', ...phone, render: () => <MyDataRequestsPhone live={requestsLive(true).requests} /> };
