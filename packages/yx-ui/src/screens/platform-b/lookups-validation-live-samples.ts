// Platform tools group 3 part 2: sample data for the live lookup-table and validation-rule stories and tests.
import type { RuleField } from '../../lib/rules';
import type { LookupTableRecord, LookupTableRow, ValidationRuleRecord, ValidationRuleRow } from './lookups-validation-live';

export const LIVE_KEY_FIELDS = [
  { value: 'location', label: 'Location' },
  { value: 'department', label: 'Department' },
  { value: 'grade', label: 'Grade' },
];

export const LIVE_LOOKUPS: LookupTableRow[] = [
  { id: 't1', name: 'Per diem by location', keyField: 'location', keyLabel: 'Location', valueLabel: 'Per diem (₹)', valueType: 'number', rows: 4, usedBy: ['v1'], updated: '2026-09-20T05:00:00Z', owner: 'Lakshmi Venkatesan', version: 1 },
  { id: 't2', name: 'Notice days by grade', keyField: 'grade', keyLabel: 'Grade', valueLabel: 'Notice (days)', valueType: 'number', rows: 0, usedBy: [], updated: '2026-09-18T05:00:00Z', owner: 'Suresh Pillai', version: 1 },
];

export const LIVE_LOOKUP: LookupTableRecord = {
  id: 't1',
  name: 'Per diem by location',
  keyField: 'location',
  keyLabel: 'Location',
  valueLabel: 'Per diem (₹)',
  valueType: 'number',
  version: 1,
  today: '2026-09-29',
  keys: [
    { value: 'loc-blr', label: 'Bengaluru' },
    { value: 'loc-che', label: 'Chennai' },
  ],
  rows: [
    { id: 'r1', keyId: 'loc-blr', key: 'Bengaluru', value: '2000', validFrom: '2026-04-01', validTo: '2026-09-30' },
    { id: 'r2', keyId: 'loc-blr', key: 'Bengaluru', value: '2400', validFrom: '2026-10-01', validTo: null },
    { id: 'r3', keyId: 'loc-che', key: 'Chennai', value: '1800', validFrom: '2026-04-01', validTo: null },
  ],
  usedBy: [{ id: 'v1', name: 'Per diem set for the location', status: 'active' }],
  history: [{ id: 'h1', action: 'lookup.table.created', by: 'Lakshmi Venkatesan', at: '2026-09-20T05:00:00Z' }],
};

export const LIVE_VALIDATION_FIELDS: RuleField[] = [
  { key: 'joined_on', label: 'Joining date', type: 'date' },
  { key: 'location', label: 'Location', type: 'choice', options: [{ value: 'loc-blr', label: 'Bengaluru' }, { value: 'loc-che', label: 'Chennai' }] },
  { key: 'lk_t1', label: 'Per diem by location', type: 'number' },
];

export const LIVE_VALIDATION_RULES: ValidationRuleRow[] = [
  { id: 'v1', recordType: 'Employee', name: 'Per diem set for the location', message: 'Ask Finance to add a per diem row for this location first.', mode: 'block', status: 'active', version: 2, invalidExisting: 3 },
  { id: 'v2', recordType: 'Employee', name: 'Chennai joiners from October', message: 'Chennai joiners start on or after 1 October.', mode: 'warn', status: 'draft', version: 1, invalidExisting: 0 },
];

export const LIVE_VALIDATION_RULE: ValidationRuleRecord = {
  ...LIVE_VALIDATION_RULES[0],
  condition: { id: 'g0', join: 'and', items: [{ id: 'c1', field: 'lk_t1', operator: 'empty', value: null }] },
  fields: LIVE_VALIDATION_FIELDS,
  invalid: [{ id: 'EMP-0042', name: 'Divya Raman', value: 'Per diem: none' }],
};

// Part 3: an impact preview of a lower per diem (notice needed) and a refused hire's why.
export const LIVE_IMPACT = {
  subject: 'Per diem by location: Bengaluru from 2027-01-01',
  valueLabel: 'Per diem (₹)',
  inScope: 1,
  rows: [{ id: 'e1', name: 'Divya Raman', department: 'Quality', oldValue: '2400', newValue: '1500' }],
  notice: { required: true, workersAffected: 1, periodDays: 21, earliestIfIssuedToday: '2026-10-20' },
};

export const LIVE_WHY = {
  title: 'Why this save is stopped',
  subject: 'Kiran Joshi',
  note: 'Worked out from what you entered and the company tables in force on the joining date.',
  why: {
    result: 'Stopped by "Chennai joiners need a per diem": Add the Chennai per diem first.',
    steps: [
      { kind: 'rule' as const, text: 'Location is Chennai office: yes (here: Chennai office).' },
      { kind: 'lookup' as const, text: 'Per diem by location (by location) is empty: yes (here: none).' },
    ],
    ruleName: 'Chennai joiners need a per diem',
    ruleVersion: 'v1',
    effective: '2026-10-01',
  },
};
