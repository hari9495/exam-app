// Report builder part 4, live (ANL-07 Metric catalogue; report-builder-design.md §2.2): every governed metric the person
// may open, with its definition, owner, version history and the reports that use it. People who manage metrics add a
// calculated metric from the standard ones (a formula of metric keys, numbers and + − × ÷, checked on the server, never
// SQL); each publish freezes a version, and a Confidential one waits for a second person. The screen shows what the API
// gives and says why something is refused.
import { useState, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '../../components/button';
import { Badge } from '../../components/display';
import { ErrorState, InlineAlert, NoAccessState, Skeleton } from '../../components/feedback';
import { FormField } from '../../components/field';
import { TextField } from '../../components/inputs';
import { useToastIfAny } from '../../components/notify';
import { Dialog } from '../../components/overlay';
import { Segment } from '../../components/segment';
import { Select } from '../../components/select';
import { Card, DescriptionList, PageHeader } from '../../components/shell';
import { DataTable } from '../../components/table';
import { Timeline } from '../../components/timeline';
import { formatDate } from '../../lib/format';
import { AnlFrame } from './proctoring-shared';
import type { MetricInfo } from './metric-explorer-live';

type Sens = 'Internal' | 'Confidential';
export interface CatalogueMetric extends MetricInfo {
  calculated: boolean;
  status: 'draft' | 'published' | 'retired';
  usedIn: number;
  /** Calculated only. */
  id?: string;
  ownerUserId?: string;
  rowVersion?: number;
  /** The unpublished change (people who manage metrics only). */
  draft?: { formula: string; unit: MetricInfo['unit']; description: string; sensitivity: Sens } | null;
  /** Who asked to publish and waits for a second person. */
  pendingBy?: { id: string; name: string } | null;
  /** Who wrote the draft (managers only): never the second person. */
  draftBy?: string | null;
  history: { version: number; note: string; by: string; approvedBy: string | null; at: string | null }[];
}
export interface MetricCatalogueView {
  can: { manage: boolean };
  units: MetricInfo['unit'][];
  owners: { id: string; name: string }[];
  inputs: { key: string; name: string; domain: string; sensitivity: Sens }[];
  metrics: CatalogueMetric[];
}
export interface MetricDraftInput {
  name: string;
  formula: string;
  unit: MetricInfo['unit'];
  description: string;
  sensitivity: Sens;
  ownerUserId: string | null;
}
export interface MetricPreview {
  month: string;
  total: { hidden: true } | { hidden: false; size: number; value: number | null };
  minGroup: number;
  sensitivity: Sens;
  inherited: Sens;
}
export interface LiveMetricCatalogue {
  state: 'loading' | 'error' | 'no-access' | 'ready';
  onRetry: () => void;
  catalogue: MetricCatalogueView | null;
  /** The signed-in person (a second person approves a Confidential change, never its maker). */
  me: string | null;
  /** Each action rejects with the API's reason (shown on the screen); success is a toast. */
  onPreview: (d: { formula: string; unit: MetricInfo['unit'] }) => Promise<MetricPreview>;
  onCreate: (d: MetricDraftInput) => Promise<unknown>;
  onUpdate: (id: string, version: number, d: MetricDraftInput) => Promise<unknown>;
  onPublish: (id: string, version: number, note: string) => Promise<{ status: 'published' | 'waiting' }>;
  onApprove: (id: string, version: number) => Promise<unknown>;
  onReject: (id: string, version: number, reason: string) => Promise<unknown>;
  onRetire: (id: string, version: number) => Promise<unknown>;
}

const SENS_TONE = { Internal: 'neutral', Confidential: 'warning' } as const;
const UNIT_WORD: Record<MetricInfo['unit'], string> = { number: 'A number', percent: 'Percent', days: 'Days', people: 'People', count: 'Count' };
const monthWord = (ym: string) => new Date(`${ym}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const statusWord = (m: CatalogueMetric) => (m.pendingBy ? 'Waits for a second person' : m.status === 'draft' ? 'Draft' : m.draft ? 'Published · change not published' : 'Published');
const errorOf = (e: unknown) => (e instanceof Error && e.message ? e.message : 'That did not work. Try again.');

export function LiveMetricCatalogueScreen({ live }: { live: LiveMetricCatalogue }) {
  const toast = useToastIfAny()?.toast;
  const [sel, setSel] = useState<string | null>(null);
  // null: the definition; 'new' or a metric's key: the builder.
  const [editing, setEditing] = useState<string | null>(null);
  const header = (action?: ReactNode) => <PageHeader title="Metric catalogue" description="Governed definitions. Standard metrics are fixed; your company adds calculated ones." actions={action} />;
  const cat = live.catalogue;
  if (live.state !== 'ready' || !cat)
    return (
      <AnlFrame page="Metric catalogue">
        {header()}
        {live.state === 'loading' && <Skeleton height={320} />}
        {live.state === 'error' && <ErrorState title="We couldn't load the metric catalogue." description="Check your connection and try again." onRetry={live.onRetry} />}
        {live.state === 'no-access' && <NoAccessState what="metrics" grantedBy="your System Admin" />}
      </AnlFrame>
    );
  const m = cat.metrics.find((x) => x.key === (sel ?? cat.metrics[0]?.key)) ?? null;
  const edited = editing && editing !== 'new' ? cat.metrics.find((x) => x.key === editing) ?? null : null;
  return (
    <AnlFrame page="Metric catalogue">
      {header(
        cat.can.manage ? (
          <Button variant="primary" icon={Plus} onClick={() => setEditing('new')}>
            New calculated metric
          </Button>
        ) : undefined,
      )}
      {editing ? (
        <MetricBuilder key={editing} live={live} cat={cat} metric={edited} onDone={(key) => (setEditing(null), key && setSel(key))} toast={toast} />
      ) : (
        <div className="yx-prc-split" data-wide-aside>
        <DataTable
          label="Metrics"
          cardSummary
          columns={[
            { key: 'name', header: 'Metric', value: (r: CatalogueMetric) => r.name, render: (r) => <span className="yx-prc-row">{r.name} {r.calculated && <Badge tone="info">Calculated</Badge>}</span>, width: 220 },
            { key: 'key', header: 'Key', type: 'id', value: (r: CatalogueMetric) => r.key, width: 210 },
            { key: 'domain', header: 'Domain', value: (r: CatalogueMetric) => r.domain, groupable: true, optional: true, width: 120 },
            { key: 'sens', header: 'Sensitivity', type: 'status', value: (r: CatalogueMetric) => r.sensitivity, statusTone: (v) => SENS_TONE[v as Sens], width: 120 },
            { key: 'v', header: 'Version', value: (r: CatalogueMetric) => (r.version ? `v${r.version}` : 'Draft'), width: 80, optional: true },
          ]}
          rows={cat.metrics}
          getRowId={(r) => r.key}
          onRowClick={(r) => {
            setSel(r.key);
            setEditing(null);
          }}
          activeRowId={m?.key}
          pageSize={5}
        />
        {m ? (
          <MetricDetail live={live} cat={cat} m={m} onEdit={() => setEditing(m.key)} toast={toast} />
        ) : (
          <Card title="No metrics">
            <p className="yx-prc-p">You hold no metric keys yet.</p>
          </Card>
        )}
        </div>
      )}
    </AnlFrame>
  );
}

type Toast = ReturnType<typeof useToastIfAny> extends infer T ? (T extends { toast: infer F } ? F : never) | undefined : never;

function MetricDetail({ live, cat, m, onEdit, toast }: { live: LiveMetricCatalogue; cat: MetricCatalogueView; m: CatalogueMetric; onEdit: () => void; toast: Toast }) {
  const [ask, setAsk] = useState<null | 'publish' | 'reject' | 'retire'>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<string | null>(null);
  const shown = m.draft && !m.version ? { ...m, ...m.draft, definition: m.draft.description } : m;
  const manage = cat.can.manage && m.calculated && m.id;
  const act = async (run: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setError(null);
    try {
      const r = await run();
      toast?.({ tone: 'success', title: (r as { status?: string } | undefined)?.status === 'waiting' ? 'Sent to a second person to approve.' : done });
      setAsk(null);
      setText('');
    } catch (e) {
      setError(errorOf(e));
    } finally {
      setBusy(false);
    }
  };
  const confirm = () => {
    if (ask === 'reject' && text.trim().length < 2) return setMissing('Say why, so the maker can fix it.');
    setMissing(null);
    if (ask === 'publish') return act(() => live.onPublish(m.id!, m.rowVersion!, text.trim()), `${m.name} is published.`);
    if (ask === 'reject') return act(() => live.onReject(m.id!, m.rowVersion!, text.trim()), m.pendingBy?.id === live.me ? 'Request withdrawn.' : 'Change turned down. The maker is told why.');
    if (ask === 'retire') return act(() => live.onRetire(m.id!, m.rowVersion!), m.version ? `${m.name} is retired.` : 'Draft removed.');
  };
  // mine: I sent it (I may withdraw it). own: I sent or wrote it, so I am not the second person.
  const mine = m.pendingBy?.id === live.me;
  const own = mine || (Boolean(m.draftBy) && m.draftBy === live.me);
  return (
    <Card title={m.name} actions={manage ? <Badge tone={m.pendingBy ? 'warning' : m.status === 'draft' ? 'neutral' : 'success'}>{statusWord(m)}</Badge> : undefined}>
      <div className="yx-prc-stack">
        {shown.definition && <p className="yx-prc-p">{shown.definition}</p>}
        <code className="yx-anl-formula" tabIndex={0} role="region" aria-label={`Formula for ${m.name}`}>
          {shown.formula}
        </code>
        <DescriptionList items={[{ label: 'Unit', value: UNIT_WORD[shown.unit] }, { label: 'Owner', value: m.owner }, { label: 'Sensitivity', value: <Badge tone={SENS_TONE[shown.sensitivity]}>{shown.sensitivity}</Badge> }, { label: 'Used in', value: `${m.usedIn} saved ${m.usedIn === 1 ? 'report' : 'reports'}` }]} />
        {m.draft && m.version > 0 && (
          <InlineAlert tone="info" title="A change is not published yet">
            Reports keep v{m.version} until it is published. What changes (now, then the change):
            {/* The checker decides on the draft, so every part of it shows beside what is published now. */}
            <DescriptionList
              items={[
                { label: 'Formula', value: <>{m.formula} → <code className="yx-prc-mono">{m.draft.formula}</code></> },
                { label: 'Unit', value: `${UNIT_WORD[m.unit]} → ${UNIT_WORD[m.draft.unit]}` },
                { label: 'Sensitivity', value: <><Badge tone={SENS_TONE[m.sensitivity]}>{m.sensitivity}</Badge> → <Badge tone={SENS_TONE[m.draft.sensitivity]}>{m.draft.sensitivity}</Badge></> },
                { label: 'What it means', value: `${m.definition || 'Nothing'} → ${m.draft.description || 'Nothing'}` },
              ]}
            />
          </InlineAlert>
        )}
        {m.pendingBy && <InlineAlert tone="warning" title={own ? 'Waits for a second person' : `${m.pendingBy.name} asks you to approve this Confidential change`}>{own ? 'Someone else who manages metrics must approve it: you wrote or sent this change.' : 'Check the change above, then approve or turn it down.'}</InlineAlert>}
        {error && !ask && <InlineAlert tone="danger" title={error} />}
        {manage && (
          <div className="yx-prc-row">
            {m.pendingBy && !own && (
              <Button variant="primary" loading={busy} onClick={() => act(() => live.onApprove(m.id!, m.rowVersion!), `${m.name} is approved and published.`)}>
                Approve and publish
              </Button>
            )}
            {m.pendingBy && <Button onClick={() => (setAsk('reject'), setError(null))}>{mine ? 'Withdraw' : 'Turn down'}</Button>}
            {!m.pendingBy && m.draft && (
              <Button variant="primary" onClick={() => (setAsk('publish'), setError(null))}>
                Publish
              </Button>
            )}
            {!m.pendingBy && <Button onClick={onEdit}>Edit</Button>}
            {!m.pendingBy && <Button variant="danger" onClick={() => (setAsk('retire'), setError(null))}>{m.version ? 'Retire' : 'Delete draft'}</Button>}
          </div>
        )}
        <h3 className="yx-prc-h">Changelog</h3>
        {!m.calculated ? (
          <p className="yx-prc-small">v{m.version} by YukthiX. Standard metrics change only with a release note.</p>
        ) : m.history.length ? (
          <Timeline items={m.history.map((h) => ({ id: `v${h.version}`, actor: { name: h.by }, action: `v${h.version}: ${h.note}${h.approvedBy ? ` (approved by ${h.approvedBy})` : ''}`, at: new Date(h.at!) }))} aria-label={`Changelog of ${m.name}`} />
        ) : (
          <p className="yx-prc-small">Not published yet.</p>
        )}
      </div>
      <Dialog
        open={ask !== null}
        onOpenChange={(o) => !o && !busy && (setAsk(null), setMissing(null), setError(null))}
        title={ask === 'publish' ? `Publish ${m.name}?` : ask === 'reject' ? (mine ? 'Withdraw the request?' : 'Turn down this change?') : m.version ? `Retire ${m.name}?` : 'Delete this draft?'}
        description={
          ask === 'publish'
            ? (m.draft?.sensitivity === 'Confidential' || m.sensitivity === 'Confidential' ? 'This metric is Confidential: a second person who manages metrics must approve it before it is published.' : 'A new version is frozen. Saved reports keep the version they use and show that a newer one exists.')
            : ask === 'retire'
              ? (m.version ? 'It leaves the catalogue and the builder. Saved reports that use it keep their version.' : 'The draft is removed. Nothing was published.')
              : undefined
        }
        destructive={ask === 'retire'}
        preventClose={busy}
        notice={error ? <InlineAlert tone="danger" title={error} /> : undefined}
        footer={
          <>
            <Button onClick={() => (setAsk(null), setMissing(null))} disabled={busy}>
              Cancel
            </Button>
            <Button variant={ask === 'retire' ? 'danger' : 'primary'} loading={busy} onClick={confirm}>
              {ask === 'publish' ? 'Publish' : ask === 'reject' ? (mine ? 'Withdraw' : 'Turn down') : m.version ? 'Retire' : 'Delete draft'}
            </Button>
          </>
        }
      >
        {ask === 'publish' && (
          <FormField label="What changed" optional helper="Shown in the changelog.">
            <TextField value={text} onChange={setText} maxLength={200} />
          </FormField>
        )}
        {ask === 'reject' && !mine && (
          <FormField label="Why" required error={missing}>
            <TextField value={text} onChange={setText} maxLength={500} />
          </FormField>
        )}
      </Dialog>
    </Card>
  );
}

function MetricBuilder({ live, cat, metric, onDone, toast }: { live: LiveMetricCatalogue; cat: MetricCatalogueView; metric: CatalogueMetric | null; onDone: (key: string | null) => void; toast: Toast }) {
  const base = metric?.draft ?? (metric ? { formula: metric.formula, unit: metric.unit, description: metric.definition, sensitivity: metric.sensitivity } : null);
  const [d, setD] = useState<MetricDraftInput>({
    name: metric?.name ?? '',
    formula: base?.formula ?? '',
    unit: base?.unit ?? 'number',
    description: base?.description ?? '',
    sensitivity: base?.sensitivity ?? 'Internal',
    ownerUserId: metric?.ownerUserId ?? live.me,
  });
  const [preview, setPreview] = useState<{ state: 'idle' | 'loading' | 'ready' | 'refused'; data?: MetricPreview; message?: string }>({ state: 'idle' });
  const [missing, setMissing] = useState<{ name?: string; formula?: string }>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // An edit clears the message under the field it fixes.
  const set = (p: Partial<MetricDraftInput>) => (setD((cur) => ({ ...cur, ...p })), setMissing((m) => ({ ...m, ...('name' in p ? { name: undefined } : {}), ...('formula' in p ? { formula: undefined } : {}) })));
  const runPreview = async () => {
    if (!d.formula.trim()) return setMissing({ formula: 'Enter a formula.' });
    setPreview({ state: 'loading' });
    try {
      setPreview({ state: 'ready', data: await live.onPreview({ formula: d.formula, unit: d.unit }) });
    } catch (e) {
      setPreview({ state: 'refused', message: errorOf(e) });
    }
  };
  const save = async () => {
    const miss = { name: d.name.trim().length < 2 ? 'Enter a name of at least 2 letters.' : undefined, formula: d.formula.trim() ? undefined : 'Enter a formula.' };
    setMissing(miss);
    if (miss.name || miss.formula) return;
    setBusy(true);
    setError(null);
    try {
      const made = metric?.id ? await live.onUpdate(metric.id, metric.rowVersion!, d) : await live.onCreate(d);
      toast?.({ tone: 'success', title: 'Draft saved. Publish it to use it in reports.' });
      // Open the saved metric (a new one's key comes back from the API).
      onDone(metric?.key ?? (made as { key?: string } | undefined)?.key ?? null);
    } catch (e) {
      setError(errorOf(e));
    } finally {
      setBusy(false);
    }
  };
  const p = preview.data;
  return (
    <Card title={metric ? `Edit ${metric.name}` : 'New calculated metric'}>
      <div className="yx-prc-stack">
        {/* Two columns: what the metric is on the left, who sees it and the preview on the right (fits 1278 x 635). */}
        <div className="yx-prc-grid2">
          <div className="yx-prc-stack">
            <div className="yx-prc-grid2">
              <FormField label="Name" required error={missing.name} helper={metric?.version ? 'A published metric keeps its name.' : undefined}>
                <TextField value={d.name} onChange={(name) => set({ name })} maxLength={80} readOnly={Boolean(metric?.version)} />
              </FormField>
              <FormField label="Unit">
                <Select value={d.unit} onChange={(u) => u && set({ unit: u as MetricInfo['unit'] })} options={cat.units.map((u) => ({ value: u, label: UNIT_WORD[u] }))} />
              </FormField>
            </div>
            <FormField label="Formula" required error={missing.formula} helper="Metric keys, numbers, + − × ÷ and brackets. No SQL.">
              <TextField value={d.formula} onChange={(formula) => (set({ formula }), setPreview({ state: 'idle' }))} maxLength={300} className="yx-prc-mono" />
            </FormField>
            <FormField label="What it means" optional>
              <TextField value={d.description} onChange={(description) => set({ description })} maxLength={500} />
            </FormField>
          </div>
          <div className="yx-prc-stack">
            <div className="yx-prc-grid2">
              <FormField label="Sensitivity">
                <Segment label="Sensitivity" value={d.sensitivity} onChange={(sensitivity) => set({ sensitivity })} options={[{ value: 'Internal', label: 'Internal' }, { value: 'Confidential', label: 'Confidential' }]} />
              </FormField>
              <FormField label="Owner">
                <Select value={d.ownerUserId} onChange={(ownerUserId) => set({ ownerUserId })} options={cat.owners.map((o) => ({ value: o.id, label: o.name }))} searchable />
              </FormField>
            </div>
            {preview.state === 'refused' && <InlineAlert tone="warning" title={preview.message ?? 'This formula is refused.'} />}
            {p && (
              <DescriptionList
                items={[
                  { label: `Preview, ${monthWord(p.month)}`, value: p.total.hidden ? `Fewer than ${p.minGroup} people: no figure` : p.total.value === null ? 'No value (a division by zero, or no data)' : String(p.total.value) },
                  { label: 'Inherited sensitivity', value: p.inherited },
                ]}
              />
            )}
          </div>
        </div>
        {error && <InlineAlert tone="danger" title={error} />}
        <div className="yx-prc-row">
          <Button variant="primary" loading={busy} onClick={save}>
            Save draft
          </Button>
          <Button loading={preview.state === 'loading'} onClick={runPreview}>
            Preview
          </Button>
          <Button onClick={() => onDone(null)}>
            Cancel
          </Button>
        </div>
        {metric?.history[0]?.at && <p className="yx-prc-small">Last published {formatDate(new Date(metric.history[0].at))}.</p>}
      </div>
    </Card>
  );
}
