// Answer 3303 (7) petty cash (EXP-10): a box with a named holder, top-ups asked and approved (never by the holder), spends
// with their bills, and a monthly count. Built from the kit parts the other expense screens use (OpsDesk, PageHeader,
// Facts, DataTable, Drawer, FileUpload, PersonPicker); the design story and the live page render this same screen.
import { useState } from 'react';
import { ArrowLeft, Plus } from 'lucide-react';
import { Button } from '../../components/button';
import { Badge, type BadgeTone } from '../../components/display';
import { EmptyState, ErrorState, InlineAlert, NoAccessState, Skeleton } from '../../components/feedback';
import { Drawer } from '../../components/drawer';
import { FieldRow, FormField, useTooEarly } from '../../components/field';
import { TextArea, TextField } from '../../components/inputs';
import { PersonPicker, Select } from '../../components/select';
import { DatePicker } from '../../components/date';
import { FileUpload } from '../../components/upload';
import { DataTable, type TableColumn } from '../../components/table';
import { PageHeader } from '../../components/shell';
import { formatDate } from '../../lib/format';
import { dayKey } from '../../lib/dates';
import { errorText } from '../org/org-kit';
import { useAct } from '../growth/perf-live';
import { Actions, Facts, OpsDesk } from './ops-kit';
import { day, money, moneyInput, monthName, paise, type LoadState } from './expenses-live-data';
import type { PettyCashBox, PettyCashBoxSummary, PettyCashEntry, PettyCashList, PettySpendInput } from '../expenses/live/types';

export interface LivePettyCash {
  state: LoadState;
  onRetry: () => void;
  list: PettyCashList | null;
  /** The open box (`?id=`), else null for the list. */
  box: PettyCashBox | null;
  boxState: LoadState;
  today: string;
  categories: { code: string; label: string }[];
  onOpen: (id: string | null) => void;
  onCreate: (name: string, holderEmployeeId: string) => Promise<{ id: string }>;
  onSearchPeople: (q: string) => Promise<{ id: string; name: string; code: string | null }[]>;
  onTopUp: (amount: string, note: string) => Promise<unknown>;
  onDecide: (entryId: string, decision: 'approve' | 'reject') => Promise<unknown>;
  onSpend: (file: File, input: PettySpendInput) => Promise<unknown>;
  onReconcile: (period: string, counted: string, reason: string) => Promise<unknown>;
  onBill: (entryId: string) => void;
}

const KIND: Record<PettyCashEntry['kind'], string> = { top_up: 'Top-up', spend: 'Spend', reconcile: 'Month counted' };
const STATE: Record<PettyCashEntry['status'], { label: string; tone: BadgeTone }> = {
  pending: { label: 'Waiting for finance', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'danger' },
  recorded: { label: 'Recorded', tone: 'neutral' },
};
const PAGE = { title: 'Petty cash', description: 'Cash boxes with a named holder. Top-ups are approved by finance; every spend has its bill; each month is counted.' };

function Frame({ children, actions }: { children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <OpsDesk area="expenses" active="Petty cash">
      <PageHeader title={PAGE.title} description={PAGE.description} actions={actions} />
      {children}
    </OpsDesk>
  );
}

/** The difference between the count and what the box should hold, in words. */
export function countText(currency: string, expected: string, counted: string) {
  const d = paise(counted) - paise(expected);
  if (d === 0) return 'The count matches what the box should hold.';
  return `${money(currency, (Math.abs(d) / 100).toFixed(2))} ${d < 0 ? 'short of' : 'over'} what the box should hold (${money(currency, expected)}).`;
}

export function PettyCashScreen({ live }: { live: LivePettyCash }) {
  if (live.state !== 'ready' || !live.list)
    return <Frame>{live.state === 'loading' ? <Skeleton height={240} /> : live.state === 'no-access' ? <NoAccessState what="petty cash" grantedBy="finance" /> : <ErrorState title="We couldn't load petty cash." description="The connection dropped. Nothing has changed." onRetry={live.onRetry} />}</Frame>;
  if (!live.list.enabled)
    return (
      <Frame>
        <EmptyState title="Petty cash is off." description="HR can turn it on in Settings › Expenses." />
      </Frame>
    );
  return live.box || live.boxState !== 'ready' ? <BoxView live={live} /> : <BoxList live={live} list={live.list} />;
}

function BoxList({ live, list }: { live: LivePettyCash; list: PettyCashList }) {
  const [opening, setOpening] = useState(false);
  const columns: TableColumn<PettyCashBoxSummary>[] = [
    { key: 'name', header: 'Box', value: (r) => r.name, width: 220 },
    { key: 'holder', header: 'Holder', value: (r) => r.holder.name },
    { key: 'balance', header: 'Holds', value: (r) => paise(r.balance), render: (r) => money(r.currency, r.balance) },
    { key: 'last', header: 'Last counted', value: (r) => r.lastReconciled ?? '', render: (r) => (r.lastReconciled ? monthName(r.lastReconciled) : 'Not yet') },
    { key: 'status', header: 'Status', value: (r) => r.status, render: (r) => <span className="yx-ops-row">{r.status === 'closed' ? <Badge tone="neutral">Closed</Badge> : <Badge tone="success">Open</Badge>}{r.topUpsWaiting > 0 && <Badge tone="warning">{`${r.topUpsWaiting} top-up${r.topUpsWaiting === 1 ? '' : 's'} waiting`}</Badge>}</span> },
  ];
  return (
    <Frame actions={list.finance ? <Button variant="primary" icon={Plus} onClick={() => setOpening(true)}>Open a box</Button> : undefined}>
      <DataTable
        label="Petty cash boxes"
        columns={columns}
        rows={list.boxes}
        getRowId={(r) => r.id}
        rowNoun={['box', 'boxes']}
        cardSummary
        empty={<EmptyState compact title="No petty cash boxes." description={list.finance ? 'Open a box and name the person who holds the cash.' : 'Finance opens a box and names its holder.'} />}
        rowButtons={(r) => <Button size="sm" onClick={() => live.onOpen(r.id)}>Open</Button>}
      />
      {opening && <OpenBoxDrawer live={live} onClose={() => setOpening(false)} />}
    </Frame>
  );
}

function OpenBoxDrawer({ live, onClose }: { live: LivePettyCash; onClose: () => void }) {
  const [name, setName] = useState('');
  const [who, setWho] = useState<string | null>(null);
  const [people, setPeople] = useState<{ id: string; name: string; code: string | null }[]>([]);
  const s = useDrawerSave(onClose);
  const early = useTooEarly([...(name.trim().length >= 2 ? [] : [{ fieldId: 'pc-name', message: 'Name the box, e.g. Pune office.' }]), ...(who ? [] : [{ fieldId: 'pc-holder', message: 'Choose who holds the cash.' }])]);
  const save = () => !early.stop() && void s.run(async () => live.onOpen((await live.onCreate(name.trim(), who!)).id), 'Box opened');
  return (
    <Drawer open onOpenChange={(o) => !o && onClose()} title="Open a petty cash box" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={s.saving} onClick={save}>Open the box</Button></>}>
      <div className="yx-ops-stack">
        {s.failed && <InlineAlert tone="danger" title="Not opened">{s.failed}</InlineAlert>}
        <FormField id="pc-name" label="Name" required error={early.errorOf('pc-name')}>
          <TextField value={name} onChange={setName} maxLength={80} />
        </FormField>
        <FormField id="pc-holder" label="Holder" required error={early.errorOf('pc-holder')} helper="The person who keeps the cash and records each spend. They can't approve the box's own top-ups.">
          <PersonPicker id="pc-holder" value={who} onChange={setWho} people={people.map((p) => ({ id: p.id, name: p.name, role: p.code ?? undefined }))} onSearchChange={(q: string) => void (q.trim().length >= 2 ? live.onSearchPeople(q.trim()).then(setPeople, () => setPeople([])) : null)} placeholder="Type a name or employee code" />
        </FormField>
      </div>
    </Drawer>
  );
}

function BoxView({ live }: { live: LivePettyCash }) {
  const [drawer, setDrawer] = useState<'top-up' | 'spend' | 'count' | null>(null);
  const { busy, act } = useAct();
  const b = live.box;
  const back = <Button icon={ArrowLeft} onClick={() => live.onOpen(null)}>All boxes</Button>;
  if (!b) return <Frame actions={back}>{live.boxState === 'loading' ? <Skeleton height={240} /> : <ErrorState title="We couldn't load this box." description="It may not be yours to see, or the connection dropped." onRetry={live.onRetry} />}</Frame>;
  const columns: TableColumn<PettyCashEntry>[] = [
    { key: 'on', header: 'Date', value: (r) => r.onDate, render: (r) => formatDate(day(r.onDate)), width: 120 },
    { key: 'kind', header: 'Entry', value: (r) => KIND[r.kind], render: (r) => (r.kind === 'reconcile' && r.period ? `${KIND.reconcile}: ${monthName(r.period)}` : KIND[r.kind]) },
    { key: 'what', header: 'Details', value: (r) => r.description ?? r.reason ?? '', render: (r) => (r.kind === 'reconcile' ? `Should hold ${money(b.currency, r.expected)}${r.difference && paise(r.difference) !== 0 ? `; ${countText(b.currency, r.expected ?? '0', r.amount)} Reason: ${r.reason}` : '; matched'}` : [r.categoryCode, r.description].filter(Boolean).join(' · ') || '—'), width: 320 },
    { key: 'amount', header: 'Amount', value: (r) => paise(r.amount), render: (r) => (r.kind === 'spend' ? `− ${money(b.currency, r.amount)}` : r.kind === 'top_up' ? `+ ${money(b.currency, r.amount)}` : `Counted ${money(b.currency, r.amount)}`) },
    { key: 'status', header: 'Status', value: (r) => r.status, render: (r) => <Badge tone={STATE[r.status].tone}>{STATE[r.status].label}</Badge> },
  ];
  return (
    <Frame actions={back}>
      <Facts items={[{ label: 'Box', value: b.name }, { label: 'Holder', value: b.holder.name }, { label: 'Holds now', value: money(b.currency, b.balance) }, { label: 'Next count', value: b.reconcile ? monthName(b.reconcile.period) : 'Every month counted' }]} />
      {b.status === 'closed' && <InlineAlert tone="info" title="This box is closed">Its entries stay for the records.</InlineAlert>}
      <Actions>
        {b.can.spend && <Button variant="primary" onClick={() => setDrawer('spend')}>Add a spend</Button>}
        {b.can.topUp && <Button onClick={() => setDrawer('top-up')}>Ask for a top-up</Button>}
        {b.can.reconcile && <Button onClick={() => setDrawer('count')}>Count the cash</Button>}
      </Actions>
      <DataTable
        label="Entries"
        columns={columns}
        rows={b.entries}
        getRowId={(r) => r.id}
        rowNoun={['entry', 'entries']}
        cardSummary
        empty={<EmptyState compact title="Nothing yet." description="Ask for a top-up to put cash in the box." />}
        rowButtons={(r) => (
          <span className="yx-ops-row">
            {r.hasBill && <Button size="sm" onClick={() => live.onBill(r.id)}>Bill</Button>}
            {r.canDecide && <Button size="sm" variant="primary" loading={busy === `a${r.id}`} onClick={() => void act(`a${r.id}`, () => live.onDecide(r.id, 'approve'), 'Top-up approved')}>Approve</Button>}
            {r.canDecide && <Button size="sm" loading={busy === `r${r.id}`} onClick={() => void act(`r${r.id}`, () => live.onDecide(r.id, 'reject'), 'Top-up rejected')}>Reject</Button>}
          </span>
        )}
      />
      {drawer === 'top-up' && <TopUpDrawer live={live} onClose={() => setDrawer(null)} />}
      {drawer === 'spend' && <SpendDrawer live={live} box={b} onClose={() => setDrawer(null)} />}
      {drawer === 'count' && b.reconcile && <CountDrawer live={live} box={b} period={b.reconcile.period} expected={b.reconcile.expected} onClose={() => setDrawer(null)} />}
    </Frame>
  );
}

/** Save in a drawer: a refusal stays in the drawer; success closes it with a toast. */
export function useDrawerSave(onClose: () => void) {
  const [failed, setFailed] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { toast } = useAct();
  const run = async (fn: () => Promise<unknown>, done: string) => {
    if (saving) return;
    setFailed(null);
    setSaving(true);
    try {
      await fn();
      toast({ tone: 'success', title: done });
      onClose();
    } catch (e) {
      setFailed(errorText(e));
    } finally {
      setSaving(false);
    }
  };
  return { failed, saving, run };
}

function TopUpDrawer({ live, onClose }: { live: LivePettyCash; onClose: () => void }) {
  const [amt, setAmt] = useState('');
  const [note, setNote] = useState('');
  const s = useDrawerSave(onClose);
  const early = useTooEarly(moneyInput(amt) && paise(amt) > 0 ? [] : [{ fieldId: 'pc-topup', message: 'Enter an amount above 0, e.g. 5000.' }]);
  return (
    <Drawer open onOpenChange={(o) => !o && onClose()} title="Ask for a top-up" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={s.saving} onClick={() => !early.stop() && void s.run(() => live.onTopUp(amt.trim(), note.trim()), 'Top-up sent to finance')}>Send to finance</Button></>}>
      <div className="yx-ops-stack">
        {s.failed && <InlineAlert tone="danger" title="Not sent">{s.failed}</InlineAlert>}
        <FormField id="pc-topup" label="Amount" required error={early.errorOf('pc-topup')}>
          <TextField value={amt} onChange={(x) => setAmt(x.replace(/[^0-9.]/g, ''))} inputMode="decimal" maxLength={15} />
        </FormField>
        <FormField id="pc-note" label="Note" optional>
          <TextArea value={note} onChange={setNote} rows={2} maxLength={300} />
        </FormField>
        <p className="yx-ops-muted">Finance approves it; the holder of the box never approves its own top-up.</p>
      </div>
    </Drawer>
  );
}

function SpendDrawer({ live, box, onClose }: { live: LivePettyCash; box: PettyCashBox; onClose: () => void }) {
  const [amt, setAmt] = useState('');
  const [on, setOn] = useState<Date | null>(day(live.today));
  const [cat, setCat] = useState<string | null>(null);
  const [about, setAbout] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const s = useDrawerSave(onClose);
  const early = useTooEarly([
    ...(moneyInput(amt) && paise(amt) > 0 ? (paise(amt) > paise(box.balance) ? [{ fieldId: 'pc-amt', message: `The box holds ${money(box.currency, box.balance)}; ask for a top-up first.` }] : []) : [{ fieldId: 'pc-amt', message: 'Enter the amount on the bill.' }]),
    ...(on && dayKey(on) <= live.today ? [] : [{ fieldId: 'pc-on', message: on ? 'The bill date can’t be in the future.' : 'Choose the date of the bill.' }]),
    ...(cat ? [] : [{ fieldId: 'pc-cat', message: 'Choose a category.' }]),
    ...(about.trim().length >= 3 ? [] : [{ fieldId: 'pc-about', message: 'Say what it was for.' }]),
    ...(file ? [] : [{ fieldId: 'pc-bill', message: 'Add the bill for this spend.' }]),
  ]);
  return (
    <Drawer open onOpenChange={(o) => !o && onClose()} title="Add a spend" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={s.saving} onClick={() => !early.stop() && void s.run(() => live.onSpend(file!, { amount: amt.trim(), onDate: dayKey(on!), categoryCode: cat!, description: about.trim() }), 'Spend recorded')}>Record the spend</Button></>}>
      <div className="yx-ops-stack">
        {s.failed && <InlineAlert tone="danger" title="Not recorded">{s.failed}</InlineAlert>}
        <FieldRow>
          <FormField id="pc-amt" label="Amount" required error={early.errorOf('pc-amt')} helper={`The box holds ${money(box.currency, box.balance)}.`}>
            <TextField value={amt} onChange={(x) => setAmt(x.replace(/[^0-9.]/g, ''))} inputMode="decimal" maxLength={15} />
          </FormField>
          <FormField id="pc-on" label="Bill date" required error={early.errorOf('pc-on')}>
            <DatePicker value={on} onChange={setOn} aria-label="Bill date" />
          </FormField>
        </FieldRow>
        <FormField id="pc-cat" label="Category" required error={early.errorOf('pc-cat')}>
          <Select id="pc-cat" value={cat} onChange={setCat} options={live.categories.map((c) => ({ value: c.code, label: c.label }))} />
        </FormField>
        <FormField id="pc-about" label="What it was for" required error={early.errorOf('pc-about')}>
          <TextArea value={about} onChange={setAbout} rows={2} maxLength={300} />
        </FormField>
        <FormField id="pc-bill" label="Bill" required error={early.errorOf('pc-bill')} helper="PDF, JPEG or PNG, up to 10 MB. Checked for viruses before anyone opens it.">
          <FileUpload id="pc-bill" accept={['.pdf', '.jpg', '.jpeg', '.png']} multiple={false} upload={async (f) => setFile(f)} onItemsChange={(items) => setFile(items.find((i) => i.status === 'done')?.file ?? null)} />
        </FormField>
      </div>
    </Drawer>
  );
}

function CountDrawer({ live, box, period, expected, onClose }: { live: LivePettyCash; box: PettyCashBox; period: string; expected: string; onClose: () => void }) {
  const [counted, setCounted] = useState('');
  const [reason, setReason] = useState('');
  const s = useDrawerSave(onClose);
  const ok = moneyInput(counted) !== null;
  const differs = ok && paise(counted) !== paise(expected);
  const early = useTooEarly([...(ok ? [] : [{ fieldId: 'pc-counted', message: 'Enter the cash counted in the box.' }]), ...(differs && reason.trim().length < 3 ? [{ fieldId: 'pc-reason', message: 'Give the reason for the difference before you close the month.' }] : [])]);
  return (
    <Drawer open onOpenChange={(o) => !o && onClose()} title={`Count the cash: ${monthName(period)}`} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={s.saving} onClick={() => !early.stop() && void s.run(() => live.onReconcile(period, counted.trim(), reason.trim()), `${monthName(period)} closed`)}>Close the month</Button></>}>
      <div className="yx-ops-stack">
        {s.failed && <InlineAlert tone="danger" title="Not closed">{s.failed}</InlineAlert>}
        <Facts items={[{ label: 'The box should hold', value: money(box.currency, expected) }]} />
        <FormField id="pc-counted" label="Cash counted" required error={early.errorOf('pc-counted')}>
          <TextField value={counted} onChange={(x) => setCounted(x.replace(/[^0-9.]/g, ''))} inputMode="decimal" maxLength={15} />
        </FormField>
        {ok && <InlineAlert tone={differs ? 'warning' : 'info'} title={differs ? 'The count differs' : 'The count matches'}>{countText(box.currency, expected, counted)}</InlineAlert>}
        {differs && (
          <FormField id="pc-reason" label="Reason for the difference" required error={early.errorOf('pc-reason')}>
            <TextArea value={reason} onChange={setReason} rows={2} maxLength={500} />
          </FormField>
        )}
        <p className="yx-ops-muted">Once the month is closed it takes no more spends.</p>
      </div>
    </Drawer>
  );
}
