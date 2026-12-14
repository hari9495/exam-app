// Proctoring part 2 (answers 3189-3203, proctoring-design.md §2.2): PRC-12 proctoring settings on the company's existing
// asmt.* settings, and PRC-15 the company's own proctoring actions from the company audit log (answer 3199: YukthiX-provided
// proctors are parked, so the view lists the company's own people).
import { useState } from 'react';
import { Button } from '../../components/button';
import { DataTable, type TableColumn } from '../../components/table';
import { EmptyState, ErrorState, InlineAlert, NoAccessState } from '../../components/feedback';
import { Card, FillBody, FillPage, PageHeader } from '../../components/shell';
import { FormField } from '../../components/field';
import { Select } from '../../components/select';
import { RadioGroup } from '../../components/choice';
import { formatDate } from '../../lib/format';
import { timeOf } from '../../lib/dates';
import { useRun } from '../org/org-kit';
import { useSay } from '../ops/ops-kit';
import { PrcFrame } from './proctoring-shared';
import type { LiveAuditEntry } from '../platform-a/audit-log-live';

/** The company's proctoring settings on this page, by card (registry keys). */
export const PROCTORING_SETTING_KEYS = ['asmt.proctor_mode', 'asmt.retention', 'asmt.bypass_who', 'asmt.id_check', 'asmt.offline_minutes', 'asmt.time_credit_cap', 'asmt.high_stakes', 'asmt.appeal_days', 'asmt.fairness_min_group', 'asmt.proctor_ratio'] as const;
type Key = (typeof PROCTORING_SETTING_KEYS)[number];

const MODES: { id: string; name: string; summary: string; records: string }[] = [
  { id: 'open', name: 'Open', summary: 'No proctoring. For practice and training.', records: 'Nothing' },
  { id: 'ai', name: 'AI-only', summary: 'Automatic checks raise flags; a reviewer looks after the test.', records: 'Camera stills around each flag' },
  { id: 'record', name: 'Record & review', summary: 'Records the camera and screen; a reviewer checks the flagged moments.', records: 'Camera and screen pictures' },
];

const CARDS: { title: string; keys: Key[] }[] = [
  { title: 'Evidence and exceptions', keys: ['asmt.retention', 'asmt.bypass_who', 'asmt.id_check'] },
  { title: 'During the test', keys: ['asmt.offline_minutes', 'asmt.time_credit_cap', 'asmt.high_stakes', 'asmt.proctor_ratio'] },
  { title: 'Integrity and fairness', keys: ['asmt.appeal_days', 'asmt.fairness_min_group'] },
];

export interface LiveProctoringSettings {
  state: 'loading' | 'ready' | 'error' | 'no-access';
  onRetry: () => void;
  /** The company's value of each setting (its default when never changed). */
  values: Partial<Record<Key, string>>;
  /** Each setting's label and allowed values, from the settings registry. */
  defs: Partial<Record<Key, { label: string; options: { value: string; label: string }[] }>>;
  /** Absent: read only (no assessments settings key, or acting for someone). */
  onSave?: (changes: { key: Key; value: string }[]) => Promise<void>;
}

export function LiveProctoringSettingsScreen({ live }: { live: LiveProctoringSettings }) {
  const [edits, setEdits] = useState<Partial<Record<Key, string>>>({});
  const { busy, run, error, clearError } = useRun();
  const { done } = useSay();
  const value = (k: Key) => edits[k] ?? live.values[k] ?? '';
  const changes = PROCTORING_SETTING_KEYS.filter((k) => edits[k] !== undefined && edits[k] !== live.values[k]).map((k) => ({ key: k, value: edits[k]! }));
  const mode = MODES.find((m) => m.id === value('asmt.proctor_mode')) ?? MODES[1]!;
  const readOnly = !live.onSave;
  if (live.state === 'no-access')
    return (
      <PrcFrame page="Proctoring settings">
        <NoAccessState grantedBy="your System Admin" what="the proctoring settings" />
      </PrcFrame>
    );
  if (live.state === 'error')
    return (
      <PrcFrame page="Proctoring settings">
        <ErrorState title="We couldn't load the proctoring settings." onRetry={live.onRetry} />
      </PrcFrame>
    );
  return (
    <PrcFrame page="Proctoring settings">
      {/* Fits 1278 x 635: the header stays, the settings scroll inside. */}
      <FillPage>
        <PageHeader
          title="Proctoring"
          description={live.state === 'loading' ? 'Loading…' : 'The company defaults for new tests. Each test sets its own detections in its Proctoring step.'}
          actions={
            live.onSave && (
              <Button variant="primary" loading={busy === 'save'} disabled={live.state !== 'ready'} onClick={() => void run('save', async () => (changes.length ? live.onSave!(changes) : undefined)).then((ok) => ok && (setEdits({}), done(changes.length ? 'Settings saved' : 'Nothing to save')))}>
                Save settings
              </Button>
            )
          }
        />
        <FillBody label="Proctoring settings">
          {error && <InlineAlert tone="danger" title={error} actions={<Button size="sm" onClick={clearError}>Dismiss</Button>} />}
          {readOnly && live.state === 'ready' && <InlineAlert tone="info" title="View only">People with the assessments settings key change these.</InlineAlert>}
          <RadioGroup
            aria-label="Default proctoring mode"
            orientation="horizontal"
            value={mode.id}
            onChange={(v) => setEdits({ ...edits, 'asmt.proctor_mode': v })}
            disabled={readOnly || live.state !== 'ready'}
            options={MODES.map((x) => ({ value: x.id, label: x.name, description: x.summary }))}
          />
          <Card title="In plain words">
            <p className="yx-prc-p">
              <strong>{mode.name}:</strong> {mode.summary} Records: {mode.records}. Nothing fails a candidate automatically: every signal is a flag a person reviews.
            </p>
          </Card>
          <div className="yx-prc-grid2">
            {CARDS.map((c) => (
              <Card key={c.title} title={c.title}>
                <div className="yx-prc-stack">
                  {c.keys.map((k) => {
                    const def = live.defs[k];
                    return def ? (
                      <FormField key={k} label={def.label}>
                        <Select aria-label={def.label} value={value(k) || null} onChange={(v) => v && setEdits({ ...edits, [k]: v })} options={def.options} disabled={readOnly || live.state !== 'ready'} />
                      </FormField>
                    ) : null;
                  })}
                </div>
              </Card>
            ))}
          </div>
        </FillBody>
      </FillPage>
    </PrcFrame>
  );
}

export interface LiveProctoringAudit {
  state: 'loading' | 'ready' | 'error' | 'no-access';
  onRetry: () => void;
  entries: LiveAuditEntry[];
  onMore?: () => void;
  onExport?: () => void;
  onOpen?: (e: LiveAuditEntry) => void;
}

export function LiveProctoringAuditScreen({ live }: { live: LiveProctoringAudit }) {
  if (live.state === 'no-access')
    return (
      <PrcFrame page="Company audit view">
        <NoAccessState grantedBy="your System Admin" what="the proctoring activity" />
      </PrcFrame>
    );
  const cols: TableColumn<LiveAuditEntry>[] = [
    { key: 'at', header: 'When', value: (r) => r.at, render: (r) => `${formatDate(new Date(r.at))}, ${timeOf(new Date(r.at))}`, width: 170 },
    { key: 'actor', header: 'Who', value: (r) => r.actor, width: 200 },
    { key: 'action', header: 'Action', value: (r) => r.sentence ?? r.action, width: 420 },
    { key: 'entity', header: 'Record', value: (r) => r.entityType, groupable: true, width: 140 },
  ];
  return (
    <PrcFrame page="Company audit view">
      <FillPage>
        <PageHeader
          title="Proctoring activity"
          description="Every view and action on candidates' tests by your company's people: evidence viewed, verdicts, pauses, excuses and accommodation decisions."
          actions={live.onExport && <Button onClick={live.onExport}>Export CSV</Button>}
        />
        <DataTable
          label="Proctoring actions"
          columns={cols}
          rows={live.entries}
          getRowId={(r) => r.id}
          state={live.state}
          onRetry={live.onRetry}
          onRowClick={live.onOpen}
          empty={<EmptyState title="No proctoring activity yet." description="This list fills as people review evidence, decide incidents or act on attempts." />}
        />
        {live.onMore && (
          <div>
            <Button onClick={live.onMore}>Show older</Button>
          </div>
        )}
      </FillPage>
    </PrcFrame>
  );
}
