// Answer 3310 (9): one course's report, for people in the reader's scope: status counts, average progress, each item's
// completions, the enrolled-to-started-to-completed funnel, each person's row, and an audited CSV export.
import { Download } from 'lucide-react';
import { Button } from '../../components/button';
import { Badge, type BadgeTone } from '../../components/display';
import { EmptyState, Meter } from '../../components/feedback';
import { Card } from '../../components/shell';
import { StatCard } from '../../components/charts';
import { DataTable } from '../../components/table';
import './growth.css';

export interface CourseReport {
  statuses: Record<string, number>;
  averageProgress: number;
  items: { id: string; title: string; required: boolean; done: number }[];
  funnel: { enrolled: number; started: number; completed: number };
  people: { employeeId: string; name: string; department: string; status: string; progress: number; dueOn: string | null; completedOn: string | null; managerRating?: { score: number; note: string | null } | null }[];
  /** Answer 3310 (15): learners' rating of the course, without names. */
  courseRating?: { responses: number; average: number | null; comments: string[] };
}

const TONE: Record<string, BadgeTone> = { Completed: 'success', Overdue: 'danger', 'In progress': 'info', Requested: 'info', Waitlisted: 'info', Enrolled: 'neutral' };
const day = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00`) : null);
// Completion bars are never amber or red for being high.
const never = 101;

export function CourseReportPanel({ report, onExport }: { report: CourseReport; onExport: () => void }) {
  const f = report.funnel;
  if (!f.enrolled && !Object.keys(report.statuses).length) return <EmptyState title="No one has this course yet" description="Assign it, or wait for people to enrol. Their progress shows here." />;
  return (
    <div className="yx-growth-stack">
      <div className="yx-growth-row">
        {Object.entries(report.statuses).map(([s, n]) => (
          <Badge key={s} tone={TONE[s] ?? 'neutral'}>
            {s}: {n}
          </Badge>
        ))}
        <Button icon={Download} onClick={onExport}>
          Export for audit
        </Button>
      </div>
      <div className="yx-growth-kpis">
        <StatCard label="Enrolled" value={f.enrolled} drill={{ label: 'View people', href: '#course-people' }} />
        <StatCard label="Started" value={f.started} drill={{ label: 'View each item', href: '#course-items' }} />
        <StatCard label="Completed" value={f.completed} drill={{ label: 'View people', href: '#course-people' }} />
        <StatCard label="Average progress" value={report.averageProgress} unit="%" drill={{ label: 'View each item', href: '#course-items' }} />
        {report.courseRating && report.courseRating.responses > 0 && (
          <StatCard label={`Course rating · ${report.courseRating.responses} ${report.courseRating.responses === 1 ? 'rating' : 'ratings'}`} value={report.courseRating.average ?? 0} unit="of 5" drill={{ label: 'View comments', href: '#course-comments' }} />
        )}
      </div>
      <Card title="Each item">
        <div id="course-items">
        <DataTable
          label="Each item"
          rows={report.items}
          getRowId={(r) => r.id}
          empty={<EmptyState compact title="No items yet" />}
          columns={[
            { key: 'title', header: 'Item', value: (r) => (r.required ? r.title : `${r.title} (optional)`), width: 260 },
            { key: 'done', header: 'Finished', value: (r) => r.done, render: (r) => <Meter label={`${r.title} finished`} value={r.done} max={f.enrolled} warnAt={never} dangerAt={never} valueText={`${r.done} of ${f.enrolled}`} />, width: 240 },
          ]}
        />
        </div>
      </Card>
      <Card title={`People · ${report.people.length}`}>
        <div id="course-people">
        <DataTable
          label="People"
          rows={report.people}
          getRowId={(r) => r.employeeId}
          columns={[
            { key: 'name', header: 'Employee', type: 'person', value: (r) => r.name, person: (r) => ({ name: r.name, secondary: r.department }), width: 220 },
            { key: 'status', header: 'Status', value: (r) => r.status, render: (r) => <Badge tone={TONE[r.status] ?? 'neutral'}>{r.status}</Badge>, width: 130 },
            { key: 'progress', header: 'Progress', type: 'number', value: (r) => r.progress, render: (r) => `${r.progress}%`, width: 110 },
            { key: 'due', header: 'Due', type: 'date', value: (r) => day(r.dueOn), width: 120 },
            { key: 'done', header: 'Completed', type: 'date', value: (r) => day(r.completedOn), width: 120 },
            // Answer 3324 (3): the manager's rating of how the person uses the course.
            { key: 'rating', header: 'Manager rating', value: (r) => r.managerRating?.score ?? null, render: (r) => (r.managerRating ? `${r.managerRating.score} of 5${r.managerRating.note ? ` · ${r.managerRating.note}` : ''}` : ''), width: 220 },
          ]}
        />
        </div>
      </Card>
      {report.courseRating && report.courseRating.comments.length > 0 && (
        <Card title="What learners said">
          <ul id="course-comments" className="yx-growth-stack">
            {report.courseRating.comments.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
