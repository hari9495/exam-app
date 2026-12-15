import { useEffect, useState } from 'react';
import { Button } from '../../components/button';
import { DatePicker } from '../../components/date';
import { EmptyState, ErrorState, InlineAlert, NoAccessState, Skeleton } from '../../components/feedback';
import { FormField, useTooEarly } from '../../components/field';
import { Text } from '../../components/foundations';
import { TextArea, TextField } from '../../components/inputs';
import { ConfirmDialog, Dialog } from '../../components/overlay';
import { Segment } from '../../components/segment';
import { Select } from '../../components/select';
import { useToast } from '../../components/notify';
import { Breadcrumbs, Card, DescriptionList, PageHeader } from '../../components/shell';
import { DataTable, type TableColumn } from '../../components/table';
import { dayKey } from '../../lib/dates';
import { dateLabel, errorText } from '../org/org-kit';
import { codeOf, ConfidentialBadge, GrantStatusBadge, isSystemAdmin, SCOPE_LABEL, SCOPE_TARGET, SystemAdminBadge } from './access-kit';
import { Badge } from '../../components/display';
import { HiringFieldAccess, UserGroupsPanel, type HiringFieldAccessProps, type UserGroupsPanelProps } from './hiring-access';
import type { AccessRequestRow, AccessRole, AccessUser, EffectiveAccess, Grant, GrantInput, LoadState, RoleTemplate, ScopeChoices, ScopeType } from './types';

// Settings › Roles & access (PLT-11; P02 §4.2–4.3, §4.6, §7): who holds which role over which people. A role
// opening Confidential data waits for a second admin (never the one who asked, never the person receiving it);
// a grant over many people asks for a confirmed warning first (YX-SEC-18). The API checks every rule.

export interface RolesAccessScreenProps {
  state: LoadState;
  onRetry?: () => void;
  users: AccessUser[];
  roles: AccessRole[];
  templates: RoleTemplate[];
  grants: Grant[];
  scopes: ScopeChoices;
  /** The signed-in admin: they never decide a grant they asked for or that is theirs. */
  meId: string;
  today: string;
  loadEffective: (userId: string) => Promise<EffectiveAccess>;
  onGrant: (input: GrantInput) => Promise<void>;
  onApprove: (grantId: string) => Promise<void>;
  onReject: (grantId: string, reason: string) => Promise<void>;
  onRevoke: (grantId: string, reason: string) => Promise<void>;
  onFromTemplate: (templateKey: string, name: string) => Promise<void>;
  /** Answer 795: deletes a role nobody holds, with a reason (the Delete button shows only when this is passed). */
  onDeleteRole?: (roleId: string, reason: string) => Promise<void>;
  /**
   * Answer 946: requests from "You don't have access" pages. Approve gives a role (the usual rules: a Confidential role
   * waits for a second admin), until a last day within the company's longest access; refuse says why.
   */
  requests?: AccessRequestRow[];
  /** The company setting "Longest access" (days). */
  maxDays?: number;
  onApproveRequest?: (requestId: string, input: GrantInput) => Promise<void>;
  onRefuseRequest?: (requestId: string, reason: string) => Promise<void>;
  /** Stories: the tab shown first, and a role whose Delete dialog is open. */
  initialView?: View;
  deletingRoleId?: string;
  /** Makes the person a System Admin (true) or takes it away (false); the API asks for a second factor and refuses the last one. */
  onSystemAdmin: (userId: string, makeAdmin: boolean, reason: string) => Promise<void>;
  /** Answer 2426 (from /v2): what each hiring role may do with governed candidate and job fields (absent hides the tab). */
  hiringFields?: HiringFieldAccessProps;
  /** Answer 2430 (from /v2): named staff groups that hiring work goes to (absent hides the tab). */
  groups?: UserGroupsPanelProps;
}

type View = 'people' | 'waiting' | 'requests' | 'roles' | 'fields' | 'groups';
const REQUEST_STATE: Record<AccessRequestRow['state'], { label: string; tone: 'info' | 'warning' | 'success' | 'neutral' | 'danger' }> = {
  waiting: { label: 'Waiting for you', tone: 'warning' },
  approval: { label: 'Given · second admin approves', tone: 'info' },
  open: { label: 'Open', tone: 'success' },
  refused: { label: 'Refused', tone: 'danger' },
  ended: { label: 'Ended', tone: 'neutral' },
};
const userLabel = (u: AccessUser) => `${u.name ? `${u.name} · ${u.email}` : u.email}${isSystemAdmin(u) ? ' · System Admin' : ''}`;
const SCOPE_TYPES = (Object.keys(SCOPE_LABEL) as ScopeType[]).filter((t) => t !== 'one_report');
const scopeText = (g: Grant) => (g.scope.name ? `${SCOPE_LABEL[g.scope.type]}: ${g.scope.name}` : SCOPE_LABEL[g.scope.type]);
const period = (g: Grant) => {
  const end = g.revokedAt ? dayKey(new Date(g.revokedAt)) : g.validTo;
  return end ? `${dateLabel(g.validFrom)} to ${dateLabel(end)}` : `From ${dateLabel(g.validFrom)}`;
};

const dayAfter = (today: string, n: number) => {
  const d = new Date(`${today}T00:00:00`);
  d.setDate(d.getDate() + n);
  return d;
};

function GrantDialog({ users, roles, scopes, userId, today, onGrant, onClose, request, maxDays = 30 }: Pick<RolesAccessScreenProps, 'users' | 'roles' | 'scopes' | 'today' | 'onGrant' | 'maxDays'> & { userId: string | null; onClose: () => void; request?: AccessRequestRow }) {
  const [user, setUser] = useState<string | null>(request?.user.id ?? userId);
  const [role, setRole] = useState<string | null>(null);
  const [scopeType, setScopeType] = useState<ScopeType | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [from, setFrom] = useState<Date | null>(new Date(`${today}T00:00:00`));
  // A request's access ends by itself: the last day is the asked length, never past the company's longest access.
  const last = request ? dayAfter(today, maxDays - 1) : undefined;
  const [to, setTo] = useState<Date | null>(request ? dayAfter(today, Math.min(request.days, maxDays) - 1) : null);
  const [reason, setReason] = useState(request ? `Access request: ${request.reason}`.slice(0, 500) : '');
  const [risk, setRisk] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const picked = roles.find((r) => r.id === role);
  const targetList = scopeType && SCOPE_TARGET[scopeType] ? scopes[SCOPE_TARGET[scopeType]!] : null;
  // The button is never disabled: pressing it early names each missing field and moves focus there (walk-through 11 Nov 2026).
  const early = useTooEarly(
    [
      !user && { fieldId: 'ga-user', message: 'Choose the person.' },
      !role && { fieldId: 'ga-role', message: 'Choose the role.' },
      !scopeType && { fieldId: 'ga-scope', message: 'Choose over whom.' },
      targetList && !target && { fieldId: 'ga-target', message: `Choose the ${SCOPE_LABEL[scopeType!].toLowerCase()}.` },
      !from && { fieldId: 'ga-from', message: 'Choose the start date.' },
      request && !to && { fieldId: 'ga-to', message: 'Choose the last day: access from a request always ends.' },
      request && to && last && to > last && { fieldId: 'ga-to', message: `At most ${maxDays} days from today.` },
      !reason.trim() && { fieldId: 'ga-reason', message: 'Say why: it is kept on the record.' },
    ].filter(Boolean) as { fieldId: string; message: string }[],
  );
  const send = async () => {
    if (early.stop()) return;
    setBusy(true);
    setError(null);
    try {
      await onGrant({ userId: user!, permissionProfileId: role!, scopeType: scopeType!, ...(targetList ? { scopeId: target! } : {}), validFrom: dayKey(from!), ...(to ? { validTo: dayKey(to) } : {}), reason: reason.trim(), ...(risk ? { confirmRisk: true } : {}) });
      onClose();
    } catch (e) {
      if (codeOf(e) === 'RISK_CONFIRMATION_REQUIRED') setRisk(errorText(e));
      else setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      size="md"
      title={request ? `Give ${request.user.name} access` : 'Give access'}
      description={request ? `They asked for ${request.what} for ${request.days} ${request.days === 1 ? 'day' : 'days'}. Choose the role that opens it; roles that open pay, identity or bank details wait for another admin's approval.` : "A role over a set of people, from a date. Roles that open pay, identity or bank details wait for another admin's approval."}
      preventClose={busy}
      // Above the buttons, never scrolled out of sight (founder review 14 Oct 2026).
      notice={
        (risk || error) && (
          <>
            {risk && <InlineAlert tone="warning" title="Check before you continue">{risk}</InlineAlert>}
            {error && <InlineAlert tone="danger" title={error} />}
          </>
        )
      }
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" loading={busy} onClick={() => void send()}>
            {risk ? (picked?.confidential ? 'Send for approval anyway' : 'Give access anyway') : picked?.confidential ? 'Send for approval' : 'Give access'}
          </Button>
        </>
      }
    >
      {!request && (
        <FormField id="ga-user" error={early.errorOf('ga-user')} label="Person" required>
          <Select aria-label="Person" value={user} onChange={setUser} searchable options={users.map((u) => ({ value: u.id, label: userLabel(u) }))} />
        </FormField>
      )}
      <FormField id="ga-role" error={early.errorOf('ga-role')} label="Role" required helper={picked?.confidential ? 'Opens Confidential data: another admin approves it.' : undefined}>
        <Select aria-label="Role" value={role} onChange={(v) => (setRole(v), setRisk(null))} options={roles.map((r) => ({ value: r.id, label: r.confidential ? `${r.name} (Confidential)` : r.name }))} />
      </FormField>
      <FormField id="ga-scope" error={early.errorOf('ga-scope')} label="Over" required helper={picked?.companyWideOnly.length ? `${picked.companyWideOnly.length === 1 ? 'One of this role’s permissions works' : `${picked.companyWideOnly.length} of this role’s permissions work`} only over the whole company.` : undefined}>
        <Select aria-label="Over" value={scopeType} onChange={(v) => (setScopeType(v), setTarget(null), setRisk(null))} options={SCOPE_TYPES.map((t) => ({ value: t, label: SCOPE_LABEL[t] }))} />
      </FormField>
      {targetList && (
        <FormField id="ga-target" error={early.errorOf('ga-target')} label={SCOPE_LABEL[scopeType!]} required>
          <Select aria-label={SCOPE_LABEL[scopeType!]} value={target} onChange={(v) => (setTarget(v), setRisk(null))} searchable options={targetList} />
        </FormField>
      )}
      <FormField id="ga-from" error={early.errorOf('ga-from')} label="From" required>
        <DatePicker value={from} onChange={setFrom} min={new Date(`${today}T00:00:00`)} />
      </FormField>
      <FormField id="ga-to" error={early.errorOf('ga-to')} label="Until" {...(request ? { required: true, helper: `The last day; access ends by itself. At most ${maxDays} days.` } : { optional: true, helper: 'Leave empty for no end date. Auditors and cover roles should have one.' })}>
        <DatePicker value={to} onChange={setTo} min={from ?? undefined} max={last} />
      </FormField>
      <FormField id="ga-reason" error={early.errorOf('ga-reason')} label="Reason" required helper="Kept on the record.">
        <TextArea value={reason} onChange={setReason} rows={2} maxLength={500} />
      </FormField>
    </Dialog>
  );
}

function TemplateDialog({ templates, onFromTemplate, onClose }: { templates: RoleTemplate[]; onFromTemplate: RolesAccessScreenProps['onFromTemplate']; onClose: () => void }) {
  const [key, setKey] = useState<string | null>(null);
  const [name, setName] = useState('');
  const t = templates.find((x) => x.key === key);
  const [tried, setTried] = useState(false);
  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      size="md"
      title="New role from a template"
      consequence="The template stays as it is; you can change the new role's permissions afterwards."
      confirmLabel="Create role"
      onConfirm={async () => {
        setTried(true);
        if (!key || !name.trim()) return false;
        await onFromTemplate(key, name.trim());
        onClose();
      }}
    >
      <FormField id="rt-template" label="Template" required error={tried && !key ? 'Choose a template.' : null}>
        <Select aria-label="Template" value={key} onChange={(v) => (setKey(v), setName(templates.find((x) => x.key === v)?.name ?? ''))} options={templates.map((x) => ({ value: x.key, label: x.name }))} />
      </FormField>
      {t && (
        <Text as="p" tone="secondary" size="sm">
          {`${t.summary} Not included: ${t.cannot}`}
        </Text>
      )}
      <FormField id="rt-name" label="Role name" required error={tried && !name.trim() ? 'Enter the role name.' : null}>
        <TextField value={name} onChange={setName} maxLength={200} />
      </FormField>
    </ConfirmDialog>
  );
}

type Ask = { kind: 'revoke' | 'reject'; grant: Grant };

/** Answer 946: refuse a request with a reason the person reads. */
function RefuseRequestDialog({ request, onRefuse, onClose }: { request: AccessRequestRow; onRefuse: (id: string, reason: string) => Promise<void>; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const early = useTooEarly(reason.trim() ? [] : [{ fieldId: 'rr-reason', message: 'Say why: they read it.' }]);
  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Refuse ${request.user.name}'s request?`}
      consequence={`They asked for ${request.what}. They are told, with your reason, and can ask again.`}
      confirmLabel="Refuse"
      destructive
      onConfirm={async () => {
        if (early.stop()) return false;
        await onRefuse(request.id, reason.trim());
        onClose();
      }}
    >
      <FormField id="rr-reason" label="Reason" required error={early.errorOf('rr-reason')} helper="They read it; it is kept on the record.">
        <TextArea value={reason} onChange={setReason} rows={2} maxLength={500} />
      </FormField>
    </ConfirmDialog>
  );
}

function ReasonDialog({ ask, onClose, onRevoke, onReject }: { ask: Ask; onClose: () => void; onRevoke: RolesAccessScreenProps['onRevoke']; onReject: RolesAccessScreenProps['onReject'] }) {
  const [reason, setReason] = useState('');
  const g = ask.grant;
  const [tried, setTried] = useState(false);
  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={ask.kind === 'revoke' ? `Revoke ${g.role.name} from ${g.userName}?` : `Reject ${g.role.name} for ${g.userName}?`}
      consequence={ask.kind === 'revoke' ? 'The access ends now. The grant stays on the record.' : 'The grant never starts. It stays on the record.'}
      confirmLabel={ask.kind === 'revoke' ? 'Revoke' : 'Reject'}
      destructive
      onConfirm={async () => {
        setTried(true);
        if (!reason.trim()) return false;
        await (ask.kind === 'revoke' ? onRevoke(g.id, reason.trim()) : onReject(g.id, reason.trim()));
        onClose();
      }}
    >
      <FormField id="gr-reason" label="Reason" required error={tried && !reason.trim() ? 'Enter a reason.' : null}>
        <TextArea value={reason} onChange={setReason} rows={2} maxLength={500} />
      </FormField>
    </ConfirmDialog>
  );
}

/** Answer 795: a role nobody holds goes, with a reason; one with past grants is kept out of sight for their history. */
function DeleteRoleDialog({ role, onDelete, onClose }: { role: AccessRole; onDelete: (roleId: string, reason: string) => Promise<void>; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Delete the role ${role.name}?`}
      consequence="Nobody holds it. It leaves the list and cannot be given again; past grants keep their history. Recorded in the audit log."
      confirmLabel="Delete role"
      destructive
      onConfirm={async () => {
        setTried(true);
        if (!reason.trim()) return false;
        await onDelete(role.id, reason.trim());
        onClose();
      }}
    >
      <FormField id="dr-reason" label="Reason" required error={tried && !reason.trim() ? 'Enter a reason.' : null}>
        <TextArea value={reason} onChange={setReason} rows={2} maxLength={500} />
      </FormField>
    </ConfirmDialog>
  );
}

function SystemAdminDialog({ user, onSystemAdmin, onClose }: { user: AccessUser; onSystemAdmin: RolesAccessScreenProps['onSystemAdmin']; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const remove = isSystemAdmin(user);
  const name = user.name ?? user.email;
  const [tried, setTried] = useState(false);
  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={remove ? `Remove ${name} as System Admin?` : `Make ${name} a System Admin?`}
      consequence={
        remove
          ? 'They can no longer decide who has access. Any other roles they hold stay. They sign in again, and every System Admin gets an email.'
          : 'They can decide who has access and give rights to others. They sign in again to see the new menus and must use two-step verification. Every System Admin gets an email.'
      }
      confirmLabel={remove ? 'Remove System Admin' : 'Make System Admin'}
      destructive={remove}
      onConfirm={async () => {
        setTried(true);
        if (!reason.trim()) return false;
        await onSystemAdmin(user.id, !remove, reason.trim());
        onClose();
      }}
    >
      <FormField id="sa-reason" label="Reason" required helper="Kept on the record." error={tried && !reason.trim() ? 'Enter a reason.' : null}>
        <TextArea value={reason} onChange={setReason} rows={2} maxLength={500} />
      </FormField>
    </ConfirmDialog>
  );
}

function SystemAdminCard({ user, admins, onChange }: { user: AccessUser; admins: AccessUser[]; onChange: () => void }) {
  const admin = isSystemAdmin(user);
  return (
    <Card
      title={<span className="yx-ppl2__row">System Admin{admin && <SystemAdminBadge />}</span>}
      actions={
        <Button size="sm" variant="secondary" onClick={onChange}>
          {admin ? 'Remove System Admin' : 'Make System Admin'}
        </Button>
      }
    >
      <Text as="p">{admin ? `${user.name ?? user.email} decides who has access and can give rights to others.` : 'A System Admin decides who has access and can give rights to others.'}</Text>
      <Text as="p" tone="secondary" size="sm">
        {`System Admins now: ${admins.map((a) => a.name ?? a.email).join(', ') || 'none'}.`}
      </Text>
    </Card>
  );
}

function Effective({ userId, loadEffective }: { userId: string; loadEffective: RolesAccessScreenProps['loadEffective'] }) {
  const [data, setData] = useState<EffectiveAccess | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setData(null);
    setError(null);
    loadEffective(userId).then(
      (d) => live && setData(d),
      (e) => live && setError(errorText(e)),
    );
    return () => {
      live = false;
    };
  }, [userId, loadEffective]);
  return (
    <Card title="What they can do today">
      {error && <InlineAlert tone="danger" title={error} />}
      {!data && !error && <Skeleton height={80} />}
      {data && !data.hasEmployeeRecord && (
        <Text as="p" tone="secondary" size="sm" className="yx-acc__note">
          No employee record, so no team of their own.
        </Text>
      )}
      {data && (
        <div className="yx-acc__facts">
          <DescriptionList
            items={data.keys.map((k) => ({
              label: k.label,
              value: <Text tone={k.people ? 'default' : 'secondary'} weight={k.people ? 'semibold' : undefined}>{`${k.people} ${k.people === 1 ? 'person' : 'people'}`}</Text>,
            }))}
          />
        </div>
      )}
    </Card>
  );
}

/**
 * Answer 2905: Settings › People & Access › Groups, for HR's groups key (people.group.manage) without the access key:
 * the same groups panel as Roles & access › Groups (one component, never a copy).
 */
export function GroupsScreen({ state, onRetry, groups }: { state: LoadState; onRetry?: () => void; groups?: UserGroupsPanelProps }) {
  return (
    <div className="yx-auth__page">
      <PageHeader breadcrumbs={<Breadcrumbs items={[{ label: 'Settings', href: '/yx/settings' }, { label: 'People & Access', href: '/yx/settings/people-and-access' }, { label: 'Groups' }]} />} title="Groups" description="Groups of people for announcements, surveys, learning rules and approvals." />
      {state === 'loading' && <Skeleton height={240} />}
      {state === 'error' && <ErrorState title="We couldn't load the groups." description="Check your connection and try again." onRetry={onRetry} />}
      {state === 'no-access' && <NoAccessState grantedBy="your HR Admin or System Admin" what="groups" />}
      {state === 'ready' && groups && <UserGroupsPanel {...groups} />}
    </div>
  );
}

export function RolesAccessScreen(props: RolesAccessScreenProps) {
  const { state, onRetry, users, roles, templates, grants, meId, loadEffective } = props;
  const [view, setView] = useState<View>(props.initialView ?? 'people');
  const [deleting, setDeleting] = useState<AccessRole | null>(roles.find((r) => r.id === props.deletingRoleId) ?? null);
  const [picked, setUserId] = useState<string | null>(null);
  // The first person until one is picked (the list may arrive after the first render).
  const userId = picked ?? users[0]?.id ?? null;
  const [giving, setGiving] = useState(false);
  const [fromTemplate, setFromTemplate] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [adminAsk, setAdminAsk] = useState<AccessUser | null>(null);
  const [approving, setApproving] = useState<AccessRequestRow | null>(null);
  const [refusing, setRefusing] = useState<AccessRequestRow | null>(null);
  const requests = props.requests;
  const open = (requests ?? []).filter((r) => r.state === 'waiting');
  const person = users.find((u) => u.id === userId) ?? null;
  const admins = users.filter(isSystemAdmin);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();
  // Wraps an action so a toast says what happened once it succeeds; a failure still shows in the dialog that ran it.
  const said =
    <A extends unknown[]>(run: (...a: A) => Promise<void>, text: (...a: A) => string) =>
    async (...a: A) => {
      await run(...a);
      toast({ tone: 'success', title: text(...a) });
    };
  const waiting = grants.filter((g) => g.status === 'pending');
  const mine = grants.filter((g) => g.userId === userId);
  const approve = async (g: Grant) => {
    setBusy(g.id);
    setError(null);
    try {
      await props.onApprove(g.id);
      toast({ tone: 'success', title: 'Approved.' });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  };
  const grantColumns: TableColumn<Grant>[] = [
    { key: 'role', header: 'Role', value: (g) => g.role.name, render: (g) => <span className="yx-ppl2__row"><Text>{g.role.name}</Text>{g.role.confidential && <ConfidentialBadge />}</span>, width: 220, hideable: false },
    { key: 'scope', header: 'Over', value: (g) => scopeText(g), width: 240 },
    { key: 'when', header: 'When', value: (g) => g.validFrom, render: (g) => period(g), width: 200, optional: true },
    { key: 'status', header: 'Status', value: (g) => g.status, render: (g) => <GrantStatusBadge status={g.status} />, width: 170 },
  ];
  const waitingColumns: TableColumn<Grant>[] = [
    { key: 'who', header: 'Person', type: 'person', value: (g) => g.userName, person: (g) => ({ name: g.userName ?? 'Unknown', secondary: g.role.name }), width: 240, hideable: false },
    { key: 'scope', header: 'Over', value: (g) => scopeText(g), width: 230 },
    { key: 'asked', header: 'Asked by', value: (g) => g.grantedBy, render: (g) => <span className="yx-auth__item-main"><Text>{g.grantedBy ?? '—'}</Text><Text tone="secondary" size="sm">{g.reason}</Text></span>, width: 240, optional: true },
  ];
  const requestColumns: TableColumn<AccessRequestRow>[] = [
    { key: 'who', header: 'Person', type: 'person', value: (r) => r.user.name, person: (r) => ({ name: r.user.name, secondary: r.what }), width: 240, hideable: false },
    { key: 'reason', header: 'Why', value: (r) => r.reason, render: (r) => <span className="yx-auth__item-main"><Text>{r.reason}</Text><Text tone="secondary" size="sm">{`${r.days} ${r.days === 1 ? 'day' : 'days'} · asked ${dateLabel(r.askedAt.slice(0, 10))}`}</Text></span>, width: 300 },
    { key: 'state', header: 'Status', value: (r) => r.state, render: (r) => <span className="yx-auth__item-main"><Badge tone={REQUEST_STATE[r.state].tone}>{REQUEST_STATE[r.state].label}</Badge>{r.state === 'open' && r.validTo && <Text tone="secondary" size="sm">{`Until ${dateLabel(r.validTo)}`}</Text>}{r.state === 'refused' && r.decisionNote && <Text tone="secondary" size="sm">{r.decisionNote}</Text>}</span>, width: 200 },
  ];
  const roleColumns: TableColumn<AccessRole>[] = [
    { key: 'name', header: 'Role', value: (r) => r.name, render: (r) => <span className="yx-ppl2__row"><Text>{r.name}</Text>{r.confidential && <ConfidentialBadge />}</span>, width: 260, hideable: false },
    { key: 'perms', header: 'Permissions', value: (r) => r.permissions.length, render: (r) => `${r.permissions.length} ${r.permissions.length === 1 ? 'permission' : 'permissions'}`, width: 140 }, // worded like Held by: a right-aligned bare number ran into it ("14 1 person")
    { key: 'holders', header: 'Held by', value: (r) => r.grants + r.assignedUsers, render: (r) => `${r.grants + r.assignedUsers} ${r.grants + r.assignedUsers === 1 ? 'person' : 'people'}`, width: 140 },
  ];
  return (
    <div className="yx-auth__page">
      <PageHeader
        breadcrumbs={<Breadcrumbs items={[{ label: 'Access', href: '/yx/settings/people-and-access' }, { label: 'Roles & access' }]} />}
        title="Roles & access"
        description="Who holds which role, over which people, and from when."
        actions={state === 'ready' ? <Button variant="primary" onClick={() => setGiving(true)}>Give access</Button> : undefined}
      />
      {state === 'loading' && <Skeleton height={240} />}
      {state === 'error' && <ErrorState title="We couldn't load roles and access." description="Check your connection and try again." onRetry={onRetry} />}
      {state === 'no-access' && <NoAccessState grantedBy="your System Admin" what="roles and access" />}
      {state === 'ready' && (
        <>
          <Segment label="Show" value={view} onChange={setView} options={[{ value: 'people', label: 'People' }, { value: 'waiting', label: `Waiting (${waiting.length})` }, ...(requests ? [{ value: 'requests' as const, label: `Requests (${open.length})` }] : []), { value: 'roles', label: 'Roles' }, ...(props.hiringFields ? [{ value: 'fields' as const, label: 'Hiring fields' }] : []), ...(props.groups ? [{ value: 'groups' as const, label: `Groups (${props.groups.groups.length})` }] : [])]} />
          {error && <InlineAlert tone="danger" title={error} />}
          {view === 'people' && (
            <>
              <FormField id="ra-user" label="Person">
                <Select aria-label="Person" value={userId} onChange={setUserId} searchable options={users.map((u) => ({ value: u.id, label: userLabel(u) }))} />
              </FormField>
              {person && <SystemAdminCard user={person} admins={admins} onChange={() => setAdminAsk(person)} />}
              {userId && <Effective userId={userId} loadEffective={loadEffective} />}
              {userId && (
                <DataTable
                  label="Grants"
                  columns={grantColumns}
                  rows={mine}
                  getRowId={(g) => g.id}
                  rowNoun={['grant', 'grants']}
                  cardSummary
                  empty={<EmptyState compact title="No roles granted here." description="Their base role still applies." action={<Button onClick={() => setGiving(true)}>Give access</Button>} />}
                  rowButtons={(g) =>
                    g.status === 'active' || g.status === 'pending' ? (
                      <Button size="sm" onClick={() => setAsk({ kind: 'revoke', grant: g })}>
                        Revoke
                      </Button>
                    ) : null
                  }
                />
              )}
            </>
          )}
          {view === 'waiting' && (
            <DataTable
              label="Grants waiting for approval"
              columns={waitingColumns}
              rows={waiting}
              getRowId={(g) => g.id}
              rowNoun={['grant', 'grants']}
              cardSummary
              empty={<EmptyState compact title="Nothing is waiting for approval." />}
              rowButtons={(g) => {
                const own = g.grantedById === meId || g.userId === meId;
                return own ? (
                  <Text tone="secondary" size="sm">{g.userId === meId ? 'For you: another admin decides' : 'You asked: another admin decides'}</Text>
                ) : (
                  <>
                    <Button size="sm" variant="approve" loading={busy === g.id} onClick={() => approve(g)}>
                      Approve
                    </Button>
                    <Button size="sm" onClick={() => setAsk({ kind: 'reject', grant: g })}>
                      Reject
                    </Button>
                  </>
                );
              }}
            />
          )}
          {view === 'requests' && requests && (
            <DataTable
              label="Access requests"
              columns={requestColumns}
              rows={requests}
              getRowId={(r) => r.id}
              rowNoun={['request', 'requests']}
              cardSummary
              empty={<EmptyState compact title="No access requests." description={'People ask from a page that says "You don\'t have access".'} />}
              rowButtons={(r) =>
                r.state !== 'waiting' ? null : r.user.id === meId ? (
                  <Text tone="secondary" size="sm">Yours: another admin decides</Text>
                ) : (
                  <>
                    <Button size="sm" variant="approve" onClick={() => setApproving(r)}>
                      Approve
                    </Button>
                    <Button size="sm" onClick={() => setRefusing(r)}>
                      Refuse
                    </Button>
                  </>
                )
              }
            />
          )}
          {view === 'fields' && props.hiringFields && <HiringFieldAccess {...props.hiringFields} />}
          {view === 'groups' && props.groups && <UserGroupsPanel {...props.groups} />}
          {view === 'roles' && (
            <>
              <div className="yx-ppl2__row">
                <Button onClick={() => setFromTemplate(true)}>New role from a template</Button>
              </div>
              <DataTable label="Roles" columns={roleColumns} rows={roles} getRowId={(r) => r.id} rowNoun={['role', 'roles']} cardSummary rowButtons={(r) => (props.onDeleteRole && r.grants + r.assignedUsers === 0 ? <Button size="sm" onClick={() => setDeleting(r)}>Delete</Button> : null)} empty={<EmptyState compact title="No roles yet." description="Start from a template." action={<Button onClick={() => setFromTemplate(true)}>New role from a template</Button>} />} />
            </>
          )}
        </>
      )}
      {giving && <GrantDialog users={users} roles={roles} scopes={props.scopes} today={props.today} userId={userId} onGrant={said(props.onGrant, () => 'Access saved.')} onClose={() => setGiving(false)} />}
      {approving && props.onApproveRequest && (
        <GrantDialog users={users} roles={roles} scopes={props.scopes} today={props.today} userId={approving.user.id} request={approving} maxDays={props.maxDays} onGrant={said((input: GrantInput) => props.onApproveRequest!(approving.id, input), () => 'Access given.')} onClose={() => setApproving(null)} />
      )}
      {refusing && props.onRefuseRequest && <RefuseRequestDialog request={refusing} onRefuse={said(props.onRefuseRequest, () => 'Request refused.')} onClose={() => setRefusing(null)} />}
      {fromTemplate && <TemplateDialog templates={templates} onFromTemplate={said(props.onFromTemplate, (_key, name) => `Role "${name}" created.`)} onClose={() => setFromTemplate(false)} />}
      {adminAsk && <SystemAdminDialog user={adminAsk} onSystemAdmin={said(props.onSystemAdmin, () => 'System Admins saved.')} onClose={() => setAdminAsk(null)} />}
      {deleting && props.onDeleteRole && <DeleteRoleDialog role={deleting} onDelete={said(props.onDeleteRole, () => `Role "${deleting.name}" deleted.`)} onClose={() => setDeleting(null)} />}
      {ask && <ReasonDialog ask={ask} onClose={() => setAsk(null)} onRevoke={said(props.onRevoke, () => 'Revoked.')} onReject={said(props.onReject, () => 'Rejected.')} />}
    </div>
  );
}
