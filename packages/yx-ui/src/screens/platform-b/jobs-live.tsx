// Workflow runner part 4, live (PLT-38 Jobs & errors; 3063): everything of the company that failed in the background,
// with a plain reason and never a private record. Retry only where the server offers it (a failed step safe to repeat,
// with attempts left; a move the queue gave up on); otherwise the row says why not. Skip takes a failed run off the
// list with a reason (audited; it stays in the run log).
import { useState } from 'react';
import { ExternalLink, RotateCcw } from 'lucide-react';
import { Button } from '../../components/button';
import { Badge } from '../../components/display';
import { EmptyState, InlineAlert, NoAccessState } from '../../components/feedback';
import { FormField } from '../../components/field';
import { TextArea } from '../../components/inputs';
import { useToastIfAny } from '../../components/notify';
import { Dialog } from '../../components/overlay';
import { PageHeader } from '../../components/shell';
import { DataTable, type TableColumn } from '../../components/table';
import { formatDate } from '../../lib/format';
import { SettingsFrame } from './platform-b-kit';

export interface LiveErrorRow {
  id: string;
  kind: 'Automation' | 'Scheduled job';
  source: string;
  record: string | null;
  error: string;
  attempts: number;
  nextRetry: string | null;
  owner: string | null;
  ageHours: number;
  retry: boolean;
  noRetry: string | null;
  skip: boolean;
  runId: string | null;
}
export interface LiveJobsErrors {
  state: 'ready' | 'loading' | 'error' | 'no-access';
  onRetry: () => void;
  rows: LiveErrorRow[];
  onRetryJob: (id: string) => Promise<unknown>;
  onSkip: (id: string, reason: string) => Promise<unknown>;
  onOpenRun: (runId: string) => void;
}

const when = (iso: string | null) => (iso ? `${formatDate(new Date(iso))}, ${new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}` : '—');
const errorText = (e: unknown) => (e instanceof Error && e.message ? e.message : 'That did not go through.');

export function LiveJobsErrorsScreen({ live }: { live: LiveJobsErrors }) {
  const toast = useToastIfAny();
  const [skipping, setSkipping] = useState<LiveErrorRow | null>(null);
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  if (live.state === 'no-access') return <NoAccessState grantedBy="your System Admin" what="jobs and errors" />;
  const retryable = live.rows.filter((r) => r.retry);
  const retry = async (rows: LiveErrorRow[]) => {
    setBusy(rows.length === 1 ? rows[0].id : 'all');
    setFailed(null);
    try {
      for (const r of rows) await live.onRetryJob(r.id);
      toast?.toast({ tone: 'success', title: rows.length === 1 ? 'Retry started: it runs again shortly' : `${rows.length} retries started` });
    } catch (e) {
      setFailed(errorText(e));
    } finally {
      setBusy(null);
    }
  };
  const skip = async () => {
    setTried(true);
    if (!skipping || reason.trim().length < 5) return;
    setBusy(skipping.id);
    setFailed(null);
    try {
      await live.onSkip(skipping.id, reason.trim());
      toast?.toast({ tone: 'success', title: 'Skipped: it left the list (the run log keeps it)' });
      setSkipping(null);
      setReason('');
      setTried(false);
    } catch (e) {
      setFailed(errorText(e));
    } finally {
      setBusy(null);
    }
  };
  const cols: TableColumn<LiveErrorRow>[] = [
    { key: 'kind', header: 'Kind', type: 'status', value: (j) => j.kind, statusTone: () => 'neutral' },
    { key: 'source', header: 'Source', value: (j) => j.source },
    { key: 'record', header: 'Record', value: (j) => j.record ?? 'Not shown' },
    { key: 'error', header: 'Why', value: (j) => j.error, render: (j) => (j.retry || !j.noRetry ? j.error : `${j.error} ${j.noRetry}`), width: 360 },
    { key: 'attempts', header: 'Attempts', type: 'number', value: (j) => j.attempts },
    { key: 'next', header: 'Next retry', value: (j) => j.nextRetry ?? '', render: (j) => (j.nextRetry ? when(j.nextRetry) : j.retry ? 'When you press Retry' : 'No retry') },
    { key: 'owner', header: 'Owner', value: (j) => j.owner ?? '', render: (j) => j.owner ?? <Badge tone="neutral">System Admins</Badge> },
  ];
  return (
    <SettingsFrame active="Jobs & errors">
      <PageHeader
        title="Jobs & errors"
        description="Everything that failed in the background, with the reason. Retry is offered only where running it again cannot do something twice."
        facts={`${live.rows.length} open · ${retryable.length} can be retried`}
        actions={
          <Button icon={RotateCcw} disabled={!retryable.length || busy !== null} loading={busy === 'all'} onClick={() => void retry(retryable)}>
            Retry all retryable
          </Button>
        }
      />
      {failed && (
        <InlineAlert tone="danger" title="That did not go through">
          {failed}
        </InlineAlert>
      )}
      <DataTable
        label="Jobs and errors"
        columns={cols}
        rows={live.state === 'ready' ? live.rows : []}
        getRowId={(j) => j.id}
        state={live.state}
        errorTitle="We couldn't load jobs and errors."
        onRetry={live.onRetry}
        pageSize={6}
        rowButtons={(j) => (
          <>
            <Button size="sm" disabled={!j.retry || busy !== null} loading={busy === j.id} onClick={() => void retry([j])} aria-label={`Retry ${j.source}`}>
              Retry
            </Button>
            {j.skip && (
              <Button size="sm" disabled={busy !== null} onClick={() => (setSkipping(j), setReason(''), setTried(false))} aria-label={`Skip ${j.source}`}>
                Skip
              </Button>
            )}
            {j.runId && j.kind === 'Automation' && (
              <Button size="sm" icon={ExternalLink} onClick={() => live.onOpenRun(j.runId!)} aria-label={`Open the run of ${j.source}`}>
                Run
              </Button>
            )}
          </>
        )}
        empty={<EmptyState title="No failures. Everything ran." description="Failed background work appears here with a plain reason, and Retry where it is safe." />}
      />
      <Dialog
        open={skipping != null}
        onOpenChange={(o) => !o && setSkipping(null)}
        title={`Skip "${skipping?.source ?? ''}"?`}
        description="It leaves this list and is not retried. The run log keeps it, and the reason is saved in the audit log."
        footer={
          <>
            <Button onClick={() => setSkipping(null)}>Cancel</Button>
            <Button variant="primary" loading={busy === skipping?.id} onClick={() => void skip()}>
              Skip with reason
            </Button>
          </>
        }
      >
        <FormField id="job-skip-reason" label="Reason" required error={tried && reason.trim().length < 5 ? 'Say why, in at least 5 characters (for example, "fixed by hand on the ticket").' : null}>
          <TextArea value={reason} onChange={setReason} rows={3} maxLength={300} />
        </FormField>
      </Dialog>
    </SettingsFrame>
  );
}
