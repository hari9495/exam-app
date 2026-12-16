// Answer 3332 (2): web forms. Settings › Web forms: a System Admin publishes a public link or a website embed that sends
// entries for a custom object or a request type (the fields they pick, never a lookup of company data), with consent and
// privacy text and an end date or a response limit. "To review": HR opens each entry and accepts it (the real record is
// made with their rights; a request needs the person it is for) or rejects it. PublicWebFormScreen: the page a stranger
// fills in, with nothing about the company but the form's own words, and a plain "received" at the end.
import { useEffect, useState } from 'react';
import './platform-b.css';
import { Inbox, Link2 } from 'lucide-react';
import { Button } from '../../components/button';
import { Badge } from '../../components/display';
import { Drawer } from '../../components/drawer';
import { EmptyState, ErrorState, InlineAlert, NoAccessState } from '../../components/feedback';
import { FormField } from '../../components/field';
import { Icon } from '../../components/foundations';
import { NumberField, TextArea, TextField } from '../../components/inputs';
import { ConfirmDialog } from '../../components/overlay';
import { MultiSelect, Select } from '../../components/select';
import { Checkbox, Switch } from '../../components/choice';
import { DatePicker } from '../../components/date';
import { DescriptionList, PageHeader, Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/shell';
import { DataTable, type TableColumn } from '../../components/table';
import { useToastIfAny } from '../../components/notify';
import { LivePicker, ServiceForm } from '../desk/service-form';
import type { PickOption } from '../desk/esm-types';
import type { Answers, FormDef } from '../../lib/forms';

export interface WebFormRow {
  id: string;
  name: string;
  targetKind: 'object' | 'request_type';
  targetId: string;
  target: string | null;
  fieldKeys: string[];
  consentText: string;
  privacyText: string;
  endsOn: string | null;
  responseLimit: number | null;
  responses: number;
  /** The public page's path (the screen adds the site address). */
  path: string;
  active: boolean;
  version: number;
}
export interface WebFormTarget {
  kind: 'object' | 'request_type';
  id: string;
  label: string;
  fields: { key: string; label: string; required: boolean }[];
}
export interface WebFormInput {
  name: string;
  targetKind: 'object' | 'request_type';
  targetId: string;
  fieldKeys: string[];
  consentText: string;
  privacyText: string;
  endsOn: string | null;
  responseLimit: number | null;
  active?: boolean;
  version?: number;
}
export interface WebFormEntryRow {
  id: string;
  form: string;
  targetKind: 'object' | 'request_type';
  status: string;
  receivedAt: string;
  summary: string;
  files: number;
}
export interface WebFormEntryDetail {
  id: string;
  form: string;
  targetKind: 'object' | 'request_type';
  target: string | null;
  status: string;
  receivedAt: string;
  consentAt: string;
  answers: { key: string; label: string; value: string }[];
  files: { id: string; name: string; scan: string }[];
  rejectReason: string | null;
}
export interface WebFormsProps {
  state?: 'ready' | 'loading' | 'error' | 'no-access';
  onRetry?: () => void;
  /** The company switch (Settings › Policies, rules & automations). */
  on: boolean;
  forms: WebFormRow[];
  targets: WebFormTarget[];
  /** The site address the public links start with, e.g. https://app.yukthix.com. */
  origin: string;
  entries: WebFormEntryRow[];
  entriesState?: 'ready' | 'loading' | 'error';
  onSave?: (id: string | null, input: WebFormInput) => Promise<unknown>;
  onOpenEntry?: (id: string) => Promise<WebFormEntryDetail>;
  onAccept?: (id: string, personId: string | null) => Promise<unknown>;
  onReject?: (id: string, reason: string | null) => Promise<unknown>;
  onOpenFile?: (entryId: string, fileId: string) => void;
  /** People the reviewer may raise a request for (a request type's entry). */
  onPickPerson?: (q: string) => Promise<PickOption[]>;
}
const errorText = (e: unknown) => (e instanceof Error && e.message ? e.message : 'That did not go through. Try again.');
const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const STATUS: Record<string, { label: string; tone: 'info' | 'success' | 'neutral' }> = { to_review: { label: 'To review', tone: 'info' }, accepting: { label: 'To review', tone: 'info' }, accepted: { label: 'Accepted', tone: 'success' }, rejected: { label: 'Rejected', tone: 'neutral' } };
export const embedSnippet = (url: string, name: string) => `<iframe src="${url}" title="${name.replace(/"/g, '&quot;')}" width="100%" height="720" style="border:0" loading="lazy"></iframe>`;

export function WebFormsScreen(p: WebFormsProps) {
  const [editing, setEditing] = useState<WebFormRow | 'new' | null>(null);
  const [entry, setEntry] = useState<string | null>(null);
  if (p.state === 'no-access') return <NoAccessState grantedBy="your System Admin" what="web forms" />;
  if (p.state === 'error') return <ErrorState title="We couldn't load the web forms." description="Retry in a moment. Nothing has changed." onRetry={p.onRetry} />;
  const formCols: TableColumn<WebFormRow>[] = [
    { key: 'name', header: 'Form', value: (f) => f.name, render: (f) => <strong>{f.name}</strong> },
    { key: 'target', header: 'Creates', value: (f) => f.target ?? '', render: (f) => f.target ?? <Badge tone="warning">Target switched off</Badge> },
    { key: 'responses', header: 'Responses', value: (f) => f.responses, render: (f) => (f.responseLimit ? `${f.responses} of ${f.responseLimit}` : String(f.responses)) },
    { key: 'ends', header: 'Ends', value: (f) => f.endsOn ?? '', render: (f) => f.endsOn ?? 'At the limit' },
    { key: 'active', header: 'Status', value: (f) => (f.active ? 'On' : 'Off'), render: (f) => <Badge tone={f.active ? 'success' : 'neutral'}>{f.active ? 'On' : 'Off'}</Badge> },
  ];
  const entryCols: TableColumn<WebFormEntryRow>[] = [
    { key: 'received', header: 'Received', value: (e) => e.receivedAt, render: (e) => when(e.receivedAt) },
    { key: 'form', header: 'Form', value: (e) => e.form },
    { key: 'summary', header: 'Answers', value: (e) => e.summary },
    { key: 'status', header: 'Status', value: (e) => e.status, render: (e) => <Badge tone={STATUS[e.status]?.tone ?? 'neutral'}>{STATUS[e.status]?.label ?? e.status}</Badge> },
  ];
  return (
    <div className="yxp-stack">
      <PageHeader
        title="Web forms"
        description="Public links and website embeds that send entries for HR to review."
        actions={
          p.onSave ? (
            <Button variant="primary" onClick={() => setEditing('new')}>
              Add a form
            </Button>
          ) : undefined
        }
      />
      {!p.on && <InlineAlert tone="info">Web forms are switched off for your company, so every link shows &ldquo;No such form&rdquo;. Switch them on under Settings › Policies, rules &amp; automations.</InlineAlert>}
      <Tabs defaultValue="forms">
        <TabsList aria-label="Web forms">
          <TabsTrigger value="forms">Forms</TabsTrigger>
          <TabsTrigger value="review">To review</TabsTrigger>
        </TabsList>
        <TabsContent value="forms">
          <DataTable
            label="Web forms"
            columns={formCols}
            rows={p.state === 'ready' || !p.state ? p.forms : []}
            getRowId={(f) => f.id}
            state={p.state === 'loading' ? 'loading' : 'ready'}
            defaultGroupBy={null}
            onRowClick={p.onSave ? (f) => setEditing(f) : undefined}
            empty={<EmptyState compact icon={<Icon icon={Link2} />} title="No web forms yet." description="Add one to take enquiries or requests from people outside YukthiX." />}
          />
        </TabsContent>
        <TabsContent value="review">
          {p.entriesState === 'error' ? (
            <ErrorState title="We couldn't load the entries." description="Retry in a moment." onRetry={p.onRetry} />
          ) : (
            <DataTable
              label="Entries to review"
              columns={entryCols}
              rows={p.entries}
              getRowId={(e) => e.id}
              state={p.entriesState === 'loading' ? 'loading' : 'ready'}
              defaultGroupBy={null}
              onRowClick={p.onOpenEntry ? (e) => setEntry(e.id) : undefined}
              empty={<EmptyState compact icon={<Icon icon={Inbox} />} title="Nothing to review." description="Entries sent through your web forms wait here until someone accepts or rejects them." />}
            />
          )}
        </TabsContent>
      </Tabs>
      {editing && <FormDrawer key={editing === 'new' ? 'new' : editing.id} form={editing === 'new' ? null : editing} targets={p.targets} origin={p.origin} onSave={p.onSave!} onClose={() => setEditing(null)} />}
      {entry && p.onOpenEntry && <EntryDrawer key={entry} id={entry} p={p} onClose={() => setEntry(null)} />}
    </div>
  );
}

function FormDrawer({ form, targets, origin, onSave, onClose }: { form: WebFormRow | null; targets: WebFormTarget[]; origin: string; onSave: NonNullable<WebFormsProps['onSave']>; onClose: () => void }) {
  const toaster = useToastIfAny();
  const [name, setName] = useState(form?.name ?? '');
  const [target, setTarget] = useState<string | null>(form ? `${form.targetKind}:${form.targetId}` : null);
  const [fieldKeys, setFieldKeys] = useState<string[]>(form?.fieldKeys ?? []);
  const [consentText, setConsent] = useState(form?.consentText ?? '');
  const [privacyText, setPrivacy] = useState(form?.privacyText ?? '');
  const [endsOn, setEndsOn] = useState<string | null>(form?.endsOn ?? null);
  const [responseLimit, setLimit] = useState<number | null>(form?.responseLimit ?? null);
  const [active, setActive] = useState(form?.active ?? true);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const t = targets.find((x) => `${x.kind}:${x.id}` === target);
  const errors = {
    name: name.trim().length < 2 ? 'Name the form (2 to 80 characters).' : undefined,
    target: t ? undefined : 'Choose what an entry becomes.',
    fields: fieldKeys.length ? undefined : 'Choose at least one field.',
    consent: consentText.trim().length < 10 ? 'Write what the person agrees to (at least 10 characters).' : undefined,
    privacy: privacyText.trim().length < 10 ? 'Write how you use and keep their data (at least 10 characters).' : undefined,
    ends: endsOn || responseLimit ? undefined : 'Set an end date or a response limit.',
  };
  const url = form ? `${origin}${form.path}` : null;
  const save = async () => {
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    setBusy(true);
    setFailed(null);
    try {
      await onSave(form?.id ?? null, { name: name.trim(), targetKind: t!.kind, targetId: t!.id, fieldKeys, consentText: consentText.trim(), privacyText: privacyText.trim(), endsOn, responseLimit, ...(form ? { active, version: form.version } : {}) });
      toaster?.toast({ tone: 'success', title: form ? 'Form saved.' : 'Form added. Copy its link or embed code from the list.' });
      onClose();
    } catch (e) {
      setFailed(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const pick = (v: string | null) => {
    setTarget(v);
    const nt = targets.find((x) => `${x.kind}:${x.id}` === v);
    setFieldKeys(nt ? nt.fields.filter((f) => f.required).map((f) => f.key) : []);
  };
  return (
    <Drawer
      open
      onOpenChange={(o) => !o && onClose()}
      title={form ? 'Edit web form' : 'Add a web form'}
      footer={
        <>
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
        {url && (
          <DescriptionList
            items={[
              { label: 'Link', value: url, mono: true, copyValue: url },
              { label: 'Embed on your website', value: 'An iframe with this form', copyValue: embedSnippet(url, form!.name) },
            ]}
          />
        )}
        <FormField label="Form name" required error={tried ? errors.name : undefined} helper="People see it at the top of the form.">
          <TextField value={name} maxLength={80} onChange={setName} />
        </FormField>
        <FormField label="An entry becomes" required error={tried ? errors.target : undefined} helper="A record of a custom object, or a request of a type HR may raise for someone.">
          <Select options={targets.map((x) => ({ value: `${x.kind}:${x.id}`, label: `${x.label} (${x.kind === 'object' ? 'custom object' : 'request type'})` }))} value={target} onChange={pick} />
        </FormField>
        <FormField label="Fields on the form" required error={tried ? errors.fields : undefined} helper="Required fields of the target must be on it. Lookups of your company's data and sensitive fields are never offered.">
          <MultiSelect options={(t?.fields ?? []).map((f) => ({ value: f.key, label: f.required ? `${f.label} (required)` : f.label }))} value={fieldKeys} onChange={setFieldKeys} searchable />
        </FormField>
        <FormField label="Consent text" required error={tried ? errors.consent : undefined} helper="The person ticks this before sending, e.g. I agree that Acme may contact me about this enquiry.">
          <TextArea value={consentText} maxLength={1000} rows={2} onChange={setConsent} />
        </FormField>
        <FormField label="Privacy notice" required error={tried ? errors.privacy : undefined} helper="What you collect, why, how long you keep it and whom to contact (DPDP).">
          <TextArea value={privacyText} maxLength={4000} rows={4} onChange={setPrivacy} />
        </FormField>
        <div className="yxp-row">
          <FormField label="Ends on" optional error={tried ? errors.ends : undefined} helper="No entries after this day.">
            <DatePicker value={endsOn ? new Date(`${endsOn}T00:00:00`) : null} onChange={(d) => setEndsOn(d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : null)} />
          </FormField>
          <FormField label="Response limit" optional helper="Closes after this many entries.">
            <NumberField value={responseLimit} min={1} max={100000} onChange={setLimit} />
          </FormField>
        </div>
        {form && <Switch checked={active} onChange={setActive} label="Form on" description="Off: the link shows “No such form” until switched on again." />}
      </div>
    </Drawer>
  );
}

function EntryDrawer({ id, p, onClose }: { id: string; p: WebFormsProps; onClose: () => void }) {
  const toaster = useToastIfAny();
  const [d, setD] = useState<WebFormEntryDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [personId, setPersonId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  useEffect(() => {
    p.onOpenEntry!(id).then(setD, (e: unknown) => setLoadError(errorText(e)));
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const open = d && (d.status === 'to_review' || d.status === 'accepting');
  const needsPerson = d?.targetKind === 'request_type';
  const accept = async () => {
    setTried(true);
    if (needsPerson && !personId) return;
    setBusy(true);
    setFailed(null);
    try {
      await p.onAccept!(id, needsPerson ? personId : null);
      toaster?.toast({ tone: 'success', title: d!.targetKind === 'object' ? 'Accepted. The record is made.' : 'Accepted. The request is raised.' });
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
      title={d ? `Entry: ${d.form}` : 'Entry'}
      footer={
        open ? (
          <>
            {p.onReject && (
              <ConfirmDialog
                trigger={<Button variant="secondary">Reject</Button>}
                title="Reject this entry?"
                consequence="Nothing is made from it. The person is not told."
                confirmLabel="Reject"
                destructive
                onConfirm={async () => {
                  await p.onReject!(id, reason.trim() || null);
                  toaster?.toast({ tone: 'success', title: 'Entry rejected.' });
                  onClose();
                }}
              />
            )}
            {p.onAccept && (
              <Button variant="primary" loading={busy} onClick={() => void accept()}>
                Accept
              </Button>
            )}
          </>
        ) : (
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        )
      }
    >
      <div className="yxp-stack">
        {loadError && <InlineAlert tone="danger">{loadError}</InlineAlert>}
        {failed && <InlineAlert tone="danger">{failed}</InlineAlert>}
        {d && (
          <>
            <DescriptionList
              items={[
                { label: 'Becomes', value: d.target ?? 'Target switched off' },
                { label: 'Received', value: when(d.receivedAt) },
                { label: 'Status', value: STATUS[d.status]?.label ?? d.status },
                ...d.answers.map((a) => ({ label: a.label, value: a.value })),
                ...(d.rejectReason ? [{ label: 'Why rejected', value: d.rejectReason }] : []),
              ]}
            />
            {d.files.length > 0 && (
              <div className="yxp-stack yxp-stack--tight" aria-label="Files">
                {d.files.map((f) => (
                  <div key={f.id} className="yxp-row yxp-row--between">
                    <span>{f.name}</span>
                    {f.scan === 'clean' ? (
                      <Button variant="secondary" onClick={() => p.onOpenFile?.(d.id, f.id)}>
                        Open
                      </Button>
                    ) : (
                      <Badge tone={f.scan === 'infected' ? 'danger' : 'warning'}>{f.scan === 'infected' ? 'Failed the virus check' : 'Being checked for viruses'}</Badge>
                    )}
                  </div>
                ))}
              </div>
            )}
            {open && needsPerson && p.onPickPerson && (
              <FormField label="This request is for" required error={tried && !personId ? 'Choose the person this request is for.' : undefined} helper="People you may raise requests for.">
                <LivePicker kind="on-behalf" label="This request is for" value={personId} onChange={setPersonId} onPick={(_k, q) => p.onPickPerson!(q)} />
              </FormField>
            )}
            {open && p.onReject && (
              <FormField label="Why reject (kept with the entry)" optional>
                <TextArea value={reason} maxLength={300} rows={2} onChange={setReason} />
              </FormField>
            )}
          </>
        )}
      </div>
    </Drawer>
  );
}

// ------------------------------------------------------------------------------------------ the public page

export interface PublicWebForm {
  name: string;
  fields: FormDef['sections'][number]['fields'];
  consentText: string;
  privacyText: string;
  maxFileMb: number;
}
export interface PublicWebFormSend {
  answers: Answers;
  consent: boolean;
  /** Files by the placeholder id their answer holds. */
  files: Record<string, File>;
  website: string;
}
export interface PublicWebFormProps {
  state: 'ready' | 'loading' | 'closed' | 'not-found' | 'error';
  form: PublicWebForm | null;
  onSend: (x: PublicWebFormSend) => Promise<{ errors?: Record<string, string> } | void>;
}

export function PublicWebFormScreen({ state, form, onSend }: PublicWebFormProps) {
  const [values, setValues] = useState<Answers>({});
  const [files, setFiles] = useState<Record<string, File>>({});
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  if (state === 'loading') return <div className="yxp-webform" aria-busy="true" />;
  if (state === 'not-found') return <div className="yxp-webform"><EmptyState title="No such form." description="Check the link you were given." /></div>;
  if (state === 'closed') return <div className="yxp-webform"><EmptyState title="This form is no longer taking responses." description="Thank you for your interest." /></div>;
  if (state === 'error' || !form) return <div className="yxp-webform"><ErrorState title="We couldn't open this form." description="Reload the page in a minute." /></div>;
  if (sent) return <div className="yxp-webform"><EmptyState title="Received." description="Thank you. Your answers have been sent." /></div>;
  const def: FormDef = { sections: [{ id: 'web', columns: 1, fields: form.fields }], rules: [] };
  const send = async () => {
    if (!consent) {
      setErrors({ _consent: 'Tick the box to agree before sending.' });
      return;
    }
    setBusy(true);
    setFailed(null);
    try {
      const out = await onSend({ answers: values, consent, files, website });
      if (out?.errors && Object.keys(out.errors).length) setErrors(out.errors);
      else setSent(true);
    } catch (e) {
      setFailed(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="yxp-webform">
      <div className="yxp-stack">
        <PageHeader title={form.name} />
        {failed && <InlineAlert tone="danger">{failed}</InlineAlert>}
        <ServiceForm
          form={def}
          values={values}
          onChange={setValues}
          errors={errors}
          onPick={async () => []}
          onUpload={async (file) => {
            if (file.size > form.maxFileMb * 1024 * 1024) throw new Error(`Files can be up to ${form.maxFileMb} MB.`);
            const id = crypto.randomUUID();
            setFiles((f) => ({ ...f, [id]: file }));
            return { id, name: file.name };
          }}
        />
        {/* Honeypot: people never see or reach it; a bot that fills it is answered "received" and nothing is kept. */}
        <div className="yxp-webform__trap" aria-hidden="true">
          <TextField aria-label="Website" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={setWebsite} />
        </div>
        <section className="yxp-webform__privacy" aria-label="Privacy notice">
          <h2>How your data is used</h2>
          <p>{form.privacyText}</p>
        </section>
        <FormField label="Consent" hideLabel error={errors._consent}>
          <Checkbox checked={consent} onChange={setConsent} label={form.consentText} />
        </FormField>
        <div className="yxp-row">
          <Button variant="primary" loading={busy} onClick={() => void send()}>
            Send
          </Button>
        </div>
      </div>
    </main>
  );
}
