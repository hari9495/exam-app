import type { Meta, StoryObj } from '@storybook/react-vite';
import { FieldAccessScreen } from './field-access';
import { FA_CELLS, FA_FIELDS, FA_HISTORY, FA_PENDING, FA_ROLES, faPreview } from './field-access-data';

// Item 106, founder answer 3038: Field access, drawn before it is built.
const meta: Meta = { title: 'Screens/People/Field access (106)', parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj;

const base = { fields: FA_FIELDS, roles: FA_ROLES, cells: FA_CELLS, pending: FA_PENDING, history: FA_HISTORY, meId: 'u-lakshmi', preview: faPreview };

export const Fields: S = { name: 'FLC-01 · Field access by role', render: () => <FieldAccessScreen {...base} /> };
const MANY = [...FA_ROLES, ...['Compliance Owner', 'Legal Counsel', 'Plant HR Executive', 'IT Admin', 'Finance Controller'].map((name, i) => ({ id: `r${i}`, name, keys: [], people: 2 + i }))];
const CUSTOM_FIELD = { key: 'custom:blood', label: 'Blood group', group: 'Additional details', cls: 'confidential' as const, statutory: true, floorKey: 'employee.identity.view', custom: true };
export const ManyRoles: S = { name: 'FLC-01b · Many roles: pick the roles shown (answer 3066)', render: () => <FieldAccessScreen {...base} roles={MANY} /> };
export const CustomFields: S = { name: "FLC-01c · The company's own fields with their class (answer 3061)", render: () => <FieldAccessScreen {...base} fields={[...FA_FIELDS, CUSTOM_FIELD]} /> };
export const Loosen: S = {
  name: 'FLC-02 · Opening a field more: who gains access, a second person approves',
  render: () => <FieldAccessScreen {...base} changeOpen={{ field: 'personalPhone', role: 'manager', to: { level: 'view', reach: 'team' }, reason: 'Plant shift leads call their team when a night shift is short.' }} />,
};
export const Tighten: S = {
  name: 'FLC-03 · Closing a field: applies at once, who loses access',
  render: () => <FieldAccessScreen {...base} changeOpen={{ field: 'address', role: 'payroll', to: { level: 'hidden', reach: 'own' } }} />,
};
export const FloorSpecial: S = {
  name: 'FLC-04 · Floor: Aadhaar (Special) never opens past Masked',
  render: () => <FieldAccessScreen {...base} changeOpen={{ field: 'aadhaar', role: 'hrbp', to: { level: 'view', reach: 'entity' }, reason: 'Verification checks at joining.' }} />,
};
export const FloorStatutory: S = {
  name: 'FLC-05 · Floor: PAN (statutory) for a role without the identity key',
  render: () => <FieldAccessScreen {...base} changeOpen={{ field: 'pan', role: 'recruiter', to: { level: 'view', reach: 'company' }, reason: 'Offer letters need it.' }} />,
};
export const ApproveOther: S = { name: 'FLC-06 · Waiting for approval: another HR admin decides', render: () => <FieldAccessScreen {...base} meId="u-ramesh-2" view="approvals" /> };
export const ApproveOwn: S = { name: 'FLC-07 · Waiting for approval: my own change (I cannot approve it)', render: () => <FieldAccessScreen {...base} pending={[FA_PENDING[0]!]} view="approvals" /> };
export const History: S = { name: 'FLC-08 · History (every change, who approved)', render: () => <FieldAccessScreen {...base} view="history" /> };
