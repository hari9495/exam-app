import type { CustomRequestForm, CustomRequestRecord } from './custom-request-live';
// Platform tools group 1 part 1: sample data for the request-type stories and tests.
import type { RequestTypeRecord, RequestTypeRow } from './request-types-live';

export const LIVE_REQUEST_TYPES: RequestTypeRow[] = [
  { id: 't1', name: 'Uniform request', status: 'published', publishedVersion: 2, fields: 4, risk: 'low', route: 'Reporting manager → Stores', updatedBy: 'Lakshmi Venkatesan', updatedAt: '2026-11-20T05:00:00Z', version: 6 },
  { id: 't2', name: 'Canteen pass', status: 'draft', publishedVersion: null, fields: 0, risk: 'normal', route: 'Reporting manager → HR', updatedBy: 'Suresh Pillai', updatedAt: '2026-11-28T05:00:00Z', version: 1 },
  { id: 't3', name: 'Locker request', status: 'retired', publishedVersion: 1, fields: 2, risk: 'low', route: 'Reporting manager → HR', updatedBy: 'Suresh Pillai', updatedAt: '2026-10-02T05:00:00Z', version: 4 },
];

export const LIVE_REQUEST_TYPE: RequestTypeRecord = {
  id: 't1',
  name: 'Uniform request',
  description: 'Uniforms and safety shoes for plant staff.',
  risk: 'low',
  raisedBy: 'self_proxy',
  mobile: true,
  attachments: false,
  effect: 'record',
  effects: [
    { kind: 'desk_request', itemId: 'i1' },
    { kind: 'pay_input', componentCode: 'uniform_allow', amountField: 'quantity', monthField: null },
  ],
  effectOptions: {
    max: 3,
    kinds: [
      { value: 'desk_request', label: 'Task on a service desk', repeatSafe: false },
      { value: 'document_request', label: 'Ask for a document', repeatSafe: true },
      { value: 'pay_input', label: 'Pay input for Payroll to check', repeatSafe: true },
    ],
    deskItems: [{ value: 'i1', label: 'Issue uniform from stores' }],
    documentTypes: [{ value: 'medical_cert', label: 'Medical certificate' }],
    payComponents: [{ value: 'uniform_allow', label: 'Uniform allowance (uniform_allow)' }],
  },
  status: 'published',
  publishedVersion: 2,
  version: 6,
  form: {
    sections: [
      {
        id: 's1',
        title: 'What you need',
        columns: 2,
        fields: [
          { key: 'item', type: 'choice', label: 'Item', required: true, options: [{ value: 'shirt', label: 'Shirt' }, { value: 'shoes', label: 'Safety shoes' }] },
          { key: 'size', type: 'choice', label: 'Size', options: [{ value: 's', label: 'S' }, { value: 'm', label: 'M' }] },
          { key: 'quantity', type: 'number', label: 'Quantity', required: true, min: 1, max: 10 },
          { key: 'reason', type: 'textarea', label: 'Reason' },
        ],
      },
    ],
    rules: [],
  },
  changed: true,
  versions: [
    { version: 2, publishedAt: '2026-11-20T05:00:00Z', publishedBy: 'Lakshmi Venkatesan', fields: 4 },
    { version: 1, publishedAt: '2026-11-02T05:00:00Z', publishedBy: 'Lakshmi Venkatesan', fields: 3 },
  ],
  route: { policyKey: 'custom.t1', starter: false, words: 'Reporting manager → Stores', steps: [{ name: 'Reporting manager', approver: 'Reporting manager' }, { name: 'Stores', approver: 'A group' }], rules: 1, policyVersion: 3 },
  fieldTypes: [
    { value: 'text', label: 'Short text' },
    { value: 'textarea', label: 'Long text' },
    { value: 'number', label: 'Number' },
    { value: 'date', label: 'Date' },
    { value: 'choice', label: 'Pick one' },
  ],
};

// Part 2: a published form to raise, and a request as its reader sees it.

export const LIVE_CUSTOM_FORM: CustomRequestForm = {
  id: 't1',
  name: 'Uniform request',
  description: 'Uniforms and safety shoes for plant staff.',
  version: 2,
  forSelf: true,
  forOthers: true,
  form: {
    sections: [
      {
        id: 's1',
        title: 'What you need',
        columns: 1,
        fields: [
          { key: 'item', type: 'choice', label: 'Item', required: true, options: [{ value: 'shirt', label: 'Shirt' }, { value: 'shoes', label: 'Safety shoes' }] },
          { key: 'quantity', type: 'number', label: 'Quantity', required: true, min: 1, max: 10 },
          { key: 'medical', type: 'textarea', label: 'Medical reason', sensitive: true },
          { key: 'photo', type: 'file', label: 'Photo of the worn pair' },
        ],
      },
    ],
    rules: [],
  },
};

export const LIVE_CUSTOM_RECORD: CustomRequestRecord = {
  id: 'r1',
  type: 'Uniform request',
  version: 2,
  person: 'Divya Raman',
  status: 'pending',
  submittedAt: '2026-11-30T05:00:00Z',
  form: { sections: [{ id: 's1', columns: 1, fields: LIVE_CUSTOM_FORM.form.sections[0].fields.filter((f) => !f.sensitive) }], rules: [] },
  answers: { item: 'shoes', quantity: 1, photo: 'f1' },
  files: { f1: { name: 'shoes.jpg', scan: 'clean' } },
  sensitiveHidden: true,
};

// Part 3: an approved request whose pay input failed (the desk task was raised).
export const LIVE_CUSTOM_RECORD_EFFECTS: CustomRequestRecord = {
  ...LIVE_CUSTOM_RECORD,
  id: 'r2',
  status: 'approved',
  effectFailed: true,
  effects: [
    { id: 'e1', label: 'Task on a service desk', status: 'done', result: 'Desk request FAC-0042 raised', error: null, retry: false },
    { id: 'e2', label: 'Pay input for Payroll to check', status: 'failed', result: null, error: 'The pay component uniform_allow is not an active earning, deduction or reimbursement any more.', retry: true },
  ],
};
