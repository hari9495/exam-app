// Workflow runner part 1: the studio canvas (Flow: nodes and edges) and the server's workflow definition (steps that
// name the next step; workflow-runner-design.md §2), both ways. Pure. The canvas edits conditions, "send a message"
// (notify), "update record" (set_field, and "Add a tag": add_tag), approvals (Yes / No, part 3) and waits in hours; a definition with any other step (an approval, a wait for
// an event, an end, another action) is shown read-only (`editable: false`) so the canvas never drops what it cannot show.
import type { Flow, FlowEdge, FlowNode, OutputPort } from '../components/builder';
import { fromServerGroup, toServerGroup, type ServerGroup } from './forms';
import type { RuleField, RuleSchema } from './rules';

export interface ServerTrigger {
  type: string;
  hours?: number;
  fields?: string[];
}
export type ServerStep =
  | { id: string; kind: 'condition'; title?: string; when: ServerGroup; then: string | null; else: string | null }
  | { id: string; kind: 'action'; title?: string; action: { type: string; [k: string]: unknown }; next: string | null }
  | { id: string; kind: 'wait'; title?: string; for: { hours: number } | { until: string }; next: string | null }
  | { id: string; kind: 'wait_for' | 'approval' | 'end'; title?: string; [k: string]: unknown };
export interface ServerDefinition {
  trigger: ServerTrigger | null;
  start: string | null;
  steps: ServerStep[];
}
/** Canvas positions kept beside the definition. */
export interface FlowLayout {
  nodes?: Record<string, { x: number; y: number }>;
}

export const TRIGGER_NODE = 'trigger';
/** "Add a tag" is an update step on this pseudo-field (the desk's add_tag action). */
export const TAG_FIELD = 'tag';
const GAP = 160;

/** Whether the canvas can edit every step of this definition. */
export function canvasEditable(d: ServerDefinition): boolean {
  return d.steps.every((s) => s.kind === 'condition' || s.kind === 'approval' || (s.kind === 'wait' && 'hours' in s.for) || (s.kind === 'action' && ['notify', 'set_field', 'add_tag'].includes(s.action.type)));
}

/** The server definition as a canvas flow. */
export function definitionToFlow(d: ServerDefinition, layout: FlowLayout, fields: RuleField[]): Flow {
  const at = (id: string, i: number) => layout.nodes?.[id] ?? { x: 320, y: 40 + i * GAP };
  const nodes: FlowNode[] = [{ id: TRIGGER_NODE, kind: 'trigger', title: 'Trigger', ...at(TRIGGER_NODE, 0), config: { trigger: d.trigger?.type ?? null } }];
  const edges: FlowEdge[] = [];
  const edge = (from: string, to: string | null | undefined, port: OutputPort) => {
    if (to && typeof to === 'string') edges.push({ id: `e-${from}-${port}`, from, to, port });
  };
  edge(TRIGGER_NODE, d.start, 'next');
  d.steps.forEach((s, i) => {
    const pos = at(s.id, i + 1);
    const title = s.title ?? '';
    if (s.kind === 'condition') {
      nodes.push({ id: s.id, kind: 'condition', title: title || 'Condition', ...pos, config: { rule: { trigger: null, conditions: fromServerGroup(s.when, fields), actions: [] } } });
      edge(s.id, s.then, 'yes');
      edge(s.id, s.else, 'no');
    } else if (s.kind === 'action') {
      const a = s.action;
      if (a.type === 'add_tag') nodes.push({ id: s.id, kind: 'update', title: title || 'Add a tag', ...pos, config: { field: TAG_FIELD, value: typeof a.tag === 'string' ? a.tag : '' } });
      else if (a.type === 'set_field') nodes.push({ id: s.id, kind: 'update', title: title || 'Update record', ...pos, config: { field: String(a.field ?? '') || null, value: a.value === undefined || a.value === null ? '' : String(a.value) } });
      else nodes.push({ id: s.id, kind: 'notify', title: title || 'Send notification', ...pos, config: { recipient: typeof a.to === 'string' ? a.to : null, message: typeof a.message === 'string' ? a.message : '' } });
      edge(s.id, s.next, 'next');
    } else if (s.kind === 'wait') {
      nodes.push({ id: s.id, kind: 'wait', title: title || 'Wait', ...pos, config: { waitHours: 'hours' in s.for ? s.for.hours : null } });
      edge(s.id, s.next, 'next');
    } else if (s.kind === 'approval') {
      // Part 3: Yes is approved, No is not approved (or expired).
      nodes.push({ id: s.id, kind: 'approval', title: title || 'Approval', ...pos, config: { expiresDays: typeof s.expiresDays === 'number' ? s.expiresDays : null } });
      edge(s.id, s.next as string | null, 'yes');
      edge(s.id, s.rejected as string | null, 'no');
    } else {
      // Read-only display of a step the canvas does not edit (the page shows the canvas read-only then).
      nodes.push({ id: s.id, kind: 'wait', title: title || s.kind, ...pos, config: {} });
      for (const [k, port] of [['next', 'next'], ['rejected', 'no'], ['timeout', 'no']] as const) edge(s.id, s[k] as string | null, port);
    }
  });
  return { nodes, edges };
}

/** The canvas flow as the server definition (the server checks it again in full). */
export function flowToDefinition(flow: Flow, schema: RuleSchema, trigger: ServerTrigger | null): { definition: ServerDefinition; layout: FlowLayout } {
  const out = (from: string, port: OutputPort) => flow.edges.find((e) => e.from === from && e.port === port)?.to ?? null;
  const numeric = (field: string) => (schema.updatable ?? []).find((f) => f.key === field)?.type === 'number';
  const steps: ServerStep[] = [];
  const layout: FlowLayout = { nodes: {} };
  for (const n of flow.nodes) {
    layout.nodes![n.id] = { x: n.x, y: n.y };
    if (n.kind === 'trigger' || n.disabled) continue;
    const c = n.config ?? {};
    const title = n.title.trim() ? { title: n.title.trim().slice(0, 100) } : {};
    if (n.kind === 'condition') steps.push({ id: n.id, kind: 'condition', ...title, when: toServerGroup(c.rule?.conditions ?? { id: 'all', join: 'and', items: [] }), then: out(n.id, 'yes'), else: out(n.id, 'no') });
    else if (n.kind === 'notify') steps.push({ id: n.id, kind: 'action', ...title, action: { type: 'notify', to: c.recipient ?? '', message: c.message ?? '' }, next: out(n.id, 'next') });
    else if (n.kind === 'update') {
      const field = c.field ?? '';
      if (field === TAG_FIELD) {
        steps.push({ id: n.id, kind: 'action', ...title, action: { type: 'add_tag', tag: (c.value ?? '').trim() }, next: out(n.id, 'next') });
        continue;
      }
      const value = numeric(field) && c.value !== undefined && c.value !== '' && !Number.isNaN(Number(c.value)) ? Number(c.value) : (c.value ?? '');
      steps.push({ id: n.id, kind: 'action', ...title, action: { type: 'set_field', field, value }, next: out(n.id, 'next') });
    } else if (n.kind === 'approval') steps.push({ id: n.id, kind: 'approval', title: n.title.trim().slice(0, 100) || 'Approval', expiresDays: c.expiresDays ?? null, next: out(n.id, 'yes'), rejected: out(n.id, 'no') });
    else if (n.kind === 'wait') steps.push({ id: n.id, kind: 'wait', ...title, for: { hours: c.waitHours ?? 0 }, next: out(n.id, 'next') });
  }
  const start = out(TRIGGER_NODE, 'next');
  const kept = new Set(steps.map((s) => s.id));
  // A connection to a disabled step ends the run there.
  const link = (x: string | null) => (x && kept.has(x) ? x : null);
  for (const s of steps) {
    if (s.kind === 'condition') Object.assign(s, { then: link(s.then), else: link(s.else) });
    else if (s.kind === 'approval') Object.assign(s, { next: link(s.next as string | null), rejected: link(s.rejected as string | null) });
    else if ('next' in s) Object.assign(s, { next: link(s.next as string | null) });
  }
  const triggerType = flow.nodes.find((n) => n.kind === 'trigger')?.config?.trigger ?? trigger?.type ?? null;
  return { definition: { trigger: triggerType ? { ...(trigger?.type === triggerType ? trigger : {}), type: triggerType } : null, start: link(start), steps }, layout };
}
