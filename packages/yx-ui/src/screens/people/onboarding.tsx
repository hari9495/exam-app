// PPL-11 Onboarding board · PPL-12 Ready to onboard · PPL-13 Journey record · PPL-14 Pre-boarding batches
// PPL-15 Pre-boarding actions · PPL-16 Probation queue · PPL-17 Probation review · PPL-41 Buddy panel (M01 §3.4, §3.5, §3.11).
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { FilterToggle } from '../../components/filter-toggle';
import { CalendarClock, FileText, Lock, Plus, Upload, UserPlus } from 'lucide-react';
import { Button } from '../../components/button';
import { Card, FillBody, FillPage, ObjectHeader, PageHeader } from '../../components/shell';
import { KanbanBoard, type KanbanCard, type KanbanColumn } from '../../components/kanban';
import { DataTable, type TableColumn } from '../../components/table';
import { PlainTable } from '../../components/plain-table';
import { Drawer } from '../../components/drawer';
import { ConfirmDialog, Dialog } from '../../components/overlay';
import { Badge, PersonLabel } from '../../components/display';
import { EmptyState, ErrorState, NoAccessState, InlineAlert, Meter } from '../../components/feedback';
import { FormField, useTooEarly } from '../../components/field';
import { Select } from '../../components/select';
import { DatePicker } from '../../components/date';
import { NumberField, TextArea, TextField } from '../../components/inputs';
import { RichTextEditor, richTextLength } from '../../components/editor';
import { Checkbox, RadioGroup } from '../../components/choice';
import { PersonPicker } from '../../components/select';
import { MenuItem } from '../../components/menu';
import { Icon, Text } from '../../components/foundations';
import { formatDate } from '../../lib/format';
import { useNarrow } from '../../components/stepper';
import { TODAY } from '../_kit/data';
import { PhoneFrame } from '../_kit/frames';
import { addDays, daysBetween, journeyProgress, overdueTasks, probationState, taskDue, type JourneyTask, type Persona } from './people-logic';
import type { JoinerInput, JoinerPlaces, Journey as LiveJourneyData, RehireView } from './live/types';
import { choiceLabel } from './live/special';
import { TaskDialog, type TaskActions, type TaskAsk } from './live/lifecycle';
import { taskButtons, taskRow, WaitingDone } from './checklists';
import { useRun } from '../org/org-kit';
import { BATCHES, BUDDIES, EXIT_CASES, KAVYA_JOIN, NEEDS_BUDDY, ONBOARDING_TASKS, PROBATIONS, READY_TO_ONBOARD } from './people-data';
import { ListSkeleton, PeopleFrame, ProgressRing, StatusBadge, StatusChecklist, useSay, type ChecklistRow } from './people-kit';

/* ================================================================== PPL-11 onboarding board */

/** Thin progress bar with the percentage: "Tasks ▬▬▬▭ 62%". */
function TaskBar({ value, label, when }: { value: number; label: string; when: string }) {
  return (
    <span className="yx-ppl__taskbar">
      <span className="yx-ppl__taskbar-when">{when}</span>
      <span className="yx-ppl__taskbar-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
        <span className="yx-ppl__taskbar-fill" style={{ width: `${value}%` }} />
      </span>
      <span className="yx-ppl__taskbar-text">{value}%</span>
    </span>
  );
}

type Owner = 'HR' | 'IT' | 'Manager' | 'New hire';
/** Board card plus what the filters need: location, who owns the next task, and batch size. */
export type JoinerCard = KanbanCard & { location: string; owner: string; people: number };
export const joinerCard = (id: string, name: string, role: string, when: string, progress: number, days: number, location: string, next: { text: string; owner: string; overdue?: boolean }, people = 1): JoinerCard => ({
  id,
  name,
  facts: [role, <TaskBar key="p" value={progress} when={when} label={`${name}: tasks done`} />] as [string, JSX.Element],
  daysInStage: days,
  next: { text: next.text, overdue: next.overdue },
  location,
  owner: next.owner,
  people,
});
export const BOARD: KanbanColumn[] = [
  { id: 'offer', title: 'Offer accepted', cards: [joinerCard('k4', 'Ananya Das', 'Account Executive', 'joins 2 Nov', 5, 2, 'Chennai office', { text: 'Pre-boarding link · 3 Oct', owner: 'HR' }), joinerCard('k2', 'Suresh Nair', 'Maintenance Technician', 'joins 12 Oct (rehire)', 10, 5, 'Hosur plant', { text: 'Rehire options · 30 Sep', owner: 'HR', overdue: true }), joinerCard('k9', 'Selvi Perumal', 'Warehouse Associate', 'joins 6 Oct', 0, 3, 'Hosur plant', { text: 'Convert to employee · 1 Oct', owner: 'HR' })], emptyText: 'No accepted offers waiting' },
  { id: 'pre', title: 'Pre-boarding', cards: [joinerCard('k1', 'Kavya Reddy', 'Quality Inspector', 'joins 5 Oct', journeyProgress(ONBOARDING_TASKS), 11, 'Hosur plant', { text: 'Education proofs · 28 Sep', owner: 'New hire', overdue: true }), joinerCard('k5', 'Campus 2026 · Sales', '12 sales trainees', 'join 19 Oct', 88, 40, 'Bengaluru head office', { text: 'Bank details ×3 · 25 Sep', owner: 'HR', overdue: true }, 12)], slaDays: 30 },
  { id: 'day1', title: 'Day 1', cards: [joinerCard('k3', 'Murugan K', 'Warehouse Associate', 'joins 1 Oct', 70, 3, 'Hosur plant', { text: 'Safety induction · 1 Oct', owner: 'Manager' })], emptyText: 'No one joins this week' },
  { id: 'first30', title: 'First 30 days', cards: [joinerCard('k6', 'Kiran Joshi', 'Account Executive', 'joined 3 Sep', 92, 26, 'Chennai office', { text: '30-day check-in · 6 Oct', owner: 'Manager' }), joinerCard('k7', 'Sneha Patil', 'HR Executive', 'joined 26 Aug', 96, 34, 'Bengaluru head office', { text: 'Buddy feedback · 27 Sep', owner: 'HR', overdue: true })], slaDays: 30 },
  { id: 'done', title: 'Done', cards: [joinerCard('k8', 'Deepa Ghosh', 'Accountant', 'joined 30 Mar', 100, 120, 'Bengaluru head office', { text: 'All tasks done', owner: 'HR' })] },
];

// PPL-11
const LOCATIONS = ['Bengaluru head office', 'Chennai office', 'Hosur plant'];
const OWNERS: Owner[] = ['HR', 'IT', 'Manager', 'New hire'];
const isLate = (c: KanbanCard, col: KanbanColumn) => Boolean(c.next?.overdue || (col.slaDays !== undefined && (c.daysInStage ?? 0) > col.slaDays));

/** The live app's board (design audit step 3). Stages follow the dates, so cards are not moved by hand. */
export interface LiveBoard {
  error: boolean;
  /** The board answered 403: the person has no onboarding grant. */
  noAccess?: boolean;
  onRetry: () => void;
  onAdd?: () => void;
  onImport?: () => void;
  onOpenCard: (id: string) => void;
  /** The company the top-bar picker scopes the board to, when the group has more than one. */
  entityName?: string;
  /** Drawers and dialogs the page opens. */
  children?: ReactNode;
}

export function OnboardingBoard({ columns, state = 'ready', live }: { columns: KanbanColumn[]; state?: 'ready' | 'loading'; live?: LiveBoard }) {
  const [entity, setEntity] = useState<string | null>('all');
  const [q, setQ] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [location, setLocation] = useState<string | null>(null);
  const [owner, setOwner] = useState<string | null>(null);
  const cards = columns.flatMap((c) => c.cards as JoinerCard[]);
  const total = cards.length;
  const batches = cards.filter((c) => c.people > 1);
  const singles = total - batches.length;
  const people = cards.reduce((n, c) => n + (c.people ?? 1), 0);
  const overdue = columns.reduce((n, col) => n + col.cards.filter((c) => isLate(c, col)).length, 0);
  const locations = live ? [...new Set(cards.map((c) => c.location).filter(Boolean))].sort() : LOCATIONS;
  const owners = live ? [...new Set(cards.map((c) => c.owner).filter(Boolean))] : OWNERS;
  // Filters change what the board shows; moves stay with the board.
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return columns.map((col) => ({
      ...col,
      cards: (col.cards as JoinerCard[]).filter(
        (c) => (!s || c.name.toLowerCase().includes(s)) && (!overdueOnly || isLate(c, col)) && (!location || c.location === location) && (!owner || c.owner === owner),
      ),
    }));
  }, [columns, q, overdueOnly, location, owner]);
  const filterKey = `${q}|${overdueOnly}|${location}|${owner}|${live ? total : ''}`;
  const add = live ? live.onAdd : () => {};
  return (
    <PeopleFrame active="Onboarding board">
      {/* Rule 1278 x 635: header and filters stay put; the board scrolls inside the page. */}
      <FillPage>
      <PageHeader
        title="Onboarding"
        description={
          live?.noAccess
            ? undefined
            : total === 0
            ? `No one is onboarding right now${live?.entityName ? ` in ${live.entityName}. Switch company at the top to see the others` : ''}.`
            : `${singles} ${singles === 1 ? 'joiner' : 'joiners'}${batches.length ? ` and ${batches.length} campus ${batches.length === 1 ? 'batch' : 'batches'} (${batches.reduce((n, b) => n + b.people, 0)} people)` : ''} · ${people} ${people === 1 ? 'person' : 'people'} in all, from offer accepted to 30 days in. ${live ? 'Open a card for the checklist.' : 'Drag a card or use Move to on each card.'}${live?.entityName ? ` Joiners of ${live.entityName}. Switch company at the top to see the others.` : ''}`
        }
        actions={
          <div className="yx-ppl__head-actions">
            {/* Live: the company picker in the top bar scopes the board. */}
            {!live && (
              <span className="yx-ppl__head-select">
                <Select aria-label="Legal entity" size="sm" options={[{ value: 'all', label: 'All entities' }, { value: 'ka', label: 'Kaveri Foods Pvt Ltd' }, { value: 'tn', label: 'Kaveri Foods Pvt Ltd (Tamil Nadu)' }]} value={entity} onChange={setEntity} />
              </span>
            )}
            {total > 0 && live?.onImport && (
              <Button icon={Upload} onClick={live.onImport}>
                Import joiners
              </Button>
            )}
            {total > 0 && add && (
              <Button icon={UserPlus} variant="primary" onClick={add}>
                Add joiner
              </Button>
            )}
          </div>
        }
      />
      {live?.noAccess ? (
        <NoAccessState what="the onboarding board" grantedBy="your HR admin" />
      ) : live?.error ? (
        <ErrorState title="We couldn't load the onboarding board" description="Check your connection and try again." onRetry={live.onRetry} />
      ) : state === 'loading' ? (
        <ListSkeleton label="Loading onboarding board" rows={5} />
      ) : total === 0 ? (
        <EmptyState
          title="No one is onboarding right now"
          description={add ? 'Accepted offers appear here automatically, or add a joiner by hand.' : 'Accepted offers and joiners appear here.'}
          action={
            add ? (
              <span className="yx-ppl__row">
                {live?.onImport && <Button icon={Upload} onClick={live.onImport}>Import joiners</Button>}
                <Button variant="primary" icon={UserPlus} onClick={add}>
                  Add joiner
                </Button>
              </span>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="yx-ppl__filters">
            <span className="yx-ppl__head-select">
              <TextField type="search" aria-label="Find a joiner" placeholder="Find a joiner" value={q} onChange={setQ} size="sm" />
            </span>
            <span className="yx-ppl__head-select">
              <Select aria-label="Location" size="sm" options={[{ value: 'all', label: 'All locations' }, ...locations.map((l) => ({ value: l, label: l }))]} value={location ?? 'all'} onChange={(v) => setLocation(v === 'all' || !v ? null : v)} />
            </span>
            <span className="yx-ppl__head-select">
              <Select aria-label="Next task owner" size="sm" options={[{ value: 'all', label: 'Next task: anyone' }, ...owners.map((o) => ({ value: o, label: `Next task: ${o}` }))]} value={owner ?? 'all'} onChange={(v) => setOwner(v === 'all' || !v ? null : v)} />
            </span>
            <FilterToggle pressed={overdueOnly} onPressedChange={setOverdueOnly}>
Only overdue ({overdue})
</FilterToggle>
          </div>
          <FillBody label="Joiners">
            <KanbanBoard key={filterKey} aria-label="Onboarding board" defaultColumns={shown} noun="joiner" readOnly={Boolean(live)} onOpenCard={live ? live.onOpenCard : () => {}} />
          </FillBody>
        </>
      )}
      </FillPage>
      {live?.children}
    </PeopleFrame>
  );
}

/* ================================================================== PPL-12 ready to onboard */

type Ready = (typeof READY_TO_ONBOARD)[number];

/** `result` is what the company policy gives for this person; a choice that differs is an override and needs a reason. */
const REHIRE_OPTIONS: { option: string; policy: string; result: string; choice: string; choices: string[] }[] = [
  { option: 'Employee code', policy: 'Reuse old code', result: 'Reuse KF-0077', choice: 'Reuse KF-0077', choices: ['Reuse KF-0077', 'New code in series'] },
  { option: 'UAN and PF', policy: 'Reuse UAN; continue membership', result: 'Reuse UAN; continue', choice: 'Reuse UAN; continue', choices: ['Reuse UAN; continue', 'Reuse UAN; transfer old balance (Form 13)', 'Reuse UAN; fresh'] },
  { option: 'Same-FY tax', policy: 'Treat as previous employer (Form 12B)', result: 'Treat as previous employer (Form 12B)', choice: 'Treat as previous employer (Form 12B)', choices: ['Combine YTD (one Form 16)', 'Treat as previous employer (Form 12B)'] },
  { option: 'Service continuity', policy: 'Fresh', result: 'Fresh', choice: 'Fresh', choices: ['Continuous', 'Break counted', 'Fresh'] },
  { option: 'Gratuity service', policy: 'Fresh', result: 'Fresh', choice: 'Fresh', choices: ['Add prior service', 'Fresh'] },
  { option: 'Leave balance', policy: 'Start fresh', result: 'Start fresh', choice: 'Start fresh', choices: ['Carry forward', 'Start fresh'] },
  { option: 'Probation', policy: 'Skip if break under 6 months', result: 'Required: break is 20 months, over the 6-month rule', choice: 'Required: break is 20 months, over the 6-month rule', choices: ['Required: break is 20 months, over the 6-month rule', 'Skip probation'] },
  { option: 'Prior warnings and PIP', policy: 'HR only', result: 'HR only', choice: 'HR only', choices: ['Visible to new manager', 'HR only', 'Hidden'] },
];

/** PPL-12 live: the server's preview for the chosen entity and day, the choices HR made here and the one reason. */
export interface LiveRehireImpact {
  view: RehireView;
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  reason: string;
  onReason: (reason: string) => void;
  reasonError: string | null;
}

function LiveRehireImpactCard({ live }: { live: LiveRehireImpact }) {
  const { view, values } = live;
  const changed = view.options.filter((o) => values[o.key] !== o.policy);
  const p = view.previous;
  return (
    <Card title="Rehire impact preview">
      <Text size="sm" tone={changed.length ? 'warning' : 'secondary'} as="p">
        {changed.length === 0 ? 'Everything follows company policy.' : `${changed.length} ${changed.length === 1 ? 'option differs' : 'options differ'} from company policy. Give a reason below.`}
      </Text>
      {p.rehireEligible === false && <InlineAlert tone="warning" title="Marked not eligible for rehire">You may still go ahead; the choice is recorded.</InlineAlert>}
      <PlainTable
        label="Rehire impact preview"
        columns={[
          { key: 'option', header: 'Option', rowHeader: true, cell: (o: RehireView['options'][number]) => <span className="yx-ppl__row">{o.label}{values[o.key] !== o.policy && <Badge tone="warning">Changed</Badge>}</span> },
          { key: 'policy', header: 'Company policy', cell: (o: RehireView['options'][number]) => choiceLabel(o.policy) },
          { key: 'choice', header: 'For this rehire', cell: (o: RehireView['options'][number]) => <Select aria-label={`${o.label} for this rehire`} size="sm" options={o.choices.map((c) => ({ value: c, label: choiceLabel(c) }))} value={values[o.key]} onChange={(v) => live.onChange(o.key, v ?? o.policy)} /> },
        ]}
        rows={view.options}
        getRowId={(o) => o.key}
      />
      {changed.length > 0 && (
        <FormField id="ro-rehire-why" label="Reason for changing the policy default" required error={live.reasonError}>
          <TextArea rows={2} value={live.reason} onChange={live.onReason} maxLength={300} />
        </FormField>
      )}
      <Text size="sm" tone="secondary" as="p">
        {`Worked here ${formatDate(new Date(`${p.joinedOn}T00:00:00`))} to ${formatDate(new Date(`${p.exitedOn}T00:00:00`))} as ${p.employeeCode}${p.exitType ? ` (${p.exitType.replace(/_/g, ' ')})` : ''}, a break of ${plural(p.breakMonths, 'month')}. A new employment opens on the existing record.`}
      </Text>
    </Card>
  );
}

/** Rehire impact preview (YX-LC-18): policy defaults, per-rehire override with a reason. */
export function RehireImpact({ overridden = false, live }: { overridden?: boolean; live?: LiveRehireImpact }) {
  if (live) return <LiveRehireImpactCard live={live} />;
  return <SampleRehireImpact overridden={overridden} />;
}

function SampleRehireImpact({ overridden }: { overridden: boolean }) {
  const [rows, setRows] = useState(REHIRE_OPTIONS.map((r, i) => (overridden && i === 3 ? { ...r, choice: 'Break counted' } : r)));
  const changed = rows.filter((r) => r.choice !== r.result);
  return (
    <Card title="Rehire impact preview">
      <Text size="sm" tone={changed.length ? 'warning' : 'secondary'} as="p">
        {changed.length === 0 ? 'Everything follows company policy.' : `${changed.length} ${changed.length === 1 ? 'option differs' : 'options differ'} from company policy. Give a reason below.`}
      </Text>
      <PlainTable
        label="Rehire impact preview"
        columns={[
          { key: 'option', header: 'Option', rowHeader: true, cell: (r: (typeof rows)[number]) => <span className="yx-ppl__row">{r.option}{r.choice !== r.result && <Badge tone="warning">Changed</Badge>}</span> },
          { key: 'policy', header: 'Company policy', cell: (r: (typeof rows)[number]) => r.policy },
          { key: 'choice', header: 'For this rehire', cell: (r: (typeof rows)[number]) => <Select aria-label={`${r.option} for this rehire`} size="sm" options={r.choices.map((c) => ({ value: c, label: c }))} value={r.choice} onChange={(v) => setRows((xs) => xs.map((x) => (x.option === r.option ? { ...x, choice: v ?? x.choice } : x)))} /> },
        ]}
        rows={rows}
        getRowId={(r) => r.option}
      />
      {changed.length > 0 && (
        <FormField label="Reason for changing the policy default" required error={overridden ? 'Enter a reason. Overrides are audited.' : null}>
          <TextArea rows={2} defaultValue="" />
        </FormField>
      )}
      <Text size="sm" tone="secondary" as="p">
        Suresh left on 14 Feb 2025 (resignation, rehire-eligible). A new employment opens on the existing record.
      </Text>
    </Card>
  );
}

/** A row of the queue: the sample offers, or a live accepted offer. */
export type ReadyRow = Ready & { live?: { offerId: string; email: string; internal: boolean } };

/** The live app's queue (design audit step 3). */
export interface LiveReady {
  state: 'ready' | 'loading' | 'error' | 'no-access';
  onRetry: () => void;
  today: Date;
  places: JoinerPlaces;
  /** rehire: the choices that differ from the company policy (an ex-employee), each with the reason. */
  onCreate: (row: ReadyRow, input: Omit<JoinerInput, 'email' | 'phone'>, rehire?: Record<string, { value: string; reason: string }>) => Promise<void>;
  /** PPL-12: the rehire impact for an ex-employee's offer, for the entity and joining day chosen in the drawer. */
  onRehirePreview?: (row: ReadyRow, legalEntityId: string, joiningOn: string) => Promise<RehireView>;
  /** A current employee moves by a job change, never onboarding. */
  onJobChange: () => void;
}

// PPL-12
export function ReadyToOnboardQueue({ rows, defaultOpenId, overridden, live }: { rows: ReadyRow[]; defaultOpenId?: string; overridden?: boolean; live?: LiveReady }) {
  const [openId, setOpenId] = useState<string | null>(defaultOpenId ?? null);
  const open = rows.find((r) => r.id === openId);
  const narrow = useNarrow();
  const today = live?.today ?? TODAY;
  const cols: TableColumn<ReadyRow>[] = [
    { key: 'name', header: 'Joiner', type: 'person', value: (r) => r.name, person: (r) => ({ name: r.name, secondary: [r.role, r.dept].filter(Boolean).join(' · ') }), width: 260 },
    { key: 'joining', header: 'Joins', type: 'date', value: (r) => r.joining, render: (r) => <JoinsCell date={r.joining} today={today} />, width: 190 },
    { key: 'personType', header: 'Person type', value: (r) => r.personType, render: (r) => <TypeCell row={r} />, groupable: true, width: 240 },
    { key: 'source', header: 'From', value: (r) => r.source, width: 190, optional: true },
    { key: 'location', header: 'Location', value: (r: ReadyRow) => r.location, width: 150, optional: true } as TableColumn<ReadyRow>,
    { key: 'offerAccepted', header: 'Offer accepted', type: 'date', value: (r) => r.offerAccepted, width: 140, optional: true },
  ];
  const action = (r: ReadyRow) =>
    r.live?.internal ? (
      <Button size="sm" onClick={live?.onJobChange}>
        Job change
      </Button>
    ) : (
      <Button size="sm" icon={UserPlus} onClick={() => setOpenId(r.id)}>
        Create employee
      </Button>
    );
  const empty = (
    <EmptyState
      title="No accepted offers are waiting"
      description="Entities set to automatic hand-off create the employee when the offer is accepted, so their joiners go straight to the Onboarding board."
      action={live ? undefined : <Button>Change hand-off setting</Button>}
    />
  );
  return (
    <PeopleFrame active="Ready to onboard">
      <PageHeader title="Ready to onboard" description="Accepted offers whose employee isn't created yet, soonest joining first. Create the employee to start pre-boarding; the person type decides the path." />
      {live?.state === 'no-access' ? (
        <NoAccessState what="the accepted offers" grantedBy="your HR admin" />
      ) : live?.state === 'error' ? (
        <ErrorState title="We couldn't load the accepted offers" description="Check your connection and try again." onRetry={live.onRetry} />
      ) : live?.state === 'loading' ? (
        <ListSkeleton label="Loading accepted offers" />
      ) : narrow ? (
        rows.length === 0 ? (
          empty
        ) : (
          <ul className="yx-ppl__cards" aria-label="Ready to onboard">
            {[...rows].sort((a, b) => a.joining.getTime() - b.joining.getTime()).map((r) => (
              <li key={r.id} className="yx-ppl__rcard">
                <span className="yx-ppl__rcard-name">{r.name}</span>
                <span className="yx-ppl__sub">{[r.role, r.location].filter(Boolean).join(' · ')}</span>
                <span className="yx-ppl__row">
                  <TypeCell row={r} />
                </span>
                <JoinsCell date={r.joining} today={today} />
                {action(r)}
              </li>
            ))}
          </ul>
        )
      ) : (
        <DataTable
          defaultSort={{ key: 'joining', dir: 'asc' }}
          defaultColumnState={{ hidden: ['offerAccepted'] }}
          label="Ready to onboard"
          columns={cols}
          rows={rows}
          getRowId={(r) => r.id}
          onRowClick={(r) => !r.live?.internal && setOpenId(r.id)}
          activeRowId={openId}
          rowButtons={action}
          // Open offer and Mark reneged: no live action for an accepted offer yet (left out).
          rowActions={
            live
              ? undefined
              : () => (
                  <>
                    <MenuItem>Open offer</MenuItem>
                    <MenuItem>Mark reneged</MenuItem>
                  </>
                )
          }
          empty={empty}
        />
      )}
      {live ? (
        open && <CreateFromOffer row={open} live={live} onClose={() => setOpenId(null)} />
      ) : (
        <Drawer
          open={!!open}
          onOpenChange={(o) => !o && setOpenId(null)}
          size="lg"
          title={`Create employee: ${open?.name ?? ''}`}
          subtitle={open ? `${open.personType} · ${open.source}${open.note ? ` · ${open.note}` : ''}` : undefined}
          footer={
            <>
              <Button onClick={() => setOpenId(null)}>Cancel</Button>
              <Button variant="primary">Create and start pre-boarding</Button>
            </>
          }
        >
          {open && (
            <div className="yx-ppl__stack yx-ppl__drawer-body">
              {/* From the offer, read-only: check before creating. */}
              <dl className="yx-ppl__dl">
                <div className="yx-ppl__dl-row"><dt>Name</dt><dd>{open.name}</dd></div>
                <div className="yx-ppl__dl-row"><dt>Role</dt><dd>{open.role}</dd></div>
                <div className="yx-ppl__dl-row"><dt>Department</dt><dd>{open.dept}</dd></div>
                <div className="yx-ppl__dl-row"><dt>Location</dt><dd>{open.location}</dd></div>
                <div className="yx-ppl__dl-row"><dt>Legal entity</dt><dd>{open.entity}</dd></div>
                <div className="yx-ppl__dl-row"><dt>Manager</dt><dd>{open.manager}</dd></div>
                <div className="yx-ppl__dl-row">
                  <dt>Employee code</dt>
                  <dd className="yx-mono">{open.personType === 'Ex-employee rehire' ? 'Reuses KF-0077' : 'KF-0249 (next in series)'}</dd>
                </div>
              </dl>
              <div className="yx-ppl__form">
                <FormField label="Joining date" required helper="Pre-filled from the offer. Tasks are scheduled from this date.">
                  <DatePicker value={open.joining} onChange={() => {}} />
                </FormField>
                <FormField label="Onboarding template" required helper="Chosen from the location. You can change it.">
                  <Select
                    options={[{ value: 'plant', label: 'Plant staff · Hosur (13 tasks)' }, { value: 'office', label: 'Office staff (11 tasks)' }]}
                    value={open.location === 'Hosur plant' ? 'plant' : 'office'}
                    onChange={() => {}}
                  />
                </FormField>
              </div>
              {open.personType === 'Ex-employee rehire' && <RehireImpact overridden={overridden} />}
              <InlineAlert tone="info">An appointment letter task is added for HR, due by the joining date. It can&apos;t be removed.</InlineAlert>
            </div>
          )}
        </Drawer>
      )}
    </PeopleFrame>
  );
}

const dayKeyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Live: the offer's facts, then where the joiner works (the offer does not say), then create. */
function CreateFromOffer({ row, live, onClose }: { row: ReadyRow; live: LiveReady; onClose: () => void }) {
  const places = live.places;
  const [first, ...rest] = row.name.split(' ');
  const [date, setDate] = useState<Date | null>(row.joining);
  const [entity, setEntity] = useState<string | null>(places.entities.length === 1 ? places.entities[0].value : null);
  const [location, setLocation] = useState<string | null>(null);
  const [dept, setDept] = useState<string | null>(null);
  const [desig, setDesig] = useState<string | null>(null);
  const [type, setType] = useState<string | null>(null);
  const [manager, setManager] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  // PPL-12: an ex-employee's rehire impact, once the entity and day are known (the policy is per legal entity).
  const rehire = row.personType === 'Ex-employee rehire' && live.onRehirePreview ? live.onRehirePreview : null;
  // The page passes new functions and rows on each render; the preview is asked again only when the entity or day moves.
  const ask = useRef({ rehire, row });
  ask.current = { rehire, row };
  const hasRehire = Boolean(rehire);
  const [preview, setPreview] = useState<{ key: string; view: RehireView | null; error: string | null } | null>(null);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [why, setWhy] = useState('');
  const previewKey = entity && date ? `${entity}|${dayKeyOf(date)}` : null;
  useEffect(() => {
    const { rehire: get, row: r } = ask.current;
    if (!get || !previewKey) return;
    let gone = false;
    const [e, d] = previewKey.split('|');
    get(r, e, d).then(
      (view) => !gone && (setPreview({ key: previewKey, view, error: null }), setChoices(Object.fromEntries(view.options.map((o) => [o.key, o.value])))),
      (err) => !gone && setPreview({ key: previewKey, view: null, error: err instanceof Error ? err.message : 'The rehire impact could not be worked out.' }),
    );
    return () => void (gone = true);
  }, [hasRehire, previewKey]);
  const view = preview?.key === previewKey ? preview.view : null;
  const changed = view ? view.options.filter((o) => choices[o.key] !== o.policy) : [];
  const missing = { date: !date, entity: !entity, location: !location, why: changed.length > 0 && why.trim().length < 3 };
  const create = async () => {
    setTried(true);
    if (missing.date || missing.entity || missing.location || missing.why) {
      // The first field with an error takes the cursor.
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[role="dialog"] .yx-field[data-invalid] :is(input, textarea, button)')?.focus());
      return;
    }
    setBusy(true);
    setFailed(null);
    try {
      const overrides = changed.length ? Object.fromEntries(changed.map((o) => [o.key, { value: choices[o.key], reason: why.trim() }])) : undefined;
      await live.onCreate(row, { givenName: first, familyName: rest.join(' ') || null, joiningOn: dayKeyOf(date!), legalEntityId: entity!, locationId: location!, departmentId: dept, designationId: desig, employmentTypeId: type, managerEmployeeId: manager }, overrides);
      onClose();
    } catch (e) {
      setFailed(e instanceof Error ? e.message : 'The joiner was not created. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Drawer
      open
      onOpenChange={(o) => !o && onClose()}
      size="lg"
      title={`Create employee: ${row.name}`}
      subtitle={`${row.personType} · ${row.source}${row.note ? ` · ${row.note}` : ''}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} onClick={() => void create()}>
            Create and start pre-boarding
          </Button>
        </>
      }
    >
      <div className="yx-ppl__stack yx-ppl__drawer-body">
        {failed && <InlineAlert tone="danger" title={failed} />}
        <dl className="yx-ppl__dl">
          <div className="yx-ppl__dl-row"><dt>Name</dt><dd>{row.name}</dd></div>
          <div className="yx-ppl__dl-row"><dt>Role</dt><dd>{row.role}</dd></div>
          <div className="yx-ppl__dl-row"><dt>Email</dt><dd>{row.live?.email}</dd></div>
          <div className="yx-ppl__dl-row"><dt>Start date in the offer</dt><dd>{formatDate(row.joining)}</dd></div>
        </dl>
        <div className="yx-ppl__form">
          <FormField id="ro-date" label="Joining date" required helper="Pre-filled from the offer. Tasks are scheduled from this date." error={tried && missing.date ? 'Choose the joining day.' : null}>
            <DatePicker value={date} onChange={setDate} aria-label="Joining date" />
          </FormField>
          <FormField id="ro-entity" label="Legal entity" required error={tried && missing.entity ? 'Choose the legal entity.' : null}>
            <Select aria-label="Legal entity" value={entity} onChange={(x) => (setEntity(x), setLocation(null))} options={places.entities} />
          </FormField>
          <FormField id="ro-location" label="Location" required helper={entity ? undefined : 'Choose the legal entity first.'} error={tried && missing.location ? 'Choose the location.' : null}>
            <Select aria-label="Location" value={location} onChange={setLocation} options={places.locations.filter((l) => l.entityId === entity)} disabled={!entity} />
          </FormField>
          <FormField id="ro-dept" label="Department" optional>
            <Select aria-label="Department" value={dept} onChange={setDept} options={places.departments} clearable searchable />
          </FormField>
          <FormField id="ro-desig" label="Designation" optional>
            <Select aria-label="Designation" value={desig} onChange={setDesig} options={places.designations} clearable searchable />
          </FormField>
          <FormField id="ro-type" label="Employment type" optional>
            <Select aria-label="Employment type" value={type} onChange={setType} options={places.employmentTypes} clearable />
          </FormField>
          <FormField id="ro-manager" label="Manager" optional helper="They see the joiner under Joining soon and get the manager's tasks.">
            <Select aria-label="Manager" value={manager} onChange={setManager} options={places.managers} clearable searchable />
          </FormField>
        </div>
        {row.personType === 'Ex-employee rehire' &&
          (!rehire ? (
            <InlineAlert tone="info" title="Worked here before">
              After you create the joiner, choose the rehire options (code, PF, service, leave) on their checklist.
            </InlineAlert>
          ) : !previewKey ? (
            <InlineAlert tone="info" title="Worked here before">Choose the legal entity and joining date to see the rehire impact.</InlineAlert>
          ) : preview?.key === previewKey && preview.error ? (
            <InlineAlert tone="warning" title="The rehire impact could not be worked out">{`${preview.error} You can still create the joiner and choose the rehire options on their checklist.`}</InlineAlert>
          ) : view ? (
            <RehireImpact live={{ view, values: choices, onChange: (k, v) => setChoices((c) => ({ ...c, [k]: v })), reason: why, onReason: setWhy, reasonError: tried && missing.why ? 'Enter a reason. Changes from the policy are recorded.' : null }} />
          ) : (
            <ListSkeleton label="Working out the rehire impact" />
          ))}
      </div>
    </Drawer>
  );
}

/** Joins column: date plus "in 5 days"; within a week it is flagged. */
export function JoinsCell({ date, today = TODAY }: { date: Date; today?: Date }) {
  const n = daysBetween(today, date);
  const soon = n <= 7;
  return (
    <span className="yx-ppl__row">
      {formatDate(date)}
      <Badge tone={soon ? 'warning' : 'neutral'}>{n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`}</Badge>
    </span>
  );
}

/** Person type badge, with the one fact that matters for it (when they left, where they were deployed). */
function TypeCell({ row }: { row: Ready }) {
  return (
    <span className="yx-ppl__type">
      <Badge tone={row.personType === 'New person' ? 'neutral' : 'info'}>{row.personType}</Badge>
      {row.note && <span className="yx-ppl__sub">{row.note}</span>}
    </span>
  );
}

/* ================================================================== PPL-13 journey record */

export type JourneyView = 'hr' | 'it' | 'mgr' | 'hire';
const VIEW_OWNERS: Record<JourneyView, JourneyTask['owner'][] | null> = { hr: null, it: ['IT'], mgr: ['Manager', 'Buddy'], hire: ['New hire'] };

// PPL-13
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const whenText = (offset: number) => (offset === 0 ? 'on joining day' : offset < 0 ? `${plural(-offset, 'day')} before joining` : `${plural(offset, 'day')} after joining`);
/** What the new hire's own tasks say on the button. */
const HIRE_ACTION: Record<string, string> = { t2: 'Upload proofs', t6: 'Fill Form 11 and Form 2' };
const PHASES: { id: string; title: string; test: (t: JourneyTask) => boolean }[] = [
  { id: 'before', title: 'Before joining', test: (t) => t.offset < 0 },
  { id: 'day', title: 'Joining day', test: (t) => t.offset === 0 },
  { id: 'after', title: 'After joining', test: (t) => t.offset > 0 },
];

/** The joiner shown on the journey record (Kavya Reddy, Quality, Hosur plant). */
const KAVYA = { name: 'Kavya Reddy', role: 'Quality Inspector', location: 'Hosur plant', manager: 'Divya Menon', buddy: 'Lakshmi Gowda' };

/** The live app's checklist (design audit step 3): any journey (onboarding, leaving, life events), its tasks in phases. */
export interface LiveJourney {
  state: 'ready' | 'loading' | 'error' | 'no-access' | 'not-found';
  onRetry: () => void;
  journey: LiveJourneyData | null;
  /** The joiner's role, place and people, when the journey is an onboarding HR runs. */
  joiner?: { role: string | null; location: string; manager: string | null; buddy: string | null } | null;
  actions: TaskActions;
  /** HR on a joiner still waiting to join: Change status (PPL-15). */
  preboard?: LivePreboardAction;
  /** Joiner details and actions (forms, checks, joined, rehire options, buddy), shown under the tasks. */
  children?: ReactNode;
}

const LIVE_PHASE_WORD: Record<LiveJourneyData['kind'], [string, string, string]> = {
  onboarding: ['Before joining', 'Joining day', 'After joining'],
  offboarding: ['Before the last day', 'Last working day', 'After leaving'],
  new_manager: ['Before the start', 'First day', 'After the start'],
  transfer: ['Before the move', 'Moving day', 'After the move'],
  parental_leave: ['Before the leave', 'First day of leave', 'After the leave starts'],
  return_to_work: ['Before the return', 'Return day', 'After the return'],
};
const LIVE_ANCHOR: Record<LiveJourneyData['kind'], string> = { onboarding: 'joins', offboarding: 'leaves', new_manager: 'manages from', transfer: 'moves', parental_leave: 'leave from', return_to_work: 'back on' };
const LIVE_ANCHOR_PAST: Record<LiveJourneyData['kind'], string> = { onboarding: 'joined', offboarding: 'left', new_manager: 'managing since', transfer: 'moved', parental_leave: 'leave from', return_to_work: 'back since' };
/** PPL-15: why a joiner's checklist was cancelled, as the header's badge says it. */
const CANCEL_OUTCOME: Record<string, string> = { reneged: 'reneged', withdrawn: 'offer withdrawn', did_not_join: 'did not join' };
const LIVE_TITLE: Record<LiveJourneyData['kind'], string> = { onboarding: 'onboarding', offboarding: 'leaving', new_manager: 'new manager', transfer: 'transfer', parental_leave: 'parental leave', return_to_work: 'return to work' };
const liveWhen = (offset: number, kind: LiveJourneyData['kind']) => {
  const [before, day, after] = LIVE_PHASE_WORD[kind];
  return offset === 0 ? `on ${day.toLowerCase()}` : offset < 0 ? `${plural(-offset, 'day')} ${before.toLowerCase()}` : `${plural(offset, 'day')} ${after.toLowerCase()}`;
};

function LiveJourneyRecord({ live, today }: { live: LiveJourney; today: Date }) {
  const j = live.journey;
  const [ask, setAsk] = useState<TaskAsk | null>(null);
  const [changing, setChanging] = useState(Boolean(live.preboard?.open));
  const fromKey = (iso: string) => new Date(`${iso}T00:00:00`);
  if (live.state !== 'ready' || !j)
    return (
      <PeopleFrame active="Onboarding board">
        {live.state === 'no-access' ? (
          <NoAccessState what="this checklist" grantedBy="your HR admin" />
        ) : live.state === 'error' ? (
          <ErrorState title="We couldn't load this checklist" description="Check your connection and try again." onRetry={live.onRetry} />
        ) : live.state === 'not-found' ? (
          <EmptyState title="Not found" description="This checklist doesn't exist or you can't open it." />
        ) : (
          <ListSkeleton label="Loading the checklist" />
        )}
      </PeopleFrame>
    );
  const anchor = fromKey(j.anchorOn);
  const tasks = j.tasks.filter((t) => t.status !== 'cancelled');
  const done = (t: (typeof tasks)[number]) => t.status === 'done' || t.status === 'skipped';
  const late = tasks.filter((t) => t.overdue);
  const letterLate = late.find((t) => t.locked && t.kind === 'letter');
  const words = LIVE_PHASE_WORD[j.kind];
  const phases = [
    { id: 'before', title: words[0], test: (o: number) => o < 0 },
    { id: 'day', title: words[1], test: (o: number) => o === 0 },
    { id: 'after', title: words[2], test: (o: number) => o > 0 },
  ];
  const rowOf = (t: (typeof tasks)[number]) => taskRow(t, liveWhen(t.dueOffsetDays, j.kind), taskButtons(t, setAsk, { manage: j.canManage, actions: live.actions }));
  const daysLeft = daysBetween(today, anchor);
  const kindTitle = LIVE_TITLE[j.kind];
  const where = [live.joiner?.role, live.joiner?.location].filter(Boolean).join(' · ');
  const doneCount = tasks.filter(done).length;
  const cancelled = j.status === 'cancelled';
  // "joined" only once the joiner is marked joined; a passed joining day without it is "was due to join".
  const notJoined = j.kind === 'onboarding' && Boolean(j.joiner) && !j.joiner!.joined;
  const when = cancelled
    ? `${j.kind === 'onboarding' ? 'was to join' : LIVE_ANCHOR[j.kind]} ${formatDate(anchor)}`
    : daysLeft < 0
      ? notJoined
        ? `was due to join ${formatDate(anchor)} (${plural(-daysLeft, 'day')} ago)`
        : `${LIVE_ANCHOR_PAST[j.kind]} ${formatDate(anchor)}`
      : `${LIVE_ANCHOR[j.kind]} ${formatDate(anchor)} (${daysLeft === 0 ? 'today' : `in ${plural(daysLeft, 'day')}`})`;
  const outcome = j.joiner?.outcome ? CANCEL_OUTCOME[j.joiner.outcome] : null;
  return (
    <PeopleFrame active="Onboarding board">
      <ObjectHeader
        name={`${j.person} · ${kindTitle}`}
        avatarName={j.person}
        person
        secondary={`${where ? `${where} · ` : ''}${when}`}
        status={cancelled ? <Badge tone="neutral">{outcome ? `Cancelled: ${outcome}` : 'Cancelled'}</Badge> : <ProgressRing value={j.progress} label={kindTitle} />}
        facts={[
          { label: 'Template', value: j.template },
          ...(live.joiner?.buddy ? [{ label: 'Buddy', value: live.joiner.buddy }] : []),
          ...(live.joiner?.manager ? [{ label: 'Manager', value: live.joiner.manager }] : j.owner ? [{ label: 'Run by', value: j.owner }] : []),
          ...(cancelled ? [] : [{ label: 'Tasks done', value: `${doneCount} of ${tasks.length}` }]),
        ]}
        // Add task: no way to add a one-off task to a running checklist yet (left out).
        actions={j.canManage && j.status === 'active' && live.preboard ? <Button onClick={() => setChanging(true)}>Change status</Button> : undefined}
      />
      {j.status !== 'active' && <InlineAlert tone="info">{j.status === 'done' ? 'This checklist is complete.' : 'This checklist was cancelled.'}</InlineAlert>}
      {letterLate && j.canManage && (
        <InlineAlert tone="danger" title={`${letterLate.title} is overdue`} actions={live.actions.onIssueLetter ? <Button size="sm" icon={FileText} onClick={() => setAsk({ kind: 'letter', task: letterLate })}>Issue letter</Button> : undefined}>
          Due {formatDate(fromKey(letterLate.dueOn))}. It is required by law.
        </InlineAlert>
      )}
      {late.length > 0 && !letterLate && j.canManage && <InlineAlert tone="warning">{plural(late.length, 'task is', 'tasks are')} past the due date.</InlineAlert>}
      {j.ownTasksOnly ? (
        <Text as="p" className="yx-ppl__muted">You see the {plural(tasks.length, 'task')} you own. HR sees all {j.taskTotal ?? tasks.length}.</Text>
      ) : (
        !j.canManage && <Text as="p" className="yx-ppl__muted">You can do the tasks that have a button. HR runs the rest.</Text>
      )}
      <div className="yx-ppl__phases">
        {phases.map((ph) => {
          const items = tasks.filter((t) => ph.test(t.dueOffsetDays));
          if (!items.length) return null;
          const open = items.filter((t) => !done(t));
          const closed = items.filter(done);
          return (
            <section key={ph.id} aria-labelledby={`phase-${ph.id}`}>
              <div className="yx-ppl__phase-head">
                <h2 className="yx-ppl__phase-title" id={`phase-${ph.id}`}>
                  {ph.title}
                </h2>
                <Text size="sm" tone="secondary">
                  {closed.length} of {items.length} done
                </Text>
              </div>
              {open.length > 0 && <StatusChecklist label={`${ph.title}: open tasks`} rows={open.map(rowOf)} today={today} />}
              {closed.length > 0 && (
                <details className="yx-ppl__done-fold">
                  <summary>Done ({closed.length})</summary>
                  <StatusChecklist label={`${ph.title}: done tasks`} rows={closed.map(rowOf)} today={today} />
                </details>
              )}
            </section>
          );
        })}
      </div>
      {live.children}
      {ask && <TaskDialog ask={ask} actions={live.actions} onClose={() => setAsk(null)} />}
      {changing && live.preboard && <PreboardingActionDrawer who={j.person} live={live.preboard} onClose={() => setChanging(false)} />}
    </PeopleFrame>
  );
}

export function JourneyRecord({ tasks, joining, today, view = 'hr', live }: { tasks: JourneyTask[]; joining: Date; today: Date; view?: JourneyView; live?: LiveJourney }) {
  if (live) return <LiveJourneyRecord live={live} today={today} />;
  const owners = VIEW_OWNERS[view];
  const mine = owners ? tasks.filter((t) => owners.includes(t.owner)) : tasks;
  const progress = journeyProgress(tasks);
  const late = overdueTasks(tasks, joining, today);
  const letterLate = late.find((t) => t.locked);
  const titleOf = (id?: string) => tasks.find((t) => t.id === id)?.title;
  const canAct = (t: JourneyTask) => view === 'hr' || owners?.includes(t.owner);
  const actionFor = (t: JourneyTask) => {
    if (t.status === 'done' || !canAct(t)) return undefined;
    // The legal letter completes only when it is actually issued.
    if (t.locked) return <Button size="sm" icon={FileText}>Issue letter</Button>;
    if (t.status === 'blocked') return <WaitingDone why={t.waitsFor ? `This task waits for: ${titleOf(t.waitsFor)}. Finish that first.` : undefined} />;
    if (view === 'hire' && t.owner === 'New hire') return <Button size="sm">{HIRE_ACTION[t.id] ?? 'Open'}</Button>;
    return <Button size="sm">Mark done</Button>;
  };
  const rowOf = (t: JourneyTask): ChecklistRow => ({
    id: t.id,
    title: (
      <span className="yx-ppl__row">
        {t.title}
        {t.locked && (
          <Badge tone="neutral">
            <Icon icon={Lock} size="sm" /> Required by law
          </Badge>
        )}
      </span>
    ),
    owner: t.owner,
    due: taskDue(joining, t),
    when: whenText(t.offset),
    status: t.status === 'done' ? 'Done' : t.status === 'blocked' ? 'Blocked' : 'Pending',
    note: t.status === 'blocked' && t.waitsFor ? `Waiting for: ${titleOf(t.waitsFor)}` : undefined,
    action: actionFor(t),
  });
  const persona: Persona = view === 'hire' ? 'emp' : view === 'mgr' ? 'mgr' : 'hr';
  const daysLeft = daysBetween(today, joining);
  return (
    <PeopleFrame active="Onboarding board" persona={persona}>
      <ObjectHeader
        name={view === 'hire' ? 'Your onboarding' : `${KAVYA.name} · onboarding`}
        avatarName={KAVYA.name}
        person
        secondary={`${KAVYA.role} · ${KAVYA.location} · joins ${formatDate(joining)} (${daysLeft <= 0 ? 'today' : `in ${plural(daysLeft, 'day')}`})`}
        status={<ProgressRing value={progress} label="Onboarding" />}
        facts={[
          { label: 'Template', value: 'Plant staff · Hosur' },
          { label: 'Buddy', value: KAVYA.buddy },
          { label: 'Manager', value: KAVYA.manager },
          { label: 'Tasks done', value: `${tasks.filter((t) => t.status === 'done').length} of ${tasks.length}` },
        ]}
        actions={view === 'hr' ? <Button icon={Plus}>Add task</Button> : undefined}
      />
      {letterLate && view === 'hr' && (
        <InlineAlert tone="danger" title="Appointment letter is overdue" actions={<Button size="sm" icon={FileText}>Issue letter</Button>}>
          Due {formatDate(taskDue(joining, letterLate))}. A compliance alert went to HR and it shows in payroll pre-flight.
        </InlineAlert>
      )}
      {late.length > 0 && !letterLate && view === 'hr' && <InlineAlert tone="warning">{plural(late.length, 'task is', 'tasks are')} past the due date. Owners got a reminder.</InlineAlert>}
      {view !== 'hr' && <Text as="p" className="yx-ppl__muted">You see the {mine.length} tasks you own. HR sees all {tasks.length}.</Text>}
      <div className="yx-ppl__phases">
        {PHASES.map((ph) => {
          const items = mine.filter(ph.test);
          if (!items.length) return null;
          const open = items.filter((t) => t.status !== 'done');
          const done = items.filter((t) => t.status === 'done');
          return (
            <section key={ph.id} aria-labelledby={`phase-${ph.id}`}>
              <div className="yx-ppl__phase-head">
                <h2 className="yx-ppl__phase-title" id={`phase-${ph.id}`}>
                  {ph.title}
                </h2>
                <Text size="sm" tone="secondary">
                  {done.length} of {items.length} done
                </Text>
              </div>
              {open.length > 0 && <StatusChecklist label={`${ph.title}: open tasks`} rows={open.map(rowOf)} today={today} />}
              {done.length > 0 && (
                <details className="yx-ppl__done-fold">
                  <summary>Done ({done.length})</summary>
                  <StatusChecklist label={`${ph.title}: done tasks`} rows={done.map(rowOf)} today={today} />
                </details>
              )}
            </section>
          );
        })}
      </div>
    </PeopleFrame>
  );
}

/* ================================================================== PPL-14 batches */

type Batch = (typeof BATCHES)[number];
/** A batch row, sample or live: offers issued, members still on a letter of intent, the waiting members' open tasks. */
export type BatchRow = Batch;

/** The live app's batches (design audit step 3). */
export interface LiveBatches {
  state: 'ready' | 'loading' | 'error' | 'no-access';
  onRetry: () => void;
  today: Date;
  /** Members of each batch, for "Open batch". */
  members: Record<string, { id: string; name: string; status: string; joiningOn: Date }[]>;
  /** Batches the viewer may change (company-wide, or a legal-entity scope on the batch's entity); the rest are read-only. */
  manageable: string[];
  /** Only when the viewer may create a batch in at least one legal entity. */
  onNew?: () => void;
  onEdit?: (id: string) => void;
  onAddMembers?: (id: string) => void;
  onLetters?: (id: string) => void;
  /** Moves the batch, its touchpoints and every waiting member (with their checklist) to a new day; `notify` emails them. */
  onChangeDate?: (id: string, date: Date, reason: string, notify: boolean) => Promise<void>;
  children?: ReactNode;
}

// PPL-14
export function PreboardingBatches({ rows, defaultChangeId, defaultDate, live }: { rows: BatchRow[]; defaultChangeId?: string; defaultDate?: Date; live?: LiveBatches }) {
  const [changeId, setChangeId] = useState<string | null>(defaultChangeId ?? null);
  const { say } = useSay();
  const [openId, setOpenId] = useState<string | null>(null);
  const [newDate, setNewDate] = useState<Date | null>(defaultDate ?? rows.find((b) => b.id === defaultChangeId)?.joining ?? null);
  const [notify, setNotify] = useState(true);
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const narrow = useNarrow();
  const today = live?.today ?? TODAY;
  const target = rows.find((b) => b.id === changeId);
  const opened = rows.find((b) => b.id === openId);
  const shift = target && newDate ? daysBetween(target.joining, newDate) : 0;
  // Only members still waiting to join move (live: from the member list; the sample: every member).
  const waiting = target ? (live ? (live.members[target.id] ?? []).filter((m) => m.status === 'invited').length : target.members) : 0;
  const openChange = (b: Batch) => {
    setChangeId(b.id);
    setNewDate(b.joining);
    setReason('');
    setNotify(true);
    setTried(false);
    setFailed(null);
  };
  const cols: TableColumn<Batch>[] = [
    {
      key: 'name',
      header: 'Batch',
      value: (r) => r.name,
      render: (r) => (
        <span className="yx-ppl__type">
          <span>{r.name}</span>
          <span className="yx-ppl__sub">{r.entity}</span>
        </span>
      ),
      width: 220,
    },
    { key: 'joining', header: 'Joins', type: 'date', value: (r) => r.joining, render: (r) => <JoinsCell date={r.joining} today={today} />, width: 195 },
    { key: 'offers', header: 'Offers issued', value: (r) => r.offers, render: (r) => <OffersCell row={r} />, width: 175 },
    { key: 'completion', header: 'Progress', type: 'number', value: (r) => r.completion, render: (r) => <Meter value={r.completion} max={100} label={`${r.name} pre-boarding done`} valueText={`${r.completion}%`} warnAt={101} dangerAt={101} />, width: 140 },
    { key: 'entity', header: 'Legal entity', value: (r) => r.entity, width: 260 },
  ];
  // A location or team scope reads its own joiners' batches but never changes a batch (the API refuses it).
  const may = (r: Batch) => !live || live.manageable.includes(r.id);
  const action = (r: Batch) =>
    may(r) && (!live || (live.onChangeDate && daysBetween(today, r.joining) >= 0)) ? (
      <Button size="sm" icon={CalendarClock} onClick={() => openChange(r)}>
        Change date
      </Button>
    ) : null;
  // The same menu in the design and live; the sample's items do nothing.
  const menu = (r: Batch) => (
    <>
      <MenuItem onSelect={() => live && setOpenId(r.id)}>Open batch</MenuItem>
      {may(r) && (!live || live.onEdit) && <MenuItem onSelect={() => live?.onEdit?.(r.id)}>Rename or add touchpoints</MenuItem>}
      {may(r) && (!live || live.onAddMembers) && <MenuItem onSelect={() => live?.onAddMembers?.(r.id)}>Add joiners</MenuItem>}
      {may(r) && (!live || live.onLetters) && r.members > 0 && <MenuItem onSelect={() => live?.onLetters?.(r.id)}>Send letters of intent</MenuItem>}
    </>
  );
  const newBatch = live ? live.onNew : () => {};
  const empty = <EmptyState title="No batches yet" description="Create a batch for campus hires who join together." action={newBatch ? <Button onClick={newBatch}>New batch</Button> : undefined} />;
  const sorted = [...rows].sort((a, b) => a.joining.getTime() - b.joining.getTime());
  const dateError = tried && shift === 0 ? 'Choose a day other than the current joining date.' : null;
  const reasonError = tried && shift !== 0 && reason.trim().length < 3 ? 'Say why the batch joining day moves.' : null;
  // Move stays enabled: a click with something missing says what under the field and puts the cursor there.
  const save = async () => {
    setTried(true);
    if (!target || !newDate || shift === 0 || reason.trim().length < 3) {
      requestAnimationFrame(() => document.getElementById(shift === 0 ? 'bt-move-on' : 'bt-move-why')?.focus());
      return;
    }
    if (!live?.onChangeDate) return setChangeId(null);
    setBusy(true);
    setFailed(null);
    try {
      await live.onChangeDate(target.id, newDate, reason.trim(), notify && waiting > 0);
      setChangeId(null);
    } catch (e) {
      setFailed(e instanceof Error ? e.message : 'The date was not changed. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <PeopleFrame active="Batches">
      <PageHeader title="Pre-boarding batches" description="Campus hires who join on the same date. Change a batch's date and every member's open tasks move with it." actions={newBatch && rows.length > 0 ? <Button variant="primary" icon={Plus} onClick={newBatch}>New batch</Button> : undefined} />
      {live?.state === 'no-access' ? (
        <NoAccessState what="the batches" grantedBy="your HR admin" />
      ) : live?.state === 'error' ? (
        <ErrorState title="We couldn't load the batches" description="Check your connection and try again." onRetry={live.onRetry} />
      ) : live?.state === 'loading' ? (
        <ListSkeleton label="Loading batches" />
      ) : narrow ? (
        rows.length === 0 ? (
          empty
        ) : (
          <ul className="yx-ppl__cards" aria-label="Batches">
            {sorted.map((r) => (
              <li key={r.id} className="yx-ppl__rcard">
                <span className="yx-ppl__rcard-name">{r.name}</span>
                <span className="yx-ppl__sub">
                  {r.entity} · {plural(r.members, 'member')}
                </span>
                <JoinsCell date={r.joining} today={today} />
                <OffersCell row={r} suffix=" offers issued" />
                <Meter value={r.completion} max={100} label={`${r.name} pre-boarding done`} valueText={`${r.completion}% pre-boarding done`} warnAt={101} dangerAt={101} />
                {action(r)}
              </li>
            ))}
          </ul>
        )
      ) : (
        <DataTable
          label="Batches"
          columns={cols}
          rows={rows}
          getRowId={(r) => r.id}
          defaultSort={{ key: 'joining', dir: 'asc' }}
          defaultColumnState={{ hidden: ['entity'] }}
          {...(live ? { onRowClick: (r: Batch) => setOpenId(r.id) } : {})}
          rowButtons={action}
          rowActions={menu}
          empty={empty}
        />
      )}
      <Dialog
        open={!!target}
        onOpenChange={(o) => !o && setChangeId(null)}
        title={`Change joining date for ${target?.name ?? ''}`}
        size="md"
        preventClose={busy}
        footer={
          <>
            <Button onClick={() => say(busy && 'Wait a moment: the new date is being saved.', () => setChangeId(null))}>
              Cancel
            </Button>
            <Button variant="primary" loading={busy} onClick={() => void save()}>
              Move {plural(waiting, 'member')}
            </Button>
          </>
        }
      >
        {target && (
          <div className="yx-ppl__stack">
            {failed && <InlineAlert tone="danger" title={failed} />}
            <dl className="yx-ppl__dl">
              <div className="yx-ppl__dl-row"><dt>Current date</dt><dd>{formatDate(target.joining)}</dd></div>
              <div className="yx-ppl__dl-row"><dt>Legal entity</dt><dd>{target.entity}</dd></div>
            </dl>
            <FormField id="bt-move-on" label="New joining date" required error={dateError}>
              <DatePicker value={newDate} onChange={setNewDate} min={today} aria-label="New joining date" />
            </FormField>
            {newDate && shift !== 0 && (
              <InlineAlert tone="info" title={`${plural(target.openTasks, 'open task')} ${target.openTasks === 1 ? 'moves' : 'move'} ${plural(Math.abs(shift), 'day')} ${shift > 0 ? 'later' : 'earlier'}`}>
                Done tasks keep their dates. Each waiting member's joining day and the batch's touchpoints move by the same {plural(Math.abs(shift), 'day')}.
              </InlineAlert>
            )}
            <FormField id="bt-move-why" label="Why the day moves" required rule="Kept in the history of each member." error={reasonError}>
              <TextField value={reason} onChange={setReason} maxLength={300} />
            </FormField>
            {waiting > 0 && <Checkbox checked={notify} onChange={setNotify} label={`Email the ${plural(waiting, 'member')} their new date`} />}
          </div>
        )}
      </Dialog>
      {live && (
        <Drawer open={!!opened} onOpenChange={(o) => !o && setOpenId(null)} title={opened?.name ?? ''} subtitle={opened ? `Joins ${formatDate(opened.joining)} · ${opened.entity}` : undefined} footer={<Button onClick={() => setOpenId(null)}>Close</Button>}>
          {opened && (
            (live.members[opened.id] ?? []).length ? (
              <ul className="yx-ppl__checklist" aria-label={`Members of ${opened.name}`}>
                {live.members[opened.id].map((m) => (
                  <li key={m.id} className="yx-ppl__check-row">
                    <div className="yx-ppl__check-main">
                      <span className="yx-ppl__check-title">{m.name}</span>
                      <Text size="sm" tone="secondary">
                        {m.status === 'joined' ? 'Joined' : 'Joins'} {formatDate(m.joiningOn)}
                      </Text>
                    </div>
                    <StatusBadge status={m.status === 'joined' ? 'Done' : 'Scheduled'} />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState compact title="No one in this batch yet" description={live.onAddMembers && live.manageable.includes(opened.id) ? 'Add joiners from the batch menu.' : undefined} />
            )
          )}
        </Drawer>
      )}
      {live?.children}
    </PeopleFrame>
  );
}

/** Offers column: "12 of 18", and how many still hold only a letter of intent. */
function OffersCell({ row, suffix = '' }: { row: Batch; suffix?: string }) {
  return (
    <span className="yx-ppl__type">
      <span>
        {row.offers} of {row.members}
        {suffix}
      </span>
      {row.loi > 0 && <span className="yx-ppl__sub">{row.loi} still on letter of intent</span>}
    </span>
  );
}

/* ================================================================== PPL-15 pre-boarding actions */

export type PreboardAction = 'postpone' | 'did-not-join' | 'reneged' | 'withdraw';
type PreboardOutcome = 'did_not_join' | 'reneged' | 'withdrawn';
const OUTCOME: Record<Exclude<PreboardAction, 'postpone'>, PreboardOutcome> = { 'did-not-join': 'did_not_join', reneged: 'reneged', withdraw: 'withdrawn' };

/** One checklist task as the postpone preview shows it. */
export interface PreboardTask {
  id: string;
  title: string;
  dueOn: Date;
  done: boolean;
}

/** The live journey record's Change status (PPL-15): HR moves the joining day or unwinds pre-boarding. */
export interface LivePreboardAction {
  joiningOn: Date;
  today: Date;
  tasks: PreboardTask[];
  /** The joiner came from an accepted offer in Hiring. */
  fromOffer: boolean;
  /** That offer's requisition (its job), and whether it holds a headcount-plan slot. */
  requisition?: { title: string; planned: boolean } | null;
  /** A rehire: the first name and the old employee code the unwind leaves alone. */
  rehire: { first: string; code: string } | null;
  onPostpone: (joiningOn: string) => Promise<unknown>;
  onCancel: (outcome: PreboardOutcome, reason: string) => Promise<unknown>;
  /** The design stories: Change status is already open with this choice. */
  open?: { action: PreboardAction; date?: Date | null; reason?: string; reasonError?: boolean };
}

const PREBOARD_LABEL: Record<PreboardAction, string> = { postpone: 'Change joining date', 'did-not-join': 'Mark did not join', reneged: 'Record reneged', withdraw: 'Withdraw offer' };

/** The journey record's Change status drawer (the stories open it with sample data). */
function PreboardingActionDrawer({ who, live, onClose }: { who: string; live: LivePreboardAction; onClose: () => void }) {
  const [action, setAction] = useState<PreboardAction>(live.open?.action ?? 'postpone');
  const [date, setDate] = useState<Date | null>(live.open?.date ?? null);
  const [reason, setReason] = useState(live.open?.reason ?? '');
  const [tried, setTried] = useState(Boolean(live.open?.reasonError));
  const { busy, error, run } = useRun();
  const { joiningOn: join, tasks, rehire } = live;
  const unwind = action !== 'postpone';
  const shift = date ? daysBetween(join, date) : 0;
  const reasonMissing = action === 'withdraw' && !reason.trim();
  const submit = async () => {
    setTried(true);
    if (action === 'postpone' ? !date : reasonMissing) return;
    const ok = await run('go', () => (action === 'postpone' ? live.onPostpone(dayKeyOf(date!)) : live.onCancel(OUTCOME[action], reason.trim())));
    if (ok) onClose();
  };
  return (
    <Drawer
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Change pre-boarding for ${who}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant={unwind ? 'danger' : 'primary'} loading={busy === 'go'} onClick={() => void submit()}>
            {PREBOARD_LABEL[action]}
          </Button>
        </>
      }
    >
      <div className="yx-ppl__stack">
        {error && (
          <InlineAlert tone="danger" title="That didn't work">
            {error}
          </InlineAlert>
        )}
        <FormField label="What happened" required>
          <RadioGroup
            value={action}
            onChange={(v) => setAction(v as PreboardAction)}
            options={[
              { value: 'postpone', label: 'Change joining date', description: 'Earlier or later: the candidate or company moved the date. Nothing is cancelled.' },
              { value: 'did-not-join', label: 'Did not join', description: 'On or after the joining date, the person did not turn up.' },
              { value: 'reneged', label: 'Reneged', description: 'The candidate declined after accepting.' },
              { value: 'withdraw', label: 'Withdraw offer', description: 'The company withdraws. A reason and a withdrawal letter are required.' },
            ]}
          />
        </FormField>
        {action === 'postpone' && (
          <>
            {/* Founder 27 Oct 2026: a candidate may also join early, so any day from today (the server checks the same). */}
            <FormField label="New joining date" required error={tried && !date ? 'Pick the new joining date.' : null}>
              <DatePicker value={date} onChange={setDate} min={live.today} />
            </FormField>
            <PlainTable
              label="Open tasks re-anchor; done tasks stay"
              caption={<span className="yx-ppl__sub">Open tasks re-anchor; done tasks stay</span>}
              columns={[
                { key: 'title', header: 'Task', cell: (t: (typeof tasks)[number]) => t.title },
                { key: 'was', header: 'Was due', date: true, cell: (t: (typeof tasks)[number]) => formatDate(t.dueOn) },
                { key: 'now', header: 'Now due', date: true, changed: (t: (typeof tasks)[number]) => !t.done && Boolean(date), cell: (t: (typeof tasks)[number]) => (t.done ? 'Done' : date ? formatDate(addDays(t.dueOn, shift)) : '—') },
              ]}
              rows={tasks}
              getRowId={(t) => t.id}
            />
          </>
        )}
        {unwind && (
          <>
            <InlineAlert tone="warning" title="This unwinds pre-boarding in one audited step">
              {`The checklist, desk requests, background checks, unsigned letters and the pre-boarding login are cancelled (kept, not deleted).${live.requisition ? ` ${live.requisition.planned ? 'The headcount-plan slot is released and the' : 'The'} requisition for ${live.requisition.title} reopens.` : ''}${live.fromOffer ? ` The candidate is marked ${action === 'withdraw' ? 'withdrawn' : 'reneged'} in Hiring.` : ''}${action === 'withdraw' ? ' The withdrawal letter is drafted for your review.' : ''}`}
            </InlineAlert>
            <FormField label="Reason" required={action === 'withdraw'} optional={action !== 'withdraw'} error={tried && reasonMissing ? 'Enter a reason. It goes on the withdrawal letter and the audit log.' : null}>
              <TextArea rows={3} value={reason} onChange={setReason} maxLength={500} />
            </FormField>
            {action === 'withdraw' && (
              <Text size="sm" tone="secondary" as="p">
                A withdrawal letter (starter template) is drafted for your review in People › Letters. BGV discrepancies never withdraw an offer automatically.
              </Text>
            )}
          </>
        )}
        {rehire && (
          <InlineAlert tone="info" title="Rehire: what the unwind reverses">
            {`${rehire.first}'s old employment, code ${rehire.code} and UAN stay as they were; the rehire options you chose are discarded.`}
          </InlineAlert>
        )}
      </div>
    </Drawer>
  );
}

// PPL-15: the journey record with Change status open, on sample data (the live record passes the API's).
export function PreboardingActionSheet({ action, rehire = false, reasonError = false }: { action: PreboardAction; rehire?: boolean; reasonError?: boolean }) {
  const who = rehire ? 'Suresh Nair' : 'Kavya Reddy';
  const join = rehire ? new Date(2026, 9, 12) : KAVYA_JOIN;
  const sample = ONBOARDING_TASKS.slice(0, 6);
  const tasks: LiveJourneyData['tasks'] = sample.map((t) => ({
    id: t.id,
    key: t.id,
    title: t.title,
    kind: t.locked ? 'letter' : 'tick',
    ownerType: 'hr',
    ownerLabel: t.owner,
    assignee: null,
    dueOn: dayKeyOf(taskDue(join, t)),
    dueOffsetDays: t.offset,
    status: t.status === 'done' ? 'done' : 'open',
    overdue: false,
    required: true,
    locked: Boolean(t.locked),
    form: null,
    documentType: null,
    answers: null,
    link: null,
    completedAt: null,
    completedBy: null,
    skipReason: null,
    canComplete: false,
    canSkip: false,
    version: 1,
  }));
  const none = async () => {};
  return (
    <JourneyRecord
      tasks={[]}
      joining={join}
      today={TODAY}
      live={{
        state: 'ready',
        onRetry: () => {},
        journey: { id: 'j1', kind: 'onboarding', person: who, personId: 'p1', subjectType: 'preboarding', subjectId: 'pb1', anchorOn: dayKeyOf(join), status: 'active', progress: 33, template: 'Standard onboarding', joiner: { status: 'invited', outcome: null, joined: false }, owner: 'Lakshmi Venkatesan', canManage: true, today: dayKeyOf(TODAY), tasks },
        joiner: { role: rehire ? 'Maintenance Technician (rehire)' : 'Quality Inspector', location: 'Hosur plant', manager: 'Divya Menon', buddy: null },
        actions: { onComplete: none, onSkip: none },
        preboard: {
          joiningOn: join,
          today: TODAY,
          tasks: sample.map((t) => ({ id: t.id, title: t.title, dueOn: taskDue(join, t), done: t.status === 'done' })),
          fromOffer: true,
          requisition: { title: 'Quality Inspector', planned: true },
          rehire: rehire ? { first: 'Suresh', code: 'KF-0077' } : null,
          onPostpone: none,
          onCancel: none,
          open: { action, date: new Date(2026, 9, 19), reason: !reasonError && action === 'reneged' ? 'Accepted a counter-offer from the current employer.' : '', reasonError },
        },
      }}
    />
  );
}

/* ================================================================== PPL-16 probation queue */

type Prob = (typeof PROBATIONS)[number];
type ProbState = 'running' | 'review due' | 'overdue' | 'escalated' | 'waiting';

/** A queue row: the sample, or a live probation with where it stands and what the viewer may do. */
export type ProbRow = Prob & {
  live?: { stage: ProbState; reviewDueOn: Date; canReview: boolean; maxMonthsLeft: number };
  /** Answer 392: open background checks that must be clear before confirmation (shown to HR, who confirms). */
  bgvOpen?: number;
};

/** What the decision form holds (live: sent to the server). */
export interface ProbationDraft {
  comments: string;
  improve: string;
  rating: string | null;
  from: Date | null;
}

/** The live app's queue (design audit step 3). Managers review their direct reports; HR confirms or extends. */
export interface LiveProbation {
  state: 'ready' | 'loading' | 'error' | 'no-access';
  onRetry: () => void;
  /** employee.change.manage: confirm (a change someone else approves) or extend. */
  canDecide: boolean;
  onReview: (id: string, outcome: ProbationOutcome, months: number | null, draft: ProbationDraft) => Promise<void>;
  /** A confirmation waiting for approval opens the change list. */
  onOpenApproval: () => void;
}

const EMPTY_DRAFT: ProbationDraft = { comments: '', improve: '', rating: null, from: null };

// PPL-16
export function ProbationQueue({ rows, today, persona = 'hr', defaultOpenId, live, phone }: { rows: ProbRow[]; today: Date; persona?: Persona; defaultOpenId?: string; live?: LiveProbation; /** T2-H: the Requests › Team › Probation review phone screen (cards, then the review page). */ phone?: boolean }) {
  const [openId, setOpenId] = useState<string | null>(defaultOpenId ?? null);
  const [outcome, setOutcome] = useState<ProbationOutcome>('confirm');
  const [months, setMonths] = useState<number | null>(null);
  const [draft, setDraft] = useState<ProbationDraft>(EMPTY_DRAFT);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const narrow = useNarrow() || !!phone;
  const mgr = persona === 'mgr';
  const withState = rows.map((r) => ({ ...r, state: (r.live?.stage ?? probationState(r.end, today, 15, r.reviewDone)) as ProbState }));
  type Row = (typeof withState)[number];
  const open = withState.find((r) => r.id === openId);
  const first = open?.name.split(' ')[0] ?? '';
  const stateText = (r: Row) => (r.state === 'running' ? 'Not due' : r.state === 'review due' ? 'Review due' : r.state === 'overdue' ? 'Overdue' : r.state === 'waiting' ? 'Waiting for approval' : 'With HR');
  const cols: TableColumn<Row>[] = [
    { key: 'name', header: 'Employee', type: 'person', value: (r) => r.name, person: (r) => ({ name: r.name, secondary: r.role }), width: 215 },
    ...(mgr ? [] : [{ key: 'manager', header: 'Manager', value: (r: Row) => r.manager, width: 187, optional: true } as TableColumn<Row>]),
    { key: 'end', header: 'Ends', type: 'date', value: (r) => r.end, render: (r) => <EndsCell row={r} today={today} />, width: 165 },
    {
      key: 'state',
      header: 'Review',
      type: 'status',
      value: stateText,
      statusTone: (v) => (v === 'Not due' || v === 'Waiting for approval' ? 'neutral' : v === 'Review due' ? 'warning' : 'danger'),
      width: 133,
    },
  ];
  const openRow = (r: Row) => {
    setOutcome('confirm');
    setMonths(null);
    setDraft({ ...EMPTY_DRAFT, from: addDays(r.end, 1) });
    setTried(false);
    setFailed(null);
    setOpenId(r.id);
  };
  // Live: the manager reviews their direct reports; HR decides any open probation. "Remind manager" has no live action yet.
  const mayAct = (r: Row) => (live ? (mgr ? Boolean(r.live?.canReview) : live.canDecide || Boolean(r.live?.canReview)) : r.state !== 'running');
  const action = (r: Row) => {
    if (live) {
      if (r.state === 'waiting') return <Button size="sm" variant="review" onClick={live.onOpenApproval}>Review</Button>;
      if (mgr && r.state === 'escalated') return <Text size="sm" tone="secondary">HR decides</Text>;
      if (!mayAct(r)) return null;
      return <Button size="sm" variant="review" onClick={() => openRow(r)}>{r.live?.canReview ? 'Review' : 'Decide'}</Button>;
    }
    if (r.state === 'running') return null;
    if (mgr) return <Button size="sm" variant="review" onClick={() => openRow(r)}>Review</Button>;
    if (r.state === 'escalated') return <Button size="sm" variant="review" onClick={() => openRow(r)}>Decide</Button>;
    return <Button size="sm">Remind manager</Button>;
  };
  const escalated = withState.filter((r) => r.state === 'escalated');
  const empty = <EmptyState title="No one is on probation" description="New joiners appear here with their probation end date." />;
  const sorted = [...withState].sort((a, b) => a.end.getTime() - b.end.getTime());
  // PPL-16: HR decides with the same review as the manager (confirm, extend or recommend ending, rating, comments);
  // the API takes HR's review on everyone its job-change grant reaches.
  // The sample: 6 months' probation, at most 12 in all (company policy).
  const maxMonths = open ? (open.live?.maxMonthsLeft ?? 6 - open.extended) : 0;
  const problem = !open
    ? null
    : outcome === 'extend' && (!months || months < 1 || months > maxMonths)
        ? 'months'
        : richTextLength(draft.comments) < 3
            ? 'comments'
            : richTextLength(draft.comments) > 2000
              ? 'comments-long'
              : outcome === 'extend' && richTextLength(draft.improve) > 1000
                ? 'improve-long'
                : null;
  const submit = async () => {
    if (!open) return;
    setTried(true);
    if (problem) return;
    setBusy(true);
    setFailed(null);
    try {
      await live?.onReview(open.id, outcome, outcome === 'extend' ? months : null, draft);
      setOpenId(null);
    } catch (e) {
      setFailed(e instanceof Error ? e.message : 'That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const reviewBody = open && (
          <div className="yx-ppl__stack yx-ppl__drawer-body">
            {failed && <InlineAlert tone="danger" title={failed} />}
            {Boolean(open.bgvOpen) && (
              <InlineAlert tone="warning" title={open.bgvOpen === 1 ? 'A background check must be clear before confirmation' : `${open.bgvOpen} background checks must be clear before confirmation`}>
                {first}&apos;s check{open.bgvOpen === 1 ? ' is' : 's are'} still open, so approving a confirmation will be refused until {open.bgvOpen === 1 ? 'it is' : 'they are'} clear. You can still extend the probation or send the review now.
              </InlineAlert>
            )}
            {open.state === 'escalated' && (
              <InlineAlert tone="danger">
                Probation ended on {formatDate(open.end)} and {open.manager || 'the manager'} didn&apos;t review it, so HR decides.{open.manager ? ` ${open.manager} is told the outcome.` : ''}
              </InlineAlert>
            )}
            {!mayAct(open) ? (
              <InlineAlert tone="info">
                The review opens on {formatDate(open.live?.reviewDueOn ?? addDays(open.end, -15))}. {open.manager || 'The manager'} gets the form then.
              </InlineAlert>
            ) : (
              <ProbationFields
                outcome={outcome}
                setOutcome={setOutcome}
                months={months}
                setMonths={setMonths}
                first={first}
                end={open.end}
                draft={draft}
                setDraft={setDraft}
                maxMonths={maxMonths}
                errors={tried ? problem : null}
              />
            )}
          </div>
        );
  const listBody = live?.state === 'no-access' ? (
        <NoAccessState what="probations" grantedBy="your HR admin" />
      ) : live?.state === 'error' ? (
        <ErrorState title="We couldn't load probations" description="Check your connection and try again." onRetry={live.onRetry} />
      ) : live?.state === 'loading' ? (
        <ListSkeleton label="Loading probations" />
      ) : narrow ? (
        rows.length === 0 ? (
          empty
        ) : (
          <ul className="yx-ppl__cards" aria-label="Probation reviews">
            {sorted.map((r) => (
              <li key={r.id} className="yx-ppl__rcard">
                <span className="yx-ppl__rcard-name">{r.name}</span>
                <span className="yx-ppl__sub">{mgr || !r.manager ? r.role : `${r.role} · manager ${r.manager}`}</span>
                <EndsCell row={r} today={today} />
                <StatusBadge status={stateText(r)} />
                {action(r)}
              </li>
            ))}
          </ul>
        )
      ) : (
        <DataTable
          label="Probation reviews"
          columns={cols}
          rows={withState}
          getRowId={(r) => r.id}
          defaultSort={{ key: 'end', dir: 'asc' }}
          onRowClick={(r) => (live && r.state === 'waiting' ? live.onOpenApproval() : openRow(r))}
          activeRowId={openId}
          rowButtons={action}
          empty={empty}
        />
      );
  const submitLabel = outcome === 'confirm' ? `Confirm ${first}` : outcome === 'extend' ? 'Extend probation' : 'Send to HR';
  if (phone)
    return (
      <PhoneFrame tab="requests" title={open ? 'Probation review' : 'Probation reviews'}>
        {open ? (
          <>
            <PersonLabel name={open.name} secondary={`${open.role ? `${open.role} · ` : ''}probation ${formatDate(open.start)} to ${formatDate(open.end)}`} size={40} />
            {reviewBody}
            {mayAct(open) && (
              <Button variant={outcome === 'terminate' ? 'danger' : 'primary'} fullWidth loading={busy} onClick={() => void submit()}>
                {submitLabel}
              </Button>
            )}
            {/* The way back is in the page: the live app's frame has no back arrow (phone 5 walk). */}
            <Button fullWidth onClick={() => setOpenId(null)}>
              Back to probation reviews
            </Button>
          </>
        ) : (
          listBody
        )}
      </PhoneFrame>
    );
  return (
    <PeopleFrame active="Probation" persona={persona}>
      <PageHeader title="Probation reviews" description="Managers get the review 15 days before probation ends. Nothing confirms on its own; a missed review goes to HR on the end date." />
      {!mgr && escalated.length > 0 && (
        <InlineAlert
          tone="danger"
          title={`${plural(escalated.length, 'review')} went to HR`}
          actions={escalated.length === 1 && mayAct(escalated[0]) ? <Button size="sm" variant="review" onClick={() => openRow(escalated[0])}>Decide</Button> : undefined}
        >
          {escalated.length === 1
            ? `${escalated[0].name}'s probation ended on ${formatDate(escalated[0].end)} without a review. Confirm, extend or end it now.`
            : `${escalated.map((r) => r.name).join(', ')} passed their end date without a review. Confirm, extend or end each one now.`}
        </InlineAlert>
      )}
      {listBody}
      <Drawer
        open={!!open}
        onOpenChange={(o) => !o && setOpenId(null)}
        size="lg"
        title={`Probation review: ${open?.name ?? ''}`}
        subtitle={open ? `${open.role ? `${open.role} · ` : ''}probation ${formatDate(open.start)} to ${formatDate(open.end)}` : undefined}
        footer={
          open && !mayAct(open) ? (
            <Button onClick={() => setOpenId(null)}>Close</Button>
          ) : (
            <>
              <Button onClick={() => setOpenId(null)}>Cancel</Button>
              <Button variant={outcome === 'terminate' ? 'danger' : 'primary'} loading={busy} onClick={() => void submit()}>
                {submitLabel}
              </Button>
            </>
          )
        }
      >
        {reviewBody}
      </Drawer>
    </PeopleFrame>
  );
}

/** Ends column: date, how far away in plain words, and any extension. */
function EndsCell({ row, today }: { row: Prob; today: Date }) {
  const n = daysBetween(today, row.end);
  return (
    <span className="yx-ppl__type">
      <span className="yx-ppl__row yx-ppl__row--tight">
        {formatDate(row.end)}
        <Badge tone={n <= 0 ? 'danger' : n <= 15 ? 'warning' : 'neutral'}>{n < 0 ? `${plural(-n, 'day')} ago` : n === 0 ? 'today' : `in ${plural(n, 'day')}`}</Badge>
      </span>
      {row.extended > 0 && <span className="yx-ppl__sub">Extended {plural(row.extended, 'month')}</span>}
    </span>
  );
}

/* ================================================================== PPL-17 probation review (in the queue's drawer) */

export type ProbationOutcome = 'confirm' | 'extend' | 'terminate';
const addMonths = (date: Date, n: number) => new Date(date.getFullYear(), date.getMonth() + n, date.getDate());

const OUTCOME_TEXT: Record<ProbationOutcome, { label: string; description: (first: string, maxMonths: number) => string }> = {
  confirm: { label: 'Confirm', description: () => 'HR approves the confirmation; until then they stay on probation.' },
  extend: { label: 'Extend', description: (_f, max) => `Up to ${plural(max, 'more month')} (company policy).` },
  terminate: { label: 'Recommend ending employment', description: (first) => `HR reviews it and decides. Nothing is shared with ${first} until then.` },
};

function ProbationFields({ outcome, setOutcome, months, setMonths, first, end, draft, setDraft, maxMonths, errors }: { outcome: ProbationOutcome; setOutcome: (o: ProbationOutcome) => void; months: number | null; setMonths: (m: number | null) => void; first: string; end: Date; draft: ProbationDraft; setDraft: (d: ProbationDraft) => void; maxMonths: number; errors: 'months' | 'comments' | 'comments-long' | 'improve-long' | null }) {
  const [raised, setRaised] = useState<string | null>(null);
  const [raisedOn, setRaisedOn] = useState<Date | null>(null);
  const set = (patch: Partial<ProbationDraft>) => setDraft({ ...draft, ...patch });
  return (
    <div className="yx-ppl__form">
      <FormField label="Outcome" required>
        <RadioGroup value={outcome} onChange={(v) => setOutcome(v as ProbationOutcome)} options={(['confirm', 'extend', 'terminate'] as const).map((o) => ({ value: o, label: OUTCOME_TEXT[o].label, description: OUTCOME_TEXT[o].description(first, maxMonths) }))} />
      </FormField>
      {outcome === 'extend' && (
        <>
          <FormField
            label="Extend by (months)"
            required
            error={errors === 'months' ? `Extend by 1 to ${maxMonths} ${maxMonths === 1 ? 'month' : 'months'}. Probation has a company maximum in total.` : null}
            helper={errors !== 'months' && months ? `New end date: ${formatDate(addMonths(end, months))}` : undefined}
          >
            <NumberField value={months} onChange={setMonths} />
          </FormField>
          <FormField label="What needs to improve" optional helper={`${first} sees this, so they know what to work on.`} error={errors === 'improve-long' ? 'Keep it to 1,000 characters.' : null}>
            <RichTextEditor value={draft.improve} onChange={(v) => set({ improve: v })} mergeFields={[]} />
          </FormField>
        </>
      )}
      {outcome === 'terminate' && (
        <>
          <FormField label={`Did you raise these concerns with ${first} earlier?`} optional>
            <RadioGroup value={raised ?? undefined} onChange={setRaised} orientation="horizontal" options={[{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }]} />
          </FormField>
          {raised === 'yes' && (
            <FormField label="When" optional>
              <DatePicker value={raisedOn} onChange={setRaisedOn} />
            </FormField>
          )}
          {raised === 'no' && (
            <InlineAlert tone="warning">
              Talk to {first} first. HR usually asks for at least one recorded conversation before ending employment.
            </InlineAlert>
          )}
        </>
      )}
      <FormField label="Rating" optional>
        <Select options={['Exceeds', 'Meets', 'Below'].map((x) => ({ value: x, label: x }))} value={draft.rating} onChange={(v) => set({ rating: v })} placeholder="Choose a rating" />
      </FormField>
      <FormField label="Comments" required helper={`Shared with HR. ${first} sees the outcome and the letter.`} error={errors === 'comments' ? 'Enter your comments.' : errors === 'comments-long' ? 'Keep your comments to 2,000 characters.' : null}>
        <RichTextEditor value={draft.comments} onChange={(v) => set({ comments: v })} mergeFields={[]} />
      </FormField>
    </div>
  );
}

/* ================================================================== PPL-41 buddy panel */

type Buddy = (typeof BUDDIES)[number];
type Joiner = (typeof NEEDS_BUDDY)[number];

/** Upcoming buddy check-ins; the pair is the second line so the task reads first. */
const BUDDY_CHECKINS: (ChecklistRow & { pair: string })[] = [
  { id: 'c1', title: 'Buddy feedback', pair: 'Sneha Patil and Farzana Begum', owner: 'Buddy and joiner', due: new Date(2026, 8, 27), status: 'Overdue' },
  { id: 'c2', title: 'Welcome call', pair: 'Kavya Reddy and Lakshmi Gowda', owner: 'Buddy', due: new Date(2026, 9, 2), status: 'Pending' },
  { id: 'c3', title: 'Day-30 check-in', pair: 'Kiran Joshi and Joseph Mathew', owner: 'Buddy and joiner', due: new Date(2026, 9, 3), status: 'Pending' },
  { id: 'c4', title: 'Day-30 check-in and feedback', pair: 'Kavya Reddy and Lakshmi Gowda', owner: 'Buddy and joiner', due: new Date(2026, 10, 4), status: 'Pending' },
  { id: 'c5', title: 'Day-30 check-in', pair: 'Arjun Pillai and Thomas George', owner: 'Buddy and joiner', due: new Date(2026, 8, 2), status: 'Done' },
  { id: 'c6', title: 'Welcome call', pair: 'Kiran Joshi and Joseph Mathew', owner: 'Buddy', due: new Date(2026, 8, 2), status: 'Done' },
];

/** "Joins today", "joins 06 Oct", "joined 03 Sep". */
const joinText = (date: Date) => {
  const n = daysBetween(TODAY, date);
  return n === 0 ? 'joins today' : n > 0 ? `joins ${formatDate(date)}` : `joined ${formatDate(date)}`;
};

/** The live app's buddy pool (PPL-41): the API names joiners only where the onboarding keys reach. */
export interface LiveBuddies {
  state: 'loading' | 'ready' | 'error' | 'no-access';
  onRetry: () => void;
  today: Date;
  data: {
    pool: LiveBuddy[];
    needs: LiveBuddyJoiner[];
    checkins: { id: string; title: string; pair: string; due: string; status: 'Done' | 'Overdue' | 'Pending' }[];
  } | null;
  /** Current employees who can join the pool. */
  people: { id: string; name: string; role?: string }[];
  /** lifecycle.onboarding.manage: add, remove and assign (left out: the page is read-only). */
  onAdd?: (employeeId: string, cap: number) => Promise<void>;
  onRemove?: (employeeId: string) => Promise<void>;
  onAssign?: (joiner: LiveBuddyJoiner, employeeId: string) => Promise<void>;
}
export interface LiveBuddy {
  employeeId: string;
  name: string;
  team: string;
  location: string;
  cap: number;
  /** Every joiner they look after now, named or not. */
  load: number;
  joiners: { name: string; joins: string }[];
  leavingOn: string | null;
}
export interface LiveBuddyJoiner {
  id: string;
  version: number;
  name: string;
  role: string;
  team: string;
  location: string;
  manager: string;
  managerEmployeeId: string | null;
  joins: string;
}

const CAPS = [1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: n === 1 ? '1 joiner' : `${n} joiners` }));

/** Add a colleague to the buddy pool, with how many joiners they look after at a time. */
export function AddToPoolDialog({ open, onOpenChange, people, onAdd }: { open: boolean; onOpenChange: (o: boolean) => void; people: { id: string; name: string; role?: string }[]; onAdd?: (employeeId: string, cap: number) => Promise<void> }) {
  const [who, setWho] = useState<string | null>(null);
  const [cap, setCap] = useState('2');
  const addEarly = useTooEarly(!who ? [{ fieldId: 'bp-who', message: 'Choose the person.' }] : []);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const close = () => {
    onOpenChange(false);
    setWho(null);
    setCap('2');
    setError(null);
  };
  const add = async () => {
    if (!who) return;
    setSaving(true);
    try {
      await onAdd?.(who, Number(cap));
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work. Try again.');
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => (o ? onOpenChange(true) : close())}
      title="Add to the buddy pool"
      size="md"
      preventClose={saving}
      notice={error && <InlineAlert tone="danger">{error}</InlineAlert>}
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" loading={saving} onClick={() => !addEarly.stop() && void add()}>
            Add to pool
          </Button>
        </>
      }
    >
      <div className="yx-ppl__form">
        <FormField id="bp-who" label="Colleague" required error={addEarly.errorOf('bp-who')} helper="Choose someone from the joiner's team or location. A buddy is never the joiner's manager.">
          <PersonPicker people={people} value={who} onChange={setWho} />
        </FormField>
        <FormField label="Looks after at a time" required>
          <Select options={CAPS} value={cap} onChange={(v) => v && setCap(v)} />
        </FormField>
      </div>
    </Dialog>
  );
}

const isoDay = (iso: string) => new Date(`${iso}T00:00:00`);

function LiveBuddyPanel({ live }: { live: LiveBuddies }) {
  const d = live.data;
  const [forId, setForId] = useState<string | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const pickEarly = useTooEarly(!pick ? [{ fieldId: 'bd-pick', message: 'Choose the buddy.' }] : []);
  const [removing, setRemoving] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const narrow = useNarrow();
  const pool = d?.pool ?? [];
  const needs = d?.needs ?? [];
  const joiner = needs.find((j) => j.id === forId);
  const joinText = (iso: string) => {
    const n = daysBetween(live.today, isoDay(iso));
    return n === 0 ? 'joins today' : n > 0 ? `joins ${formatDate(isoDay(iso))}` : `joined ${formatDate(isoDay(iso))}`;
  };
  const full = (b: LiveBuddy) => b.load >= b.cap;
  const free = (b: LiveBuddy, j: LiveBuddyJoiner) => !full(b) && !b.leavingOn && b.employeeId !== j.managerEmployeeId;
  // Suggest the least-loaded buddy from the joiner's team and location.
  const suggest = (j: LiveBuddyJoiner) =>
    [...pool].filter((b) => free(b, j)).sort((a, b) => Number(b.team === j.team && b.location === j.location) - Number(a.team === j.team && a.location === j.location) || a.load - b.load)[0]?.employeeId ?? null;
  const openFor = (j: LiveBuddyJoiner) => {
    setForId(j.id);
    setPick(suggest(j));
    setError(null);
  };
  const assign = async () => {
    if (!joiner || !pick) return;
    setSaving(true);
    try {
      await live.onAssign?.(joiner, pick);
      setForId(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work. Try again.');
    } finally {
      setSaving(false);
    }
  };
  const assignBtn = (j: LiveBuddyJoiner) =>
    live.onAssign ? (
      <Button size="sm" icon={UserPlus} onClick={() => openFor(j)}>
        Assign buddy
      </Button>
    ) : null;
  const load = (b: LiveBuddy) => <Meter value={b.load} max={b.cap} label={`${b.name} joiners`} valueText={`${b.load} of ${b.cap}`} warnAt={101} dangerAt={101} />;
  const who = (b: LiveBuddy) => (b.joiners.length ? b.joiners.map((j) => `${j.name} · ${joinText(j.joins)}`).join('; ') : b.load ? `${b.load} ${b.load === 1 ? 'joiner' : 'joiners'}` : 'No one yet');
  const status = (b: LiveBuddy) => (b.leavingOn ? 'Leaving' : full(b) ? 'Full' : 'Available');
  const place = (b: { team: string; location: string }) => [b.team, b.location].filter(Boolean).join(' · ');
  const leavingNote = (b: LiveBuddy) =>
    b.leavingOn ? (
      <Text size="sm" tone="danger">
        Leaving {formatDate(isoDay(b.leavingOn))}
        {b.joiners.length ? ` · reassign ${b.joiners.map((j) => j.name).join(' and ')}` : ''}
      </Text>
    ) : null;
  const cols: TableColumn<LiveBuddy>[] = [
    { key: 'name', header: 'Buddy', type: 'person', value: (r) => r.name, person: (r) => ({ name: r.name, secondary: place(r) }), width: 220 },
    {
      key: 'joiners',
      header: 'Looking after',
      value: who,
      render: (r) => (
        <span className="yx-ppl__type">
          {r.joiners.length ? (
            r.joiners.map((j) => (
              <span key={`${j.name}${j.joins}`}>
                {j.name} · {joinText(j.joins)}
              </span>
            ))
          ) : (
            <span className="yx-ppl__sub">{who(r)}</span>
          )}
          {leavingNote(r)}
        </span>
      ),
      width: 260,
    },
    { key: 'load', header: 'Load', value: (r) => r.load, render: load, width: 150 },
    { key: 'status', header: 'Status', type: 'status', value: status, statusTone: (v) => (v === 'Leaving' ? 'warning' : v === 'Full' ? 'neutral' : 'success'), width: 110 },
  ];
  const checks = d?.checkins ?? [];
  const checkRow = (c: (typeof checks)[number]): ChecklistRow => ({ id: c.id, title: c.title, note: c.pair, due: isoDay(c.due), status: c.status });
  const openChecks = checks.filter((c) => c.status !== 'Done');
  const done = checks.filter((c) => c.status === 'Done');
  const addBtn = live.onAdd ? (
    <Button icon={Plus} onClick={() => setAdding(true)}>
      Add to pool
    </Button>
  ) : undefined;
  const emptyPool = <EmptyState title="No buddies in the pool" description="Add volunteers from each team and location." action={addBtn} />;
  const leaving = pool.find((b) => b.employeeId === removing);
  return (
    <PeopleFrame active="Buddies">
      <PageHeader title="Buddies" description="A buddy is a colleague from the same team or location, never the joiner's manager. Each buddy looks after a set number of joiners at a time." actions={addBtn} />
      {live.state === 'no-access' ? (
        <NoAccessState what="the buddy pool" grantedBy="your HR admin" />
      ) : live.state === 'error' ? (
        <ErrorState title="We couldn't load the buddy pool" description="Check your connection and try again." onRetry={live.onRetry} />
      ) : !d ? (
        <ListSkeleton label="Loading the buddy pool" />
      ) : (
        <>
          {needs.length > 0 && (
            <Card title={`Needs a buddy (${needs.length})`}>
              {narrow ? (
                <ul className="yx-ppl__cards" aria-label="Joiners without a buddy">
                  {needs.map((j) => (
                    <li key={j.id} className="yx-ppl__rcard">
                      <span className="yx-ppl__rcard-name">{j.name}</span>
                      <span className="yx-ppl__sub">{[j.role, j.location].filter(Boolean).join(' · ')}</span>
                      <JoinsCell date={isoDay(j.joins)} today={live.today} />
                      {assignBtn(j)}
                    </li>
                  ))}
                </ul>
              ) : (
                <ul className="yx-ppl__checklist" aria-label="Joiners without a buddy">
                  {needs.map((j) => (
                    <li key={j.id} className="yx-ppl__check-row">
                      <div className="yx-ppl__check-main">
                        <span className="yx-ppl__check-title">{j.name}</span>
                        <span className="yx-ppl__check-meta">
                          <Text size="sm" tone="secondary">
                            {[j.role, j.location].filter(Boolean).join(' · ')}
                          </Text>
                        </span>
                      </div>
                      <div className="yx-ppl__check-side">
                        <JoinsCell date={isoDay(j.joins)} today={live.today} />
                        {assignBtn(j)}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
          <div className="yx-ppl__stack">
            {narrow ? (
              pool.length === 0 ? (
                emptyPool
              ) : (
                <ul className="yx-ppl__cards" aria-label="Buddy pool">
                  {pool.map((b) => (
                    <li key={b.employeeId} className="yx-ppl__rcard">
                      <span className="yx-ppl__rcard-name">{b.name}</span>
                      <span className="yx-ppl__sub">{place(b)}</span>
                      <span>{who(b)}</span>
                      {leavingNote(b)}
                      {load(b)}
                      <StatusBadge status={status(b)} />
                    </li>
                  ))}
                </ul>
              )
            ) : (
              <DataTable
                label="Buddy pool"
                columns={cols}
                rows={pool}
                getRowId={(r) => r.employeeId}
                empty={emptyPool}
                rowActions={live.onRemove ? (r) => <MenuItem onSelect={() => setRemoving(r.employeeId)}>Remove {r.name} from the pool</MenuItem> : undefined}
              />
            )}
            {checks.length > 0 && (
              <Card title="Check-ins">
                <StatusChecklist label="Upcoming buddy check-ins" rows={openChecks.map(checkRow)} today={live.today} />
                {done.length > 0 && (
                  <details className="yx-ppl__done-fold">
                    <summary>Done ({done.length})</summary>
                    <StatusChecklist label="Done buddy check-ins" rows={done.map(checkRow)} />
                  </details>
                )}
              </Card>
            )}
          </div>
        </>
      )}
      <Drawer
        open={!!joiner}
        onOpenChange={(o) => !o && !saving && setForId(null)}
        title={`Assign a buddy to ${joiner?.name ?? ''}`}
        notice={error && <InlineAlert tone="danger">{error}</InlineAlert>}
        footer={
          <>
            <Button onClick={() => setForId(null)}>Cancel</Button>
            <Button variant="primary" loading={saving} onClick={() => !pickEarly.stop() && void assign()}>
              Assign buddy
            </Button>
          </>
        }
      >
        {joiner && (
          <div className="yx-ppl__stack yx-ppl__drawer-body">
            <dl className="yx-ppl__dl">
              <div className="yx-ppl__dl-row"><dt>Role</dt><dd>{joiner.role || '—'}</dd></div>
              <div className="yx-ppl__dl-row"><dt>Team</dt><dd>{joiner.team || '—'}</dd></div>
              <div className="yx-ppl__dl-row"><dt>Location</dt><dd>{joiner.location || '—'}</dd></div>
              <div className="yx-ppl__dl-row"><dt>Joins</dt><dd>{formatDate(isoDay(joiner.joins))}</dd></div>
              <div className="yx-ppl__dl-row"><dt>Manager</dt><dd>{joiner.manager || '—'}</dd></div>
            </dl>
            <FormField id="bd-pick" label="Buddy" required error={pickEarly.errorOf('bd-pick')} helper={`Suggested from ${joiner.team || 'the same team'} at ${joiner.location || 'the same location'}.${joiner.manager ? ` ${joiner.manager} is the manager, so isn't listed.` : ''}`}>
              <PersonPicker
                people={pool
                  .filter((b) => b.employeeId !== joiner.managerEmployeeId)
                  .map((b) => ({ id: b.employeeId, name: b.name, role: b.team, department: b.location, note: b.leavingOn ? 'leaving' : `${b.load} of ${b.cap}${full(b) ? ', full' : ''}`, disabled: full(b) || !!b.leavingOn }))}
                value={pick}
                onChange={setPick}
              />
            </FormField>
            <InlineAlert tone="info">The buddy gets the buddy tasks on the joiner&apos;s checklist, with reminders.</InlineAlert>
          </div>
        )}
      </Drawer>
      <AddToPoolDialog open={adding} onOpenChange={setAdding} people={live.people.filter((p) => !pool.some((b) => b.employeeId === p.id))} onAdd={live.onAdd} />
      <ConfirmDialog
        open={!!leaving}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${leaving?.name ?? ''} from the buddy pool?`}
        consequence={`${leaving?.name ?? ''} keeps the joiners they look after now, and is not suggested for new joiners.`}
        confirmLabel="Remove from pool"
        onConfirm={async () => {
          if (leaving) await live.onRemove?.(leaving.employeeId);
          setRemoving(null);
        }}
      />
    </PeopleFrame>
  );
}

// PPL-41
export function BuddyPanel(props: { pool: Buddy[]; needs?: Joiner[]; assignFor?: string; live?: LiveBuddies }) {
  return props.live ? <LiveBuddyPanel live={props.live} /> : <SampleBuddyPanel {...props} />;
}

function SampleBuddyPanel({ pool, needs = NEEDS_BUDDY, assignFor }: { pool: Buddy[]; needs?: Joiner[]; assignFor?: string }) {
  const [adding, setAdding] = useState(false);
  const [forId, setForId] = useState<string | null>(assignFor ?? null);
  const joiner = needs.find((j) => j.id === forId);
  // Suggest the least-loaded buddy from the joiner's team and location.
  const suggest = (j: Joiner) => [...pool].filter((b) => b.joiners.length < b.cap && !EXIT_CASES.some((e) => e.name === b.name)).sort((a, b) => Number(b.team === j.team && b.location === j.location) - Number(a.team === j.team && a.location === j.location) || a.joiners.length - b.joiners.length)[0]?.id ?? null;
  const [pick, setPick] = useState<string | null>(() => (joiner ? suggest(joiner) : null));
  const sampleEarly = useTooEarly(!pick ? [{ fieldId: 'bd-pick', message: 'Choose the buddy.' }] : []);
  const narrow = useNarrow();
  const openFor = (j: Joiner) => {
    setForId(j.id);
    setPick(suggest(j));
  };
  const assignBtn = (j: Joiner) => (
    <Button size="sm" icon={UserPlus} onClick={() => openFor(j)}>
      Assign buddy
    </Button>
  );
  const load = (b: Buddy) => <Meter value={b.joiners.length} max={b.cap} label={`${b.name} joiners`} valueText={`${b.joiners.length} of ${b.cap}`} warnAt={101} dangerAt={101} />;
  const who = (b: Buddy) => (b.joiners.length ? b.joiners.map((j) => `${j.name} · ${joinText(j.joins)}`).join('; ') : 'No one yet');
  // A buddy who is leaving can't look after a joiner past their last day.
  const leaving = (b: Buddy) => EXIT_CASES.find((e) => e.name === b.name);
  const status = (b: Buddy) => (leaving(b) ? 'Leaving' : b.joiners.length >= b.cap ? 'Full' : 'Available');
  const leavingNote = (b: Buddy) => {
    const e = leaving(b);
    return e ? <Text size="sm" tone="danger">Leaving {formatDate(e.lwd)} · reassign {b.joiners.map((j) => j.name).join(' and ')}</Text> : null;
  };
  const cols: TableColumn<Buddy>[] = [
    { key: 'name', header: 'Buddy', type: 'person', value: (r) => r.name, person: (r) => ({ name: r.name, secondary: `${r.team} · ${r.location}` }), width: 220 },
    { key: 'joiners', header: 'Looking after', value: who, render: (r) =>
        r.joiners.length ? (
          <span className="yx-ppl__type">
            {r.joiners.map((j) => (
              <span key={j.name}>
                {j.name} · {joinText(j.joins)}
              </span>
            ))}
            {leavingNote(r)}
          </span>
        ) : (
          <span className="yx-ppl__sub">No one yet</span>
        ),
      width: 260,
    },
    { key: 'load', header: 'Load', value: (r) => r.joiners.length, render: load, width: 150 },
    { key: 'status', header: 'Status', type: 'status', value: status, statusTone: (v) => (v === 'Leaving' ? 'warning' : v === 'Full' ? 'neutral' : 'success'), width: 110 },
  ];
  const checkRow = (c: (typeof BUDDY_CHECKINS)[number]): ChecklistRow => ({ ...c, note: c.pair });
  const open = BUDDY_CHECKINS.filter((c) => c.status !== 'Done').sort((a, b) => a.due!.getTime() - b.due!.getTime());
  const done = BUDDY_CHECKINS.filter((c) => c.status === 'Done');
  const emptyPool = <EmptyState title="No buddies in the pool" description="Add volunteers from each team and location." action={<Button icon={Plus} onClick={() => setAdding(true)}>Add to pool</Button>} />;
  return (
    <PeopleFrame active="Buddies">
      <PageHeader
        title="Buddies"
        description="A buddy is a colleague from the same team or location, never the joiner's manager. Each buddy looks after at most 2 joiners at a time."
        actions={<Button icon={Plus} onClick={() => setAdding(true)}>Add to pool</Button>}
      />
      <AddToPoolDialog open={adding} onOpenChange={setAdding} people={[{ id: 'p1', name: 'Selvi Perumal', role: 'Quality' }, { id: 'p2', name: 'Ramesh Gowda', role: 'Operations' }]} onAdd={async () => {}} />
      {needs.length > 0 && (
        <Card title={`Needs a buddy (${needs.length})`}>
          {narrow ? (
            <ul className="yx-ppl__cards" aria-label="Joiners without a buddy">
              {needs.map((j) => (
                <li key={j.id} className="yx-ppl__rcard">
                  <span className="yx-ppl__rcard-name">{j.name}</span>
                  <span className="yx-ppl__sub">
                    {j.role} · {j.location}
                  </span>
                  <JoinsCell date={j.joins} />
                  {assignBtn(j)}
                </li>
              ))}
            </ul>
          ) : (
            <ul className="yx-ppl__checklist" aria-label="Joiners without a buddy">
              {needs.map((j) => (
                <li key={j.id} className="yx-ppl__check-row">
                  <div className="yx-ppl__check-main">
                    <span className="yx-ppl__check-title">{j.name}</span>
                    <span className="yx-ppl__check-meta">
                      <Text size="sm" tone="secondary">
                        {j.role} · {j.location}
                      </Text>
                    </span>
                  </div>
                  <div className="yx-ppl__check-side">
                    <JoinsCell date={j.joins} />
                    {assignBtn(j)}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
      <div className="yx-ppl__stack">
        {narrow ? (
          pool.length === 0 ? (
            emptyPool
          ) : (
            <ul className="yx-ppl__cards" aria-label="Buddy pool">
              {pool.map((b) => (
                <li key={b.id} className="yx-ppl__rcard">
                  <span className="yx-ppl__rcard-name">{b.name}</span>
                  <span className="yx-ppl__sub">
                    {b.team} · {b.location}
                  </span>
                  <span>{who(b)}</span>
                  {leavingNote(b)}
                  {load(b)}
                  <StatusBadge status={status(b)} />
                </li>
              ))}
            </ul>
          )
        ) : (
          <DataTable label="Buddy pool" columns={cols} rows={pool} getRowId={(r) => r.id} empty={emptyPool} />
        )}
        <Card title="Check-ins">
          <StatusChecklist label="Upcoming buddy check-ins" rows={open.map(checkRow)} today={TODAY} />
          {done.length > 0 && (
            <details className="yx-ppl__done-fold">
              <summary>Done ({done.length})</summary>
              <StatusChecklist label="Done buddy check-ins" rows={done.map(checkRow)} />
            </details>
          )}
        </Card>
      </div>
      <Drawer
        open={!!joiner}
        onOpenChange={(o) => !o && setForId(null)}
        title={`Assign a buddy to ${joiner?.name ?? ''}`}
        footer={
          <>
            <Button onClick={() => setForId(null)}>Cancel</Button>
            <Button variant="primary" onClick={() => sampleEarly.stop()}>
              Assign buddy
            </Button>
          </>
        }
      >
        {joiner && (
          <div className="yx-ppl__stack yx-ppl__drawer-body">
            <dl className="yx-ppl__dl">
              <div className="yx-ppl__dl-row"><dt>Role</dt><dd>{joiner.role}</dd></div>
              <div className="yx-ppl__dl-row"><dt>Team</dt><dd>{joiner.team}</dd></div>
              <div className="yx-ppl__dl-row"><dt>Location</dt><dd>{joiner.location}</dd></div>
              <div className="yx-ppl__dl-row"><dt>Joins</dt><dd>{formatDate(joiner.joins)}</dd></div>
              <div className="yx-ppl__dl-row"><dt>Manager</dt><dd>{joiner.manager}</dd></div>
            </dl>
            <FormField id="bd-pick" label="Buddy" required error={sampleEarly.errorOf('bd-pick')} helper={`Suggested from ${joiner.team} at ${joiner.location}. ${joiner.manager} is the manager, so isn't listed.`}>
              <PersonPicker
                people={pool.map((b) => {
                  const isFull = b.joiners.length >= b.cap;
                  return { id: b.id, name: b.name, role: b.team, department: b.location, note: `${b.joiners.length} of ${b.cap}${isFull ? ', full' : ''}`, disabled: isFull };
                })}
                value={pick}
                onChange={setPick}
              />
            </FormField>
            <InlineAlert tone="info">The buddy gets a welcome call, day-1 lunch and day-30 check-in tasks, with reminders.</InlineAlert>
          </div>
        )}
      </Drawer>
    </PeopleFrame>
  );
}
