import { MAX_DEPTH, type Action, type RecordTypeHandler, type Trigger } from '../rules-engine/automation.service';
import { parseGroup, RuleError, type FieldDef, type Group } from '../rules-engine/conditions';

// Workflow runner part 1 (3062, workflow-runner-design.md §2 and §4): a workflow definition is data, checked here by
// one function with hard limits. Steps are a DAG run from `start` (a loop is refused), each step names the next by id;
// conditions are P19 groups on the record type's allow-listed fields; actions are the record type's own actions
// (checked by the engine's parser, the same one single-step automations use); waits and approvals are shapes the
// runner (parts 2 and 3) moves through. There is no script step (3036): an unknown kind is refused.

export const WF_LIMITS = {
  /** Steps in one definition. */
  steps: 25,
  /** The longest path from start (moves one run may make along it). */
  depth: 25,
  /** Distinct next steps from one step (a condition has two ways out). */
  branches: 5,
  /** Moves in one run (part 2: then the run is stopped). */
  moves: 50,
  /** Wall-clock time of one run. */
  runDays: 90,
  /** One wait: at least an hour, at most 30 days. */
  waitHoursMin: 1,
  waitHoursMax: 720,
  /** Open runs of one workflow (new ones are refused past this). */
  openRuns: 1000,
  /** Retries per run (part 4). */
  retries: 3,
  /** Chain depth shared with the automations. */
  chainDepth: MAX_DEPTH,
  /** Approval expiry in days. */
  approvalDaysMax: 30,
  /** Size of a stored definition. */
  bytes: 64_000,
} as const;

/**
 * Answer 3332: the trigger every record type has. It never fires from an event or a timer: only a custom button on the
 * record page starts it, for the person who pressed it (custom-buttons.service).
 */
export const MANUAL_TRIGGER = { key: 'manual', label: 'A person presses a custom button on the record' } as const;

export const STEP_KINDS = ['condition', 'action', 'wait', 'wait_for', 'approval', 'end'] as const;
export type StepKind = (typeof STEP_KINDS)[number];

export type Step =
  | { id: string; kind: 'condition'; title?: string; when: Group; then: string | null; else: string | null }
  | { id: string; kind: 'action'; title?: string; action: Action; next: string | null }
  | { id: string; kind: 'wait'; title?: string; for: { hours: number } | { until: string }; next: string | null }
  | { id: string; kind: 'wait_for'; title?: string; event: string; within: number; next: string | null; timeout: string | null }
  | { id: string; kind: 'approval'; title: string; expiresDays: number | null; next: string | null; rejected: string | null }
  | { id: string; kind: 'end'; title?: string; outcome: 'done' | 'stopped' };

export interface Definition {
  trigger: Trigger | null;
  start: string | null;
  steps: Step[];
}

/** A finished definition (what Publish freezes): a trigger, a start and at least one action. */
export type PublishedDefinition = Definition & { trigger: Trigger; start: string };

const STEP_ID = /^[a-z][a-z0-9_-]{0,39}$/i;
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const only = (x: Record<string, unknown>, keys: string[], what: string) => {
  for (const k of Object.keys(x)) if (!keys.includes(k)) throw new RuleError(`${what} has an unknown part "${k.slice(0, 20)}".`);
};
const hours = (x: unknown) => Number.isInteger(x) && (x as number) >= WF_LIMITS.waitHoursMin && (x as number) <= WF_LIMITS.waitHoursMax;
const title = (x: unknown, what: string) => {
  if (x === undefined || x === null) return undefined;
  if (typeof x !== 'string' || x.length > 100) throw new RuleError(`${what}: a step name is up to 100 characters.`);
  return x.trim() || undefined;
};

/** Where each step can go next (null = the run ends there). */
export function exitsOf(s: Step): (string | null)[] {
  switch (s.kind) {
    case 'condition':
      return [s.then, s.else];
    case 'action':
    case 'wait':
      return [s.next];
    case 'wait_for':
      return [s.next, s.timeout];
    case 'approval':
      return [s.next, s.rejected];
    case 'end':
      return [];
  }
}

export interface ParseContext {
  handler: RecordTypeHandler;
  fields: FieldDef[];
  /** The engine's own action check (webhooks and the module's actions), as single-step automations use. */
  parseAction: (action: Record<string, unknown>, trigger: Trigger) => Promise<Action>;
}

/**
 * Checks a definition. `strict` (Publish): everything must be finished: a trigger, a start, every step reachable and
 * filled in, at least one action. Not strict (saving a draft): the shape, the limits, the ids and that it has no loop
 * are still enforced (nothing unbounded is ever stored), and the unfinished parts come back as `problems`.
 */
export async function parseWorkflow(input: unknown, ctx: ParseContext, strict: boolean): Promise<{ definition: Definition; problems: string[] }> {
  const problems: string[] = [];
  const need = (msg: string) => {
    if (strict) throw new RuleError(msg);
    problems.push(msg);
  };
  if (!isObj(input)) throw new RuleError('The workflow is not in the expected shape.');
  only(input, ['trigger', 'start', 'steps'], 'The workflow');
  if (JSON.stringify(input).length > WF_LIMITS.bytes) throw new RuleError('This workflow is too large to save.');
  const rawSteps = input.steps ?? [];
  if (!Array.isArray(rawSteps)) throw new RuleError('The steps are not a list.');
  if (rawSteps.length > WF_LIMITS.steps) throw new RuleError(`A workflow has up to ${WF_LIMITS.steps} steps.`);

  // The trigger: one of the record type's triggers (time triggers take hours, as automations).
  let trigger: Trigger | null = null;
  if (input.trigger === undefined || input.trigger === null) need('Choose what starts the workflow.');
  else {
    if (!isObj(input.trigger)) throw new RuleError('Choose what starts the workflow.');
    const t = input.trigger;
    only(t, ['type', 'hours', 'fields'], 'The trigger');
    const def = t.type === MANUAL_TRIGGER.key ? MANUAL_TRIGGER : ctx.handler.triggers.find((d) => d.key === t.type);
    if (!def) throw new RuleError('Choose what starts the workflow from the list.');
    trigger = { type: def.key };
    if ('time' in def && def.time) {
      if (!Number.isInteger(t.hours) || (t.hours as number) < 1 || (t.hours as number) > 24 * 90) throw new RuleError('Say after how many hours (1 to 2,160).');
      trigger.hours = t.hours as number;
    }
    if (t.fields !== undefined) {
      if (!Array.isArray(t.fields) || t.fields.length > 20 || t.fields.some((f) => typeof f !== 'string' || !ctx.fields.some((x) => x.key === f))) throw new RuleError('Choose the trigger fields from the list.');
      trigger.fields = [...new Set(t.fields as string[])];
    }
  }

  // Ids first, so references can be checked whatever the order.
  const ids = new Set<string>();
  for (const s of rawSteps) {
    if (!isObj(s) || typeof s.id !== 'string' || !STEP_ID.test(s.id)) throw new RuleError('Every step needs an id (letters, digits, _ or -, up to 40).');
    if (ids.has(s.id)) throw new RuleError(`Two steps have the id "${s.id}".`);
    ids.add(s.id);
  }
  const ref = (x: unknown, at: string): string | null => {
    if (x === undefined || x === null) return null;
    if (typeof x !== 'string' || !ids.has(x)) throw new RuleError(`${at}: goes to a step that does not exist.`);
    return x;
  };
  const dateFields = ctx.fields.filter((f) => f.type === 'date').map((f) => f.key);
  const events = ctx.handler.triggers.filter((d) => !d.time).map((d) => d.key);

  const steps: Step[] = [];
  for (const raw of rawSteps as Record<string, unknown>[]) {
    const at = `Step "${raw.id as string}"`;
    const name = title(raw.title, at);
    switch (raw.kind) {
      case 'condition': {
        only(raw, ['id', 'kind', 'title', 'when', 'then', 'else'], at);
        let when: Group = { id: 'all', join: 'and', items: [] };
        try {
          when = parseGroup(raw.when ?? { id: 'all', join: 'and', items: [] }, ctx.fields);
        } catch (e) {
          if (!(e instanceof RuleError)) throw e;
          throw new RuleError(`${at}: ${e.message}`);
        }
        if (!when.items.length) need(`${at}: add at least one condition.`);
        steps.push({ id: raw.id as string, kind: 'condition', ...(name ? { title: name } : {}), when, then: ref(raw.then, at), else: ref(raw.else, at) });
        break;
      }
      case 'action': {
        only(raw, ['id', 'kind', 'title', 'action', 'next'], at);
        if (!isObj(raw.action) || typeof raw.action.type !== 'string') {
          need(`${at}: choose what the step does.`);
          steps.push({ id: raw.id as string, kind: 'action', ...(name ? { title: name } : {}), action: { type: '' }, next: ref(raw.next, at) });
          break;
        }
        let action: Action = { type: raw.action.type };
        if (!trigger) need(`${at}: choose the trigger first, then the step's action is checked.`);
        else
          try {
            action = await ctx.parseAction(raw.action, trigger);
          } catch (e) {
            if (!(e instanceof RuleError)) throw e;
            need(`${at}: ${e.message}`);
            // An unfinished draft keeps what was typed (size-checked above); Publish parses it again, strictly.
            action = raw.action as Action;
          }
        steps.push({ id: raw.id as string, kind: 'action', ...(name ? { title: name } : {}), action, next: ref(raw.next, at) });
        break;
      }
      case 'wait': {
        only(raw, ['id', 'kind', 'title', 'for', 'next'], at);
        const f = raw.for;
        let wait: { hours: number } | { until: string };
        if (isObj(f) && 'hours' in f) {
          only(f, ['hours'], at);
          if (!hours(f.hours)) throw new RuleError(`${at}: a wait is ${WF_LIMITS.waitHoursMin} hour to ${WF_LIMITS.waitHoursMax / 24} days.`);
          wait = { hours: f.hours as number };
        } else if (isObj(f) && 'until' in f) {
          only(f, ['until'], at);
          if (typeof f.until !== 'string' || !dateFields.includes(f.until)) throw new RuleError(`${at}: wait until a date field of the record.`);
          wait = { until: f.until };
        } else throw new RuleError(`${at}: say how long to wait.`);
        steps.push({ id: raw.id as string, kind: 'wait', ...(name ? { title: name } : {}), for: wait, next: ref(raw.next, at) });
        break;
      }
      case 'wait_for': {
        only(raw, ['id', 'kind', 'title', 'event', 'within', 'next', 'timeout'], at);
        if (typeof raw.event !== 'string' || !events.includes(raw.event)) throw new RuleError(`${at}: choose the event to wait for.`);
        if (!hours(raw.within)) throw new RuleError(`${at}: every wait has a time-out of ${WF_LIMITS.waitHoursMin} hour to ${WF_LIMITS.waitHoursMax / 24} days.`);
        steps.push({ id: raw.id as string, kind: 'wait_for', ...(name ? { title: name } : {}), event: raw.event, within: raw.within as number, next: ref(raw.next, at), timeout: ref(raw.timeout, at) });
        break;
      }
      case 'approval': {
        only(raw, ['id', 'kind', 'title', 'expiresDays', 'next', 'rejected'], at);
        const t = title(raw.title, at);
        if (!t) need(`${at}: name the approval (the approver sees it).`);
        const exp = raw.expiresDays ?? null;
        if (exp !== null && (!Number.isInteger(exp) || (exp as number) < 1 || (exp as number) > WF_LIMITS.approvalDaysMax)) throw new RuleError(`${at}: an approval expires after 1 to ${WF_LIMITS.approvalDaysMax} days.`);
        steps.push({ id: raw.id as string, kind: 'approval', title: t ?? '', expiresDays: exp as number | null, next: ref(raw.next, at), rejected: ref(raw.rejected, at) });
        break;
      }
      case 'end': {
        only(raw, ['id', 'kind', 'title', 'outcome'], at);
        if (raw.outcome !== 'done' && raw.outcome !== 'stopped') throw new RuleError(`${at}: an end is "done" or "stopped".`);
        steps.push({ id: raw.id as string, kind: 'end', ...(name ? { title: name } : {}), outcome: raw.outcome });
        break;
      }
      default:
        // 3036: no script step, and nothing outside the allow-list.
        throw new RuleError(`${at}: a workflow step is a condition, an action, a wait, an approval or an end. Nothing else (there is no script step).`);
    }
  }

  const start = ref(input.start, 'The start');
  if (!start && steps.length) need('Choose the first step.');
  const byId = new Map(steps.map((s) => [s.id, s]));
  for (const s of steps) {
    if (new Set(exitsOf(s).filter(Boolean)).size > WF_LIMITS.branches) throw new RuleError(`Step "${s.id}": at most ${WF_LIMITS.branches} ways out of one step.`);
    if (exitsOf(s).includes(s.id)) throw new RuleError(`Step "${s.id}" goes to itself: a workflow cannot loop.`);
  }

  // No loop anywhere (a workflow is a DAG), and the longest path within the limit.
  const longest = new Map<string, number>();
  const visiting = new Set<string>();
  const depthOf = (id: string): number => {
    const known = longest.get(id);
    if (known !== undefined) return known;
    if (visiting.has(id)) throw new RuleError(`Step "${id}" is reached again from a later step: a workflow cannot loop (start a new run instead).`);
    visiting.add(id);
    const outs = exitsOf(byId.get(id)!).filter((x): x is string => Boolean(x));
    const d = 1 + Math.max(0, ...outs.map(depthOf));
    visiting.delete(id);
    longest.set(id, d);
    return d;
  };
  for (const s of steps) depthOf(s.id);
  if (start && depthOf(start) > WF_LIMITS.depth) throw new RuleError(`The longest path is ${depthOf(start)} steps; the limit is ${WF_LIMITS.depth}.`);

  // Reachable from the start; at least one action (a workflow that does nothing is not published).
  const reached = new Set<string>();
  const walk = (id: string | null) => {
    if (!id || reached.has(id)) return;
    reached.add(id);
    exitsOf(byId.get(id)!).forEach(walk);
  };
  walk(start);
  for (const s of steps) if (!reached.has(s.id)) need(`Step "${s.id}" is not connected to the first step.`);
  if (!steps.some((s) => s.kind === 'action')) need('Add at least one action step.');

  return { definition: { trigger, start, steps }, problems };
}

/** How many steps a definition has, for lists. */
export const stepCount = (d: unknown) => (isObj(d) && Array.isArray(d.steps) ? d.steps.length : 0);
