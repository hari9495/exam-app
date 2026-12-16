'use client';

import { useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { formatPhone, useToast, type ActivityEntry } from '@yukthix/ui';
import { AboutMeDialog, AskDocumentDialog, ChangeActionDrawer, ClearAboutMeDialog, ContactsDrawer, PersonTagsDialog, SendBackDialog, UploadForPersonDialog, WorkPhoneDialog, SignInMobileDialog, SignInMobileValue, type AskableType, CustomFieldsDrawer, FamilyDrawer, PayAccessDialog, MobileProfileScreen, PersonWorkspace, type PayAccessAskInput, type PayAccessRow, type RecordCustomField, type FieldRow, type LiveRecord, type LiveRecordPay, type RecordDoc } from '@yukthix/ui/frame';
import { CancelDialog, ChangeDialog, PersonalDialog, type ProfileRequest, type ProfileView, type RevealField } from '@yukthix/ui/access';
import { draftForm, type AsOfView, type HistoryView, type PersonOption } from '@yukthix/ui/history';
import type { AssetRow, QueueDocument } from '@yukthix/ui/lifecycle';
import { feedbackKindLabel } from '@yukthix/ui/performance';
import { todayIst, useOrg, useYxPermissions, type Reference } from '../../../../lib/yx-org';
import { useChangeOptions, useMove, usePeople, usePeopleRead, usePeopleWrite, useRaiseChange } from '../../../../lib/yx-people';
import { liveSplit, type PaySplitView } from '../../../../lib/yx-pay-split';
import { useDocumentDownload, useLife, useLifeWrite } from '../../../../lib/yx-lifecycle';
import { useTime } from '../../../../lib/yx-time';
import { usePayRead } from '../../../../lib/yx-pay';
import { assetRows, attendanceCard, bankRows, currentPeriod, customRows, docRows, familyData, leaveOrder, payShown, type Compensation, type PersonMonth, historyRows, identityRows, jobRows, performanceData, personalRows, scheduledNotes, upcoming, type ReverifDue } from '../../../../lib/yx-record';
import { usePerf } from '../../../../lib/yx-performance';
import { reportErrors } from './report-errors';
import { useLearning } from '../../../../lib/yx-learning';
import { usePhone } from '../../../../lib/yx-phone';
import { useRecordButtons } from '../../../../lib/yx-custom-buttons';

/** Item 106: the personal form's fields and the governed field each belongs to. */
const GOVERNED_PERSONAL: Record<string, string> = { dateOfBirth: 'dateOfBirth', gender: 'gender', personalEmail: 'personalEmail', personalPhone: 'personalPhone', addressLine1: 'address', addressLine2: 'address', city: 'address', stateCode: 'address', postalCode: 'address', country: 'address' };

const id = encodeURIComponent;
const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`);
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

interface PersonRoles {
  id: string;
  company: string;
  primaryEmail: string | null;
  primaryPhone: string | null;
  roles: { id: string; roleType: string; startOn: string; endOn: string | null; label: string }[];
}
interface Balance {
  name: string;
  kind: string;
  hasBalance: boolean;
  available: number;
  entitlement: number | null;
  takenThisYear: number;
}
interface WorkAuths {
  designation: string | null;
  reminderDays: number[];
  rows: { id: string; kind: 'employment_visa' | 'residence_visa' | 'work_permit' | 'national_id' | 'passport'; country: string | null; number: string; sponsor: string | null; occupation: string | null; issuedOn: string | null; expiresOn: string; remindedDays: number[] }[];
}
interface IdentityChecks {
  checks: { kind: 'day1' | 'attested' | 'requested'; at: string; by: string | null; note: string | null }[];
  idTypes: { key: string; name: string }[];
  canManage: boolean;
}
interface PersonDocs {
  personId: string;
  documents: QueueDocument[];
  askable: AskableType[];
  canManage: boolean;
}

const LOCKED_PERSONAL: FieldRow[] = ['Date of birth', 'Gender', 'Marital status', 'Personal email', 'Personal phone', 'Home address'].map((label) => ({ label, value: '', cls: 'Personal' as const }));
const LOCKED_IDENTITY: FieldRow[] = [
  ...['Legal name', 'PAN', 'UAN', 'Salary account', 'Passport'].map((label) => ({ label, value: '', cls: 'Confidential' as const })),
  { label: 'Aadhaar', value: '', cls: 'Special' as const },
];

const ROLE: Record<string, string> = { employee: 'Employee', login: 'Login', candidate: 'Candidate', consultant: 'Consultant', contract_worker: 'Contract worker', preboarder: 'Joiner', external_login: 'Help desk contact', alumni: 'Former employee' };

// People › person record (PPL-03, design audit step 3): the designed record with the live person. Opened from the
// Directory (HR, anyone their grants reach), My team (a manager, their team) and Profile (the person). The API decides
// every class: Personal for the person and personal-data access, identity and bank masked with a recorded "Show",
// pay only after "Show pay" (R1), documents and assets by their own keys.
export function PersonRecord({ personParam, path }: { personParam: string | null; path: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const perms = useYxPermissions();
  const phone = usePhone();
  const { toast } = useToast();
  const today = todayIst();
  const me = usePeople<{ employeeId: string }>('/me');
  const personId = personParam ?? me.data?.employeeId ?? null;
  // Answer 3332: the custom buttons this person sees here.
  const customButtons = useRecordButtons('person', personId);
  const asOfParam = params.get('asOf');
  const hr = perms.has('employee.profile.view');
  const canChange = perms.has('employee.change.manage');
  const p = id(personId ?? '');
  const profile = usePeople<ProfileView>(personId ? `/employees/${p}/profile` : null);
  const view = usePeople<AsOfView>(personId ? `/employees/${p}/as-of?date=${id(asOfParam ?? today)}` : null);
  const history = usePeople<HistoryView>(personId ? `/employees/${p}/history` : null);
  const person = usePeople<PersonRoles>(personId ? `/employees/${p}/person` : null);
  // Additional details: the API sends only the fields (and values) the viewer's class access allows.
  const custom = usePeople<{ fields: RecordCustomField[] }>(personId ? `/employees/${p}/custom-fields` : null);
  const requests = usePeople<{ rows: ProfileRequest[] }>(personId ? '/profile-requests?status=pending' : null);
  const reference = useOrg<Reference>('/reference');
  const self = Boolean(profile.data?.self);
  // A manager (no document keys) reads the team member's documents below Confidential (founder 20 Oct 2026).
  const teamView = Boolean(profile.data && !profile.data.self && !hr);
  const docs = useLife<PersonDocs>(
    self ? '/documents/me' : person.data && (perms.has('document.view') || perms.has('document.manage')) ? `/documents/people/${id(person.data.id)}` : teamView && profile.data?.personId ? `/documents/team/${id(profile.data.personId)}` : null,
  );
  // Answer 3300 (10): HR sees how many files the person keeps in their private locker, never the files.
  const locker = useLife<{ count: number }>(!self && person.data && perms.has('document.view') ? `/documents/people/${id(person.data.id)}/locker-count` : null);
  // PPL-50: a manager's requests to see their team's pay (their own, newest first) and the company's defaults.
  const payAsks = usePeople<{ days: number; scope: 'team' | 'person'; team: { id: string; name: string }[]; requests: PayAccessRow[] }>(teamView ? '/pay-access/mine' : null);
  // PPL-42: "Re-verification due" for the person, HR with document.manage, or the manager (the API decides).
  const reverif = useLife<{ items: ReverifDue[] }>(personId && profile.data && (self || teamView || perms.has('document.manage')) ? `/documents/reverification/person/${p}` : null);
  const assets = useLife<{ rows: AssetRow[] }>(perms.has('asset.view') ? '/lifecycle/assets' : null);
  // What the person holds (PPL-03): the rows for their managers; the licence seats (answer 2826) for them, their managers
  // and asset.view holders (the API keeps only the seats of licences the viewer's asset.view reaches).
  const teamAssets = useLife<{ rows: { tag: string; name: string; issuedOn: string; condition: string; acknowledged: boolean }[]; seats: { seatId: string; software: string; softwareVersion: string | null; expiresOn: string | null; givenOn: string }[] }>(
    personId && profile.data && (teamView || self || perms.has('asset.view')) ? `/lifecycle/people/${p}/assets` : null,
  );
  const teamLeave = useTime<{ balances: Balance[] }>(teamView && !perms.has('leave.view') && personId ? `/people/${p}/balances` : null);
  const myAssets = useLife<{ rows: { assignmentId: string; name: string; tag: string; issuedOn: string; condition: string; acknowledgedAt: string | null }[] }>(self && !perms.has('asset.view') ? '/lifecycle/me/assets' : null);
  const balances = useTime<{ people: { employeeId: string; balances: Balance[] }[] }>(personId && !self && perms.has('leave.view') ? '/hr/balances' : null);
  const myLeave = useTime<{ balances: Balance[] }>(self ? '/me/leave' : null);
  // Attendance this month: the muster's scope (the person, their managers, attendance.view in scope).
  const month = useTime<PersonMonth>(personId && (self || teamView || perms.has('attendance.view')) ? `/people/${p}/attendance?month=${today.slice(0, 7)}` : null);
  const people = usePeople<PersonOption[]>(canChange ? '/employees' : null);
  const options = useChangeOptions(people.data ?? [], perms.has('employee.salary.manage'), canChange);
  const raise = useRaiseChange();
  const move = useMove(people.data ?? [], canChange);
  const write = usePeopleWrite();
  const lifeWrite = useLifeWrite();
  const download = useDocumentDownload();
  const payRead = usePayRead();
  // PPL-45: HR who sees the person's identity class.
  const workAuth = usePeople<WorkAuths>(hr && profile.data && !profile.data.self && profile.data.classes.identity ? `/employees/${p}/work-authorisations` : null);
  // T2-G 2903: HR's tags on the person (HR who may open the record; the API checks scope).
  const tags = usePeople<{ tags: { id: string; name: string; archived: boolean }[]; canEdit: boolean }>(personId && hr ? `/employees/${p}/tags` : null);
  const activity = usePeople<{ entries: { id: string; kind: ActivityEntry['kind']; actor: string | null; at: string; text: string }[] }>(personId ? `/employees/${p}/activity` : null);
  // Performance tab: for the person, their managers (the API decides) and perf.goal.view / perf.review.view.
  const perfAllowed = Boolean(profile.data) && (Boolean(profile.data?.self) || !hr || perms.has('perf.goal.view') || perms.has('perf.review.view'));
  const periods = usePerf<{ id: string; name: string; fromOn: string; toOn: string; status: string }[]>(perfAllowed ? '/goal-periods' : null);
  const periodId = periods.data ? currentPeriod(periods.data, today) : null;
  const goals = usePerf<{ goals: { id: string; title: string; status: string; progress: number }[] }>(perfAllowed && periodId ? `/goals?period=${id(periodId)}&view=${profile.data?.self ? 'mine' : 'employee'}${profile.data?.self ? '' : `&employeeId=${p}`}` : null);
  const reviews = usePerf<{ employeeId: string; cycle: string; status: string; band: string | null }[]>(perfAllowed ? `/reviews?view=${profile.data?.self ? 'mine' : hr && perms.has('perf.review.view') ? 'scope' : 'team'}` : null);
  // Learning tab: the person, their manager or training reports in scope (the API decides; a refusal hides the tab).
  const learning = useLearning<{ id: string; course: string; status: 'Requested' | 'Enrolled' | 'In progress' | 'Completed' | 'Overdue'; due: string | null; completed: string | null; validUntil: string | null; progress: number }[]>(personId ? `/people/${p}` : null);
  const meetings = usePerf<{ meetings: { with: string; on: string; status: string }[] }>(perfAllowed && !profile.data?.self ? '/one-on-ones' : null);
  // Counts only (PPL-03); the API decides who may ask (the person, their managers, HR with review access).
  const feedbackCounts = usePerf<{ received: number; given: number }>(perfAllowed ? `/feedback/employee/${p}/counts` : null);
  // Founder answer 9: HR with review access read feedback shared "with them, their manager and HR" (each read recorded).
  const shared = usePerf<{ items: { id: string; from: string; kind: 'praise' | 'suggestion'; text: string; goal: string | null; at: string }[] }>(perfAllowed && !profile.data?.self && perms.has('perf.review.view') ? `/feedback/employee/${p}/shared` : null);

  const [editing, setEditing] = useState(false);
  const [familyEdit, setFamilyEdit] = useState<'family' | 'contacts' | 'custom' | null>(null);
  const [changing, setChanging] = useState(false);
  const [withdrawing, setWithdrawing] = useState<ProfileRequest | null>(null);
  const [starting, setStarting] = useState(false);
  const [pay, setPay] = useState<{ busy: boolean; error: string | null; data: Compensation | null }>({ busy: false, error: null, data: null });
  const [docDialog, setDocDialog] = useState<{ kind: 'request' | 'reject'; doc?: RecordDoc } | null>(null);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [signInMobileOpen, setSignInMobileOpen] = useState(false);
  const [tagsOpen, setTagsOpen] = useState(false);
  const tagList = useOrg<{ id: string; name: string }[]>('/masters/tags', tagsOpen);
  const [aboutOpen, setAboutOpen] = useState<'edit' | 'clear' | null>(null);
  const [askingPay, setAskingPay] = useState(false);
  const [uploading, setUploading] = useState(false);
  // PPL-34: loaded each time HR opens the identity panel (every load is a recorded view of Special data).
  const [ids, setIds] = useState<{ state: 'idle' | 'loading' | 'error' | 'ready'; data: IdentityChecks | null }>({ state: 'idle', data: null });
  const read = usePeopleRead();
  const loadIds = async () => {
    setIds((x) => ({ state: 'loading', data: x.data }));
    try {
      setIds({ state: 'ready', data: await read<IdentityChecks>(`/employees/${p}/identity-checks`) });
    } catch {
      setIds({ state: 'error', data: null });
    }
  };

  const reveal = async (field: RevealField) => (await write<{ value: string }>('POST', `/employees/${p}/identity/reveal`, { field })).value;
  const done = (title: string) => toast({ tone: 'success', title });
  // A refusal from the server (e.g. "The file has not passed the virus check yet.") is a plain message, never a crash.
  const refused = (message: string) => toast({ tone: 'error', title: message });

  const v = view.data ?? null;
  const h = history.data ?? null;
  const prof = profile.data ?? null;
  // PPL-46 OnPayTab: the account abroad and the split (read only) on the Pay tab, for whoever may change them.
  const paySplit = usePeople<PaySplitView>(personId && prof?.can.requestChange ? `/employees/${p}/pay-split` : null);
  const abroadAcct = prof?.identity?.internationalAccount ?? null;
  const pending = (requests.data?.rows ?? []).filter((r) => r.employeeId === personId && r.status === 'pending');
  const docList = docs.data?.documents ?? [];
  const persona = hr ? 'hr' : self ? 'emp' : 'mgr';
  const relation = self ? 'self' : hr ? 'other' : 'team';
  const name = prof?.name ?? v?.employee.name ?? '';
  const first = name.split(' ')[0];

  const showPay = async () => {
    setPay({ busy: true, error: null, data: null });
    try {
      setPay({ busy: false, error: null, data: await payRead<Compensation>(`/employees/${p}/compensation`) });
    } catch {
      setPay({ busy: false, error: `${first}'s pay could not be loaded. Try again in a moment.`, data: null });
    }
  };
  const payState: LiveRecordPay = !v?.payAccess
    ? hr ? { kind: 'none', grantedBy: 'your company admin' } : { kind: 'none', grantedBy: 'HR', note: 'Pay needs a salary grant for your team.' }
    : pay.data
      ? payShown(pay.data, prof ? bankRows(prof, reveal) : [])
      : { kind: 'ask', onShow: () => void showPay(), busy: pay.busy, error: pay.error };

  const leave = self ? myLeave.data?.balances : (balances.data?.people.find((x) => x.employeeId === personId)?.balances ?? teamLeave.data?.balances);
  const time: LiveRecord['time'] = leave
    ? {
        balances: leaveOrder(leave.filter((b) => b.hasBalance && b.entitlement)).map((b) => ({ type: b.name, used: Math.max(0, b.entitlement! - b.available), total: b.entitlement! })),
        unpaid: leave.find((b) => b.kind === 'lop')?.takenThisYear ?? null,
        attendance: month.data ? attendanceCard(month.data) : null,
      }
    : null;

  const assetList = useMemo(
    () =>
      self && myAssets.data
        ? myAssets.data.rows.map((a) => ({ tag: a.tag, name: a.name, issued: day(a.issuedOn), condition: a.condition, ack: a.acknowledgedAt ? 'Acknowledged' : 'Waiting' }))
        : assets.data && personId
          ? assetRows(assets.data.rows, personId)
          : teamAssets.data
            ? teamAssets.data.rows.map((a) => ({ tag: a.tag, name: a.name, issued: day(a.issuedOn), condition: a.condition, ack: a.acknowledged ? 'Acknowledged' : 'Waiting' }))
            : null,
    [self, myAssets.data, assets.data, teamAssets.data, personId],
  );

  const docAction = async (d: RecordDoc, decision: 'verify' | 'reject', reason?: string) => {
    const doc = docList.find((x) => x.id === d.id);
    if (!doc) return;
    await lifeWrite('POST', `/documents/${id(doc.id)}/decision`, { decision, version: doc.version, ...(reason ? { reason } : {}) });
    done(decision === 'verify' ? `${d.type} of ${first} verified` : `${d.type} sent back to ${first}`);
  };

  const a = v?.assignment;
  const workEmail = prof?.work?.email ?? person.data?.primaryEmail ?? null;
  const live: LiveRecord = {
    directoryHref: '/yx/people/directory',
    name,
    role: a?.designation?.name ?? '',
    department: a?.department?.name ?? '',
    location: a?.location.name ?? '',
    code: v?.employee.employeeCode ?? prof?.employeeCode ?? '',
    manager: a?.manager?.name ?? '',
    joined: v?.employee.joinedOn ? day(v.employee.joinedOn) : null,
    grade: a?.grade?.name ?? null,
    badges: [
      ...(v?.employee.exitedOn ? [{ label: `Left on ${day(v.employee.exitedOn).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`, tone: 'neutral' as const }] : [{ label: 'Active', tone: 'success' as const }]),
      ...(v?.status?.status === 'probation' ? [{ label: 'On probation', tone: 'warning' as const }] : v?.status?.status === 'notice' ? [{ label: 'Serving notice', tone: 'warning' as const }] : []),
      ...(!asOfParam ? scheduledNotes(h ?? ({ changes: [] } as unknown as HistoryView)).slice(0, 1).map((s) => ({ label: s.title.replace('Scheduled: ', '').replace(/^./, (c) => c.toUpperCase()), tone: 'info' as const })) : []),
    ],
    facts: [
      ...(workEmail ? [{ label: 'Work email', value: workEmail }] : []),
      ...(prof?.work ? [{ label: 'Work phone', value: prof.work.phone ? formatPhone(prof.work.phone) : 'Not on file' }] : []),
      // Answer 3227: HR adds or changes the person's mobile for sign-in (used only after the person confirms its code).
      ...(prof?.signInMobile ? [{ label: 'Mobile for sign-in', value: <SignInMobileValue name={first} state={prof.signInMobile} onChange={() => setSignInMobileOpen(true)} /> }] : []),
      ...(a?.dottedLineManagers?.length ? [{ label: 'Secondary manager', value: a.dottedLineManagers.map((m) => m.name).join(', ') }] : []),
      ...(a?.employmentType ? [{ label: 'Employment type', value: a.employmentType.name ?? '' }] : []),
      ...(v?.employee.legalEntity ? [{ label: 'Legal entity', value: v.employee.legalEntity.name }] : []),
    ],
    events: upcoming(v, h, today, pending.map((r) => r.label), docList, reverif.data?.items ?? []),
    // Without the class the design still shows the card, with how many fields are not shown (never their values).
    personal: prof?.personal ? personalRows(prof.personal, prof.fields) : prof?.classes.internal ? [...(prof.birthday ? [{ label: 'Birthday (shown in directory)', value: day(`2000-${prof.birthday}`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), cls: 'Internal' as const }] : []), ...LOCKED_PERSONAL] : null,
    identity: prof?.identity ? identityRows(prof, reveal) : prof?.classes.internal ? LOCKED_IDENTITY : null,
    pending: pending.map((r) => ({
      id: r.id,
      label: r.label,
      detail: `Sent on ${day(r.requestedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}.${r.reason ? ` ${r.reason}` : ''}`,
      ...(r.mine || self ? { onWithdraw: () => setWithdrawing(r) } : {}),
    })),
    ...(prof?.can.editPersonal && prof.personal ? { onEditPersonal: () => setEditing(true) } : {}),
    // PPL-32: one's own change is the Me › Change requests page (with proof); HR raising one for someone keeps the dialog.
    ...(prof?.can.requestChange ? { onRequestChange: () => (prof.self ? router.push('/yx/me/change-requests') : setChanging(true)) } : {}),
    // Family and nominations: HR edits them; emergency contacts: the person too (whoever may edit Personal details).
    family: prof?.family
      ? { ...familyData(prof.family), ...(prof.can.editFamily ? { onEdit: () => setFamilyEdit('family') } : {}), ...(prof.can.editPersonal ? { onEditContacts: () => setFamilyEdit('contacts') } : {}) }
      : null,
    custom: custom.data?.fields.length ? { rows: customRows(custom.data.fields), ...(custom.data.fields.some((f) => f.canEdit) ? { onEdit: () => setFamilyEdit('custom') } : {}) } : null,
    job: v ? jobRows(v) : null,
    tags: tags.data && !self ? { names: tags.data.tags.map((t) => t.name), ...(tags.data.canEdit ? { onEdit: () => setTagsOpen(true) } : {}) } : null,
    scheduled: h ? scheduledNotes(h, pay.data?.next) : [],
    pastChanges: h ? h.changes.filter((c) => c.status === 'effective').length : 0,
    pay: payState,
    // PPL-50: the manager's newest request covering this person; they may ask while nothing waits for HR.
    payAccess:
      payAsks.data && payAsks.data.team.some((m) => m.id === personId)
        ? {
            latest: payAsks.data.requests.find((r) => r.scope === 'team' || r.person?.id === personId) ?? null,
            ...(payAsks.data.requests.some((r) => r.state === 'first' || r.state === 'second') ? {} : { onRequest: () => setAskingPay(true) }),
          }
        : null,
    time,
    documents: docs.data
      ? {
          rows: docRows(docList, today),
          hidden: 0,
          lockerCount: locker.data?.count ?? null,
          ...(docs.data.canManage && docs.data.askable.length ? { onRequest: () => setDocDialog({ kind: 'request' }) } : {}),
          // HR uploads on the person's behalf (the API checks document.manage in scope and scans the file).
          ...(docs.data.canManage && !self && docs.data.askable.length ? { onUpload: () => setUploading(true) } : {}),
          ...(docs.data.canManage ? { onVerify: (d: RecordDoc) => void reportErrors(() => docAction(d, 'verify'), refused), onReject: (d: RecordDoc) => setDocDialog({ kind: 'reject', doc: d }) } : {}),
          onDownload: (d: RecordDoc) => void reportErrors(() => download(d.id!, `${d.type}.pdf`), refused),
        }
      : null,
    assets: assetList ? { rows: assetList, seats: (teamAssets.data?.seats ?? []).map((x) => ({ seatId: x.seatId, software: x.software, version: x.softwareVersion, given: day(x.givenOn), expires: x.expiresOn ? day(x.expiresOn) : null })), ...(perms.has('asset.manage') ? { onIssue: () => router.push('/yx/people/assets') } : {}) } : null,
    history: h
      ? {
          rows: historyRows(h, today),
          roles: (person.data?.roles ?? []).filter((r) => r.roleType !== 'login').map((r) => ({ role: ROLE[r.roleType] ?? r.roleType, from: day(r.startOn), to: r.endOn ? day(r.endOn) : null, link: r.label })),
          company: person.data?.company,
        }
      : null,
    asOf: asOfParam ? day(asOfParam) : null,
    onAsOf: (d) => {
      const q = new URLSearchParams(params.toString());
      if (d && iso(d) !== today) q.set('asOf', iso(d));
      else q.delete('asOf');
      router.replace(`${path}${q.size ? `?${q}` : ''}`);
    },
    ...(canChange && !self ? { onStartChange: () => setStarting(true) } : {}),
    // A manager proposes a change for a team member on the change form (raised on their behalf, HR approves).
    ...(!canChange && !self && !hr && perms.has('request.raise_on_behalf') ? { onStartChange: () => router.push(`/yx/people/changes?person=${p}`) } : {}),
    // Message: the person's work email in the viewer's mail app (there is no in-app chat).
    ...(!self && workEmail ? { onMessage: () => window.location.assign(`mailto:${workEmail}`) } : {}),
    ...(customButtons ? { customButtons } : {}),
    // PPL-46: the salary account abroad goes to approval like any bank change (HR with identity change rights, or the person).
    ...(prof?.can.requestChange ? { onBankAbroad: () => router.push(self ? '/yx/me/bank-abroad' : `/yx/people/directory/${p}/bank-abroad`) } : {}),
    ...(prof?.can.editWork ? { onEditWorkPhone: () => setPhoneOpen(true) } : {}),
    // T2-F 87 (answer 2888): About me, written by the person; HR may clear it with a reason.
    about: prof && prof.aboutMe !== undefined ? { text: prof.aboutMe ?? null, ...(prof.can.editAbout ? { onEdit: () => setAboutOpen('edit') } : {}), ...(prof.can.clearAbout ? { onClear: () => setAboutOpen('clear') } : {}) } : null,
    abroad:
      abroadAcct || paySplit.data?.current
        ? { name, current: abroadAcct ? { ...abroadAcct, usableFrom: new Date(abroadAcct.usableFrom) } : null, waiting: false, onSend: async () => undefined, onCancel: () => undefined, ...(paySplit.data ? { split: liveSplit(paySplit.data) } : {}) }
        : null,
    activity: activity.data ? activity.data.entries.map((e) => ({ id: e.id, kind: e.kind, actor: e.actor ? { name: e.actor } : null, at: new Date(e.at), text: e.text })) : null,
    performance:
      perfAllowed && (goals.data || reviews.data) && personId
        ? { ...performanceData(periods.data ?? [], periodId, goals.data?.goals ?? [], reviews.data ?? [], meetings.data?.meetings ?? [], personId, name, today), feedback: feedbackCounts.data ? `${feedbackCounts.data.received} received · ${feedbackCounts.data.given} given` : null, onOpenGoals: () => router.push('/yx/performance/goals'), sharedFeedback: shared.data?.items.map((f) => ({ id: f.id, from: f.from || 'Anonymous colleague', kind: feedbackKindLabel(f.kind), text: f.text, goal: f.goal, at: new Date(f.at) })) }
        : null,
    workAuth: workAuth.data
      ? {
          rows: workAuth.data.rows.map((r) => ({ ...r, expires: day(r.expiresOn) })),
          designation: workAuth.data.designation,
          reminderDays: workAuth.data.reminderDays,
          // requestChange on someone else's record is employee.identity.manage for them.
          ...(prof?.can.requestChange
            ? {
                onAdd: async (input: object) => {
                  await write('POST', `/employees/${p}/work-authorisations`, input);
                  done(`Work authorisation added for ${first}`);
                },
              }
            : {}),
        }
      : null,
    ...(hr && !self && perms.has('employee.aadhaar.view')
      ? {
          identityPanel: {
            state: ids.state,
            onOpen: () => void loadIds(),
            onRetry: () => void loadIds(),
            checks: (ids.data?.checks ?? []).map((c) => ({ ...c, at: new Date(c.at) })),
            idTypes: ids.data?.idTypes ?? [],
            ...(ids.data?.canManage
              ? {
                  onReverify: async (typeKey: string) => {
                    await write('POST', `/employees/${p}/identity-checks/reverify`, { typeKey });
                    done(`${first} asked for a fresh ${ids.data!.idTypes.find((t) => t.key === typeKey)?.name ?? 'ID'}`);
                    void loadIds();
                  },
                  onAttest: async (note: string) => {
                    await write('POST', `/employees/${p}/identity-checks/attest`, note ? { note } : {});
                    done('HR attestation recorded');
                    void loadIds();
                  },
                }
              : {}),
          },
        }
      : {}),
    learning: learning.data ? learning.data.map((x) => ({ ...x, due: x.due ? new Date(`${x.due}T00:00:00`) : null, completed: x.completed ? new Date(`${x.completed}T00:00:00`) : null, validUntil: x.validUntil ? new Date(`${x.validUntil}T00:00:00`) : null })) : null,
    ...(perms.has('letter.issue') && !self ? { onIssueLetter: () => router.push(`/yx/people/letters?people=${p}`) } : {}),
    onRetry: () => void Promise.all([profile.refetch(), view.refetch(), history.refetch()]),
  };

  const failed = [profile, view].find((q) => q.isError)?.error as { status?: number } | undefined;
  const waiting = (!personId && me.isLoading) || profile.isLoading || view.isLoading || !perms.isFetched;
  const state = failed ? (failed.status === 403 || failed.status === 404 ? 'not-found' : 'error') : !personId && !me.isLoading ? 'not-found' : waiting ? 'loading' : 'ready';

  live.children = (
    <>
      {askingPay && payAsks.data && personId && (
        <PayAccessDialog
          person={{ id: personId, name }}
          teamSize={payAsks.data.team.length}
          defaultScope={payAsks.data.scope}
          days={payAsks.data.days}
          onSubmit={async (input: PayAccessAskInput) => void (await write('POST', '/pay-access', input))}
          onClose={() => setAskingPay(false)}
        />
      )}
      {uploading && docs.data && (
        <UploadForPersonDialog
          name={first}
          types={docs.data.askable}
          onUpload={async (typeKey, file, expiresOn) => {
            const form = new FormData();
            form.append('file', file);
            if (expiresOn) form.append('expiresOn', expiresOn);
            await lifeWrite('POST', `/documents/people/${id(docs.data!.personId)}/${id(typeKey)}`, form);
            done(`${docs.data!.askable.find((t) => t.key === typeKey)?.name ?? 'Document'} uploaded for ${first}`);
          }}
          onClose={() => setUploading(false)}
        />
      )}
      {aboutOpen === 'edit' && (
        <AboutMeDialog
          initial={prof?.aboutMe ?? null}
          onSave={async (aboutMe) => {
            await write('PUT', `/employees/${p}/about-me`, { aboutMe });
            void profile.refetch();
            done(aboutMe ? 'About me saved' : 'About me removed');
          }}
          onClose={() => setAboutOpen(null)}
        />
      )}
      {aboutOpen === 'clear' && (
        <ClearAboutMeDialog
          name={first}
          onClear={async (reason) => {
            await write('POST', `/employees/${p}/about-me/clear`, { reason });
            void profile.refetch();
            done(`${first}'s About me cleared`);
          }}
          onClose={() => setAboutOpen(null)}
        />
      )}
      {tagsOpen && tags.data && (
        <PersonTagsDialog
          name={name}
          initial={tags.data.tags.map((t) => t.id)}
          options={[...(tagList.data ?? []).map((t) => ({ value: t.id, label: t.name })), ...tags.data.tags.filter((t) => t.archived).map((t) => ({ value: t.id, label: `${t.name} (archived)` }))]}
          onSave={async (tagIds) => {
            await write('PUT', `/employees/${p}/tags`, { tagIds });
            void tags.refetch();
            done(`${first}'s tags saved`);
          }}
          onClose={() => setTagsOpen(false)}
        />
      )}
      {signInMobileOpen && prof?.signInMobile && (
        <SignInMobileDialog
          name={first}
          state={prof.signInMobile}
          onSave={async (mobileNumber) => {
            const r = (await write('POST', `/employees/${p}/sign-in-mobile`, { mobileNumber })) as { pendingMobileNumber: string };
            void profile.refetch();
            done(`Code texted to ${formatPhone(r.pendingMobileNumber)}. ${first} confirms it in Me › Security.`);
          }}
          onClose={() => setSignInMobileOpen(false)}
        />
      )}
      {phoneOpen && (
        <WorkPhoneDialog
          name={name}
          initial={prof?.work?.phone ?? null}
          onSave={async (workPhone) => {
            await write('PUT', `/employees/${p}/work-phone`, { workPhone });
            void profile.refetch();
            done(`${first}'s work phone saved`);
          }}
          onClose={() => setPhoneOpen(false)}
        />
      )}
      {editing && prof?.personal && (
        <PersonalDialog
          initial={prof.personal}
          required={prof.personalRequired ?? []}
          states={(reference.data?.states ?? []).filter((s) => s.country === 'IN')}
          onSave={async (input) => {
            // Item 106: send only the fields this viewer may change; a field shown masked or hidden stays as it is.
            const send = Object.fromEntries(Object.entries(input).filter(([k]) => !GOVERNED_PERSONAL[k] || !prof.fields || prof.fields[GOVERNED_PERSONAL[k]!] === 'edit'));
            await write('PUT', `/employees/${p}/personal`, send);
            done(`${self ? 'Your' : `${first}'s`} personal details saved`);
          }}
          onClose={() => setEditing(false)}
        />
      )}
      {familyEdit === 'family' && prof?.family && (
        <FamilyDrawer
          name={name}
          initial={familyData(prof.family)}
          onSave={async (f) => {
            await write('PUT', `/employees/${p}/family`, {
              members: f.members.map((m) => ({ ...(m.id ? { id: m.id } : {}), name: m.name, relation: m.relation, dateOfBirth: m.dateOfBirth ? iso(m.dateOfBirth) : null, dependant: m.dependant })),
              nominations: f.nominations.map((n) => ({ scheme: n.scheme, member: n.member, sharePercent: n.share })),
            });
            void profile.refetch();
            done(`${first}'s family and nominees saved`);
          }}
          onClose={() => setFamilyEdit(null)}
        />
      )}
      {familyEdit === 'contacts' && prof?.family && (
        <ContactsDrawer
          initial={prof.family.contacts}
          onSave={async (contacts) => {
            await write('PUT', `/employees/${p}/emergency-contacts`, { contacts });
            void profile.refetch();
            done(`${self ? 'Your' : `${first}'s`} emergency contacts saved`);
          }}
          onClose={() => setFamilyEdit(null)}
        />
      )}
      {familyEdit === 'custom' && custom.data && (
        <CustomFieldsDrawer
          fields={custom.data.fields}
          onSave={async (values) => {
            await write('PUT', `/employees/${p}/custom-fields`, { values });
            done(`${self ? 'Your' : `${first}'s`} additional details saved`);
          }}
          onClose={() => setFamilyEdit(null)}
        />
      )}
      {changing && (
        <ChangeDialog
          pending={pending.map((r) => r.kind)}
          onRequest={async (input) => {
            await write('POST', `/employees/${p}/profile-requests`, input);
            done('Sent for approval');
          }}
          onClose={() => setChanging(false)}
        />
      )}
      {withdrawing && (
        <CancelDialog
          request={withdrawing}
          onCancel={async (requestId, reason) => {
            await write('POST', `/profile-requests/${id(requestId)}/cancel`, { reason });
            done(`${withdrawing.label} change withdrawn`);
          }}
          onClose={() => setWithdrawing(null)}
        />
      )}
      {starting && personId && (
        <ChangeActionDrawer
          options={options}
          employeeId={personId}
          onPreview={raise.onPreview}
          onRoute={raise.onRoute}
          move={
            move && {
              ...move,
              onSubmit: async (m) => {
                await move.onSubmit(m);
                done(`Inter-entity transfer for ${first} sent for approval in People › Restructure`);
              },
            }
          }
          onSubmit={async (input) => {
            await raise.onSubmit(input);
            done(`Change for ${first} sent`);
          }}
          onSaveDraft={async (d) => {
            await write('POST', '/changes/drafts', { employeeId: personId, ...(d.changeType && d.changeType !== 'entity_transfer' ? { changeType: d.changeType } : {}), form: draftForm(d) });
            done('Draft saved. Find it under People › Change action.');
          }}
          onClose={() => setStarting(false)}
        />
      )}
      {docDialog?.kind === 'request' && docs.data && (
        <AskDocumentDialog
          name={first}
          types={docs.data.askable}
          onRequest={async (typeKey, typeName) => {
            await lifeWrite('POST', '/documents/requests', { personIds: [docs.data!.personId], typeKey });
            done(`${first} asked to upload the ${typeName}`);
          }}
          onClose={() => setDocDialog(null)}
        />
      )}
      {docDialog?.kind === 'reject' && docDialog.doc && (
        <SendBackDialog name={first} docType={docDialog.doc.type} onSendBack={(reason) => docAction(docDialog.doc!, 'reject', reason)} onClose={() => setDocDialog(null)} />
      )}
    </>
  );
  // T2-H (answer 2930): my own profile on a phone is the designed phone screen; each row opens its record section
  // (?section=… with an anchor), which is the record itself.
  const section = params?.get('section');
  if (phone && path === '/yx/people/profile' && !section) {
    const fam = live.family ?? null;
    const at = (id: string, anchor?: string) => `${path}?section=${id}${anchor ? `#${anchor}` : ''}`;
    const bank = (live.identity ?? []).find((r) => /bank/i.test(r.label));
    return (
      <MobileProfileScreen
        live={{
          name: live.name,
          secondary: [live.role, live.department].filter(Boolean).join(' · '),
          pending: live.pending.map((x) => ({ id: x.id, label: x.label, detail: x.detail })),
          rows: [
            ...(live.personal ? [{ id: 'personal' as const, title: 'Personal', sub: 'Name, date of birth, address', href: at('personal', 'rec-personal') }] : []),
            ...(live.personal && workEmail ? [{ id: 'contact' as const, title: 'Contact', sub: workEmail, href: at('contact', 'rec-personal') }] : []),
            ...(live.identity ? [{ id: 'bank' as const, title: 'Bank', ...(bank ? { sub: bank.masked ?? bank.value } : {}), href: at('bank', 'rec-identity') }] : []),
            ...(fam ? [{ id: 'family' as const, title: 'Family and nominees', sub: `${fam.members.length} ${fam.members.length === 1 ? 'person' : 'people'}`, href: at('family', 'rec-family') }] : []),
            ...(fam ? [{ id: 'emergency' as const, title: 'Emergency contact', ...(fam.contacts[0] ? { sub: fam.contacts[0].name } : {}), href: at('emergency', 'rec-family') }] : []),
          ],
          job: live.manager ? { text: `Reports to ${live.manager}`, href: at('job') } : null,
          state: state === 'ready' ? 'ready' : state === 'loading' ? 'loading' : 'error',
          onNavigate: (href) => router.push(href),
        }}
      />
    );
  }
  return <PersonWorkspace persona={persona} relation={relation} today={day(today)} state={state} live={live} defaultTab={section === 'job' ? 'job' : undefined} />;
}
