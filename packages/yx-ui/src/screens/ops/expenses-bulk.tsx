// Answer 3313 (3): several bills added from a grid. Each row is sent and checked exactly as a line added alone; rows the
// server refuses stay in the grid with their reason, the good rows are added. Kit parts only (Drawer, DataTable-like
// rows from FieldRow, Select, DatePicker, TextField, InlineAlert).
import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button, IconButton } from '../../components/button';
import { InlineAlert } from '../../components/feedback';
import { Drawer } from '../../components/drawer';
import { FieldRow, FormField, useTooEarly } from '../../components/field';
import { TextField } from '../../components/inputs';
import { Select } from '../../components/select';
import { DatePicker } from '../../components/date';
import { dayKey } from '../../lib/dates';
import { useAct } from '../growth/perf-live';
import { errorText } from '../org/org-kit';
import { day, moneyInput } from './expenses-live-data';
import type { BulkResult, ExpenseCategory, LineInput } from '../expenses/live/types';

type Row = { key: number; spentOn: Date | null; categoryCode: string | null; merchant: string; amount: string; description: string; refused?: string };
let next = 0;
const blank = (today: string): Row => ({ key: next++, spentOn: day(today), categoryCode: null, merchant: '', amount: '', description: '' });

/** A grid row as the line body the API takes (no receipt: each row is a bill typed in, checked like any line). */
export function rowInput(r: Pick<Row, 'spentOn' | 'categoryCode' | 'merchant' | 'amount' | 'description'>): LineInput {
  return { categoryCode: r.categoryCode!, spentOn: dayKey(r.spentOn!), merchant: r.merchant.trim() || null, city: null, payMode: 'personal', description: r.description.trim() || null, amount: moneyInput(r.amount)!, justification: null };
}

export function BulkLinesDrawer({ categories, today, onSave, onClose }: { categories: ExpenseCategory[]; today: string; onSave: (rows: LineInput[]) => Promise<BulkResult>; onClose: () => void }) {
  const [rows, setRows] = useState<Row[]>(() => [blank(today), blank(today), blank(today)]);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const { toast } = useAct();
  const spendCats = categories.filter((c) => c.kind === 'spend' && c.active);
  const early = useTooEarly(
    rows.flatMap((r) => [
      ...(r.spentOn ? [] : [{ fieldId: `bk-on-${r.key}`, message: 'Choose the date.' }]),
      ...(r.categoryCode ? [] : [{ fieldId: `bk-cat-${r.key}`, message: 'Choose a category.' }]),
      ...(moneyInput(r.amount) ? [] : [{ fieldId: `bk-amt-${r.key}`, message: 'Enter the amount, for example 450.00.' }]),
    ]),
  );
  const set = (key: number, patch: Partial<Row>) => setRows((xs) => xs.map((x) => (x.key === key ? { ...x, ...patch, refused: undefined } : x)));
  const save = async () => {
    if (saving || early.stop()) return;
    setFailed(null);
    setSaving(true);
    try {
      const res = await onSave(rows.map(rowInput));
      const bad = new Map(res.failed.map((f) => [f.row - 1, f.message]));
      if (res.added) toast({ tone: 'success', title: `${res.added} line${res.added === 1 ? '' : 's'} added`, description: bad.size ? `${bad.size} row${bad.size === 1 ? '' : 's'} need${bad.size === 1 ? 's' : ''} a change; ${bad.size === 1 ? 'it stays' : 'they stay'} in the grid.` : undefined });
      if (!bad.size) return onClose();
      setRows((xs) => xs.flatMap((x, i) => (bad.has(i) ? [{ ...x, refused: bad.get(i) }] : [])));
    } catch (e) {
      setFailed(errorText(e));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Drawer open size="full" onOpenChange={(o) => !o && onClose()} title="Add several bills" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={saving} onClick={() => void save()}>{`Add ${rows.length} line${rows.length === 1 ? '' : 's'}`}</Button></>}>
      <div className="yx-ops-stack">
        {failed && <InlineAlert tone="danger" title="Nothing added">{failed}</InlineAlert>}
        <p className="yx-ops-muted">Each row is checked as if you added it alone. A row that can't be added stays here with the reason; the others are added. Attach receipts on the lines afterwards.</p>
        {rows.map((r, i) => (
          <div key={r.key} className="yx-ops-stack" data-gap="sm" role="group" aria-label={`Row ${i + 1}`}>
            {r.refused && <InlineAlert tone="danger" title={`Row ${i + 1} not added`}>{r.refused}</InlineAlert>}
            <FieldRow>
              <FormField id={`bk-on-${r.key}`} label="Date" required error={early.errorOf(`bk-on-${r.key}`)}>
                <DatePicker value={r.spentOn} onChange={(v) => set(r.key, { spentOn: v })} aria-label={`Row ${i + 1} date`} />
              </FormField>
              <FormField id={`bk-cat-${r.key}`} label="Category" required error={early.errorOf(`bk-cat-${r.key}`)}>
                <Select id={`bk-cat-${r.key}`} value={r.categoryCode} onChange={(v) => set(r.key, { categoryCode: v })} options={spendCats.map((c) => ({ value: c.code, label: c.shownName ?? c.name }))} />
              </FormField>
              <FormField id={`bk-amt-${r.key}`} label="Amount" required error={early.errorOf(`bk-amt-${r.key}`)}>
                <TextField id={`bk-amt-${r.key}`} value={r.amount} onChange={(v) => set(r.key, { amount: v })} inputMode="decimal" />
              </FormField>
            </FieldRow>
            <FieldRow>
              <FormField id={`bk-mer-${r.key}`} label="Merchant">
                <TextField id={`bk-mer-${r.key}`} value={r.merchant} onChange={(v) => set(r.key, { merchant: v })} maxLength={150} />
              </FormField>
              <FormField id={`bk-desc-${r.key}`} label="Description">
                <TextField id={`bk-desc-${r.key}`} value={r.description} onChange={(v) => set(r.key, { description: v })} maxLength={500} />
              </FormField>
              {rows.length > 1 && <IconButton icon={Trash2} label={`Remove row ${i + 1}`} onClick={() => setRows((xs) => xs.filter((x) => x.key !== r.key))} />}
            </FieldRow>
          </div>
        ))}
        {rows.length < 50 && <Button size="sm" icon={Plus} onClick={() => setRows((xs) => [...xs, blank(today)])}>Add a row</Button>}
      </div>
    </Drawer>
  );
}
