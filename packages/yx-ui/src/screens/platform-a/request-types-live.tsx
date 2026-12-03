// Platform tools group 1 part 1, live: a company's own request types (PLT-24) for System admins. The list (status,
// published version, fields, route), and the builder: the form on the shared forms builder (P18; the server checks it),
// who raises it and its risk; the approval route from the approval policy editor (PLT-12, the starter route until one is
// saved); the effects on approval (part 3: kept as a record, plus up to three from the allow-list: a desk task, a document
// asked of the person, a pay input Payroll checks). Save keeps a draft; Publish freezes the next version (effects
// included), which requests made with it keep. A retired type stays with its versions.
import { useState } from 'react';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { Button } from '../../components/button';
import { Checkbox, RadioGroup } from '../../components/choice';
import { Badge } from '../../components/display';
import { Drawer } from '../../components/drawer';
import { ErrorState, InlineAlert, NoAccessState, Skeleton, EmptyState } from '../../components/feedback';
import { FieldRow, FormField } from '../../components/field';
import { TextArea, TextField } from '../../components/inputs';
import { useToastIfAny } from '../../components/notify';
import { ConfirmDialog } from '../../components/overlay';
import { Select } from '../../components/select';
import { Card, PageHeader } from '../../components/shell';
import { Stepper } from '../../components/stepper';
import type { TableColumn } from '../../components/table';
import { useYxT } from '../../i18n';
import { formatDate } from '../../lib/format';
import type { FormDef, FormFieldType } from '../../lib/forms';
import { FormBuilder } from '../desk/catalog-admin';
import { ListPage, Tile } from './platform-kit';

type LoadState = 'ready' | 'loading' | 'error' | 'no-access';
const errorText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

/* ------------------------------------------------------------------ the list */

export interface RequestTypeRow {
  id: string;
  name: string;
  status: 'draft' | 'published' | 'retired' | string;
  publishedVersion: number | null;
  fields: number;
  risk: string;
  route: string;
  updatedBy: string;
  updatedAt: string;
  version: number;
}
export interface LiveRequestTypes {
  state: LoadState;
  onRetry: () => void;
  rows: RequestTypeRow[];
  used: number;
  limit: number;
  onOpen: (id: string) => void;
  onCreate: (input: { name: string; description: string }) => Promise<{ id: string }>;
}

export function LiveRequestTypesScreen({ live }: { live: LiveRequestTypes }) {
  const t = useYxT('requestTypes');
  const toast = useToastIfAny();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: '', description: '' });
  const [tried, setTried] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (live.state === 'no-access') return <NoAccessState grantedBy="your System Admin" what="request types" />;
  const status = (r: RequestTypeRow) => (r.status === 'published' ? t('statusPublished', { version: r.publishedVersion ?? 0 }) : r.status === 'retired' ? t('statusRetired') : t('statusDraft'));
  const cols: TableColumn<RequestTypeRow>[] = [
    { key: 'name', header: t('colName'), value: (r) => r.name, render: (r) => <strong>{r.name}</strong> },
    { key: 'status', header: t('colStatus'), type: 'status', value: (r) => status(r), statusTone: (_, r) => (r?.status === 'published' ? 'success' : r?.status === 'retired' ? 'neutral' : 'info') },
    { key: 'fields', header: t('colFields'), type: 'number', value: (r) => r.fields },
    { key: 'route', header: t('colRoute'), value: (r) => r.route },
    { key: 'updated', header: t('colChanged'), type: 'date', value: (r) => new Date(r.updatedAt) },
  ];
  const problem = form.name.trim().length < 3 ? t('errName') : null;
  const create = async () => {
    setTried(true);
    if (problem) return;
    setBusy(true);
    setFailed(null);
    try {
      const out = await live.onCreate({ name: form.name.trim(), description: form.description.trim() });
      toast?.toast({ tone: 'success', title: t('created', { name: form.name.trim() }) });
      setAdding(false);
      live.onOpen(out.id);
    } catch (e) {
      setFailed(errorText(e, t('failed')));
    } finally {
      setBusy(false);
    }
  };
  const full = live.used >= live.limit;
  return (
    <>
      <ListPage
        title={t('title')}
        description={t('description')}
        facts={t('facts', { used: live.used, limit: live.limit })}
        actions={
          <Button variant="primary" icon={Plus} disabled={full} onClick={() => setAdding(true)}>
            {t('add')}
          </Button>
        }
        label={t('title')}
        columns={cols}
        rows={live.state === 'ready' ? live.rows : []}
        getRowId={(r) => r.id}
        state={live.state === 'ready' ? 'ready' : live.state}
        onRetry={live.onRetry}
        onRowClick={(r) => live.onOpen(r.id)}
        empty={<EmptyState title={t('emptyTitle')} description={t('emptyText')} action={<Button variant="primary" onClick={() => setAdding(true)}>{t('add')}</Button>} />}
      />
      <Drawer
        open={adding}
        onOpenChange={setAdding}
        title={t('addTitle')}
        subtitle={t('addSubtitle')}
        notice={failed ? <InlineAlert tone="danger" title={t('notAdded')}>{failed}</InlineAlert> : undefined}
        footer={
          <>
            <Button onClick={() => setAdding(false)}>{t('cancel')}</Button>
            <Button variant="primary" loading={busy} onClick={() => void create()}>
              {t('add')}
            </Button>
          </>
        }
      >
        <div className="yx-plt-stack">
          <FormField id="rt-name" label={t('name')} required error={tried ? problem : null}>
            <TextField value={form.name} onChange={(name) => setForm({ ...form, name })} maxLength={80} />
          </FormField>
          <FormField id="rt-desc" label={t('descriptionLabel')} optional helper={t('descriptionHelp')}>
            <TextArea value={form.description} onChange={(description) => setForm({ ...form, description })} rows={2} maxLength={300} />
          </FormField>
        </div>
      </Drawer>
    </>
  );
}

/* ------------------------------------------------------------------ the builder */

/** Part 3: what an approved request does, from the server's allow-list only. */
export type RequestEffect =
  | { kind: 'desk_request'; itemId: string }
  | { kind: 'document_request'; typeKey: string }
  | { kind: 'pay_input'; componentCode: string; amountField: string; monthField: string | null };
type Option = { value: string; label: string };
export interface RequestEffectOptions {
  max: number;
  kinds: { value: RequestEffect['kind']; label: string; repeatSafe: boolean }[];
  deskItems: Option[];
  documentTypes: Option[];
  payComponents: Option[];
}

export interface RequestTypeRecord {
  id: string;
  name: string;
  description: string | null;
  risk: 'low' | 'normal' | 'high';
  raisedBy: 'self' | 'self_proxy';
  mobile: boolean;
  attachments: boolean;
  effect: string;
  effects: RequestEffect[];
  effectOptions: RequestEffectOptions;
  status: 'draft' | 'published' | 'retired' | string;
  publishedVersion: number | null;
  version: number;
  form: FormDef;
  changed: boolean;
  versions: { version: number; publishedAt: string; publishedBy: string; fields: number }[];
  route: { policyKey: string; starter: boolean; words: string; steps: { name: string; approver: string }[]; rules: number; policyVersion: number };
  fieldTypes: { value: FormFieldType; label: string }[];
}
export interface RequestTypeDraft {
  name: string;
  description: string | null;
  risk: 'low' | 'normal' | 'high';
  raisedBy: 'self' | 'self_proxy';
  mobile: boolean;
  attachments: boolean;
  form: FormDef;
  effects: RequestEffect[];
}
export interface LiveRequestType {
  state: LoadState | 'not-found';
  onRetry: () => void;
  data: RequestTypeRecord | null;
  /** Saves the draft; resolves with the new version. */
  onSave: (draft: RequestTypeDraft, version: number) => Promise<{ version: number }>;
  onPublish: (version: number) => Promise<unknown>;
  onRetire: (version: number) => Promise<unknown>;
  onOpenPolicy: () => void;
  onBack: () => void;
}

const fieldCount = (f: FormDef) => f.sections.flatMap((s) => s.fields).filter((x) => x.type !== 'separator').length;
const blankEffect = (kind: RequestEffect['kind']): RequestEffect =>
  kind === 'desk_request' ? { kind, itemId: '' } : kind === 'document_request' ? { kind, typeKey: '' } : { kind, componentCode: '', amountField: '', monthField: null };
/** An effect still missing a choice (the server checks the rest when it is saved). */
const effectIncomplete = (e: RequestEffect) => (e.kind === 'desk_request' ? !e.itemId : e.kind === 'document_request' ? !e.typeKey : !e.componentCode || !e.amountField);

/**
 * The effects on approval: up to `max`, one line each; an effect's settings open in a drawer (the step fits 1278 x 635:
 * desk walk 3 Dec 2026). A Sensitive field is never offered to feed Payroll.
 */
export function EffectsEditor({ effects, options, form, onChange, tried }: { effects: RequestEffect[]; options: RequestEffectOptions; form: FormDef; onChange: (effects: RequestEffect[]) => void; tried?: boolean }) {
  const t = useYxT('requestTypes');
  const [editing, setEditing] = useState<number | null>(null);
  const fields = form.sections.flatMap((s) => s.fields).filter((f) => !f.sensitive);
  const numbers = fields.filter((f) => f.type === 'number').map((f) => ({ value: f.key, label: f.label }));
  const dates = fields.filter((f) => f.type === 'date').map((f) => ({ value: f.key, label: f.label }));
  const labelOf = (k: RequestEffect['kind']) => options.kinds.find((x) => x.value === k)?.label ?? k;
  const nameIn = (list: Option[], v: string) => list.find((o) => o.value === v)?.label ?? v;
  const summary = (e: RequestEffect) =>
    e.kind === 'desk_request' ? nameIn(options.deskItems, e.itemId) : e.kind === 'document_request' ? nameIn(options.documentTypes, e.typeKey) : t('effectPaySummary', { component: nameIn(options.payComponents, e.componentCode), field: nameIn(numbers, e.amountField) });
  const put = (i: number, e: RequestEffect) => onChange(effects.map((x, j) => (j === i ? e : x)));
  const e = editing === null ? null : effects[editing];
  const need = (missing: boolean) => (missing ? t('effectChoose') : null);
  return (
    <div className="yx-plt-stack">
      {effects.length > 0 && (
        <ul className="yx-plt-list" aria-label={t('stepEffect')}>
          {effects.map((x, i) => (
            <li key={`${i}-${x.kind}`}>
              <span className="yx-plt-list__main">
                <span>
                  <strong>{t('effectN', { n: i + 1, kind: labelOf(x.kind) })}</strong> · <span className={tried && effectIncomplete(x) ? 'yx-plt-error' : 'yx-plt-muted'}>{effectIncomplete(x) ? t('effectChoose') : summary(x)}</span>
                </span>
              </span>
              <Button size="sm" onClick={() => setEditing(i)}>
                {t('effectEdit')}
              </Button>
              <Button size="sm" icon={Trash2} onClick={() => onChange(effects.filter((_, j) => j !== i))}>
                {t('effectRemove')}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {effects.length < options.max && (
        <div className="yx-plt-row" role="group" aria-label={t('effectAdd')}>
          {options.kinds.map((k) => (
            <Button key={k.value} icon={Plus} onClick={() => (onChange([...effects, blankEffect(k.value)]), setEditing(effects.length))}>
              {k.label}
            </Button>
          ))}
        </div>
      )}
      <Drawer
        open={e != null}
        onOpenChange={(o) => !o && setEditing(null)}
        title={e ? t('effectN', { n: editing! + 1, kind: labelOf(e.kind) }) : ''}
        footer={
          <Button variant="primary" onClick={() => setEditing(null)}>
            {t('effectDone')}
          </Button>
        }
      >
        {e && editing !== null && (
          <div className="yx-plt-stack">
            {e.kind === 'desk_request' && (
              <FormField label={t('effectDeskItem')} required helper={t('effectDeskHelp')} error={need(!e.itemId)}>
                <Select options={options.deskItems} value={e.itemId || null} onChange={(v) => put(editing, { ...e, itemId: v ?? '' })} placeholder={options.deskItems.length ? t('effectPick') : t('effectNoItems')} searchable />
              </FormField>
            )}
            {e.kind === 'document_request' && (
              <FormField label={t('effectDocType')} required helper={t('effectDocHelp')} error={need(!e.typeKey)}>
                <Select options={options.documentTypes} value={e.typeKey || null} onChange={(v) => put(editing, { ...e, typeKey: v ?? '' })} placeholder={t('effectPick')} searchable />
              </FormField>
            )}
            {e.kind === 'pay_input' && (
              <>
                <FormField label={t('effectComponent')} required error={need(!e.componentCode)}>
                  <Select options={options.payComponents} value={e.componentCode || null} onChange={(v) => put(editing, { ...e, componentCode: v ?? '' })} placeholder={t('effectPick')} searchable />
                </FormField>
                <FormField label={t('effectAmount')} required helper={numbers.length ? undefined : t('effectNoNumber')} error={need(!e.amountField)}>
                  <Select options={numbers} value={e.amountField || null} onChange={(v) => put(editing, { ...e, amountField: v ?? '' })} placeholder={t('effectPick')} />
                </FormField>
                <FormField label={t('effectMonth')} optional helper={t('effectMonthHelp')}>
                  <Select options={dates} value={e.monthField} onChange={(v) => put(editing, { ...e, monthField: v })} placeholder={t('effectThisMonth')} clearable />
                </FormField>
                <p className="yx-plt-muted">{t('effectPayNote')}</p>
              </>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}

export function LiveRequestTypeBuilder({ live }: { live: LiveRequestType }) {
  const t = useYxT('requestTypes');
  if (live.state === 'no-access') return <NoAccessState grantedBy="your System Admin" what="request types" />;
  if (live.state === 'not-found') return <EmptyState title={t('notFound')} action={<Button onClick={live.onBack}>{t('back')}</Button>} />;
  if (live.state === 'error') return <ErrorState title={t('loadError')} description={t('tryAgain')} onRetry={live.onRetry} />;
  if (live.state === 'loading' || !live.data) return <Skeleton height={320} />;
  return <Builder key={`${live.data.id}:${live.data.version}`} live={live} data={live.data} />;
}

function Builder({ live, data }: { live: LiveRequestType; data: RequestTypeRecord }) {
  const t = useYxT('requestTypes');
  const toast = useToastIfAny();
  const [d, setD] = useState<RequestTypeDraft>({ name: data.name, description: data.description, risk: data.risk, raisedBy: data.raisedBy, mobile: data.mobile, attachments: data.attachments, form: data.form, effects: data.effects ?? [] });
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [retiring, setRetiring] = useState(false);
  const set = (patch: Partial<RequestTypeDraft>) => {
    setD((x) => ({ ...x, ...patch }));
    setDirty(true);
  };
  const retired = data.status === 'retired';
  const nameProblem = d.name.trim().length < 3 ? t('errName') : null;
  const effectProblem = d.effects.some(effectIncomplete) ? t('effectIncomplete') : null;
  const fields = fieldCount(d.form);
  const run = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setFailed(null);
    try {
      await fn();
      toast?.toast({ tone: 'success', title: done });
      return true;
    } catch (e) {
      setFailed(errorText(e, t('failed')));
      return false;
    } finally {
      setBusy(false);
    }
  };
  /** Saves when changed; resolves with the version to use next. */
  const saveDraft = async (): Promise<number> => (dirty ? (await live.onSave({ ...d, name: d.name.trim(), description: d.description?.trim() || null }, data.version)).version : data.version);
  const save = async (exit: boolean) => {
    setTried(true);
    if (nameProblem || effectProblem) return;
    if (await run(async () => void (await saveDraft()), t('saved'))) {
      setDirty(false);
      if (exit) live.onBack();
    }
  };
  const publish = () => {
    setTried(true);
    if (nameProblem || effectProblem || !fields) return;
    void run(async () => {
      const v = await saveDraft();
      await live.onPublish(v);
    }, t('published', { version: (data.publishedVersion ?? 0) + 1 }));
  };
  const statusBadge = data.status === 'published' ? <Badge tone="success">{t('statusPublished', { version: data.publishedVersion ?? 0 })}</Badge> : retired ? <Badge>{t('statusRetired')}</Badge> : <Badge tone="info">{t('statusDraft')}</Badge>;
  const allowed = data.fieldTypes.map((x) => x.value);
  // In the review step and under a retired type, never below the wizard (the page fits 1278 x 635: desk walk 3 Dec 2026).
  const versions = data.versions.length > 0 && (
    <Card title={t('versionsTitle')}>
      <ul className="yx-plt-list" aria-label={t('versionsTitle')}>
        {data.versions.map((v) => (
          <li key={v.version}>{t('versionLine', { version: v.version, date: formatDate(new Date(v.publishedAt)), by: v.publishedBy || '—', fields: v.fields })}</li>
        ))}
      </ul>
    </Card>
  );
  return (
    <>
      <PageHeader
        title={data.name}
        status={statusBadge}
        description={data.changed && data.publishedVersion ? t('unpublished', { version: data.publishedVersion }) : t('builderDescription')}
        actions={
          <>
            <Button icon={ArrowLeft} onClick={live.onBack}>
              {t('back')}
            </Button>
            {data.status === 'published' && (
              <Button onClick={() => setRetiring(true)} disabled={busy}>
                {t('retire')}
              </Button>
            )}
          </>
        }
      />
      {failed && (
        <InlineAlert tone="danger" title={t('notSaved')}>
          {failed}
        </InlineAlert>
      )}
      {retired ? (
        <InlineAlert tone="info" title={t('retiredTitle')}>
          {t('retiredText')}
        </InlineAlert>
      ) : null}
      {retired ? (
        versions
      ) : (
        <Stepper
          title={t('builderTitle')}
          layout="horizontal"
          finishLabel={t('publish', { version: (data.publishedVersion ?? 0) + 1 })}
          finishing={busy}
          finishBlocked={!fields ? t('needField') : nameProblem ?? effectProblem ?? undefined}
          onFinish={publish}
          onSaveAndExit={() => void save(true)}
          review={{ title: t('reviewTitle'), note: (
            <div className="yx-plt-stack">
              <p className="yx-plt-muted">{t('reviewNote')}</p>
              {versions}
            </div>
          ) }}
          steps={[
            {
              id: 'layout',
              title: t('stepLayout'),
              description: t('stepLayoutText'),
              content: (
                <div className="yx-plt-stack">
                  <FieldRow>
                    <FormField id="rt-b-name" label={t('name')} required error={tried ? nameProblem : null}>
                      <TextField value={d.name} onChange={(name) => set({ name })} maxLength={80} />
                    </FormField>
                    <FormField label={t('risk')} helper={t('riskHelp')}>
                      <Select options={[{ value: 'low', label: t('riskLow') }, { value: 'normal', label: t('riskNormal') }, { value: 'high', label: t('riskHigh') }]} value={d.risk} onChange={(v) => v && set({ risk: v as RequestTypeDraft['risk'] })} />
                    </FormField>
                  </FieldRow>
                  <FormField id="rt-b-desc" label={t('descriptionLabel')} optional>
                    <TextArea value={d.description ?? ''} onChange={(description) => set({ description })} rows={2} maxLength={300} />
                  </FormField>
                  <FormField label={t('whoRaises')}>
                    <RadioGroup aria-label={t('whoRaises')} value={d.raisedBy} onChange={(v) => set({ raisedBy: v as RequestTypeDraft['raisedBy'] })} options={[{ value: 'self', label: t('raisedSelf') }, { value: 'self_proxy', label: t('raisedProxy') }]} />
                  </FormField>
                  <Checkbox label={t('mobile')} checked={d.mobile} onChange={(mobile) => set({ mobile })} />
                  <Checkbox label={t('attachments')} description={t('attachmentsHelp')} checked={d.attachments} onChange={(attachments) => set({ attachments })} />
                  <Card title={t('formTitle')}>
                    <FormBuilder form={d.form} onChange={(form) => set({ form })} types={allowed} />
                  </Card>
                  <div className="yx-plt-row">
                    <Button variant="primary" loading={busy} onClick={() => void save(false)}>
                      {t('saveDraft')}
                    </Button>
                  </div>
                </div>
              ),
              summary: <p className="yx-plt-p">{t('layoutSummary', { fields, risk: d.risk === 'low' ? t('riskLow') : d.risk === 'high' ? t('riskHigh') : t('riskNormal') })}</p>,
            },
            {
              id: 'policy',
              title: t('stepPolicy'),
              content: (
                <div className="yx-plt-stack">
                  <InlineAlert tone="info" title={data.route.starter ? t('starterTitle') : t('policyTitle', { version: data.route.policyVersion })}>
                    {t('policyText')}
                  </InlineAlert>
                  <div className="yx-plt-grid">
                    {data.route.steps.map((s, i) => (
                      <Tile key={`${i}-${s.name}`} title={t('stepN', { n: i + 1, name: s.name })} badge={<Badge>{s.approver}</Badge>} />
                    ))}
                  </div>
                  {data.route.rules > 0 && <p className="yx-plt-muted">{t('policyRules', { n: data.route.rules })}</p>}
                  <div className="yx-plt-row">
                    <Button onClick={live.onOpenPolicy}>{t('openPolicy')}</Button>
                  </div>
                </div>
              ),
              summary: <p className="yx-plt-p">{data.route.words}</p>,
            },
            {
              id: 'effect',
              title: t('stepEffect'),
              description: t('effectsIntro', { max: data.effectOptions.max }),
              content: (
                <EffectsEditor effects={d.effects} options={data.effectOptions} form={d.form} onChange={(effects) => set({ effects })} tried={tried} />
              ),
              summary: <p className="yx-plt-p">{d.effects.length ? d.effects.map((e) => data.effectOptions.kinds.find((k) => k.value === e.kind)?.label ?? e.kind).join(' · ') : t('effectRecord')}</p>,
            },
          ]}
        />
      )}
      {retiring && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setRetiring(false)}
          title={t('retireTitle', { name: data.name })}
          consequence={t('retireText')}
          confirmLabel={t('retire')}
          onConfirm={() => void run(() => live.onRetire(data.version), t('retired')).then(() => setRetiring(false))}
        />
      )}
    </>
  );
}
