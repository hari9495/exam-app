import type { Cell, FieldChange, FieldDef, FieldHistoryRow, RoleDef } from './field-access';

// Sample data for the Field access design (Kaveri Foods; item 106, answer 3038).
export const FA_FIELDS: FieldDef[] = [
  { key: 'workEmail', label: 'Work email', group: 'Contact', cls: 'public' },
  { key: 'personalPhone', label: 'Personal phone', group: 'Contact', cls: 'personal' },
  { key: 'address', label: 'Home address', group: 'Contact', cls: 'personal' },
  { key: 'dateOfBirth', label: 'Date of birth', group: 'Identity', cls: 'personal' },
  { key: 'compensation', label: 'Salary', group: 'Pay', cls: 'confidential', floorKey: 'employee.salary.view' },
  { key: 'pan', label: 'PAN', group: 'Statutory', cls: 'confidential', statutory: true, floorKey: 'employee.identity.view' },
  { key: 'uan', label: 'UAN', group: 'Statutory', cls: 'confidential', statutory: true, floorKey: 'employee.identity.view' },
  { key: 'bankAccount', label: 'Bank account', group: 'Statutory', cls: 'confidential', statutory: true, floorKey: 'employee.identity.view' },
  { key: 'aadhaar', label: 'Aadhaar', group: 'Special', cls: 'special', floorKey: 'employee.aadhaar.view' },
  { key: 'disability', label: 'Disability', group: 'Special', cls: 'special', floorKey: 'employee.disability.view' },
];

export const FA_ROLES: RoleDef[] = [
  { id: 'self', name: 'Employee (own)', keys: [], people: 412 },
  { id: 'manager', name: 'Manager', keys: [], people: 58 },
  { id: 'hrbp', name: 'HR Business Partner', keys: ['employee.identity.view'], people: 6 },
  { id: 'payroll', name: 'Payroll Admin', keys: ['employee.identity.view', 'employee.salary.view'], people: 3 },
  { id: 'recruiter', name: 'Recruiter', keys: [], people: 4 },
];

const c = (level: Cell['level'], reach: Cell['reach'] = 'own'): Cell => ({ level, reach });
export const FA_CELLS: Record<string, Record<string, Cell>> = {
  workEmail: { self: c('view'), manager: c('view', 'company'), hrbp: c('view', 'company'), payroll: c('view', 'company'), recruiter: c('view', 'company') },
  personalPhone: { self: c('edit'), manager: c('hidden'), hrbp: c('view', 'entity'), payroll: c('hidden'), recruiter: c('hidden') },
  address: { self: c('edit'), manager: c('hidden'), hrbp: c('view', 'entity'), payroll: c('view', 'company'), recruiter: c('hidden') },
  dateOfBirth: { self: c('view'), manager: c('hidden'), hrbp: c('view', 'entity'), payroll: c('view', 'company'), recruiter: c('hidden') },
  compensation: { self: c('view'), manager: c('hidden'), hrbp: c('hidden'), payroll: c('edit', 'company'), recruiter: c('hidden') },
  pan: { self: c('view'), manager: c('hidden'), hrbp: c('masked', 'entity'), payroll: c('view', 'company'), recruiter: c('hidden') },
  uan: { self: c('view'), manager: c('hidden'), hrbp: c('masked', 'entity'), payroll: c('view', 'company'), recruiter: c('hidden') },
  bankAccount: { self: c('edit'), manager: c('hidden'), hrbp: c('masked', 'entity'), payroll: c('view', 'company'), recruiter: c('hidden') },
  aadhaar: { self: c('masked'), manager: c('hidden'), hrbp: c('masked', 'entity'), payroll: c('masked', 'company'), recruiter: c('hidden') },
  disability: { self: c('view'), manager: c('hidden'), hrbp: c('hidden'), payroll: c('hidden'), recruiter: c('hidden') },
};

export const FA_PENDING: FieldChange[] = [
  { id: 'ch1', field: 'personalPhone', role: 'manager', from: c('hidden'), to: c('view', 'team'), reason: 'Plant shift leads call their team when a night shift is short.', raisedBy: 'Lakshmi Venkatesan', raisedById: 'u-lakshmi', raisedAt: '2 Dec 2026', gains: 58, loses: 0 },
  { id: 'ch2', field: 'dateOfBirth', role: 'recruiter', from: c('hidden'), to: c('view', 'company'), reason: 'Age checks for the apprentice scheme.', raisedBy: 'Ramesh Iyer', raisedById: 'u-ramesh', raisedAt: '1 Dec 2026', gains: 4, loses: 0 },
];

export const FA_HISTORY: FieldHistoryRow[] = [
  { id: 'h1', at: '28 Nov 2026, 4:10 pm', field: 'address', role: 'payroll', from: c('masked', 'company'), to: c('view', 'company'), by: 'Lakshmi Venkatesan', approvedBy: 'Ramesh Iyer' },
  { id: 'h2', at: '20 Nov 2026, 11:02 am', field: 'personalPhone', role: 'recruiter', from: c('view', 'company'), to: c('hidden'), by: 'Ramesh Iyer', approvedBy: null },
];

export const faPreview = (_field: string, role: string, to: Cell) =>
  to.level === 'hidden' ? { gains: 0, loses: role === 'manager' ? 58 : 4, names: [] } : { gains: role === 'manager' ? 58 : role === 'recruiter' ? 4 : 6, loses: 0, names: ['Suresh Pillai (Hosur plant)', 'Meena Iyer (Mysuru plant)', 'Arjun Nair'] };
