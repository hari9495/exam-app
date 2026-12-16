// Answer 3313 (2): split one bill (a hotel bill with room, meals and laundry) into parts across categories. Each part
// becomes a line with its own GST and policy check; the parts must add up to the bill. Kit parts only (Drawer, Select,
// TextField, FieldRow, InlineAlert); the claim composer opens it from a line.
import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button, IconButton } from '../../components/button';
import { InlineAlert } from '../../components/feedback';
import { Drawer } from '../../components/drawer';
import { FieldRow, FormField, useTooEarly } from '../../components/field';
import { TextField } from '../../components/inputs';
import { Select } from '../../components/select';
import { money, moneyInput, paise } from './expenses-live-data';
import { useDrawerSave } from './expenses-petty-cash';
import type { BillItemInput, ClaimLine, ExpenseCategory } from '../expenses/live/types';

type Row = { categoryCode: string | null; amount: string; description: string; taxableValue: string; cgst: string; sgst: string; igst: string };
const blank = (categoryCode: string | null = null, amount = ''): Row => ({ categoryCode, amount, description: '', taxableValue: '', cgst: '', sgst: '', igst: '' });
const opt = (x: string) => (x.trim() ? x.trim() : undefined);

/** The parts against the bill, in words. */
export function partsText(currency: string, bill: string, parts: string[]) {
  const sum = parts.reduce((t, x) => t + (moneyInput(x) ? paise(x) : 0), 0);
  const diff = sum - paise(bill);
  const total = money(currency, (sum / 100).toFixed(2));
  if (diff === 0) return { ok: true, text: `The parts add up to the bill (${total}).` };
  return { ok: false, text: `The parts add up to ${total}; ${money(currency, (Math.abs(diff) / 100).toFixed(2))} ${diff < 0 ? 'still to split' : 'more than the bill'}.` };
}

export function ItemizeDrawer({ line, currency, categories, onSave, onClose }: { line: ClaimLine; currency: string; categories: ExpenseCategory[]; onSave: (billTotal: string, items: BillItemInput[]) => Promise<unknown>; onClose: () => void }) {
  const [bill, setBill] = useState(line.claimed);
  const [rows, setRows] = useState<Row[]>([blank(line.categoryCode, line.claimed), blank()]);
  const s = useDrawerSave(onClose);
  const spendCats = categories.filter((c) => c.kind === 'spend' && c.active);
  const sum = partsText(currency, bill, rows.map((r) => r.amount));
  const early = useTooEarly([
    ...(moneyInput(bill) && paise(bill) > 0 ? [] : [{ fieldId: 'it-bill', message: 'Enter the bill total.' }]),
    ...rows.flatMap((r, i) => [
      ...(r.categoryCode ? [] : [{ fieldId: `it-cat-${i}`, message: 'Choose a category.' }]),
      ...(moneyInput(r.amount) && paise(r.amount) > 0 ? [] : [{ fieldId: `it-amt-${i}`, message: 'Enter an amount above zero.' }]),
    ]),
    ...(sum.ok ? [] : [{ fieldId: 'it-sum', message: sum.text }]),
  ]);
  const set = (i: number, patch: Partial<Row>) => setRows((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const save = () =>
    !early.stop() &&
    void s.run(
      () =>
        onSave(
          moneyInput(bill)!,
          rows.map((r) => {
            const gst = { taxableValue: opt(r.taxableValue), cgst: opt(r.cgst), sgst: opt(r.sgst), igst: opt(r.igst) };
            return { categoryCode: r.categoryCode!, amount: moneyInput(r.amount)!, ...(opt(r.description) ? { description: r.description.trim() } : {}), ...(Object.values(gst).some(Boolean) ? { gst } : {}) };
          }),
        ),
      `Bill split into ${rows.length} lines`,
    );
  return (
    <Drawer open size="lg" onOpenChange={(o) => !o && onClose()} title={`Split line ${line.lineNo} into parts`} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={s.saving} onClick={save}>Split the bill</Button></>}>
      <div className="yx-ops-stack">
        {s.failed && <InlineAlert tone="danger" title="Not split">{s.failed}</InlineAlert>}
        <p className="yx-ops-muted">Each part becomes its own line with its own category, GST and policy check. The receipt, date and supplier stay the same.</p>
        <FormField id="it-bill" label="Bill total" required error={early.errorOf('it-bill')}>
          <TextField id="it-bill" value={bill} onChange={setBill} inputMode="decimal" />
        </FormField>
        {rows.map((r, i) => {
          const gstOn = Boolean(spendCats.find((c) => c.code === r.categoryCode)?.gstEligible);
          return (
            <fieldset key={i} className="yx-ops-card" aria-label={`Part ${i + 1}`}>
              <div className="yx-ops-card__head">
                <h3 className="yx-ops-card__title">Part {i + 1}</h3>
                {rows.length > 2 && <IconButton icon={Trash2} label={`Remove part ${i + 1}`} onClick={() => setRows((xs) => xs.filter((_, j) => j !== i))} />}
              </div>
              <div className="yx-ops-stack" data-gap="sm">
                <FieldRow>
                  <FormField id={`it-cat-${i}`} label="Category" required error={early.errorOf(`it-cat-${i}`)}>
                    <Select id={`it-cat-${i}`} value={r.categoryCode} onChange={(v) => set(i, { categoryCode: v })} options={spendCats.map((c) => ({ value: c.code, label: c.shownName ?? c.name }))} />
                  </FormField>
                  <FormField id={`it-amt-${i}`} label="Amount" required error={early.errorOf(`it-amt-${i}`)}>
                    <TextField id={`it-amt-${i}`} value={r.amount} onChange={(v) => set(i, { amount: v })} inputMode="decimal" />
                  </FormField>
                </FieldRow>
                <FormField id={`it-desc-${i}`} label="Description">
                  <TextField id={`it-desc-${i}`} value={r.description} onChange={(v) => set(i, { description: v })} maxLength={500} />
                </FormField>
                {gstOn && (
                  <FieldRow>
                    <FormField id={`it-tax-${i}`} label="Taxable value">
                      <TextField id={`it-tax-${i}`} value={r.taxableValue} onChange={(v) => set(i, { taxableValue: v })} inputMode="decimal" />
                    </FormField>
                    <FormField id={`it-cgst-${i}`} label="CGST">
                      <TextField id={`it-cgst-${i}`} value={r.cgst} onChange={(v) => set(i, { cgst: v })} inputMode="decimal" />
                    </FormField>
                    <FormField id={`it-sgst-${i}`} label="SGST">
                      <TextField id={`it-sgst-${i}`} value={r.sgst} onChange={(v) => set(i, { sgst: v })} inputMode="decimal" />
                    </FormField>
                    <FormField id={`it-igst-${i}`} label="IGST">
                      <TextField id={`it-igst-${i}`} value={r.igst} onChange={(v) => set(i, { igst: v })} inputMode="decimal" />
                    </FormField>
                  </FieldRow>
                )}
              </div>
            </fieldset>
          );
        })}
        {rows.length < 20 && <Button size="sm" icon={Plus} onClick={() => setRows((xs) => [...xs, blank()])}>Add a part</Button>}
        <InlineAlert tone={sum.ok ? 'info' : 'warning'} title={sum.ok ? 'Adds up' : 'Does not add up yet'}>
          <span id="it-sum">{sum.text}</span>
        </InlineAlert>
      </div>
    </Drawer>
  );
}
