import { describe, expect, it } from 'vitest';
import { canvasEditable, definitionToFlow, flowToDefinition, type ServerDefinition } from './workflow-flow';
import type { RuleSchema } from './rules';

// Workflow runner part 1: the canvas and the server definition, both ways.
const schema: RuleSchema = {
  triggers: [{ value: 'updated', label: 'A ticket is changed' }],
  fields: [{ key: 'priority', label: 'Priority', type: 'number' }],
  recipients: [{ value: 'leads', label: 'The desk leads' }],
  updatable: [{ key: 'priority', label: 'Priority', type: 'number', options: [{ value: '2', label: 'Priority 2' }] }],
  waitHours: true,
};
const DEF: ServerDefinition = {
  trigger: { type: 'updated', fields: ['priority'] },
  start: 'urgent',
  steps: [
    { id: 'urgent', kind: 'condition', title: 'Priority 1', when: { id: 'all', join: 'and', items: [{ id: 'c1', field: 'priority', operator: 'is', value: 1 }] }, then: 'tell', else: 'lower' },
    { id: 'tell', kind: 'action', title: 'Tell the leads', action: { type: 'notify', to: 'leads', message: 'Urgent.' }, next: 'wait' },
    { id: 'wait', kind: 'wait', title: 'Wait 4 hours', for: { hours: 4 }, next: null },
    { id: 'lower', kind: 'action', title: 'Set priority 2', action: { type: 'set_field', field: 'priority', value: 2 }, next: null },
  ],
};

describe('workflow definition <-> canvas', () => {
  it('round trip: steps, branches, actions, hours and the trigger survive', () => {
    const flow = definitionToFlow(DEF, { nodes: { tell: { x: 8, y: 16 } } }, schema.fields);
    expect(flow.nodes.map((n) => n.kind)).toEqual(['trigger', 'condition', 'notify', 'wait', 'update']);
    expect(flow.nodes.find((n) => n.id === 'tell')).toMatchObject({ x: 8, y: 16 });
    expect(flow.edges.find((e) => e.from === 'urgent' && e.port === 'no')?.to).toBe('lower');
    const back = flowToDefinition(flow, schema, DEF.trigger);
    expect(back.definition).toEqual(DEF);
    expect(back.layout.nodes?.tell).toEqual({ x: 8, y: 16 });
  });

  it('negative: a disabled step is left out and nothing points at it; a step the canvas cannot edit makes it read-only', () => {
    const flow = definitionToFlow(DEF, {}, schema.fields);
    const off = { ...flow, nodes: flow.nodes.map((n) => (n.id === 'wait' ? { ...n, disabled: true } : n)) };
    const d = flowToDefinition(off, schema, DEF.trigger).definition;
    expect(d.steps.map((s) => s.id)).toEqual(['urgent', 'tell', 'lower']);
    expect(d.steps.find((s) => s.id === 'tell')).toMatchObject({ next: null });
    expect(canvasEditable(DEF)).toBe(true);
    expect(canvasEditable({ ...DEF, steps: [...DEF.steps, { id: 'ev', kind: 'wait_for', event: 'assigned', within: 4, next: null, timeout: null }] })).toBe(false);
    // Part 3: approvals are on the canvas: Yes is approved, No is not approved.
    const appr: ServerDefinition = { ...DEF, start: 'ok', steps: [{ id: 'ok', kind: 'approval', title: 'Lead approves', expiresDays: 3, next: 'tell', rejected: null }, DEF.steps[1], { ...DEF.steps[2], next: null } as ServerDefinition['steps'][number]] };
    expect(canvasEditable(appr)).toBe(true);
    const f = definitionToFlow(appr, {}, schema.fields);
    expect(f.edges.find((e) => e.from === 'ok')).toMatchObject({ port: 'yes', to: 'tell' });
    expect(flowToDefinition(f, schema, DEF.trigger).definition.steps).toEqual(appr.steps);
    expect(canvasEditable({ ...DEF, steps: [{ id: 'esc', kind: 'action', action: { type: 'escalate', tier: 'L2' }, next: null }] })).toBe(false);
    // "Add a tag" round-trips as an update step on the tag pseudo-field.
    const tagged: ServerDefinition = { ...DEF, start: 'tag', steps: [{ id: 'tag', kind: 'action', title: 'Tag it', action: { type: 'add_tag', tag: 'printer' }, next: null }] };
    expect(canvasEditable(tagged)).toBe(true);
    expect(flowToDefinition(definitionToFlow(tagged, {}, schema.fields), schema, DEF.trigger).definition.steps).toEqual(tagged.steps);
    // A changed trigger drops the old trigger's settings.
    const t = { ...flow, nodes: flow.nodes.map((n) => (n.kind === 'trigger' ? { ...n, config: { trigger: 'created' } } : n)) };
    expect(flowToDefinition(t, schema, DEF.trigger).definition.trigger).toEqual({ type: 'created' });
  });
});
