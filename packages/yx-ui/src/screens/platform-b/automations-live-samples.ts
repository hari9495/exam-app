// Platform tools group 3 part 1: sample data for the live automations stories and tests.
import type { AutomationRecord, AutomationRow } from './automations-live';

export const LIVE_AUTOMATIONS: AutomationRow[] = [
  { id: 'a1', name: 'Assign laptop tickets to IT hardware', module: 'Service Desk', trigger: 'A ticket is raised', status: 'Active', runs30: 214, failures: 0, owner: 'Lakshmi Venkatesan', lastRun: '2026-09-29T05:10:00Z', version: 3 },
  { id: 'a2', name: 'Escalate idle payroll queries', module: 'Service Desk', trigger: 'An open ticket has no change for some hours (24 h)', status: 'Failing', runs30: 41, failures: 3, owner: 'Suresh Pillai', lastRun: '2026-09-29T03:00:00Z', version: 7 },
  { id: 'a3', name: 'Tag VIP requests', module: 'Service Desk', trigger: 'A ticket is raised', status: 'Paused', runs30: 0, failures: 0, owner: 'Arjun Kulkarni', lastRun: null, version: 2 },
];

export const LIVE_AUTOMATION: AutomationRecord = {
  id: 'a2',
  name: 'Escalate idle payroll queries',
  description: null,
  module: 'Service Desk',
  status: 'active',
  version: 7,
  owner: 'Suresh Pillai',
  pausedReason: null,
  trigger: 'An open ticket has no change for some hours (24 h)',
  condition: { id: 'g0', join: 'and', items: [{ id: 'c1', field: 'priority', operator: 'is', value: 'high' }] },
  actions: ['escalate', 'notify'],
  fields: [{ key: 'priority', label: 'Priority', type: 'choice', options: [{ value: 'high', label: 'High' }, { value: 'low', label: 'Low' }] }],
  runs: [
    { id: 'r1', at: '2026-09-29T03:00:00Z', record: 'HR-1042', outcome: 'matched', error: null },
    { id: 'r2', at: '2026-09-28T09:00:00Z', record: null, outcome: 'failed', error: 'The team no longer exists.' },
    { id: 'r3', at: '2026-09-28T06:00:00Z', record: 'HR-1031', outcome: 'not_matched', error: null },
  ],
};
