import { BadRequestException } from '@nestjs/common';
import type { Tx } from '../org-structure/org-structure.service';
import type { FormDef } from '../rules-engine/forms';

// Platform tools group 1 part 3: what an approved company request does beyond being kept as a record. Only the kinds
// below, each with fixed settings checked here (never code): a task on a service desk (a published catalogue item), a
// document asked of the person (a document type), or a pay input that Payroll checks and sends (never paid
// automatically). A request type keeps up to three; they are frozen with each published version.

export const EFFECT_KINDS = ['desk_request', 'document_request', 'pay_input'] as const;
export type EffectKind = (typeof EFFECT_KINDS)[number];
export const MAX_EFFECTS = 3;

export type Effect =
  | { kind: 'desk_request'; itemId: string }
  | { kind: 'document_request'; typeKey: string }
  | { kind: 'pay_input'; componentCode: string; amountField: string; monthField: string | null };

/**
 * Safe to run again after a failure: the document request and the pay input write their result in the same transaction
 * as the effect's status and are kept once per reference. A desk task is raised by the desk in its own transaction, so
 * a failure after it was raised could raise it twice: it is never retried (the desk raises it by hand).
 */
export const REPEAT_SAFE: Record<EffectKind, boolean> = { desk_request: false, document_request: true, pay_input: true };
export const EFFECT_LABEL: Record<EffectKind, string> = { desk_request: 'Task on a service desk', document_request: 'Ask for a document', pay_input: 'Pay input for Payroll to check' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEY = /^[a-z0-9_.-]{1,40}$/i;
const fieldsOf = (form: FormDef) => form.sections.flatMap((s) => s.fields);

/** The shape of the admin's list: only the allowed kinds, with only their own settings. */
export function parseEffects(input: unknown): Effect[] {
  if (input === undefined || input === null) return [];
  if (!Array.isArray(input)) throw new BadRequestException('Effects are a list.');
  if (input.length > MAX_EFFECTS) throw new BadRequestException(`A request type has up to ${MAX_EFFECTS} effects.`);
  return input.map((x, i): Effect => {
    const e = (x ?? {}) as Record<string, unknown>;
    const at = `Effect ${i + 1}`;
    if (e.kind === 'desk_request') {
      if (typeof e.itemId !== 'string' || !UUID.test(e.itemId)) throw new BadRequestException(`${at}: choose a catalogue item.`);
      return { kind: 'desk_request', itemId: e.itemId };
    }
    if (e.kind === 'document_request') {
      if (typeof e.typeKey !== 'string' || !KEY.test(e.typeKey)) throw new BadRequestException(`${at}: choose a document type.`);
      return { kind: 'document_request', typeKey: e.typeKey };
    }
    if (e.kind === 'pay_input') {
      if (typeof e.componentCode !== 'string' || !KEY.test(e.componentCode)) throw new BadRequestException(`${at}: choose a pay component.`);
      if (typeof e.amountField !== 'string' || !KEY.test(e.amountField)) throw new BadRequestException(`${at}: choose the field with the amount.`);
      if (e.monthField != null && (typeof e.monthField !== 'string' || !KEY.test(e.monthField))) throw new BadRequestException(`${at}: choose the date field for the pay month, or none.`);
      return { kind: 'pay_input', componentCode: e.componentCode, amountField: e.amountField, monthField: (e.monthField as string | null | undefined) ?? null };
    }
    throw new BadRequestException(`${at}: a request can create a desk task, ask for a document or add a pay input for Payroll. Nothing else.`);
  });
}

/** Checks the list against the form and the company's own items, document types and pay components. */
export async function checkEffects(tx: Tx, org: string, effects: Effect[], form: FormDef): Promise<void> {
  const fields = new Map(fieldsOf(form).map((f) => [f.key, f]));
  for (const [i, e] of effects.entries()) {
    const at = `Effect ${i + 1}`;
    if (e.kind === 'desk_request') {
      if (!(await tx.sdCatalogItem.findFirst({ where: { organizationId: org, id: e.itemId, state: 'published' }, select: { id: true } }))) throw new BadRequestException(`${at}: that catalogue item is not published on a desk.`);
    } else if (e.kind === 'document_request') {
      if (!(await tx.documentType.findFirst({ where: { key: e.typeKey, active: true, OR: [{ organizationId: null }, { organizationId: org }] }, select: { id: true } }))) throw new BadRequestException(`${at}: no such document type.`);
    } else {
      const comp = await tx.payComponent.findFirst({ where: { organizationId: org, code: e.componentCode, status: 'active' }, select: { kind: true, statutory: true } });
      if (!comp || comp.statutory || !['earning', 'deduction', 'reimbursement'].includes(comp.kind)) throw new BadRequestException(`${at}: choose an active earning, deduction or reimbursement (not a statutory one).`);
      const amount = fields.get(e.amountField);
      if (!amount || amount.type !== 'number') throw new BadRequestException(`${at}: the amount must come from a number field on the form.`);
      // P02: a Sensitive answer never flows to Payroll through an effect.
      if (amount.sensitive) throw new BadRequestException(`${at}: the amount field is marked Sensitive, so it cannot be sent to Payroll.`);
      if (e.monthField) {
        const month = fields.get(e.monthField);
        if (!month || month.type !== 'date') throw new BadRequestException(`${at}: the pay month must come from a date field on the form.`);
        if (month.sensitive) throw new BadRequestException(`${at}: the date field is marked Sensitive, so it cannot be sent to Payroll.`);
      }
    }
  }
}
