// Field access (platform tools group 6, item 106; founder answer 3038): Settings › People & Access › Field access.
// Design first, no live page yet. Each field of the employee record has its data class (P02 §4.4); per role HR sets
// hidden, masked, view or edit, and how far (own record, team, entity, company). A loosening shows who gains access and
// waits for a second HR admin; a tightening applies at once. Special fields (Aadhaar, health, disability) and statutory
// fields (PAN, UAN, ESIC, bank) have a floor: they never open past it for a role without the field's own key.
import { useState } from 'react';
import { Lock } from 'lucide-react';
import { Button } from '../../components/button';
import { Badge, type BadgeTone } from '../../components/display';
import { Drawer } from '../../components/drawer';
import { EmptyState, InlineAlert } from '../../components/feedback';
import { FormField, useTooEarly } from '../../components/field';
import { Icon } from '../../components/foundations';
import { TextArea } from '../../components/inputs';
import { useToast } from '../../components/notify';
import { Dialog } from '../../components/overlay';
import { Segment } from '../../components/segment';
import { Select } from '../../components/select';
import { Card, DescriptionList, PageHeader, Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/shell';
import { DataTable, type TableColumn } from '../../components/table';
import { DesktopFrame } from '../_kit/frames';

export type FieldClass = 'public' | 'internal' | 'personal' | 'confidential' | 'special';
export type AccessLevel = 'hidden' | 'masked' | 'view' | 'edit';
export type AccessReach = 'own' | 'team' | 'entity' | 'company';

export interface FieldDef {
  key: string;
  label: string;
  group: string;
  cls: FieldClass;
  /** PAN, UAN, ESIC, bank account: statutory identity, with a floor like Special data. */
  statutory?: boolean;
  /** The key that lets a role past the floor (Aadhaar: employee.aadhaar.view). */
  floorKey?: string;
}
export interface RoleDef {
  id: string;
  name: string;
  /** Keys the role holds that matter here (a floor key opens past the floor). */
  keys: string[];
  people: number;
}
export interface Cell {
  level: AccessLevel;
  reach: AccessReach;
}
export interface FieldChange {
  id: string;
  field: string;
  role: string;
  from: Cell;
  to: Cell;
  reason: string;
  raisedBy: string;
  raisedById: string;
  raisedAt: string;
  gains: number;
  loses: number;
}
export interface FieldHistoryRow {
  id: string;
  at: string;
  field: string;
  role: string;
  from: Cell;
  to: Cell;
  by: string;
  approvedBy: string | null;
}

export const LEVEL_LABEL: Record<AccessLevel, string> = { hidden: 'Hidden', masked: 'Masked', view: 'View', edit: 'Edit' };
const LEVEL_TONE: Record<AccessLevel, BadgeTone> = { hidden: 'neutral', masked: 'info', view: 'warning', edit: 'danger' };
export const REACH_LABEL: Record<AccessReach, string> = { own: 'Own record', team: 'Their team', entity: 'Their legal entity', company: 'Whole company' };
/** In the matrix cells, so five roles fit 1278 px. */
const REACH_SHORT: Record<AccessReach, string> = { own: 'Own', team: 'Team', entity: 'Entity', company: 'All' };
const CLASS_LABEL: Record<FieldClass, string> = { public: 'Public', internal: 'Internal', personal: 'Personal', confidential: 'Confidential', special: 'Special' };
const CLASS_TONE: Record<FieldClass, BadgeTone> = { public: 'neutral', internal: 'neutral', personal: 'info', confidential: 'warning', special: 'danger' };
const RANK: Record<AccessLevel, number> = { hidden: 0, masked: 1, view: 2, edit: 3 };
const REACH_RANK: Record<AccessReach, number> = { own: 0, team: 1, entity: 2, company: 3 };

/** The highest level a role may reach on a field: Special and statutory fields stop at Masked without the field's key. */
export function floorOf(field: FieldDef, role: RoleDef): AccessLevel {
  const floored = field.cls === 'special' || field.statutory;
  return floored && !(field.floorKey && role.keys.includes(field.floorKey)) ? 'masked' : 'edit';
}
/** A change opens more (a higher level, or the same level further): it needs a second person. */
export const isLoosening = (from: Cell, to: Cell) => RANK[to.level] > RANK[from.level] || (RANK[to.level] === RANK[from.level] && to.level !== 'hidden' && REACH_RANK[to.reach] > REACH_RANK[from.reach]);
export const cellText = (c: Cell) => (c.level === 'hidden' ? 'Hidden' : `${LEVEL_LABEL[c.level]} · ${REACH_LABEL[c.reach]}`);

export interface FieldAccessScreenProps {
  fields: FieldDef[];
  roles: RoleDef[];
  /** field key → role id → cell. */
  cells: Record<string, Record<string, Cell>>;
  pending: FieldChange[];
  history: FieldHistoryRow[];
  meId: string;
  view?: 'fields' | 'approvals' | 'history';
  /** Stories: the change drawer open on this field and role, with this choice. */
  changeOpen?: { field: string; role: string; to?: Cell; reason?: string };
  /** Who gains or loses access with a change (the live page asks the API). */
  preview?: (field: string, role: string, to: Cell) => { gains: number; loses: number; names: string[] };
}

function FieldName({ f }: { f: FieldDef }) {
  return (
    <span className="yx-fa-field">
      <span>{f.label}</span>
      <Badge tone={CLASS_TONE[f.cls]}>{CLASS_LABEL[f.cls]}</Badge>
      {(f.cls === 'special' || f.statutory) && (
        <Badge tone="neutral">
          <Icon icon={Lock} size="sm" /> Floor: Masked
        </Badge>
      )}
    </span>
  );
}

export function FieldAccessScreen(props: FieldAccessScreenProps) {
  const { fields, roles, cells, meId } = props;
  const { toast } = useToast();
  const [view, setView] = useState(props.view ?? 'fields');
  const [group, setGroup] = useState<string>('All');
  const [editing, setEditing] = useState<{ field: string; role: string } | null>(props.changeOpen ? { field: props.changeOpen.field, role: props.changeOpen.role } : null);
  const [to, setTo] = useState<Cell | null>(props.changeOpen?.to ?? null);
  const [reason, setReason] = useState(props.changeOpen?.reason ?? '');
  const [sendingBack, setSendingBack] = useState<FieldChange | null>(null);
  const [backReason, setBackReason] = useState('');
  const groups = ['All', ...Array.from(new Set(fields.map((f) => f.group)))];
  const shown = fields.filter((f) => group === 'All' || f.group === group);
  const field = fields.find((f) => f.key === editing?.field);
  const role = roles.find((r) => r.id === editing?.role);
  const from = field && role ? cells[field.key]?.[role.id] ?? { level: 'hidden' as const, reach: 'own' as const } : null;
  const target = to ?? from;
  const floor = field && role ? floorOf(field, role) : 'edit';
  const beyond = Boolean(target && RANK[target.level] > RANK[floor]);
  const loosening = Boolean(from && target && isLoosening(from, target));
  const same = Boolean(from && target && from.level === target.level && from.reach === target.reach);
  const early = useTooEarly(
    [
      beyond && field && { fieldId: 'fa-level', message: `${field.label} is ${field.cls === 'special' ? 'Special data' : 'statutory identity'}: it never opens past Masked for a role without its own key.` },
      same && { fieldId: 'fa-level', message: 'Choose a different access first.' },
      loosening && reason.trim().length < 10 && { fieldId: 'fa-reason', message: 'Say why this role needs more, in a sentence or more.' },
    ].filter(Boolean) as { fieldId: string; message: string }[],
  );
  const preview = field && role && target && !same ? props.preview?.(field.key, role.id, target) : undefined;
  const close = () => {
    setEditing(null);
    setTo(null);
    setReason('');
    early.reset();
  };
  const cols: TableColumn<FieldDef>[] = [
    { key: 'field', header: 'Field', value: (f) => f.label, render: (f) => <FieldName f={f} />, width: 240 },
    ...roles.map(
      (r): TableColumn<FieldDef> => ({
        key: r.id,
        header: r.name,
        value: (f) => cellText(cells[f.key]?.[r.id] ?? { level: 'hidden', reach: 'own' }),
        render: (f) => {
          const c = cells[f.key]?.[r.id] ?? { level: 'hidden' as const, reach: 'own' as const };
          return (
            <Button size="sm" aria-label={`Change ${f.label} for ${r.name}: now ${cellText(c)}`} onClick={() => setEditing({ field: f.key, role: r.id })}>
              <Badge tone={LEVEL_TONE[c.level]}>{LEVEL_LABEL[c.level]}</Badge>
              {c.level !== 'hidden' && <span className="yx-fa-reach">{REACH_SHORT[c.reach]}</span>}
            </Button>
          );
        },
      }),
    ),
  ];
  const panel = [
    { label: 'People & Access', items: ['Roles & access', 'Field access', 'Groups', 'Privacy'].map((l) => ({ label: l, active: l === 'Field access' })) },
  ];
  return (
    <DesktopFrame area="settings" panelTitle="Settings" panel={panel}>
      <PageHeader
        title="Field access"
        description="Who sees each field of the employee record, and how far. Opening a field more needs a second HR admin; Special and statutory fields never open past their floor."
        facts={`${fields.length} fields · ${roles.length} roles · ${props.pending.length} waiting for a second person`}
      />
      <Tabs value={view} onValueChange={(v) => setView(v as typeof view)}>
        <TabsList aria-label="Field access">
          <TabsTrigger value="fields">Fields</TabsTrigger>
          <TabsTrigger value="approvals" count={props.pending.length}>
            Waiting for approval
          </TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>
        <TabsContent value="fields">
          <div className="yx-fa-stack">
            <Segment label="Field group" value={group} onChange={setGroup} options={groups.map((g) => ({ value: g, label: g }))} />
            <DataTable label="Field access by role" columns={cols} rows={shown} getRowId={(f) => f.key} />
            <p className="yx-fa-muted">Hidden: not shown at all. Masked: •••• and the last four characters. View: read. Edit: read and change (changes still follow their own approvals). Own, Team, Entity, All: their own record, the people under them, their legal entity, the whole company.</p>
          </div>
        </TabsContent>
        <TabsContent value="approvals">
          {props.pending.length ? (
            <div className="yx-fa-stack">
              {props.pending.map((c) => {
                const f = fields.find((x) => x.key === c.field);
                const r = roles.find((x) => x.id === c.role);
                const mine = c.raisedById === meId;
                return (
                  <Card
                    key={c.id}
                    title={`${f?.label ?? c.field} · ${r?.name ?? c.role}`}
                    actions={
                      mine ? undefined : (
                        <>
                          <Button size="sm" onClick={() => setSendingBack(c)}>
                            Send back
                          </Button>
                          <Button size="sm" variant="primary" onClick={() => toast({ tone: 'success', title: 'Approved: the change applies now' })}>
                            Approve
                          </Button>
                        </>
                      )
                    }
                  >
                    <DescriptionList
                      items={[
                        { label: 'Change', value: `${cellText(c.from)} → ${cellText(c.to)}` },
                        { label: 'Who gains access', value: `${c.gains} ${c.gains === 1 ? 'person' : 'people'}` },
                        { label: 'Why', value: c.reason },
                        { label: 'Asked by', value: `${c.raisedBy} on ${c.raisedAt}` },
                      ]}
                    />
                    {mine && <InlineAlert tone="info" title="You asked for this; another HR admin decides.">It applies only after their approval.</InlineAlert>}
                  </Card>
                );
              })}
            </div>
          ) : (
            <EmptyState title="Nothing waiting." description="A change that opens a field more waits here for a second HR admin." />
          )}
        </TabsContent>
        <TabsContent value="history">
          <DataTable
            label="Field access history"
            columns={[
              { key: 'at', header: 'When', value: (h: FieldHistoryRow) => h.at },
              { key: 'field', header: 'Field', value: (h) => fields.find((f) => f.key === h.field)?.label ?? h.field },
              { key: 'role', header: 'Role', value: (h) => roles.find((r) => r.id === h.role)?.name ?? h.role },
              { key: 'change', header: 'Change', value: (h) => `${cellText(h.from)} → ${cellText(h.to)}`, width: 320 },
              { key: 'by', header: 'Changed by', value: (h) => h.by },
              { key: 'approved', header: 'Approved by', value: (h) => h.approvedBy ?? 'Applied at once (closed more)' },
            ]}
            rows={props.history}
            getRowId={(h) => h.id}
            empty={<EmptyState title="No changes yet." />}
          />
        </TabsContent>
      </Tabs>
      {field && role && from && target && (
        <Drawer
          open
          onOpenChange={(o) => !o && close()}
          title={`${field.label} for ${role.name}`}
          subtitle={`${CLASS_LABEL[field.cls]} data · now ${cellText(from)} · ${role.people} people hold this role`}
          footer={
            <>
              <Button onClick={close}>Cancel</Button>
              <Button
                variant="primary"
                onClick={() => {
                  if (early.stop()) return;
                  toast({ tone: 'success', title: loosening ? 'Sent to a second HR admin' : 'Saved: access closed now' });
                  close();
                }}
              >
                {loosening ? 'Send for approval' : 'Save'}
              </Button>
            </>
          }
        >
          <div className="yx-fa-stack">
            {(field.cls === 'special' || field.statutory) && (
              <InlineAlert tone="warning" title={`Floor: ${role.name} can reach Masked at most`}>
                {field.cls === 'special' ? 'Special data (P02 §4.4) never opens past Masked without its own key.' : 'Statutory identity (PAN, UAN, ESIC, bank) never opens past Masked without the identity key.'}
                {floor === 'edit' ? ' This role holds the key, so the floor does not apply to it.' : ''}
              </InlineAlert>
            )}
            <FormField id="fa-level" label="Access" required error={early.errorOf('fa-level')}>
              <Segment label="Access" value={target.level} onChange={(level) => setTo({ ...target, level })} options={(['hidden', 'masked', 'view', 'edit'] as AccessLevel[]).map((l) => ({ value: l, label: LEVEL_LABEL[l] }))} />
            </FormField>
            {target.level !== 'hidden' && (
              <FormField label="How far" helper="Their own record only, the people under them, their legal entity, or everyone.">
                <Select aria-label="How far" value={target.reach} onChange={(v) => v && setTo({ ...target, reach: v })} options={(['own', 'team', 'entity', 'company'] as AccessReach[]).map((r) => ({ value: r, label: REACH_LABEL[r] }))} />
              </FormField>
            )}
            {beyond && (
              <InlineAlert tone="danger" title={`${LEVEL_LABEL[target.level]} is past the floor for ${role.name}: the most is Masked.`}>
                Give the role its own key in Roles & access first (a second System Admin approves that), or keep it Masked.
              </InlineAlert>
            )}
            {preview && !beyond && (
              <Card title="Before you save: who this changes">
                <DescriptionList
                  items={[
                    { label: 'Gain access', value: `${preview.gains} ${preview.gains === 1 ? 'person' : 'people'}` },
                    { label: 'Lose access', value: `${preview.loses} ${preview.loses === 1 ? 'person' : 'people'}` },
                    ...(preview.names.length ? [{ label: 'For example', value: preview.names.join(', ') }] : []),
                  ]}
                />
              </Card>
            )}
            {loosening && !beyond && <InlineAlert tone="info" title="This opens the field more, so a second HR admin approves it before it applies." />}
            <FormField id="fa-reason" label="Why" required={loosening} optional={!loosening} error={early.errorOf('fa-reason')} helper="Kept with the change in the audit log.">
              <TextArea rows={3} value={reason} onChange={setReason} maxLength={500} />
            </FormField>
          </div>
        </Drawer>
      )}
      <Dialog
        open={Boolean(sendingBack)}
        onOpenChange={(o) => !o && setSendingBack(null)}
        title="Send back the change"
        size="md"
        footer={
          <>
            <Button onClick={() => setSendingBack(null)}>Cancel</Button>
            <Button variant="primary" onClick={() => (setSendingBack(null), toast({ tone: 'success', title: 'Sent back with your note' }))}>
              Send back
            </Button>
          </>
        }
      >
        <FormField label="Note to the person who asked" required>
          <TextArea rows={3} value={backReason} onChange={setBackReason} maxLength={500} />
        </FormField>
      </Dialog>
    </DesktopFrame>
  );
}
