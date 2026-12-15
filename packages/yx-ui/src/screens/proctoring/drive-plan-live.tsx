// W-022a: a drive is not a dead end. Its tests (add one, list it on the public walk-in page, open its live board and
// results) and its sessions (create one, see who is in it). Only kit parts; the page calls the API.
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '../../components/button';
import { Badge } from '../../components/display';
import { DataTable, type TableColumn } from '../../components/table';
import { Drawer } from '../../components/drawer';
import { EmptyState, InlineAlert } from '../../components/feedback';
import { Card, DescriptionList } from '../../components/shell';
import { FormField } from '../../components/field';
import { TextField, TimeField } from '../../components/inputs';
import { Select } from '../../components/select';
import { DatePicker } from '../../components/date';
import { ConfirmDialog } from '../../components/overlay';
import { MenuItem } from '../../components/menu';
import { formatDate } from '../../lib/format';
import { useRun } from '../org/org-kit';
import { useSay } from '../ops/ops-kit';

export interface LiveDriveTest {
  id: string;
  title: string;
  /** Shown in the company-wide picker of the public walk-in page (the drive's own link always shows it). */
  listed: boolean;
}

export interface LiveDriveSession {
  id: string;
  name: string;
  startsAt: string;
  endsAt: string;
  status: 'scheduled' | 'live' | 'ended';
}

export interface LiveSessionRoster {
  rows: { invitationId: string; candidateName: string; examTitle: string; state: 'registered' | 'in_progress' | 'submitted' | 'passed' | 'failed'; score: number | null }[];
  counts: { registered: number; inProgress: number; submitted: number; passed: number; failed: number };
}

export interface LiveDrivePlan {
  tests: LiveDriveTest[];
  /** Published tests not in this drive yet (one in another drive moves here). */
  addable: { id: string; title: string; inOtherDrive: boolean }[];
  sessions: LiveDriveSession[];
  onAddTest: (testId: string) => Promise<void>;
  onListTest: (testId: string, listed: boolean) => Promise<void>;
  onOpenLive: (testId: string) => void;
  onOpenResults: (testId: string) => void;
  onCreateSession: (s: { name: string; startsAt: Date; endsAt: Date }) => Promise<void>;
  onSessionRoster: (sessionId: string) => Promise<LiveSessionRoster>;
}

const SESSION_TONE = { scheduled: 'info', live: 'success', ended: 'neutral' } as const;
const SESSION_WORD = { scheduled: 'Scheduled', live: 'Live now', ended: 'Ended' } as const;
const STATE_WORD = { registered: 'Registered', in_progress: 'In progress', submitted: 'Submitted', passed: 'Passed', failed: 'Not passed' } as const;
const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });

/** Why a new session cannot be saved, or null (the API checks the window too). */
export function sessionProblem(s: { name: string; day: Date | null; from: string | null; to: string | null }): string | null {
  if (!s.name.trim()) return 'Name the session.';
  if (!s.day || !s.from || !s.to) return 'Give the day, and when it starts and ends.';
  if (s.to <= s.from) return 'The session must end after it starts.';
  return null;
}

const at = (day: Date, hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(day);
  d.setHours(h, m, 0, 0);
  return d;
};

export function DrivePlan({ plan }: { plan: LiveDrivePlan }) {
  const { busy, run, error, clearError } = useRun();
  const { done } = useSay();
  const [adding, setAdding] = useState(false);
  const [pick, setPick] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<{ name: string; day: Date | null; from: string | null; to: string | null }>({ name: '', day: null, from: '09:00', to: '12:00' });
  const [tried, setTried] = useState(false);
  const [open, setOpen] = useState<LiveDriveSession | null>(null);
  const [roster, setRoster] = useState<LiveSessionRoster | null>(null);
  const problem = sessionProblem(draft);

  const testCols: TableColumn<LiveDriveTest>[] = [
    { key: 'title', header: 'Test', value: (r) => r.title, width: 320 },
    { key: 'listed', header: 'Public walk-in page', type: 'status', value: (r) => (r.listed ? 'Listed' : 'Drive link only'), statusTone: (v) => (v === 'Listed' ? 'success' : 'neutral'), width: 190 },
  ];
  const sessionCols: TableColumn<LiveDriveSession>[] = [
    { key: 'name', header: 'Session', value: (r) => r.name, width: 220 },
    { key: 'when', header: 'When', value: (r) => `${formatDate(new Date(r.startsAt))}, ${clock(r.startsAt)} to ${clock(r.endsAt)}`, width: 260 },
    { key: 'status', header: 'Status', type: 'status', value: (r) => SESSION_WORD[r.status], statusTone: (v) => SESSION_TONE[(Object.keys(SESSION_WORD) as (keyof typeof SESSION_WORD)[]).find((k) => SESSION_WORD[k] === v) ?? 'scheduled'], width: 130 },
  ];
  const openSession = (s: LiveDriveSession) => {
    setOpen(s);
    setRoster(null);
    void run('roster', async () => setRoster(await plan.onSessionRoster(s.id)));
  };

  return (
    <div className="yx-prc-stack">
      {error && !adding && !creating && (
        <InlineAlert tone="danger" title="That did not work">
          {error}
        </InlineAlert>
      )}
      <Card title="Tests in this drive">
        <DataTable
          label="Tests in this drive"
          columns={testCols}
          rows={plan.tests}
          getRowId={(r) => r.id}
          toolbar={
            <Button
              size="sm"
              icon={Plus}
              onClick={() => {
                clearError();
                setPick(null);
                setTried(false);
                setAdding(true);
              }}
            >
              Add a test
            </Button>
          }
          rowButtons={(r) => (
            <>
              <Button size="sm" onClick={() => plan.onOpenLive(r.id)}>
                Live board
              </Button>
              <Button size="sm" onClick={() => plan.onOpenResults(r.id)}>
                Results
              </Button>
            </>
          )}
          rowActions={(r) => (
            <MenuItem onSelect={() => void run(`list-${r.id}`, () => plan.onListTest(r.id, !r.listed)).then((ok) => ok && done(r.listed ? `${r.title} taken off the public page` : `${r.title} listed on the public page`))}>
              {r.listed ? 'Take off the public walk-in page' : 'List on the public walk-in page'}
            </MenuItem>
          )}
          empty={<EmptyState title="No test in this drive yet." description="Add the test candidates take at this drive. Registrants get its link." />}
        />
      </Card>
      <Card title="Sessions">
        <DataTable
          label="Sessions"
          columns={sessionCols}
          rows={plan.sessions}
          getRowId={(r) => r.id}
          onRowClick={openSession}
          toolbar={
            <Button
              size="sm"
              icon={Plus}
              onClick={() => {
                clearError();
                setTried(false);
                setDraft({ name: '', day: null, from: '09:00', to: '12:00' });
                setCreating(true);
              }}
            >
              New session
            </Button>
          }
          empty={<EmptyState title="No sessions yet." description="A session is a sitting: a day and a time window. Walk-ins who register during it are counted in it." />}
        />
      </Card>
      <ConfirmDialog
        open={adding}
        onOpenChange={setAdding}
        title="Add a test to this drive"
        consequence="Candidates who register for this drive can take it. It is opened for walk-in registration."
        confirmLabel="Add test"
        onConfirm={() => {
          setTried(true);
          if (!pick) return false;
          const title = plan.addable.find((t) => t.id === pick)?.title ?? 'Test';
          void run('add', () => plan.onAddTest(pick)).then((ok) => {
            if (!ok) return;
            setAdding(false);
            done(`${title} added to the drive`);
          });
          return false;
        }}
      >
        <div className="yx-prc-stack">
          {error && <InlineAlert tone="danger">{error}</InlineAlert>}
          <FormField label="Test" required error={tried && !pick ? 'Choose a test.' : null} helper={plan.addable.length ? 'Published tests only' : 'Publish a test first; then it can be added here.'}>
            <Select value={pick} onChange={setPick} searchable options={plan.addable.map((t) => ({ value: t.id, label: t.inOtherDrive ? `${t.title} (moves from another drive)` : t.title }))} placeholder="Choose a test" />
          </FormField>
        </div>
      </ConfirmDialog>
      <ConfirmDialog
        open={creating}
        onOpenChange={setCreating}
        title="New session"
        consequence="Walk-ins who register while the session runs are counted in it."
        confirmLabel="Create session"
        onConfirm={() => {
          setTried(true);
          if (problem || !draft.day || !draft.from || !draft.to) return false;
          const s = { name: draft.name.trim(), startsAt: at(draft.day, draft.from), endsAt: at(draft.day, draft.to) };
          void run('session', () => plan.onCreateSession(s)).then((ok) => {
            if (!ok) return;
            setCreating(false);
            done(`${s.name} created`);
          });
          return false;
        }}
      >
        <div className="yx-prc-stack">
          {error && <InlineAlert tone="danger">{error}</InlineAlert>}
          <FormField label="Name" required error={tried && !draft.name.trim() ? 'Name the session.' : null}>
            <TextField value={draft.name} onChange={(name) => setDraft({ ...draft, name })} maxLength={200} />
          </FormField>
          <FormField label="Day" required error={tried && !draft.day ? 'Choose the day.' : null}>
            <DatePicker value={draft.day} onChange={(day) => setDraft({ ...draft, day })} />
          </FormField>
          <div className="yx-prc-row">
            <FormField label="Starts" required>
              <TimeField value={draft.from} onChange={(from) => setDraft({ ...draft, from })} />
            </FormField>
            <FormField label="Ends" required error={tried && draft.from && draft.to && draft.to <= draft.from ? 'The session must end after it starts.' : null}>
              <TimeField value={draft.to} onChange={(to) => setDraft({ ...draft, to })} />
            </FormField>
          </div>
        </div>
      </ConfirmDialog>
      {open && (
        <Drawer open size="lg" onOpenChange={(o) => !o && setOpen(null)} title={open.name} subtitle={`${formatDate(new Date(open.startsAt))}, ${clock(open.startsAt)} to ${clock(open.endsAt)}`} meta={<Badge tone={SESSION_TONE[open.status]}>{SESSION_WORD[open.status]}</Badge>}>
          <div className="yx-prc-stack">
            {roster && (
              <DescriptionList
                items={[
                  { label: open.status === 'ended' ? 'Did not attempt' : 'Registered', value: roster.counts.registered },
                  { label: 'In progress', value: roster.counts.inProgress },
                  { label: 'Submitted', value: roster.counts.submitted + roster.counts.passed + roster.counts.failed },
                  { label: 'Passed', value: roster.counts.passed },
                ]}
              />
            )}
            <DataTable
              label="Candidates in this session"
              columns={[
                { key: 'name', header: 'Candidate', value: (r) => r.candidateName, width: 200 },
                { key: 'test', header: 'Test', value: (r) => r.examTitle, width: 200 },
                { key: 'state', header: 'Status', type: 'status', value: (r) => (open.status === 'ended' && r.state === 'registered' ? 'Did not attempt' : STATE_WORD[r.state]), width: 130 },
                { key: 'score', header: 'Score', type: 'number', value: (r) => (r.score == null ? '' : `${Math.round(r.score)}%`), width: 90 },
              ]}
              rows={roster?.rows ?? []}
              getRowId={(r) => r.invitationId}
              state={roster ? 'ready' : 'loading'}
              empty={<EmptyState title="No one in this session yet." description="Walk-ins who register while it runs appear here." />}
            />
          </div>
        </Drawer>
      )}
    </div>
  );
}
