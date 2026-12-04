// Workflow runner part 1 (PLT-56): ready workflows shipped in code, installed as an editable draft for one scope (a
// desk). Built from the engine's desk recipes, made multi-step where a wait helps. They use only actions that need no
// desk-specific ids, so they install on any desk; everything is checked by parseWorkflow like a person's draft.
import { DESK_TICKET } from '../service-desk/desk-automation';

export interface WorkflowTemplate {
  key: string;
  name: string;
  description: string;
  recordType: string;
  definition: { trigger: Record<string, unknown>; start: string; steps: Record<string, unknown>[] };
}

const group = (items: Record<string, unknown>[]) => ({ id: 'all', join: 'and', items });

export const WORKFLOW_TEMPLATES: readonly WorkflowTemplate[] = [
  {
    key: 'urgent_follow_up',
    name: 'Urgent tickets: tell the leads, then check again',
    description: 'When a ticket becomes priority 1, the desk leads hear at once; if it is still open 4 hours later, they hear again.',
    recordType: DESK_TICKET,
    definition: {
      trigger: { type: 'updated', fields: ['priority'] },
      start: 'is_urgent',
      steps: [
        { id: 'is_urgent', kind: 'condition', title: 'Priority is 1', when: group([{ id: 'c1', field: 'priority', operator: 'is', value: 1 }]), then: 'tell_leads', else: null },
        { id: 'tell_leads', kind: 'action', title: 'Tell the leads', action: { type: 'notify', to: 'leads', message: 'An urgent ticket needs a look.' }, next: 'wait_4h' },
        { id: 'wait_4h', kind: 'wait', title: 'Wait 4 hours', for: { hours: 4 }, next: 'still_open' },
        { id: 'still_open', kind: 'condition', title: 'Still open', when: group([{ id: 'c2', field: 'state', operator: 'one_of', value: ['new', 'open'] }]), then: 'tell_again', else: null },
        { id: 'tell_again', kind: 'action', title: 'Tell the leads again', action: { type: 'notify', to: 'leads', message: 'An urgent ticket is still open after 4 hours.' }, next: null },
      ],
    },
  },
  {
    key: 'vip_priority',
    name: 'VIP requesters get priority 2',
    description: 'When a VIP raises a ticket with priority 3 or 4, raise it to 2.',
    recordType: DESK_TICKET,
    definition: {
      trigger: { type: 'created' },
      start: 'is_vip',
      steps: [
        { id: 'is_vip', kind: 'condition', title: 'VIP with low priority', when: group([{ id: 'c1', field: 'vip', operator: 'is', value: 'yes' }, { id: 'c2', field: 'priority', operator: 'gt', value: 2 }]), then: 'raise', else: null },
        { id: 'raise', kind: 'action', title: 'Set priority 2', action: { type: 'set_field', field: 'priority', value: 2 }, next: null },
      ],
    },
  },
  {
    key: 'idle_nudge',
    name: 'Idle tickets: nudge the owner, then the leads',
    description: 'An L1 ticket with no change for a day: its owner is reminded; a day later, still idle, the leads hear.',
    recordType: DESK_TICKET,
    definition: {
      trigger: { type: 'idle', hours: 24 },
      start: 'is_l1',
      steps: [
        { id: 'is_l1', kind: 'condition', title: 'Tier is L1', when: group([{ id: 'c1', field: 'tier', operator: 'is', value: 'L1' }]), then: 'nudge_owner', else: null },
        { id: 'nudge_owner', kind: 'action', title: 'Remind the owner', action: { type: 'notify', to: 'assignee', message: 'This ticket has had no change for a day.' }, next: 'wait_day' },
        { id: 'wait_day', kind: 'wait', title: 'Wait a day', for: { hours: 24 }, next: 'still_idle' },
        { id: 'still_idle', kind: 'condition', title: 'Still idle', when: group([{ id: 'c2', field: 'hours_since_update', operator: 'gt', value: 47 }]), then: 'tell_leads', else: null },
        { id: 'tell_leads', kind: 'action', title: 'Tell the leads', action: { type: 'notify', to: 'leads', message: 'A ticket has had no change for two days.' }, next: null },
      ],
    },
  },
];
