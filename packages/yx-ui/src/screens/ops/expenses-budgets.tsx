// Answer 3313 (1) budgets (EXP-11): budget against actual per category, department, cost centre or person, for a period.
// Finance sets them (expense.policy.manage); finance and managers see how full each is. Built from the kit parts the
// other expense screens use (OpsDesk, PageHeader, DataTable, Meter, Drawer, Segment); the design story and the live page
// render this same screen.
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '../../components/button';
import { Badge } from '../../components/display';
import { EmptyState, ErrorState, InlineAlert, Meter, NoAccessState, Skeleton } from '../../components/feedback';
import { Drawer } from '../../components/drawer';
import { FieldRow, FormField, useTooEarly } from '../../components/field';
import { TextField } from '../../components/inputs';
import { PersonPicker, Select } from '../../components/select';
import { Segment } from '../../components/segment';
import { DatePicker } from '../../components/date';
import { DataTable, type TableColumn } from '../../components/table';
import { PageHeader } from '../../components/shell';
import { formatDate } from '../../lib/format';
import { dayKey } from '../../lib/dates';
import { OpsDesk } from './ops-kit';
import { day, money, moneyInput, paise, type LoadState } from './expenses-live-data';
import { useDrawerSave } from './expenses-petty-cash';
import type { ExpenseBudgetInput, ExpenseBudgetList, ExpenseBudgetRow } from '../expenses/live/types';

export interface LiveBudgets {
  state: LoadState;
  onRetry: () => void;
  list: ExpenseBudgetList | null;
  today: string;
  onCreate: (input: ExpenseBudgetInput) => Promise<unknown>;
  onChange: (id: string, amount: string, version: number, end?: boolean) => Promise<unknown>;
  onSearchPeople: (q: string) => Promise<{ id: string; name: string; code: string | null }[]>;
}

const SCOPE: Record<ExpenseBudgetRow['scopeType'], string> = { category: 'Category', department: 'Department', cost_centre: 'Cost centre', employee: 'Person' };
const PAGE = { title: 'Budgets', description: 'What each budget allows and what claims have used: claims sent and approved, dated in the period.' };

function Frame({ children, actions }: { children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <OpsDesk area="expenses" active="Budgets">
      <PageHeader title={PAGE.title} description={PAGE.description} actions={actions} />
      {children}
    </OpsDesk>
  );
}

/** What the company does when a claim nears or passes a budget, in words. */
export function budgetModeText(l: Pick<ExpenseBudgetList, 'mode' | 'warnPct'>) {
  if (l.mode === 'off') return 'Budget checks are off: claims are not checked against these budgets.';
  if (l.mode === 'block') return `Approvers see a flag once a claim takes a budget to ${l.warnPct} %; a claim over the budget can't be sent.`;
  return `Approvers see a flag once a claim takes a budget to ${l.warnPct} % or over it; claims are never stopped.`;
}

export function BudgetsScreen({ live }: { live: LiveBudgets }) {
  const [adding, setAdding] = useState(false);
  const [changing, setChanging] = useState<ExpenseBudgetRow | null>(null);
  const l = live.list;
  if (live.state !== 'ready' || !l)
    return <Frame>{live.state === 'loading' ? <Skeleton height={240} /> : live.state === 'no-access' ? <NoAccessState what="budgets" grantedBy="finance" /> : <ErrorState title="We couldn't load the budgets." description="The connection dropped. Nothing has changed." onRetry={live.onRetry} />}</Frame>;
  const columns: TableColumn<ExpenseBudgetRow>[] = [
    { key: 'label', header: 'Budget', value: (r) => r.label, render: (r) => <span className="yx-ops-stack" data-gap="sm"><span>{r.label}</span><span className="yx-ops-muted">{SCOPE[r.scopeType]}</span></span>, width: 220 },
    { key: 'period', header: 'Period', value: (r) => r.fromOn, render: (r) => `${formatDate(day(r.fromOn))} – ${formatDate(day(r.toOn))}` },
    { key: 'amount', header: 'Budget', value: (r) => paise(r.amount), render: (r) => money(r.currency, r.amount) },
    { key: 'used', header: 'Used', value: (r) => r.pct, render: (r) => <Meter value={paise(r.used)} max={paise(r.amount)} label={`${r.label} used`} warnAt={l.warnPct} valueText={`${money(r.currency, r.used)} (${r.pct} %)`} /> },
    { key: 'left', header: 'Left', value: (r) => paise(r.left), render: (r) => (paise(r.left) < 0 ? <Badge tone="danger">{`${money(r.currency, (-Number(r.left)).toFixed(2))} over`}</Badge> : money(r.currency, r.left)) },
  ];
  return (
    <Frame actions={l.canEdit ? <Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>Set a budget</Button> : undefined}>
      <div className="yx-ops-stack">
        <InlineAlert tone={l.mode === 'off' ? 'warning' : 'info'} title={l.mode === 'off' ? 'Not checked' : 'How claims are checked'}>{budgetModeText(l)}</InlineAlert>
        <DataTable
          label="Budgets"
          columns={columns}
          rows={l.budgets}
          getRowId={(r) => r.id}
          rowNoun={['budget', 'budgets']}
          cardSummary
          empty={<EmptyState compact title="No budgets yet." description={l.canEdit ? 'Set a budget for a category, a department, a cost centre or a person.' : 'Finance sets the budgets; yours show here once set.'} />}
          rowButtons={l.canEdit ? (r) => <Button size="sm" onClick={() => setChanging(r)}>Change</Button> : undefined}
        />
      </div>
      {adding && l.options && <AddDrawer live={live} options={l.options} onClose={() => setAdding(false)} />}
      {changing && <ChangeDrawer live={live} row={changing} onClose={() => setChanging(null)} />}
    </Frame>
  );
}

function AddDrawer({ live, options, onClose }: { live: LiveBudgets; options: NonNullable<ExpenseBudgetList['options']>; onClose: () => void }) {
  const [scope, setScope] = useState<ExpenseBudgetRow['scopeType']>('category');
  const [key, setKey] = useState<string | null>(null);
  const [people, setPeople] = useState<{ id: string; name: string; code: string | null }[]>([]);
  const [from, setFrom] = useState<Date | null>(day(`${live.today.slice(0, 7)}-01`));
  const [to, setTo] = useState<Date | null>(day(live.today));
  const [amount, setAmount] = useState('');
  const s = useDrawerSave(onClose);
  const early = useTooEarly([
    ...(key ? [] : [{ fieldId: 'bud-key', message: 'Choose what the budget is for.' }]),
    ...(from ? [] : [{ fieldId: 'bud-from', message: 'Choose the first day.' }]),
    ...(!to ? [{ fieldId: 'bud-to', message: 'Choose the last day.' }] : from && to < from ? [{ fieldId: 'bud-to', message: 'The period ends before it starts.' }] : []),
    ...(moneyInput(amount) && paise(amount) > 0 ? [] : [{ fieldId: 'bud-amount', message: 'Enter a budget above zero.' }]),
  ]);
  const save = () => !early.stop() && void s.run(() => live.onCreate({ scopeType: scope, scopeKey: key!, fromOn: dayKey(from!), toOn: dayKey(to!), amount: moneyInput(amount)! }), 'Budget set');
  return (
    <Drawer open onOpenChange={(o) => !o && onClose()} title="Set a budget" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={s.saving} onClick={save}>Set the budget</Button></>}>
      <div className="yx-ops-stack">
        {s.failed && <InlineAlert tone="danger" title="Not set">{s.failed}</InlineAlert>}
        <Segment label="Budget for" value={scope} onChange={(v) => (setScope(v), setKey(null))} options={(Object.keys(SCOPE) as ExpenseBudgetRow['scopeType'][]).map((k) => ({ value: k, label: SCOPE[k] }))} />
        <FormField id="bud-key" label={SCOPE[scope]} required error={early.errorOf('bud-key')}>
          {scope === 'employee' ? (
            <PersonPicker id="bud-key" value={key} onChange={setKey} people={people.map((p) => ({ id: p.id, name: p.name, role: p.code ?? undefined }))} onSearchChange={(q: string) => void (q.trim().length >= 2 ? live.onSearchPeople(q.trim()).then(setPeople, () => setPeople([])) : null)} placeholder="Type a name or employee code" />
          ) : (
            <Select id="bud-key" value={key} onChange={setKey} options={options[scope]} placeholder={`Choose a ${SCOPE[scope].toLowerCase()}`} />
          )}
        </FormField>
        <FieldRow>
          <FormField id="bud-from" label="From" required error={early.errorOf('bud-from')}>
            <DatePicker value={from} onChange={setFrom} aria-label="From" />
          </FormField>
          <FormField id="bud-to" label="To" required error={early.errorOf('bud-to')}>
            <DatePicker value={to} onChange={setTo} aria-label="To" />
          </FormField>
        </FieldRow>
        <FormField id="bud-amount" label="Budget" required error={early.errorOf('bud-amount')} helper="In the company's currency.">
          <TextField id="bud-amount" value={amount} onChange={setAmount} inputMode="decimal" />
        </FormField>
      </div>
    </Drawer>
  );
}

function ChangeDrawer({ live, row, onClose }: { live: LiveBudgets; row: ExpenseBudgetRow; onClose: () => void }) {
  const [amount, setAmount] = useState(row.amount);
  const s = useDrawerSave(onClose);
  const early = useTooEarly(moneyInput(amount) && paise(amount) > 0 ? [] : [{ fieldId: 'bud-new', message: 'Enter a budget above zero.' }]);
  const save = () => !early.stop() && void s.run(() => live.onChange(row.id, moneyInput(amount)!, row.version), 'Budget changed');
  const end = () => void s.run(() => live.onChange(row.id, row.amount, row.version, true), 'Budget ended');
  return (
    <Drawer open onOpenChange={(o) => !o && onClose()} title={`Change the ${row.label} budget`} footer={<><Button variant="danger" loading={s.saving} onClick={end}>End this budget</Button><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={s.saving} onClick={save}>Save</Button></>}>
      <div className="yx-ops-stack">
        {s.failed && <InlineAlert tone="danger" title="Not saved">{s.failed}</InlineAlert>}
        <p className="yx-ops-muted">{`${formatDate(day(row.fromOn))} – ${formatDate(day(row.toOn))}; ${money(row.currency, row.used)} used so far.`}</p>
        <FormField id="bud-new" label="Budget" required error={early.errorOf('bud-new')}>
          <TextField id="bud-new" value={amount} onChange={setAmount} inputMode="decimal" />
        </FormField>
      </div>
    </Drawer>
  );
}
