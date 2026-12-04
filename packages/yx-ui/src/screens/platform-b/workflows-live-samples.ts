// Workflow runner part 1: sample data for the live workflow stories and tests.
import type { WorkflowRecord, WorkflowRecordType, WorkflowRow } from './workflows-live';

export const WF_RECORD_TYPES: WorkflowRecordType[] = [{ key: 'desk.ticket', label: 'Service Desk ticket', scopes: [{ id: 'd1', name: 'IT help' }, { id: 'd2', name: 'HR help' }] }];

export const WF_ROWS: WorkflowRow[] = [
  { id: 'w1', name: 'Urgent tickets: tell the leads, then check again', recordType: 'Service Desk ticket', scope: 'IT help', status: 'draft', publishedVersion: 2, steps: 5, updatedBy: 'Lakshmi Venkatesan', updatedAt: '2026-12-02T05:00:00Z', version: 7 },
  { id: 'w2', name: 'VIP requesters get priority 2', recordType: 'Service Desk ticket', scope: 'HR help', status: 'draft', publishedVersion: null, steps: 2, updatedBy: 'Suresh Pillai', updatedAt: '2026-12-01T05:00:00Z', version: 1 },
];

export const WF_TEMPLATES = [
  { key: 'urgent_follow_up', name: 'Urgent tickets: tell the leads, then check again', description: 'Priority 1: the leads hear at once, and again 4 hours later if it is still open.', recordType: 'desk.ticket', steps: 5 },
  { key: 'vip_priority', name: 'VIP requesters get priority 2', description: 'A VIP ticket with priority 3 or 4 is raised to 2.', recordType: 'desk.ticket', steps: 2 },
];

const group = (items: Record<string, unknown>[]) => ({ id: 'all', join: 'and' as const, items: items as never[] });

export const WF_RECORD: WorkflowRecord = {
  id: 'w1',
  name: 'Urgent tickets: tell the leads, then check again',
  description: null,
  recordType: { key: 'desk.ticket', label: 'Service Desk ticket' },
  scope: { id: 'd1', name: 'IT help' },
  status: 'draft',
  publishedVersion: 2,
  version: 7,
  definition: {
    trigger: { type: 'updated', fields: ['priority'] },
    start: 'urgent',
    steps: [
      { id: 'urgent', kind: 'condition', title: 'Priority 1', when: group([{ id: 'c1', field: 'priority', operator: 'is', value: 1 }]), then: 'tell', else: null },
      { id: 'tell', kind: 'action', title: 'Tell the leads', action: { type: 'notify', to: 'leads', message: 'An urgent ticket needs a look.' }, next: 'wait' },
      { id: 'wait', kind: 'wait', title: 'Wait 4 hours', for: { hours: 4 }, next: null },
    ],
  },
  layout: { nodes: { trigger: { x: 320, y: 24 }, urgent: { x: 320, y: 184 }, tell: { x: 152, y: 344 }, wait: { x: 152, y: 504 } } },
  problems: [],
  changed: true,
  versions: [
    { version: 2, publishedAt: '2026-12-02T05:00:00Z', publishedBy: 'Lakshmi Venkatesan', note: 'Wait 4 hours', steps: 3 },
    { version: 1, publishedAt: '2026-11-28T05:00:00Z', publishedBy: 'Lakshmi Venkatesan', note: null, steps: 2 },
  ],
  schema: {
    triggers: [
      { value: 'created', label: 'A ticket is raised', time: false },
      { value: 'updated', label: 'A ticket is changed', time: false },
      { value: 'idle', label: 'An open ticket has no change for some hours', time: true },
    ],
    fields: [
      { key: 'priority', label: 'Priority (1 highest)', type: 'number' },
      { key: 'state', label: 'Status', type: 'choice', options: [{ value: 'open', label: 'In progress' }, { value: 'solved', label: 'Resolved' }] },
    ],
    recipients: [
      { value: 'assignee', label: 'The ticket owner' },
      { value: 'leads', label: 'The desk leads' },
    ],
    updatable: [{ key: 'priority', label: 'Priority', options: [1, 2, 3, 4].map((n) => ({ value: String(n), label: `Priority ${n}` })), numeric: true }],
  },
  limits: { steps: 25, depth: 25, branches: 5, moves: 50, runDays: 90, waitHoursMin: 1, waitHoursMax: 720, openRuns: 1000, retries: 3, chainDepth: 3, approvalDaysMax: 30, bytes: 64000 },
};
