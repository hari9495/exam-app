// Platform tools group 1 part 2, live: raising a company request type from "+ New" (PLT-05). The desk sheet is a drawer,
// the phone sheet a bottom sheet; both show the published form (the shared P18 form renderer: rules, dependent lists,
// pickers, files through the upload pipeline) and send the answers with the version they were shown, so a changed form
// is refused and opened again. A type open to HR on their behalf offers "For someone else" to those who may. The record
// shows the answers the reader may see (Sensitive ones only to the person and those who may see personal data), and
// what the approval did (part 3: each effect, done or failed; "Approved, but an effect failed" with Retry for a System
// admin on a kind that is safe to run again).
import { useState, type ReactNode } from 'react';
import { Badge } from '../../components/display';
import { Button } from '../../components/button';
import { Card, DescriptionList, PageHeader } from '../../components/shell';
import { Drawer } from '../../components/drawer';
import { EmptyState, ErrorState, InlineAlert, Skeleton } from '../../components/feedback';
import { FormField } from '../../components/field';
import { useToastIfAny } from '../../components/notify';
import { BottomSheet } from '../../components/overlay';
import { Segment } from '../../components/segment';
import { useYxT } from '../../i18n';
import { formatDate } from '../../lib/format';
import { formProblems, type Answers, type FormDef } from '../../lib/forms';
import type { PickKind, PickOption } from '../desk/esm-types';
import { LivePicker, ServiceForm } from '../desk/service-form';

type LoadState = 'ready' | 'loading' | 'error' | 'not-found';

export interface CustomRequestForm {
  id: string;
  name: string;
  description: string | null;
  version: number;
  form: FormDef;
  forSelf: boolean;
  forOthers: boolean;
}
export interface LiveCustomRequest {
  state: LoadState;
  onRetry: () => void;
  data: CustomRequestForm | null;
  onPick: (kind: PickKind, q: string) => Promise<PickOption[]>;
  onUpload: (file: File) => Promise<{ id: string; name: string }>;
  /** Sends; rejects with an Error (message) and, for answers to fix, `errors` by question key. */
  onSubmit: (input: { answers: Answers; personId: string | null; version: number }) => Promise<unknown>;
  /** The form changed since it was opened: load the new version. */
  onReload: () => void;
  onClose: () => void;
}

function useCustomRequest(live: LiveCustomRequest) {
  const t = useYxT('customRequest');
  const toast = useToastIfAny();
  const [answers, setAnswers] = useState<Answers>({});
  const [forWhom, setForWhom] = useState<'me' | 'other'>('me');
  const [personId, setPersonId] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [changed, setChanged] = useState(false);
  const [busy, setBusy] = useState(false);
  const d = live.data;
  const other = d ? (d.forSelf ? forWhom === 'other' : true) && d.forOthers : false;
  const local = d ? formProblems(d.form, answers) : {};
  const errors = { ...(tried ? local : {}), ...serverErrors };
  const personProblem = other && !personId ? t('errPerson') : null;
  const send = async () => {
    if (!d) return;
    setTried(true);
    setServerErrors({});
    if (Object.keys(local).length || personProblem) return;
    setBusy(true);
    setFailed(null);
    try {
      await live.onSubmit({ answers, personId: other ? personId : null, version: d.version });
      toast?.toast({ tone: 'success', title: t('sent', { name: d.name }) });
      live.onClose();
    } catch (e) {
      const err = e as Error & { code?: string; body?: { errors?: Record<string, string> } };
      if (err.code === 'FORM_CHANGED') setChanged(true);
      else if (err.body?.errors) setServerErrors(err.body.errors);
      else setFailed(err.message || t('failed'));
    } finally {
      setBusy(false);
    }
  };
  let body: ReactNode;
  if (live.state === 'error') body = <ErrorState title={t('loadError')} description={t('tryAgain')} onRetry={live.onRetry} />;
  else if (live.state === 'not-found') body = <EmptyState compact title={t('notOpen')} description={t('notOpenText')} />;
  else if (live.state === 'loading' || !d) body = <Skeleton height={240} />;
  else
    body = (
      <div className="yx-plt-stack">
        {d.description && <p className="yx-plt-muted">{d.description}</p>}
        {changed && (
          <InlineAlert tone="warning" title={t('changedTitle')} actions={<Button size="sm" onClick={() => (setChanged(false), setAnswers({}), live.onReload())}>{t('openAgain')}</Button>}>
            {t('changedText')}
          </InlineAlert>
        )}
        {d.forSelf && d.forOthers && (
          <FormField label={t('forWhom')}>
            <Segment label={t('forWhom')} options={[{ value: 'me' as const, label: t('forMe') }, { value: 'other' as const, label: t('forOther') }]} value={forWhom} onChange={setForWhom} />
          </FormField>
        )}
        {other && (
          <FormField id="cr-person" label={t('person')} required error={tried ? personProblem : null}>
            <LivePicker kind="on-behalf" value={personId} onChange={setPersonId} label={t('person')} onPick={live.onPick} />
          </FormField>
        )}
        <ServiceForm form={d.form} values={answers} onChange={setAnswers} errors={errors} onPick={live.onPick} onUpload={live.onUpload} disabled={busy} />
        {failed && (
          <InlineAlert tone="danger" title={t('notSent')}>
            {failed}
          </InlineAlert>
        )}
      </div>
    );
  const footer = (
    <>
      <Button onClick={live.onClose}>{t('cancel')}</Button>
      <Button variant="primary" loading={busy} disabled={live.state !== 'ready' || changed} onClick={() => void send()}>
        {t('send')}
      </Button>
    </>
  );
  return { title: d?.name ?? t('title'), body, footer };
}

/** Desk: the request sheet as a drawer. */
export function LiveCustomRequestSheet({ live }: { live: LiveCustomRequest }) {
  const t = useYxT('customRequest');
  const { title, body, footer } = useCustomRequest(live);
  return (
    <Drawer open onOpenChange={(o) => !o && live.onClose()} title={title} size="lg" description={t('description')} footer={footer}>
      {body}
    </Drawer>
  );
}

/** Phone: the request sheet as a bottom sheet. */
export function LiveCustomRequestPhone({ live }: { live: LiveCustomRequest }) {
  const t = useYxT('customRequest');
  const { title, body, footer } = useCustomRequest(live);
  return (
    <BottomSheet open onOpenChange={(o) => !o && live.onClose()} title={title} description={t('description')} footer={footer}>
      {body}
    </BottomSheet>
  );
}

/* ------------------------------------------------------------------ the record */

export interface CustomRequestRecord {
  id: string;
  type: string;
  version: number;
  person: string;
  status: string;
  submittedAt: string;
  form: FormDef;
  answers: Answers;
  files: Record<string, { name: string; scan: string }>;
  /** Names of the people, locations and cost centres answered. */
  names?: Record<string, string>;
  sensitiveHidden: boolean;
  /** Part 3: what the approval did. */
  effects?: { id: string; label: string; status: 'queued' | 'running' | 'done' | 'failed'; result: string | null; error: string | null; retry: boolean }[];
  effectFailed?: boolean;
}
export interface LiveCustomRequestRecord {
  state: LoadState;
  onRetry: () => void;
  data: CustomRequestRecord | null;
  /** Runs a failed effect again (only offered where `retry` is true); resolves with its new status. */
  onRetryEffect?: (effectId: string) => Promise<{ status: string }>;
  /** Opens a clean file answer (downloaded with the reader's session). */
  onOpenFile: (fileId: string) => void;
  onBack: () => void;
}

export function LiveCustomRequestRecordView({ live }: { live: LiveCustomRequestRecord }) {
  const t = useYxT('customRequest');
  if (live.state === 'error') return <ErrorState title={t('loadError')} description={t('tryAgain')} onRetry={live.onRetry} />;
  if (live.state === 'not-found') return <EmptyState title={t('recordNotFound')} action={<Button onClick={live.onBack}>{t('back')}</Button>} />;
  const r = live.data;
  if (live.state === 'loading' || !r) return <Skeleton height={240} />;
  const shown = (key: string, type: string, v: unknown): ReactNode => {
    if (v === undefined || v === null || v === '') return '—';
    if (type === 'file' && typeof v === 'string') {
      const f = r.files[v];
      return f?.scan === 'clean' ? <Button size="sm" onClick={() => live.onOpenFile(v)}>{f.name}</Button> : f ? t('fileChecking', { name: f.name }) : '—';
    }
    const field = r.form.sections.flatMap((s) => s.fields).find((f) => f.key === key);
    const label = (x: unknown) => field?.options?.find((o) => o.value === x)?.label ?? r.names?.[String(x)] ?? String(x);
    return Array.isArray(v) ? v.map(label).join(', ') : typeof v === 'boolean' ? (v ? t('yes') : t('no')) : label(v);
  };
  const details = (
    <div className="yx-plt-stack">
      <DescriptionList
        items={[
          { label: t('recordType'), value: t('typeVersion', { name: r.type, version: r.version }) },
          { label: t('recordFor'), value: r.person },
          { label: t('recordSent'), value: formatDate(new Date(r.submittedAt)) },
        ]}
      />
      {r.sensitiveHidden && <p className="yx-plt-muted">{t('sensitiveHidden')}</p>}
      <DescriptionList items={r.form.sections.flatMap((s) => s.fields).filter((f) => f.type !== 'separator').map((f) => ({ label: f.label, value: shown(f.key, f.type, r.answers[f.key]) }))} />
    </div>
  );
  return (
    <div className="yx-plt-stack">
      <PageHeader title={r.type} description={r.effectFailed ? t('recordStatusEffectFailed') : t('recordStatus', { status: r.status })} />
      {r.effects && r.effects.length > 0 ? (
        // The answers and what the approval did side by side (fits 1278 x 635: desk walk 3 Dec 2026).
        <div className="yx-plt-grid" data-cols="2">
          {details}
          <RequestEffects effects={r.effects} failed={Boolean(r.effectFailed)} onRetry={live.onRetryEffect} />
        </div>
      ) : (
        details
      )}
      <div className="yx-plt-row">
        <Button onClick={live.onBack}>{t('back')}</Button>
      </div>
    </div>
  );
}

const EFFECT_TONE = { done: 'success', failed: 'danger', queued: 'neutral', running: 'info' } as const;

/** What the approval did, one line per effect (the record fits 1278 x 635: desk walk 3 Dec 2026). */
function RequestEffects({ effects, failed, onRetry }: { effects: NonNullable<CustomRequestRecord['effects']>; failed: boolean; onRetry?: LiveCustomRequestRecord['onRetryEffect'] }) {
  const t = useYxT('customRequest');
  const toast = useToastIfAny();
  const [busy, setBusy] = useState<string | null>(null);
  const word = { done: t('effectStatusDone'), failed: t('effectStatusFailed'), queued: t('effectStatusQueued'), running: t('effectStatusRunning') };
  const retry = async (id: string) => {
    if (!onRetry) return;
    setBusy(id);
    try {
      const out = await onRetry(id);
      toast?.toast({ tone: out.status === 'done' ? 'success' : 'error', title: out.status === 'done' ? t('effectRetried') : t('effectStillFailed') });
    } catch (e) {
      toast?.toast({ tone: 'error', title: e instanceof Error && e.message ? e.message : t('effectStillFailed') });
    } finally {
      setBusy(null);
    }
  };
  return (
    <Card title={t('effectsTitle')}>
      {failed && <p className="yx-plt-muted">{t('effectFailedText')}</p>}
      <ul className="yx-plt-list" aria-label={t('effectsTitle')}>
        {effects.map((e) => (
          <li key={e.id}>
            <Badge tone={EFFECT_TONE[e.status]}>{word[e.status]}</Badge>
            <span className="yx-plt-list__main">
              <span>
                <strong>{e.label}</strong> · {e.status === 'failed' ? e.error : e.result}
              </span>
            </span>
            {e.retry && onRetry && (
              <Button size="sm" loading={busy === e.id} onClick={() => void retry(e.id)}>
                {t('effectRetry')}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
