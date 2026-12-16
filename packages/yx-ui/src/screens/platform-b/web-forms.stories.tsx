import type { Meta, StoryObj } from '@storybook/react-vite';
import { PublicWebFormScreen, WebFormsScreen, type PublicWebForm, type WebFormEntryDetail, type WebFormEntryRow, type WebFormRow, type WebFormTarget } from './web-forms-screens';

// PLT-67 · Web forms (answer 3332 part 2): Settings › Web forms with the review list, and the public form page.
const meta: Meta = { title: 'Screens/Platform/PLT-67 · Web forms', parameters: { layout: 'padded' } };
export default meta;
type Story = StoryObj;

const targets: WebFormTarget[] = [
  { kind: 'object', id: 'o1', label: 'Vendor enquiries', fields: [{ key: 'company', label: 'Company name', required: true }, { key: 'email', label: 'Email', required: true }, { key: 'brochure', label: 'Brochure', required: false }] },
  { kind: 'request_type', id: 't1', label: 'Alumni letter', fields: [{ key: 'purpose', label: 'Purpose of the letter', required: true }] },
];
const forms: WebFormRow[] = [
  { id: 'f1', name: 'Become a vendor', targetKind: 'object', targetId: 'o1', target: 'Vendor enquiries', fieldKeys: ['company', 'email'], consentText: 'I agree that Sundaram Foods may contact me about this enquiry.', privacyText: 'We keep your answers for 12 months to assess vendors. Write to privacy@example.in to see or delete them.', endsOn: '2027-03-31', responseLimit: 500, responses: 42, path: '/yx/forms/org-1/abc', active: true, version: 2 },
  { id: 'f2', name: 'Ask for an experience letter', targetKind: 'request_type', targetId: 't1', target: 'Alumni letter', fieldKeys: ['purpose'], consentText: 'I agree to be contacted about this request.', privacyText: 'We use this only to prepare your letter.', endsOn: null, responseLimit: 100, responses: 100, path: '/yx/forms/org-1/def', active: false, version: 1 },
];
const entries: WebFormEntryRow[] = [
  { id: 'e1', form: 'Become a vendor', targetKind: 'object', status: 'to_review', receivedAt: '2026-12-15T09:30:00Z', summary: 'Company name: Kaveri Packaging · Email: sales@kaveri.example', files: 1 },
  { id: 'e2', form: 'Ask for an experience letter', targetKind: 'request_type', status: 'to_review', receivedAt: '2026-12-14T12:10:00Z', summary: 'Purpose of the letter: Visa application', files: 0 },
];
const detail: WebFormEntryDetail = { id: 'e1', form: 'Become a vendor', targetKind: 'object', target: 'Vendor enquiries', status: 'to_review', receivedAt: '2026-12-15T09:30:00Z', consentAt: '2026-12-15T09:30:00Z', answers: [{ key: 'company', label: 'Company name', value: 'Kaveri Packaging' }, { key: 'email', label: 'Email', value: 'sales@kaveri.example' }], files: [{ id: 'x1', name: 'brochure.pdf', scan: 'clean' }], rejectReason: null };
const wait = async () => undefined;
const common = { targets, origin: 'https://app.yukthix.com', onSave: wait, onOpenEntry: async () => detail, onAccept: wait, onReject: wait, onPickPerson: async () => [{ id: 'p1', label: 'Meenakshi Sundaram', detail: null }] };

export const List: Story = { render: () => <WebFormsScreen on forms={forms} entries={entries} {...common} /> };
export const SwitchedOff: Story = { render: () => <WebFormsScreen on={false} forms={forms} entries={[]} {...common} /> };
export const Empty: Story = { render: () => <WebFormsScreen on forms={[]} entries={[]} {...common} /> };
export const Loading: Story = { render: () => <WebFormsScreen state="loading" on forms={[]} entries={[]} entriesState="loading" {...common} /> };
export const LoadError: Story = { render: () => <WebFormsScreen state="error" on forms={[]} entries={[]} {...common} onRetry={() => undefined} /> };
export const NoAccess: Story = { render: () => <WebFormsScreen state="no-access" on forms={[]} entries={[]} {...common} /> };

const pub: PublicWebForm = {
  name: 'Become a vendor',
  fields: [
    { key: 'company', type: 'text', label: 'Company name', required: true },
    { key: 'email', type: 'email', label: 'Email', required: true },
    { key: 'kind', type: 'choice', label: 'What you supply', options: [{ value: 'pack', label: 'Packaging' }, { value: 'raw', label: 'Raw material' }] },
    { key: 'brochure', type: 'file', label: 'Brochure' },
  ],
  consentText: 'I agree that Sundaram Foods may contact me about this enquiry.',
  privacyText: 'We keep your answers for 12 months to assess vendors.\nWrite to privacy@example.in to see or delete them.',
  maxFileMb: 2,
};
export const PublicForm: Story = { render: () => <PublicWebFormScreen state="ready" form={pub} onSend={wait} /> };
export const PublicClosed: Story = { render: () => <PublicWebFormScreen state="closed" form={null} onSend={wait} /> };
export const PublicNotFound: Story = { render: () => <PublicWebFormScreen state="not-found" form={null} onSend={wait} /> };
