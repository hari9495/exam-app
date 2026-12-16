// Answer 3332 (1): custom buttons. Settings › Custom buttons: a System Admin puts a button on a record page (a ticket, a
// person, a custom object record) that starts one switched-on workflow whose trigger is "A person presses a custom
// button". Who sees it is chosen by role; the server checks the role, the record and the workflow's rights on every press.
// CustomButtonBar: the buttons on a record page, with the optional "Are you sure?" text before the press.
import { useState } from 'react';
import './platform-b.css';
import { MousePointerClick } from 'lucide-react';
import { Button } from '../../components/button';
import { Badge } from '../../components/display';
import { Drawer } from '../../components/drawer';
import { EmptyState, ErrorState, InlineAlert, NoAccessState } from '../../components/feedback';
import { FormField } from '../../components/field';
import { Icon } from '../../components/foundations';
import { TextArea, TextField } from '../../components/inputs';
import { ConfirmDialog } from '../../components/overlay';
import { MultiSelect, Select } from '../../components/select';
import { Switch } from '../../components/choice';
import { FillPage, PageHeader } from '../../components/shell';
import { DataTable, type TableColumn } from '../../components/table';
import { useToastIfAny } from '../../components/notify';

export interface CustomButton {
  id: string;
  label: string;
  workflowId: string;
  workflow: string | null;
  recordType: string | null;
  profileIds: string[];
  confirmText: string | null;
  active: boolean;
  version: number;
}
export interface CustomButtonInput {
  label: string;
  workflowId: string;
  profileIds: string[];
  confirmText: string | null;
  active?: boolean;
  version?: number;
}
export interface CustomButtonsProps {
  state?: 'ready' | 'loading' | 'error' | 'no-access';
  onRetry?: () => void;
  /** The company switch (Settings › Policies, rules & automations). */
  on: boolean;
  buttons: CustomButton[];
  workflows: { id: string; name: string; recordType: string }[];
  profiles: { id: string; name: string }[];
  onSave?: (id: string | null, input: CustomButtonInput) => Promise<unknown>;
  onRemove?: (id: string) => Promise<unknown>;
  onOpenWorkflows?: () => void;
}
const errorText = (e: unknown) => (e instanceof Error && e.message ? e.message : 'That did not go through. Try again.');

export function CustomButtonsScreen({ state = 'ready', onRetry, on, buttons, workflows, profiles, onSave, onRemove, onOpenWorkflows }: CustomButtonsProps) {
  const [editing, setEditing] = useState<CustomButton | 'new' | null>(null);
  if (state === 'no-access') return <NoAccessState grantedBy="your System Admin" what="custom buttons" />;
  if (state === 'error') return <ErrorState title="We couldn't load the custom buttons." description="Retry in a moment. Nothing has changed." onRetry={onRetry} />;
  const roleNames = (ids: string[]) => ids.map((id) => profiles.find((p) => p.id === id)?.name ?? 'A removed role').join(', ');
  const cols: TableColumn<CustomButton>[] = [
    { key: 'label', header: 'Button', value: (b) => b.label, render: (b) => <strong>{b.label}</strong> },
    { key: 'workflow', header: 'Starts', value: (b) => b.workflow ?? '', render: (b) => b.workflow ?? <Badge tone="warning">Workflow switched off</Badge> },
    { key: 'record', header: 'On', value: (b) => b.recordType ?? '' },
    { key: 'roles', header: 'Shown to', value: (b) => roleNames(b.profileIds) },
    { key: 'active', header: 'Status', value: (b) => (b.active ? 'On' : 'Off'), render: (b) => <Badge tone={b.active ? 'success' : 'neutral'}>{b.active ? 'On' : 'Off'}</Badge> },
  ];
  return (
    // Rule 1278 x 635: the header and notes stay put; the list scrolls inside the page.
    <FillPage>
      <PageHeader
        title="Custom buttons"
        description="Buttons on record pages that start a workflow for that record."
        actions={
          <Button variant="primary" disabled={!onSave || !workflows.length} onClick={() => setEditing('new')}>
            Add a button
          </Button>
        }
      />
      {!on && <InlineAlert tone="info">Custom buttons are switched off for your company, so nobody sees them yet. Switch them on under Settings › Policies, rules &amp; automations.</InlineAlert>}
      {!workflows.length && (
        <InlineAlert tone="info" actions={onOpenWorkflows ? <Button variant="secondary" onClick={onOpenWorkflows}>Open Workflows</Button> : undefined}>
          A button starts a switched-on workflow whose trigger is &ldquo;A person presses a custom button&rdquo;. Build one in Workflows first.
        </InlineAlert>
      )}
      <DataTable
        label="Custom buttons"
        columns={cols}
        rows={state === 'ready' ? buttons : []}
        getRowId={(b) => b.id}
        state={state === 'loading' ? 'loading' : 'ready'}
        defaultGroupBy={null}
        onRowClick={onSave ? (b) => setEditing(b) : undefined}
        empty={<EmptyState compact icon={<Icon icon={MousePointerClick} />} title="No custom buttons yet." description="Add one to start a workflow from a record page." />}
      />
      {editing && <ButtonDrawer key={editing === 'new' ? 'new' : editing.id} button={editing === 'new' ? null : editing} workflows={workflows} profiles={profiles} onSave={onSave!} onRemove={onRemove} onClose={() => setEditing(null)} />}
    </FillPage>
  );
}

function ButtonDrawer({ button, workflows, profiles, onSave, onRemove, onClose }: { button: CustomButton | null; workflows: CustomButtonsProps['workflows']; profiles: CustomButtonsProps['profiles']; onSave: NonNullable<CustomButtonsProps['onSave']>; onRemove?: CustomButtonsProps['onRemove']; onClose: () => void }) {
  const toaster = useToastIfAny();
  const [label, setLabel] = useState(button?.label ?? '');
  const [workflowId, setWorkflowId] = useState<string | null>(button?.workflowId ?? null);
  const [profileIds, setProfileIds] = useState<string[]>(button?.profileIds ?? []);
  const [confirmText, setConfirmText] = useState(button?.confirmText ?? '');
  const [active, setActive] = useState(button?.active ?? true);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const labelError = label.trim().length < 2 ? 'Name the button (2 to 40 characters).' : undefined;
  const workflowError = workflowId ? undefined : 'Choose the workflow it starts.';
  const rolesError = profileIds.length ? undefined : 'Choose at least one role that sees it.';
  const save = async () => {
    setTried(true);
    if (labelError || workflowError || rolesError) return;
    setBusy(true);
    setFailed(null);
    try {
      await onSave(button?.id ?? null, { label: label.trim(), workflowId: workflowId!, profileIds, confirmText: confirmText.trim() || null, ...(button ? { active, version: button.version } : {}) });
      toaster?.toast({ tone: 'success', title: button ? 'Button saved.' : 'Button added.' });
      onClose();
    } catch (e) {
      setFailed(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Drawer
      open
      onOpenChange={(o) => !o && onClose()}
      title={button ? 'Edit button' : 'Add a button'}
      footer={
        <>
          {button && onRemove && (
            <ConfirmDialog trigger={<Button variant="secondary">Remove</Button>} title="Remove this button?" consequence="It goes from every record page. Runs it already started carry on." confirmLabel="Remove" destructive onConfirm={async () => (await onRemove(button.id), onClose())} />
          )}
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={busy} onClick={() => void save()}>
            Save
          </Button>
        </>
      }
    >
      <div className="yxp-stack">
        {failed && <InlineAlert tone="danger">{failed}</InlineAlert>}
        <FormField label="Button text" required error={tried ? labelError : undefined} helper="What people see on the record, e.g. Send to payroll partner.">
          <TextField value={label} maxLength={40} onChange={setLabel} />
        </FormField>
        <FormField label="Workflow it starts" required error={tried ? workflowError : undefined} helper="Switched-on workflows whose trigger is a custom button. The button shows on that workflow's records.">
          <Select options={workflows.map((w) => ({ value: w.id, label: `${w.name} (${w.recordType})` }))} value={workflowId} onChange={setWorkflowId} />
        </FormField>
        <FormField label="Shown to" required error={tried ? rolesError : undefined} helper="Only people with one of these roles see it, and only on records they can open.">
          <MultiSelect options={profiles.map((p) => ({ value: p.id, label: p.name }))} value={profileIds} onChange={setProfileIds} searchable />
        </FormField>
        <FormField label="Are you sure? text" optional helper="Asked before the workflow starts. Leave it empty to start at once.">
          <TextArea value={confirmText} maxLength={300} rows={2} onChange={setConfirmText} />
        </FormField>
        {button && <Switch checked={active} onChange={setActive} label="Button on" description="Off: it shows on no record until switched on again." />}
      </div>
    </Drawer>
  );
}

export interface RecordButton {
  id: string;
  label: string;
  confirmText: string | null;
}
/** The custom buttons on a record page. Nothing shows when the person has none here. */
export function CustomButtonBar({ buttons, onPress }: { buttons: RecordButton[]; onPress: (id: string) => Promise<unknown> }) {
  const toaster = useToastIfAny();
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  if (!buttons.length) return null;
  const press = async (b: RecordButton) => {
    setBusy(b.id);
    setFailed(null);
    try {
      await onPress(b.id);
      toaster?.toast({ tone: 'success', title: `${b.label}: started.` });
    } catch (e) {
      setFailed(errorText(e));
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="yxp-stack yxp-stack--tight">
      <div className="yxp-row" role="group" aria-label="Custom buttons">
        {buttons.map((b) =>
          b.confirmText ? (
            <ConfirmDialog key={b.id} trigger={<Button variant="secondary">{b.label}</Button>} title={`${b.label}?`} consequence={b.confirmText} confirmLabel={b.label} onConfirm={async () => {
                await onPress(b.id);
                toaster?.toast({ tone: 'success', title: `${b.label}: started.` });
              }}
            />
          ) : (
            <Button key={b.id} variant="secondary" loading={busy === b.id} onClick={() => void press(b)}>
              {b.label}
            </Button>
          ),
        )}
      </div>
      {failed && <InlineAlert tone="danger">{failed}</InlineAlert>}
    </div>
  );
}
