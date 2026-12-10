// Assessments AS-2 (answers 2007, 2008; PRC-04, PRC-06): the designed test builder and score report with live data. The
// designed TestBuilderScreen and ScoreReportScreen in bank-tests.tsx render these when the page passes `live`. Same
// layout, kit parts and words as the designs; only what the server holds is shown, and the server checks every action
// again (a published or started test is locked, the approver is never the author or the one who asked).
import { useState } from 'react';
import { Archive, Copy, Download, Pause, Send, ListChecks, MonitorPlay, Pencil, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../../components/overlay';
import { MultiSelect, Select } from '../../components/select';
import { Drawer } from '../../components/drawer';
import { Button } from '../../components/button';
import { Badge } from '../../components/display';
import { DataTable } from '../../components/table';
import { EmptyState, ErrorState, InlineAlert, Meter } from '../../components/feedback';
import { FillBody, FillPage, ObjectHeader, PageHeader, Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/shell';
import { FormField } from '../../components/field';
import { NumberField, TextArea, TextField } from '../../components/inputs';
import { DatePicker } from '../../components/date';
import { Segment } from '../../components/segment';
import { RadioGroup, Switch } from '../../components/choice';
import { REVIEW_ID, Stepper } from '../../components/stepper';
import { TestResultsPanel, type LiveTestResults } from './tests-results';
import { BarChart } from '../../components/charts';
import { formatDate } from '../../lib/format';
import { useRun } from '../org/org-kit';
import { useSay } from '../ops/ops-kit';
import { PrcFrame } from './proctoring-shared';
import type { BankLoad } from './bank-live';

/* ------------------------------------------------------------------ the server's shapes */

export type ProctorMode = 'open' | 'ai' | 'record';

export interface TestCheck {
  id: string;
  label: string;
  ok: boolean;
  problem: string | null;
}

export interface TestSection {
  id: string;
  title: string;
  weightPercent: number;
  mode: 'fixed' | 'pool';
  questions: number;
  poolSize: number | null;
  poolDifficulty: string | null;
  poolTags: string[];
  /** Answer 2284: the pool's skill ids (for the skills picker). */
  poolTagIds?: string[];
  available: number | null;
  requiredCount: number | null;
  targetMinutes: number | null;
  /** Answer 2154: the least percentage of this section's own marks to pass; null = none (absent on an older API). */
  cutoffPercent?: number | null;
}

/** GET /asmt/tests/:id. */
export interface BuilderTestView {
  id: string;
  title: string;
  status: string;
  durationMinutes: number;
  passMark: number;
  expectedCandidates: number | null;
  proctoringMode: ProctorMode | 'custom';
  /** AS-6 part 2 (answer 2272): candidates may use the approved assistant; every message is logged. */
  aiAllowed?: boolean;
  sections: TestSection[];
  checks: TestCheck[];
  editable: boolean;
  approval: { needed: boolean; threshold: number; requestedBy: string | null; requestedAt: string | null; approvedBy: string | null; approvedAt: string | null; current: boolean; canApprove: boolean };
  createdAt: string;
  /** Answer 2307: a fairness finding on the test is still open, so Restore asks why (at least 10 letters). */
  restoreNeedsReason?: boolean;
  /** Answer 3218 (W-022c): the per-test settings of the older builder. Absent on an older API: not shown. */
  settings?: TestSettings;
  /** Answer 3218: published and nobody has started it, so it can go back to a draft. */
  canUnpublish?: boolean;
}

/** Answer 3218: what each setting does is what the runtime already enforces. */
export interface TestSettings {
  /** Candidates start only between these times (ISO); null = any time while invited. */
  window: { start: string; end: string } | null;
  /** Each candidate gets the questions (and options) in their own order. */
  shuffle: boolean;
  releaseMode: 'immediate' | 'manual' | string;
  feedback: 'none' | 'pass_fail' | 'score' | 'breakdown' | string;
  certificate: boolean;
  /** One address or range (CIDR) candidates must start from; null = any network. */
  ipRange: string | null;
  safeExamBrowser: boolean;
  faceCheck: boolean;
  facePolicy: 'allow_unenrolled' | 'retry_then_allow' | 'require_enrolment' | string;
  /** Strikes before the attempt is ended (1–10). */
  strikeLimit: number;
  /** Answer 3221: the phone check-in's ID check for this test; null follows the company setting. */
  idCheck?: 'off' | 'person' | 'required' | null;
  /** The company's time zone (its locations' setting; India default Asia/Kolkata): the window is entered and shown in it. */
  timeZone?: string;
}

/** The fields PATCH /exams/:id takes for them (the older builder's names). */
export interface TestSettingsInput {
  schedulingEnabled?: boolean;
  availabilityWindowStart?: string;
  availabilityWindowEnd?: string;
  randomizeOrder?: boolean;
  resultsReleaseMode?: string;
  feedbackVisibility?: string;
  certificatesEnabled?: boolean;
  allowedIpRange?: string;
  lockdownRequired?: boolean;
  faceVerificationEnabled?: boolean;
  faceEnrolmentPolicy?: string;
  proctoringStrikeLimit?: number;
  idCheck?: 'off' | 'person' | 'required' | null;
}

/** Answer 2284: a bank question as the picker shows it (never its answer key). */
export interface QuestionChoice {
  id: string;
  text: string;
  type: string;
  difficulty: string;
  marks: number;
  skills: string[];
}

export interface ChoiceFilter {
  search: string;
  difficulty: string | null;
  tagId: string | null;
}

export interface TestListRow {
  id: string;
  title: string;
  status: string;
  /** Candidates invited so far. */
  invited: number;
  createdAt: string;
}

export interface TestDetails {
  title: string;
  durationMinutes: number;
  passMark: number;
  expectedCandidates: number | null;
}

export interface LiveTestBuilder {
  state: BankLoad;
  onRetry: () => void;
  /** The test being built; null on "New test" (the start step only). */
  test: BuilderTestView | null;
  /** The company's tests to start from (Our tests). */
  tests: TestListRow[];
  /** The company's default proctoring mode (Settings 6.5), named on a new test. */
  defaultMode: ProctorMode;
  onNew: (title: string) => Promise<void>;
  onCopy: (id: string) => Promise<void>;
  onOpen: (id: string) => void;
  onSaveDetails: (d: TestDetails) => Promise<void>;
  onSetMode: (mode: ProctorMode) => Promise<void>;
  /** Answer 2154: a section's cut-off (null clears it). Absent: the cut-offs are read only. */
  onSetCutoff?: (sectionId: string, percent: number | null) => Promise<void>;
  /**
   * Answer 2284: the Sections step's pickers (the older editor is retired). A fixed section's chosen questions and the
   * bank's questions it may add; saving the chosen ones; a pool's skills, draw and difficulty. Absent: read only.
   */
  onLoadChoices?: (sectionId: string, f: ChoiceFilter) => Promise<{ chosen: QuestionChoice[]; choices: QuestionChoice[] }>;
  onSetQuestions?: (sectionId: string, questionIds: string[]) => Promise<void>;
  onSetPool?: (sectionId: string, v: { tagIds: string[]; poolSize: number; poolDifficulty: string | null }) => Promise<void>;
  /** Answer 2153: the designed steps edit sections. Absent: read only. */
  onAddSection?: (title: string) => Promise<void>;
  onSaveSection?: (id: string, v: { title: string; weightPercent: number }) => Promise<void>;
  onDeleteSection?: (id: string) => Promise<void>;
  onSavePool?: (id: string, v: { poolSize: number; poolDifficulty: string | null }) => Promise<void>;
  /** Answer 2151: build from a job description (only when the company's AI drafts are on). Absent: no such tab. */
  onProposeFromJd?: (jobDescription: string) => Promise<{ level: JdLevel; skills: JdSkill[] }>;
  onCreateFromJd?: (d: { title: string; level: JdLevel; total: number; skills: { tagId: string; percent: number }[] }) => Promise<void>;
  /** The company's skills (question tags), to map the job description's skills to. */
  skills?: { id: string; name: string }[];
  onRequestApproval: () => Promise<void>;
  onApprove: () => Promise<void>;
  onPublish: () => Promise<void>;
  /** AS-6 part 2 (answer 2272): the AI-allowed switch (PRC-12). */
  onSetAiAllowed?: (allowed: boolean) => Promise<void>;
  /** Answer 2287: brings an archived test back as it was (test writers). Absent: no Restore. */
  onRestore?: (reason?: string) => Promise<void>;
  /** Answer 3218: saves per-test settings (a draft only). Absent: the settings are read only. */
  onSaveSettings?: (v: TestSettingsInput) => Promise<void>;
  /** Answer 3218: a published test nobody has started goes back to a draft. Absent: no Unpublish. */
  onUnpublish?: () => Promise<void>;
  /** Answer 3218: archives the test (no new invitations or starts; reports stay). Absent: no Archive. */
  onArchive?: () => Promise<void>;
  /** Answer 2267: opens the live console (PRC-13) of a published test; absent for people who cannot proctor. */
  onLiveConsole?: () => void;
  /** Answer 2437: the Results tab of a published or archived test; absent for people who cannot read results. */
  results?: LiveTestResults;
  /** The tab to open on (old results links open Results). */
  tab?: 'build' | 'results';
}

export const MODE_WORDS: Record<ProctorMode, { label: string; description: string }> = {
  open: { label: 'Open', description: 'No proctoring. For practice and training.' },
  ai: { label: 'AI-only', description: 'Camera stills and short clips around flags; a reviewer checks flags afterwards.' },
  record: { label: 'Record & review', description: 'Records camera and screen; a reviewer checks flagged moments.' },
};

const STATUS: Record<string, { label: string; tone: 'neutral' | 'success' | 'warning' }> = {
  draft: { label: 'Draft', tone: 'neutral' },
  published: { label: 'Published', tone: 'success' },
  archived: { label: 'Archived', tone: 'warning' },
};
const statusOf = (s: string) => STATUS[s] ?? { label: s, tone: 'neutral' as const };
const DIFFICULTY: Record<string, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

/** A pool cell's state, as the engine checks it at publish: at least as many approved questions as are drawn. */
export const poolShort = (s: TestSection) => s.mode === 'pool' && (s.available ?? 0) < (s.poolSize ?? 0);

/* ------------------------------------------------------------------ PRC-04 · Test builder */

/**
 * Answer 2154: a section may need its own least percentage. A candidate below it fails the test, whatever the total;
 * the score report says which section. Empty = no cut-off.
 */
/* ------------------------------------------------------------------ answer 3218 (W-022c): the older builder's settings */

const FEEDBACK = [
  { value: 'none', label: 'Nothing' },
  { value: 'pass_fail', label: 'Pass or fail' },
  { value: 'score', label: 'Their score' },
  { value: 'breakdown', label: 'Score by section' },
];
const FACE_POLICY = [
  { value: 'retry_then_allow', label: 'Let them retry, then go on' },
  { value: 'require_enrolment', label: 'Photo needed to start' },
  { value: 'allow_unenrolled', label: 'Start without a photo' },
];
const pad = (n: number) => String(n).padStart(2, '0');
/** The wall clock of a moment in a time zone. */
const wallIn = (ms: number, zone: string) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { y: Number(p.year), mo: Number(p.month), d: Number(p.day), h: Number(p.hour), mi: Number(p.minute) };
};
/** A day and "HH:MM" read on the company's clock (never the viewer's browser clock), as the moment it names. */
export function zonedMoment(day: Date | null, time: string, zone: string): Date | null {
  const m = /^(\d{2}):(\d{2})$/.exec(time);
  if (!day || !m) return null;
  const wall = Date.UTC(day.getFullYear(), day.getMonth(), day.getDate(), Number(m[1]), Number(m[2]));
  let t = wall;
  // Twice, so a daylight-saving change between the guess and the answer settles.
  for (let i = 0; i < 2; i++) {
    const q = wallIn(t, zone);
    t = wall - (Date.UTC(q.y, q.mo - 1, q.d, q.h, q.mi) - t);
  }
  return new Date(t);
}
/** A moment as the company's clock shows it: the calendar day (for the date picker) and "HH:MM". */
export function zonedParts(iso: string, zone: string): { day: Date; time: string } {
  const q = wallIn(new Date(iso).getTime(), zone);
  return { day: new Date(q.y, q.mo - 1, q.d), time: `${pad(q.h)}:${pad(q.mi)}` };
}
/** The zone's short name for the label beside the fields: "IST". */
const zoneName = (zone: string) => new Intl.DateTimeFormat('en-IN', { timeZone: zone, timeZoneName: 'short' }).formatToParts(new Date()).find((x) => x.type === 'timeZoneName')?.value ?? zone;

/** One step's settings with its own Save; what is saved is what the runtime enforces (answer 3218). */
function TestSettingsFields({ part, s, locked, open, busy, onSave }: { part: 'timing' | 'scoring' | 'proctoring'; s: TestSettings; locked: boolean; open: boolean; busy: string | null; onSave: (v: TestSettingsInput, ok: string) => void }) {
  const [v, setV] = useState(s);
  const zone = s.timeZone ?? 'Asia/Kolkata';
  const zn = zoneName(zone);
  const [day, setDay] = useState(() => {
    const a = s.window ? zonedParts(s.window.start, zone) : null;
    const b = s.window ? zonedParts(s.window.end, zone) : null;
    return { from: a?.day ?? null, fromTime: a?.time ?? '09:00', to: b?.day ?? null, toTime: b?.time ?? '18:00' };
  });
  const [tried, setTried] = useState(false);
  const [seen, setSeen] = useState(s);
  if (seen !== s) {
    // The server's copy changed (saved): show it.
    setSeen(s);
    setV(s);
  }
  const start = zonedMoment(day.from, day.fromTime, zone);
  const end = zonedMoment(day.to, day.toTime, zone);
  const windowError = v.window && tried ? (!start || !end ? 'Choose the first and last day and times.' : end <= start ? 'The end must be after the start.' : undefined) : undefined;
  const save = () => {
    setTried(true);
    if (part === 'timing') {
      if (v.window && (!start || !end || end <= start)) return;
      onSave({ schedulingEnabled: Boolean(v.window), ...(v.window ? { availabilityWindowStart: start!.toISOString(), availabilityWindowEnd: end!.toISOString() } : {}), randomizeOrder: v.shuffle }, 'Timing saved');
    } else if (part === 'scoring') onSave({ resultsReleaseMode: v.releaseMode, feedbackVisibility: v.feedback, certificatesEnabled: v.certificate }, 'Results settings saved');
    else onSave({ allowedIpRange: (v.ipRange ?? '').trim(), lockdownRequired: v.safeExamBrowser, faceVerificationEnabled: v.faceCheck, faceEnrolmentPolicy: v.facePolicy, proctoringStrikeLimit: v.strikeLimit, idCheck: v.idCheck ?? null }, 'Proctoring settings saved');
  };
  const button = !locked && (
    <div className="yx-prc-row">
      <Button loading={busy === `set:${part}`} onClick={save}>
        Save
      </Button>
    </div>
  );
  if (part === 'timing')
    return (
      <section className="yx-prc-box yx-prc-stack" aria-label="When and in what order">
        <Switch label="Only between set times" description="Candidates start only inside this window; an attempt already started carries on." checked={Boolean(v.window)} disabled={locked} onChange={(on) => setV({ ...v, window: on ? (s.window ?? { start: '', end: '' }) : null })} />
        {v.window && (
          <div className="yx-prc-grid2">
            <FormField label="Opens" error={windowError}>
              <span className="yx-prc-row">
                <DatePicker value={day.from} onChange={(d) => setDay({ ...day, from: d })} disabled={locked} />
                <TextField type="time" aria-label={`Opens at (${zn})`} value={day.fromTime} onChange={(t) => setDay({ ...day, fromTime: t })} readOnly={locked} />
                <span className="yx-prc-muted">{zn}</span>
              </span>
            </FormField>
            <FormField label="Closes">
              <span className="yx-prc-row">
                <DatePicker value={day.to} onChange={(d) => setDay({ ...day, to: d })} disabled={locked} />
                <TextField type="time" aria-label={`Closes at (${zn})`} value={day.toTime} onChange={(t) => setDay({ ...day, toTime: t })} readOnly={locked} />
                <span className="yx-prc-muted">{zn}</span>
              </span>
            </FormField>
          </div>
        )}
        <Switch label="Shuffle for each candidate" description="Each candidate gets the questions and their options in a different order." checked={v.shuffle} disabled={locked} onChange={(on) => setV({ ...v, shuffle: on })} />
        {button}
      </section>
    );
  if (part === 'scoring')
    return (
      <section className="yx-prc-box yx-prc-stack" aria-label="Results for candidates">
        <div className="yx-prc-grid2">
          <FormField label="Results show">
            <Segment label="Results show" value={v.releaseMode === 'manual' ? 'manual' : 'immediate'} disabled={locked} onChange={(m) => setV({ ...v, releaseMode: m })} options={[{ value: 'immediate', label: 'Straight away' }, { value: 'manual', label: 'When we release them' }]} />
          </FormField>
          <FormField label="Candidates see">
            <Select value={v.feedback} disabled={locked} onChange={(f) => f && setV({ ...v, feedback: f })} options={FEEDBACK} />
          </FormField>
        </div>
        <Switch label="Pass certificate" description="Candidates who pass download a certificate (the template is in Settings › Assessments)." checked={v.certificate} disabled={locked} onChange={(on) => setV({ ...v, certificate: on })} />
        {button}
      </section>
    );
  return (
    <section className="yx-prc-box yx-prc-stack" aria-label="Where and how candidates take it">
      <div className="yx-prc-grid2">
        <FormField label="Allowed network" optional helper="One address or range, e.g. 203.0.113.0/24. Empty: any network.">
          <TextField value={v.ipRange ?? ''} onChange={(t) => setV({ ...v, ipRange: t })} readOnly={locked} />
        </FormField>
        <FormField label="Strikes before the attempt ends" helper={open ? 'Open mode watches nothing, so nothing counts.' : 'Each strike pauses the attempt; the last one ends it.'}>
          <NumberField value={v.strikeLimit} onChange={(n) => setV({ ...v, strikeLimit: Math.max(1, Math.min(10, Number(n) || 1)) })} readOnly={locked || open} />
        </FormField>
      </div>
      <Switch label="Safe Exam Browser required" description={open ? 'Needs a proctoring mode.' : 'Candidates start only in Safe Exam Browser with your configuration.'} checked={v.safeExamBrowser && !open} disabled={locked || open} onChange={(on) => setV({ ...v, safeExamBrowser: on })} />
      <Switch label="Face check against their photo" description="Compares the candidate with the photo taken at the start." checked={v.faceCheck} disabled={locked} onChange={(on) => setV({ ...v, faceCheck: on })} />
      {v.faceCheck && (
        <FormField label="No photo on file">
          <Select value={v.facePolicy} disabled={locked} onChange={(f) => f && setV({ ...v, facePolicy: f })} options={FACE_POLICY} />
        </FormField>
      )}
      <FormField label="ID check by phone" helper="The candidate's phone takes a selfie, both sides of a photo ID and 4 room photos; a person checks the ID. The ID photo is never kept.">
        <Segment
          label="ID check by phone"
          value={v.idCheck ?? 'company'}
          disabled={locked}
          onChange={(m) => setV({ ...v, idCheck: m === 'company' ? null : (m as 'off' | 'person' | 'required') })}
          options={[
            { value: 'company', label: 'Company default' },
            { value: 'off', label: 'None' },
            { value: 'person', label: 'Checked by a person' },
            { value: 'required', label: 'Required before start' },
          ]}
        />
      </FormField>
      {button}
    </section>
  );
}

function SectionCutoffs({ sections, locked, busy, onSave }: { sections: TestSection[]; locked: boolean; busy: string | null; onSave: (id: string, v: number | null) => void }) {
  const [draft, setDraft] = useState<Record<string, number | null>>({});
  const value = (s: TestSection) => (s.id in draft ? draft[s.id]! : (s.cutoffPercent ?? null));
  return (
    <section className="yx-prc-box" aria-label="Section cut-offs">
      <h2 className="yx-prc-h">Section cut-offs</h2>
      <p className="yx-prc-small yx-prc-muted">A candidate below a section's cut-off fails the test, whatever the total. Leave empty for none.</p>
      <ul className="yx-prc-plain">
        {sections.map((s) => (
          <li key={s.id}>
            <span>{s.title}</span>
            <span className="yx-prc-row">
              <NumberField aria-label={`Cut-off for ${s.title}`} value={value(s)} onChange={(v) => setDraft({ ...draft, [s.id]: v == null || Number(v) < 1 ? null : Math.min(100, Number(v)) })} suffix="%" readOnly={locked} size="sm" />
              {!locked && (
                <Button size="sm" loading={busy === `cut:${s.id}`} onClick={() => onSave(s.id, value(s))}>
                  Save
                </Button>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Answer 2151: a skill the job description asks for, matched to one of the company's skills (null = not yet). */
export interface JdSkill {
  name: string;
  tagId: string | null;
  percent: number;
}
export type JdLevel = 'easy' | 'medium' | 'hard';

/** Answer 2151: the designed "Build from job description" tab. Only the text and the skill names go to AI; always a draft. */
function FromJobDescription({ live, busy, run }: { live: LiveTestBuilder; busy: string | null; run: (k: string, fn: () => Promise<unknown>) => Promise<boolean> }) {
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [plan, setPlan] = useState<{ level: JdLevel; skills: JdSkill[] } | null>(null);
  const [total, setTotal] = useState<number | null>(20);
  const [tried, setTried] = useState(false);
  const { done } = useSay();
  const skills = live.skills ?? [];
  const sum = plan ? plan.skills.reduce((n, s) => n + s.percent, 0) : 0;
  const unmapped = plan ? plan.skills.filter((s) => !s.tagId).length : 0;
  const twice = plan ? plan.skills.length !== new Set(plan.skills.map((s) => s.tagId).filter(Boolean)).size + unmapped : false;
  const setSkill = (i: number, v: Partial<JdSkill>) => plan && setPlan({ ...plan, skills: plan.skills.map((s, j) => (j === i ? { ...s, ...v } : s)) });
  const problem = !plan ? null : !plan.skills.length ? 'Keep at least one skill.' : unmapped ? `Map ${unmapped === 1 ? 'the skill' : `${unmapped} skills`} not in your library, or remove ${unmapped === 1 ? 'it' : 'them'}.` : twice ? 'Each of your skills can be in the test once.' : sum !== 100 ? `The shares add up to ${sum} %; make them 100 %.` : !title.trim() ? 'Name the test.' : !total ? 'Say how many questions the test draws.' : null;
  return (
    <div className="yx-prc-stack">
      <FormField label="Job description" helper="Only this text and your skill names go to AI. No candidate data.">
        <TextArea rows={5} value={text} onChange={setText} maxLength={8000} />
      </FormField>
      <div className="yx-prc-row">
        <Button loading={busy === 'jd:propose'} disabled={text.trim().length < 40} onClick={() => void run('jd:propose', async () => setPlan(await live.onProposeFromJd!(text.trim())))}>
          Find the skills
        </Button>
      </div>
      {plan && (
        <>
          <InlineAlert tone="ai" title="Skills found in the job description">
            You confirm the list; the test is always a draft, built from pools of your approved questions.
          </InlineAlert>
          <ul className="yx-prc-plain" aria-label="Skills for the test">
            {plan.skills.map((s, i) => (
              <li key={`${s.name}:${i}`}>
                <span>{s.name}{!s.tagId && <Badge tone="warning">Not in your library</Badge>}</span>
                <span className="yx-prc-row">
                  <Select aria-label={`Your skill for ${s.name}`} value={s.tagId} onChange={(v) => setSkill(i, { tagId: v })} options={skills.map((k) => ({ value: k.id, label: k.name }))} placeholder="Map to your skill" searchable />
                  <NumberField aria-label={`Share of ${s.name}`} value={s.percent} onChange={(v) => setSkill(i, { percent: Math.max(0, Math.min(100, Math.round(Number(v ?? 0)))) })} suffix="%" size="sm" />
                  <Button size="sm" variant="danger" icon={Trash2} onClick={() => setPlan({ ...plan, skills: plan.skills.filter((_, j) => j !== i) })}>
                    Remove
                  </Button>
                </span>
              </li>
            ))}
            <li>
              <span>Total</span> <Badge tone={sum === 100 ? 'success' : 'danger'}>{sum} %</Badge>
            </li>
          </ul>
          <Segment label="Level" options={[{ value: 'easy' as const, label: 'Easy' }, { value: 'medium' as const, label: 'Medium' }, { value: 'hard' as const, label: 'Hard' }]} value={plan.level} onChange={(v) => setPlan({ ...plan, level: v })} />
          <div className="yx-prc-row">
            <FormField label="Test name">
              <TextField value={title} onChange={setTitle} maxLength={200} placeholder="e.g. Backend developer · L3" />
            </FormField>
            <FormField label="Questions drawn in all">
              <NumberField value={total} onChange={(v) => setTotal(v == null ? null : Math.max(5, Math.min(100, Math.round(Number(v)))))} />
            </FormField>
          </div>
          {tried && problem && <InlineAlert tone="danger" title={problem} />}
          <div className="yx-prc-row">
            <Button
              variant="primary"
              icon={Plus}
              loading={busy === 'jd:create'}
              onClick={() => {
                setTried(true);
                if (problem) return;
                void run('jd:create', () => live.onCreateFromJd!({ title: title.trim(), level: plan.level, total: total!, skills: plan.skills.map((s) => ({ tagId: s.tagId!, percent: s.percent })) })).then((ok) => ok && done('Draft test created'));
              }}
            >
              Create draft test
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

/** Answer 2153: the designed Sections step edits the sections themselves (name and weight; add and remove). */
function SectionsEditor({ sections, busy, onSave, onAdd, onDelete, onQuestions }: { sections: TestSection[]; busy: string | null; onSave: (id: string, v: { title: string; weightPercent: number }) => void; onAdd: (title: string) => Promise<boolean>; onDelete: (id: string) => void; onQuestions?: (s: TestSection) => void }) {
  const [draft, setDraft] = useState<Record<string, { title: string; weightPercent: number }>>({});
  const [newTitle, setNewTitle] = useState('');
  const [tried, setTried] = useState(false);
  const [removing, setRemoving] = useState<TestSection | null>(null);
  const value = (s: TestSection) => draft[s.id] ?? { title: s.title, weightPercent: s.weightPercent };
  const set = (s: TestSection, v: Partial<{ title: string; weightPercent: number }>) => setDraft({ ...draft, [s.id]: { ...value(s), ...v } });
  const weights = sections.reduce((n, s) => n + value(s).weightPercent, 0);
  return (
    <div className="yx-prc-stack">
      <ul className="yx-prc-plain">
        {sections.map((s) => {
          const v = value(s);
          return (
            <li key={s.id}>
              <span className="yx-prc-row">
                <TextField aria-label={`Name of ${s.title}`} value={v.title} onChange={(t) => set(s, { title: t })} maxLength={200} size="sm" />
                <NumberField aria-label={`Weight of ${s.title}`} value={v.weightPercent} onChange={(w) => set(s, { weightPercent: Math.max(0, Math.min(100, Number(w ?? 0))) })} suffix="%" size="sm" />
              </span>
              <span className="yx-prc-small yx-prc-muted">
                {s.mode === 'pool' ? `draws ${s.poolSize ?? 0} from a pool` : `${s.questions} ${s.questions === 1 ? 'question' : 'questions'}`}
                {s.requiredCount != null ? ` · answer any ${s.requiredCount}` : ''}
              </span>
              <span className="yx-prc-row">
                <Button size="sm" loading={busy === `sec:${s.id}`} disabled={!v.title.trim()} onClick={() => onSave(s.id, { title: v.title.trim(), weightPercent: v.weightPercent })}>
                  Save
                </Button>
                {onQuestions && (
                  <Button size="sm" icon={ListChecks} onClick={() => onQuestions(s)}>
                    {s.mode === 'pool' ? 'Skills' : 'Questions'}
                  </Button>
                )}
                <Button size="sm" variant="danger" icon={Trash2} onClick={() => setRemoving(s)}>
                  Remove
                </Button>
              </span>
            </li>
          );
        })}
        <li>
          <span>Total weight</span> <Badge tone={weights === 100 ? 'success' : 'danger'}>{weights} %</Badge>
        </li>
      </ul>
      <div className="yx-prc-row">
        <FormField label="New section" error={tried && !newTitle.trim() ? 'Give the section a name.' : undefined}>
          <TextField value={newTitle} onChange={setNewTitle} maxLength={200} placeholder="For example, SQL" />
        </FormField>
        <Button
          icon={Plus}
          loading={busy === 'sec:add'}
          onClick={() => {
            setTried(true);
            if (newTitle.trim())
              void onAdd(newTitle.trim()).then((ok) => {
                if (ok) {
                  setNewTitle('');
                  setTried(false);
                }
              });
          }}
        >
          Add section
        </Button>
      </div>
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${removing?.title ?? 'this section'}?`}
        consequence="Its questions stay in the question bank; only this test changes."
        confirmLabel="Remove section"
        destructive
        onConfirm={() => {
          if (removing) onDelete(removing.id);
          setRemoving(null);
        }}
      />
    </div>
  );
}

const LEVELS = [{ value: 'any', label: 'Any' }, ...Object.entries(DIFFICULTY).map(([value, label]) => ({ value, label }))];

/**
 * Answer 2284: a section's questions, in the designed Sections step. "Chosen questions" picks bank questions one by one
 * (searched by words, difficulty and skill); "Pool by skill" draws a number of questions at random from skills.
 */
function SectionQuestionsDrawer({ section, skills, onClose, onLoad, onSetQuestions, onSetPool, onDone }: { section: TestSection; skills: { id: string; name: string }[]; onClose: () => void; onLoad: NonNullable<LiveTestBuilder['onLoadChoices']>; onSetQuestions: NonNullable<LiveTestBuilder['onSetQuestions']>; onSetPool: NonNullable<LiveTestBuilder['onSetPool']>; onDone: (text: string) => void }) {
  const [mode, setMode] = useState<'fixed' | 'pool'>(section.mode);
  const [filter, setFilter] = useState<ChoiceFilter>({ search: '', difficulty: null, tagId: null });
  const [chosen, setChosen] = useState<QuestionChoice[] | null>(null);
  const [choices, setChoices] = useState<QuestionChoice[]>([]);
  const [tags, setTags] = useState<string[]>(section.poolTagIds ?? []);
  const [size, setSize] = useState<number | null>(section.poolSize ?? 5);
  const [level, setLevel] = useState<string>(section.poolDifficulty ?? 'any');
  const [tried, setTried] = useState(false);
  const { busy, run, error } = useRun();
  const load = (f: ChoiceFilter, keepChosen: boolean) =>
    void run('load', async () => {
      const r = await onLoad(section.id, f);
      setChoices(r.choices.filter((q) => !(keepChosen && chosen ? chosen.some((c) => c.id === q.id) : r.chosen.some((c) => c.id === q.id))));
      if (!keepChosen || !chosen) setChosen(r.chosen);
    });
  if (chosen === null && busy !== 'load' && !error) load(filter, false);
  const picked = chosen ?? [];
  const add = (q: QuestionChoice) => {
    setChosen([...picked, q]);
    setChoices(choices.filter((c) => c.id !== q.id));
  };
  const drop = (q: QuestionChoice) => {
    setChosen(picked.filter((c) => c.id !== q.id));
    setChoices([q, ...choices]);
  };
  const poolProblem = !tags.length ? 'Choose at least one skill.' : !size || size < 1 ? 'Draw at least one question.' : null;
  const save = () => {
    setTried(true);
    if (mode === 'pool') {
      if (poolProblem) return;
      void run('save', () => onSetPool(section.id, { tagIds: tags, poolSize: size!, poolDifficulty: level === 'any' ? null : level })).then((ok) => ok && onDone('Pool saved'));
    } else void run('save', () => onSetQuestions(section.id, picked.map((q) => q.id))).then((ok) => ok && onDone('Questions saved'));
  };
  const row = (q: QuestionChoice, action: 'add' | 'drop') => (
    <li key={q.id}>
      <span className="yx-prc-stack" data-gap="sm">
        <span>{q.text || 'Question without text'}</span>
        <span className="yx-prc-small yx-prc-muted">{[DIFFICULTY[q.difficulty] ?? q.difficulty, `${q.marks} ${q.marks === 1 ? 'mark' : 'marks'}`, ...q.skills].join(' · ')}</span>
      </span>
      {action === 'add' ? (
        <Button size="sm" icon={Plus} onClick={() => add(q)} aria-label={`Add: ${q.text.slice(0, 60)}`}>
          Add
        </Button>
      ) : (
        <Button size="sm" icon={Trash2} onClick={() => drop(q)} aria-label={`Take out: ${q.text.slice(0, 60)}`}>
          Take out
        </Button>
      )}
    </li>
  );
  return (
    <Drawer
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Questions in ${section.title}`}
      subtitle="Only questions live in the question bank can be chosen; a question is in one section of a test at most."
      size="lg"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy === 'save'} onClick={save}>
            {mode === 'pool' ? 'Save the pool' : `Save ${picked.length} ${picked.length === 1 ? 'question' : 'questions'}`}
          </Button>
        </>
      }
    >
      <div className="yx-prc-stack">
        {error && (
          <InlineAlert tone="danger" title="That did not work">
            {error}
          </InlineAlert>
        )}
        <Segment label="How the questions are chosen" value={mode} onChange={setMode} options={[{ value: 'fixed', label: 'Chosen questions' }, { value: 'pool', label: 'Pool by skill' }]} />
        {mode === 'pool' ? (
          <>
            <FormField label="Skills" required error={tried && !tags.length ? 'Choose at least one skill.' : undefined} helper="Each candidate gets questions that have all of these skills.">
              <MultiSelect aria-label="Skills" value={tags} onChange={setTags} options={skills.map((k) => ({ value: k.id, label: k.name }))} searchable />
            </FormField>
            <div className="yx-prc-grid2">
              <FormField label="Questions drawn" required error={tried && (!size || size < 1) ? 'Draw at least one question.' : undefined}>
                <NumberField value={size} onChange={(v) => setSize(v == null ? null : Math.max(1, Math.round(Number(v))))} />
              </FormField>
              <FormField label="Difficulty">
                <Segment label="Difficulty" value={level} onChange={setLevel} options={LEVELS} />
              </FormField>
            </div>
            {!skills.length && <InlineAlert tone="info">There are no skills yet. Skills come from the question bank's tags.</InlineAlert>}
          </>
        ) : (
          <>
            <section className="yx-prc-box" aria-label="Chosen questions">
              <strong>{`Chosen (${picked.length})`}</strong>
              {chosen === null ? <p className="yx-prc-small yx-prc-muted">Loading…</p> : picked.length === 0 ? <p className="yx-prc-small yx-prc-muted">No questions chosen yet. Add them from the bank below.</p> : <ul className="yx-prc-plain">{picked.map((q) => row(q, 'drop'))}</ul>}
            </section>
            <section className="yx-prc-stack" aria-label="Question bank">
              <div className="yx-prc-grid3">
                <FormField label="Words in the question">
                  <TextField value={filter.search} onChange={(v) => setFilter({ ...filter, search: v })} maxLength={100} />
                </FormField>
                <FormField label="Difficulty">
                  <Segment label="Difficulty" value={filter.difficulty ?? 'any'} onChange={(v) => setFilter({ ...filter, difficulty: v === 'any' ? null : v })} options={LEVELS} />
                </FormField>
                <FormField label="Skill">
                  <Select aria-label="Skill" value={filter.tagId} onChange={(v) => setFilter({ ...filter, tagId: v })} options={skills.map((k) => ({ value: k.id, label: k.name }))} clearable searchable />
                </FormField>
              </div>
              <div className="yx-prc-row">
                <Button icon={Search} loading={busy === 'load'} onClick={() => load(filter, true)}>
                  Search the bank
                </Button>
              </div>
              {choices.length === 0 ? <EmptyState title="No questions found" description="Change the words, difficulty or skill. Only live questions of the bank are shown." /> : <ul className="yx-prc-plain" aria-label="Questions you can add">{choices.map((q) => row(q, 'add'))}</ul>}
            </section>
          </>
        )}
      </div>
    </Drawer>
  );
}

/** Answer 2153: the Blueprint step sets how many questions each pool draws, and at what difficulty. */
function PoolEditor({ s, busy, onSave }: { s: TestSection; busy: string | null; onSave: (id: string, v: { poolSize: number; poolDifficulty: string | null }) => void }) {
  const [size, setSize] = useState<number | null>(s.poolSize);
  const [level, setLevel] = useState<string>(s.poolDifficulty ?? 'any');
  return (
    <span className="yx-prc-row">
      <NumberField aria-label={`Questions drawn in ${s.title}`} value={size} onChange={(v) => setSize(v == null ? null : Math.max(1, Math.round(Number(v))))} size="sm" />
      <Select aria-label={`Difficulty in ${s.title}`} value={level} onChange={(v) => setLevel(v ?? 'any')} options={[{ value: 'any', label: 'Any' }, ...Object.entries(DIFFICULTY).map(([value, label]) => ({ value, label }))]} />
      <Button size="sm" loading={busy === `pool:${s.id}`} disabled={!size} onClick={() => onSave(s.id, { poolSize: size!, poolDifficulty: level === 'any' ? null : level })}>
        Save
      </Button>
    </span>
  );
}

export function LiveTestBuilderScreen({ live }: { live: LiveTestBuilder }) {
  const t = live.test;
  const fromTest = (x: BuilderTestView | null): TestDetails | null => (x ? { title: x.title, durationMinutes: x.durationMinutes, passMark: x.passMark, expectedCandidates: x.expectedCandidates } : null);
  const key = t ? `${t.id}:${t.title}:${t.durationMinutes}:${t.passMark}:${t.expectedCandidates}` : null;
  const [details, setDetails] = useState<TestDetails | null>(() => fromTest(t));
  const [loadedFor, setLoadedFor] = useState<string | null>(key);
  const [title, setTitle] = useState('');
  const [tried, setTried] = useState(false);
  const [step, setStep] = useState('sections');
  const [picking, setPicking] = useState<TestSection | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [restoreWhy, setRestoreWhy] = useState('');
  const [restoreTried, setRestoreTried] = useState(false);
  const { busy, run, error, clearError } = useRun();
  const { done, say } = useSay();
  if (key !== loadedFor) {
    // The server's copy changed (saved): show it.
    setLoadedFor(key);
    setDetails(fromTest(t));
  }
  if (live.state === 'error')
    return (
      <PrcFrame page="Tests">
        <ErrorState title="We couldn't load this test." onRetry={live.onRetry} />
      </PrcFrame>
    );
  if (live.state === 'loading')
    return (
      <PrcFrame page="Tests">
        <PageHeader title="Test" description="Loading…" />
      </PrcFrame>
    );

  const act = async (k: string, fn: () => Promise<void>, ok: string) => {
    if (await run(k, fn)) done(ok);
  };

  const start = (
    <div className="yx-prc-stack">
      <Tabs defaultValue="ours">
        <TabsList aria-label="Start from">
          <TabsTrigger value="ours">Our tests</TabsTrigger>
          <TabsTrigger value="starter">YukthiX starter</TabsTrigger>
          {live.onProposeFromJd && live.onCreateFromJd && <TabsTrigger value="jd">Build from job description</TabsTrigger>}
        </TabsList>
        <TabsContent value="ours">
          <div className="yx-prc-stack">
            <div className="yx-prc-row">
              <FormField label="New test" helper={`Starts empty, proctored as ${MODE_WORDS[live.defaultMode].label} (the company default).`} error={tried && !title.trim() ? 'Name the test.' : undefined}>
                <TextField value={title} onChange={setTitle} placeholder="e.g. Java Backend Developer · L2" />
              </FormField>
              <Button
                icon={Plus}
                loading={busy === 'new'}
                onClick={() => {
                  setTried(true);
                  if (!title.trim()) return say('Name the test first.');
                  void act('new', () => live.onNew(title.trim()), 'Test created');
                }}
              >
                Create test
              </Button>
            </div>
            {live.tests.length === 0 ? (
              <EmptyState title="No tests yet" description="Create the first one above." />
            ) : (
              <DataTable
                label="Our tests"
                columns={[
                  { key: 'title', header: 'Test', value: (r: TestListRow) => r.title, width: 320 },
                  { key: 'status', header: 'Status', value: (r: TestListRow) => statusOf(r.status).label, render: (r) => <Badge tone={statusOf(r.status).tone}>{statusOf(r.status).label}</Badge>, width: 120 },
                  { key: 'invited', header: 'Invited', type: 'number', value: (r: TestListRow) => r.invited, width: 100 },
                  { key: 'created', header: 'Created', value: (r: TestListRow) => r.createdAt, render: (r) => formatDate(new Date(r.createdAt)), width: 130 },
                  {
                    key: 'act',
                    header: '',
                    value: () => '',
                    render: (r) => (
                      <span className="yx-prc-row">
                        <Button size="sm" icon={Pencil} onClick={() => live.onOpen(r.id)}>
                          Open
                        </Button>
                        <Button size="sm" icon={Copy} loading={busy === `copy:${r.id}`} onClick={() => void act(`copy:${r.id}`, () => live.onCopy(r.id), 'Copy created as a draft')}>
                          Copy and edit
                        </Button>
                      </span>
                    ),
                    width: 240,
                  },
                ]}
                rows={live.tests}
                getRowId={(r) => r.id}
              />
            )}
          </div>
        </TabsContent>
        <TabsContent value="starter">
          <p className="yx-prc-muted">YukthiX is writing the starter tests with the starter question packs. They appear here when ready.</p>
        </TabsContent>
        {live.onProposeFromJd && live.onCreateFromJd && (
          <TabsContent value="jd">
            <FromJobDescription live={live} busy={busy} run={run} />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );

  if (!t)
    return (
      <PrcFrame page="Tests">
        {/* Rule 1278 x 635: the header stays put; a long list of tests scrolls inside. */}
        <FillPage>
          <PageHeader title="Tests" description="Start from one of your tests or a new one." />
          <FillBody label="Tests">
            {error && <InlineAlert tone="danger" title={error} actions={<Button size="sm" onClick={clearError}>Dismiss</Button>} />}
            {start}
          </FillBody>
        </FillPage>
      </PrcFrame>
    );

  const d = details ?? fromTest(t)!;
  const locked = !t.editable;
  const pools = t.sections.filter((s) => s.mode === 'pool');
  const short = pools.filter(poolShort).length;
  const weights = t.sections.reduce((n, s) => n + s.weightPercent, 0);
  const blocked = t.checks.filter((c) => !c.ok);
  // Answer 3218: each step's settings; read only without the save call or once the test is locked.
  const settingsOf = (part: 'timing' | 'scoring' | 'proctoring') =>
    t.settings && <TestSettingsFields key={`${t.id}:${part}`} part={part} s={t.settings} locked={locked || !live.onSaveSettings} open={t.proctoringMode === 'open'} busy={busy} onSave={(v, ok) => void act(`set:${part}`, () => live.onSaveSettings!(v), ok)} />;
  const saveDetails = () => {
    if (!d.title.trim()) return say('Name the test first.');
    void act('details', () => live.onSaveDetails({ ...d, title: d.title.trim() }), 'Test saved');
  };
  const detailsNote = locked ? <InlineAlert tone="info" title="This test is locked">It is published or someone has started it. Copy it to make changes.</InlineAlert> : null;
  const saveButton = !locked && (
    <div className="yx-prc-row">
      <Button loading={busy === 'details'} onClick={saveDetails}>
        Save
      </Button>
    </div>
  );

  const steps = [
    { id: 'template', title: 'Template', content: start },
    {
      id: 'sections',
      title: 'Sections',
      // Answer 3218: never "Done" while the test has no section.
      ...(t.sections.length === 0 ? { status: 'open' as const, statusNote: 'No sections yet' } : {}),
      content: (
        <div className="yx-prc-stack">
          {detailsNote}
          {!locked && live.onSaveSection && live.onAddSection && live.onDeleteSection ? (
            <SectionsEditor
              sections={t.sections}
              busy={busy}
              onSave={(id, v) => void act(`sec:${id}`, () => live.onSaveSection!(id, v), 'Section saved')}
              onAdd={(title) => run('sec:add', () => live.onAddSection!(title)).then((ok) => (ok && done('Section added'), ok))}
              onDelete={(id) => void act(`sec:del:${id}`, () => live.onDeleteSection!(id), 'Section removed')}
              onQuestions={live.onLoadChoices && live.onSetQuestions && live.onSetPool ? setPicking : undefined}
            />
          ) : t.sections.length === 0 ? (
            <EmptyState title="No sections yet" description="Add sections and their questions or pools." />
          ) : (
            <ul className="yx-prc-plain">
              {t.sections.map((s) => (
                <li key={s.id}>
                  <strong>{s.title}</strong>
                  <span>
                    Weight {s.weightPercent} % · {s.mode === 'pool' ? `draws ${s.poolSize ?? 0} from a pool` : `${s.questions} ${s.questions === 1 ? 'question' : 'questions'}`}
                    {s.requiredCount != null ? ` · answer any ${s.requiredCount}` : ''}
                  </span>
                </li>
              ))}
              <li>
                <span>Total weight</span> <Badge tone={weights === 100 ? 'success' : 'danger'}>{weights} %</Badge>
              </li>
            </ul>
          )}
          {picking && live.onLoadChoices && live.onSetQuestions && live.onSetPool && (
            <SectionQuestionsDrawer
              section={picking}
              skills={live.skills ?? []}
              onClose={() => setPicking(null)}
              onLoad={live.onLoadChoices}
              onSetQuestions={live.onSetQuestions}
              onSetPool={live.onSetPool}
              onDone={(text) => {
                done(text);
                setPicking(null);
              }}
            />
          )}
        </div>
      ),
    },
    {
      id: 'blueprint',
      title: 'Blueprint',
      status: short > 0 ? ('error' as const) : t.sections.length === 0 ? ('open' as const) : undefined,
      statusNote: short > 0 ? `${short} ${short === 1 ? 'pool is' : 'pools are'} below pool depth` : t.sections.length === 0 ? 'Add sections first' : undefined,
      content: (
        <div className="yx-prc-stack">
          {short > 0 && (
            <InlineAlert tone="danger" title={`${short} ${short === 1 ? 'pool is' : 'pools are'} below pool depth`}>
              A pool needs at least as many approved questions as it draws. Lower the count or add questions; publishing is blocked until then.
            </InlineAlert>
          )}
          {pools.length === 0 ? (
            <EmptyState title="No pool sections" description="Every section has its own questions. Pools by skill and difficulty draw different questions for each candidate." />
          ) : (
            <DataTable
              label="Blueprint: questions drawn and approved questions available, per skill and difficulty"
              columns={[
                { key: 'section', header: 'Section', value: (s: TestSection) => s.title, width: 180 },
                { key: 'skills', header: 'Skills', value: (s: TestSection) => s.poolTags.join(', ') || 'Any', width: 220 },
                { key: 'level', header: 'Difficulty', value: (s: TestSection) => (s.poolDifficulty ? (DIFFICULTY[s.poolDifficulty] ?? s.poolDifficulty) : 'Any'), width: 120 },
                { key: 'drawn', header: 'Drawn', type: 'number', value: (s: TestSection) => s.poolSize ?? 0, width: 90 },
                ...(!locked && live.onSavePool
                  ? [{ key: 'edit', header: 'Change the draw', value: (s: TestSection) => s.poolSize ?? 0, render: (s: TestSection) => <PoolEditor key={`${s.id}:${s.poolSize}:${s.poolDifficulty}`} s={s} busy={busy} onSave={(id, v) => void act(`pool:${id}`, () => live.onSavePool!(id, v), 'Pool saved')} />, width: 320 }]
                  : []),
                { key: 'available', header: 'Available', type: 'number', value: (s: TestSection) => s.available ?? 0, width: 100 },
                { key: 'state', header: 'Pool depth', value: (s: TestSection) => (poolShort(s) ? 'Below' : 'Enough'), render: (s) => (poolShort(s) ? <Badge tone="danger">Needs {s.poolSize}</Badge> : <Badge tone="success">Enough</Badge>), width: 130 },
              ]}
              rows={pools}
              getRowId={(s) => s.id}
            />
          )}
        </div>
      ),
    },
    {
      id: 'timing',
      title: 'Timing and navigation',
      content: (
        <div className="yx-prc-stack">
          {detailsNote}
          <div className="yx-prc-grid3">
            <FormField label="Test time" helper="Candidates are submitted when it runs out.">
              <NumberField value={d.durationMinutes} onChange={(v) => setDetails({ ...d, durationMinutes: Number(v) || 1 })} suffix="minutes" readOnly={locked} />
            </FormField>
          </div>
          {saveButton}
          {settingsOf('timing')}
        </div>
      ),
    },
    {
      id: 'scoring',
      title: 'Scoring',
      content: (
        <div className="yx-prc-stack">
          {detailsNote}
          <div className="yx-prc-grid3">
            <FormField label="Pass mark (0–100)">
              <NumberField value={d.passMark} onChange={(v) => setDetails({ ...d, passMark: Math.max(0, Math.min(100, Number(v) || 0)) })} readOnly={locked} />
            </FormField>
            <FormField label="Candidates expected" optional helper={`Over ${t.approval.threshold} needs a second person to approve before publishing.`}>
              <NumberField value={d.expectedCandidates} onChange={(v) => setDetails({ ...d, expectedCandidates: v === undefined || v === null || Number(v) < 1 ? null : Number(v) })} suffix="candidates" readOnly={locked} />
            </FormField>
          </div>
          {saveButton}
          {settingsOf('scoring')}
          {t.sections.length > 0 && (
            <SectionCutoffs
              sections={t.sections}
              locked={locked || !live.onSetCutoff}
              busy={busy}
              onSave={(id, v) => void act(`cut:${id}`, () => live.onSetCutoff!(id, v), v == null ? 'Cut-off removed' : 'Cut-off saved')}
            />
          )}
        </div>
      ),
    },
    {
      id: 'proctoring',
      title: 'Proctoring',
      content: (
        <div className="yx-prc-stack">
          {t.proctoringMode === 'custom' && (
            <InlineAlert tone="info" title="Set switch by switch">
              This test's proctoring was set one switch at a time on the older screen. Pick a mode to use one of the three.
            </InlineAlert>
          )}
          <RadioGroup
            aria-label="Proctoring mode"
            value={t.proctoringMode === 'custom' ? '' : t.proctoringMode}
            onChange={(m) => {
              if (locked) return say('This test is locked. Copy it to change proctoring.');
              void act(`mode`, () => live.onSetMode(m as ProctorMode), `Proctoring set to ${MODE_WORDS[m as ProctorMode].label}`)
            }}
            options={(['open', 'ai', 'record'] as const).map((m) => ({ value: m, label: MODE_WORDS[m].label, description: MODE_WORDS[m].description }))}
          />
          {live.onSetAiAllowed && (
            <Switch
              label="AI-allowed test"
              description="Candidates may use the approved assistant inside the runner; every prompt is logged. AI-assistance flags are turned off for this test."
              checked={Boolean(t.aiAllowed)}
              onChange={(on) => {
                if (locked) return say('This test is locked. Copy it to change proctoring.');
                void act('ai', () => live.onSetAiAllowed!(on), on ? 'AI-allowed test: the assistant is on' : 'The assistant is off')
              }}
            />
          )}
          {settingsOf('proctoring')}
          <p className="yx-prc-muted yx-prc-small">Live proctoring by a person comes with certification tests.</p>
        </div>
      ),
    },
  ];

  const approval = t.approval;
  // As drawn: the checklist (and the approver) inside the review step, so every step fits the screen.
  const checklist = (
    <div className="yx-prc-stack">
        <ul className="yx-prc-plain" aria-label="Publish checks">
          {t.checks.map((c) => (
            <li key={c.id}>
              <span>{c.ok ? c.label : (c.problem ?? c.label)}</span>
              <Badge tone={c.ok ? 'success' : 'danger'}>{c.ok ? 'Ready' : 'Blocks publishing'}</Badge>
            </li>
          ))}
        </ul>
        {approval.needed && t.status === 'draft' && (
          <div className="yx-prc-stack">
            {approval.current ? (
              <InlineAlert tone="success" title={`Approved by ${approval.approvedBy}`}>
                {approval.approvedAt ? `On ${formatDate(new Date(approval.approvedAt))}. ` : ''}A change to the test asks for approval again.
              </InlineAlert>
            ) : approval.requestedBy ? (
              <InlineAlert tone="warning" title={`Waiting for approval (asked by ${approval.requestedBy})`}>
                {approval.approvedBy ? 'The test changed after it was approved. ' : ''}Another person with the tests key approves it: not the one who asked, and not its author.
              </InlineAlert>
            ) : (
              <InlineAlert tone="info" title={`For more than ${approval.threshold} candidates`}>
                Another person must approve this test before it is published.
              </InlineAlert>
            )}
            <div className="yx-prc-row">
              {!approval.current && (
                <Button loading={busy === 'ask'} onClick={() => void act('ask', live.onRequestApproval, 'Approval asked for')}>
                  {approval.requestedBy ? 'Ask again' : 'Ask for approval'}
                </Button>
              )}
              {approval.canApprove && (
                <Button variant="primary" loading={busy === 'approve'} onClick={() => void act('approve', live.onApprove, 'Test approved')}>
                  Approve
                </Button>
              )}
            </div>
          </div>
        )}
    </div>
  );
  return (
    <PrcFrame page="Tests">
      <FillPage>
      <PageHeader
        title={t.title}
        description={`${statusOf(t.status).label} · ${t.sections.length} ${t.sections.length === 1 ? 'section' : 'sections'}`}
        status={<Badge tone={statusOf(t.status).tone}>{statusOf(t.status).label}</Badge>}
        actions={
          t.status === 'archived' && live.onRestore ? (
            <Button icon={RotateCcw} onClick={() => setRestoring(true)}>
              Restore
            </Button>
          ) : (
            <>
              {t.status !== 'draft' && live.onLiveConsole && (
                <Button icon={MonitorPlay} onClick={live.onLiveConsole}>
                  Live console
                </Button>
              )}
              {t.canUnpublish && live.onUnpublish && (
                <Button loading={busy === 'unpublish'} onClick={() => void act('unpublish', live.onUnpublish!, 'Back to a draft: change it, then publish again')}>
                  Unpublish
                </Button>
              )}
              {t.status !== 'archived' && live.onArchive && (
                <Button icon={Archive} onClick={() => setArchiving(true)}>
                  Archive
                </Button>
              )}
            </>
          )
        }
      />
      {error && <InlineAlert tone="danger" title={error} actions={<Button size="sm" onClick={clearError}>Dismiss</Button>} />}
      {t.status === 'archived' && (
        <InlineAlert tone="warning" title="This test is archived">
          No one can be invited to it. Past attempts and reports stay.{live.onRestore ? ' Restore brings it back as it was before it was archived.' : ''}
        </InlineAlert>
      )}
      <ConfirmDialog
        open={archiving}
        onOpenChange={setArchiving}
        title={`Archive ${t.title}?`}
        consequence="No one can be invited to it or start it. Attempts already finished and their reports stay. Restore brings it back as it was."
        confirmLabel="Archive"
        onConfirm={async () => {
          if (live.onArchive && (await run('archive', live.onArchive))) done('Test archived');
          setArchiving(false);
        }}
      />
      <ConfirmDialog
        open={restoring}
        onOpenChange={setRestoring}
        title={`Restore ${t.title}?`}
        consequence="It comes back as it was before it was archived: a published test can be used for invitations again. This is recorded in the audit log."
        confirmLabel="Restore"
        onConfirm={async () => {
          const needs = t.restoreNeedsReason === true;
          // Answer 2307: pressed without a reason, the field says why and the dialog stays open.
          if (needs && restoreWhy.trim().length < 10) {
            setRestoreTried(true);
            document.getElementById('restore-why')?.focus();
            return false;
          }
          if (live.onRestore && (await run('restore', () => live.onRestore!(needs ? restoreWhy.trim() : undefined)))) done('Test restored');
          setRestoring(false);
          setRestoreWhy('');
          setRestoreTried(false);
        }}
      >
        {t.restoreNeedsReason && (
          <FormField id="restore-why" label="Why restore it now?" required helper="A fairness finding on this test is still open. Your reason goes into the audit log." error={restoreTried && restoreWhy.trim().length < 10 ? 'Say why in a sentence (at least 10 letters).' : undefined}>
            <TextArea rows={2} value={restoreWhy} onChange={setRestoreWhy} maxLength={500} />
          </FormField>
        )}
      </ConfirmDialog>
      {live.results && t.status !== 'draft' ? (
        <Tabs defaultValue={live.tab ?? 'build'} className="yx-fill__body">
          <TabsList aria-label="Test">
            <TabsTrigger value="build">Build</TabsTrigger>
            <TabsTrigger value="results" count={live.results.rows.length}>
              Results
            </TabsTrigger>
          </TabsList>
          <TabsContent value="build">
          <Stepper
            fill
            title="Build test"
            steps={steps}
            current={step}
            onCurrentChange={setStep}
            review={{ title: 'Pre-publish checklist', description: 'Publishing locks the test. Copy it to make a new version.', note: checklist }}
            finishLabel="Publish"
            finishing={busy === 'publish'}
            onFinish={() => {
              if (t.status !== 'draft') return say('This test is already published.');
              if (blocked.length) return say(blocked[0]!.problem ?? 'Fix the checklist first.');
              void act('publish', live.onPublish, 'Test published');
            }}
          />
          </TabsContent>
          <TabsContent value="results">
            <TestResultsPanel live={live.results} />
          </TabsContent>
        </Tabs>
      ) : (
        <Stepper
          fill
          title="Build test"
          steps={steps}
          current={step}
          onCurrentChange={setStep}
          review={{ title: 'Pre-publish checklist', description: 'Publishing locks the test. Copy it to make a new version.', note: checklist }}
          finishLabel="Publish"
          finishing={busy === 'publish'}
          onFinish={() => {
            if (t.status !== 'draft') return say('This test is already published.');
            if (blocked.length) return say(blocked[0]!.problem ?? 'Fix the checklist first.');
            void act('publish', live.onPublish, 'Test published');
          }}
        />
      )}
      </FillPage>
    </PrcFrame>
  );
}

/* ------------------------------------------------------------------ PRC-06 · Candidate score report */

/** GET /reports/:examId/candidates/:candidateId/report, with the test's pass mark and the viewer. */
export interface LiveScoreReport {
  state: BankLoad;
  onRetry: () => void;
  /** Test writers see raw marks; everyone else (recruiters, hiring managers) the percentage only. */
  viewer: 'owner' | 'recruiter';
  testTitle: string;
  passMark: number;
  report: {
    candidateName: string;
    status: string;
    score: number | null;
    maxScore: number | null;
    percentage: number | null;
    passFail: string | null;
    releaseOverride: string | null;
    released: boolean;
    /** Set while the attempt's integrity outcome is not final: release waits for the review (a hold stays allowed). */
    underReview?: boolean;
    submittedAt: string | null;
    integrity: string;
    /** cutoffPercent / cutoffMissed: answer 2154 (absent on an older API). */
    sections: { title: string; percentage: number | null; cutoffPercent?: number | null; cutoffMissed?: boolean }[];
  } | null;
  /** Answer 3218 (W-022d): release or hold this one candidate's result, outside an integrity decision. Absent: no permission. */
  onRelease?: () => Promise<void>;
  onHold?: () => Promise<void>;
  /** Answer 3218 (W-022d): staff download a passing candidate's certificate (the test's certificate must be on). */
  onCertificate?: () => Promise<void>;
  /** Opens the integrity incident that holds this result back. */
  onOpenReview?: () => void;
}

export function LiveScoreReportScreen({ live }: { live: LiveScoreReport }) {
  const { busy, run, error, clearError } = useRun();
  const { done } = useSay();
  const [confirm, setConfirm] = useState<'release' | 'hold' | null>(null);
  if (live.state === 'error')
    return (
      <PrcFrame page="Results & reports">
        <ErrorState title="We couldn't load this report." onRetry={live.onRetry} />
      </PrcFrame>
    );
  const r = live.report;
  if (live.state === 'loading' || !r)
    return (
      <PrcFrame page="Results & reports">
        <PageHeader title="Score report" description={live.state === 'loading' ? 'Loading…' : 'No attempt yet.'} />
      </PrcFrame>
    );
  const held = r.releaseOverride === 'held';
  const pct = r.percentage == null ? null : Math.round(r.percentage);
  const passed = r.passFail === 'pass';
  // Only a marked result can be released or held; a held one is released again, anything else can be held.
  const marked = r.passFail != null;
  // A hold must hold (coordinator, 9 Dec 2026): no release while the integrity review is not settled.
  const canRelease = marked && live.onRelease && !r.underReview && (held || !r.released);
  const canHold = marked && live.onHold && !held;
  const canCertificate = passed && !held && live.onCertificate;
  return (
    <PrcFrame page="Results & reports">
      {/* Fits 1278 x 635: the header stays, the alerts, scores and sections scroll inside (walk-through 9 Dec 2026). */}
      <FillPage>
      <ObjectHeader
        name={r.candidateName}
        person
        secondary={live.testTitle}
        actions={
          (canRelease || canHold || canCertificate) && (
            <>
              {canCertificate && (
                <Button icon={Download} loading={busy === 'certificate'} onClick={() => void run('certificate', live.onCertificate!)}>
                  Download certificate
                </Button>
              )}
              {canHold && (
                <Button icon={Pause} onClick={() => setConfirm('hold')}>
                  Hold result
                </Button>
              )}
              {canRelease && (
                <Button variant="primary" icon={Send} onClick={() => setConfirm('release')}>
                  Release result
                </Button>
              )}
            </>
          )
        }
        status={held ? <Badge tone="warning">Result held</Badge> : r.passFail == null ? <Badge>Not marked yet</Badge> : passed ? <Badge tone="success">Passed</Badge> : <Badge tone="danger">Not passed</Badge>}
        facts={[
          { label: 'Submitted', value: r.submittedAt ? formatDate(new Date(r.submittedAt)) : 'Not yet' },
          { label: 'Integrity', value: r.integrity },
          { label: 'Release', value: held ? 'Held' : r.released ? 'Released' : 'Not released' },
        ]}
      />
      {error && <InlineAlert tone="danger" title={error} actions={<Button size="sm" onClick={clearError}>Dismiss</Button>} />}
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm === 'hold' ? `Hold ${r.candidateName}'s result?` : `Release ${r.candidateName}'s result?`}
        consequence={
          confirm === 'hold'
            ? 'They stop seeing their result until it is released again. This is recorded in the audit log.'
            : 'They can see their result as this test shows results to candidates. This is recorded in the audit log.'
        }
        confirmLabel={confirm === 'hold' ? 'Hold result' : 'Release result'}
        onConfirm={async () => {
          const k = confirm;
          const fn = k === 'hold' ? live.onHold : live.onRelease;
          if (k && fn && (await run(k, fn))) done(k === 'hold' ? 'Result held' : 'Result released');
          setConfirm(null);
        }}
      />
      <FillBody label="Score report">
      {r.sections.some((s) => s.cutoffMissed) && (
        <InlineAlert tone="warning" title="Cut-off not met">
          {r.sections
            .filter((s) => s.cutoffMissed)
            .map((s) => `${s.title}: ${Math.round(s.percentage ?? 0)} % against a cut-off of ${s.cutoffPercent ?? 0} %`)
            .join('. ')}
          . A section below its cut-off fails the test, whatever the total.
        </InlineAlert>
      )}
      {r.underReview && (
        <InlineAlert tone="warning" title="Under integrity review" actions={live.onOpenReview ? <Button size="sm" onClick={live.onOpenReview}>Open the review</Button> : undefined}>
          This result cannot be released until the review is settled{live.onRelease ? '' : ' by a reviewer'}. It can still be held.
        </InlineAlert>
      )}
      {held && (
        <InlineAlert tone="warning" title="Held while it is reviewed">
          Nothing is released to the candidate until the hold is lifted. Evidence is kept while an integrity review of this attempt is open.
        </InlineAlert>
      )}
      <div className="yx-prc-grid4">
        <div className="yx-prc-box">
          <span className="yx-prc-muted yx-prc-small">Score</span>
          <strong className="yx-prc-mono">{pct == null ? '—' : `${pct} / 100`}</strong>
        </div>
        <div className="yx-prc-box">
          <span className="yx-prc-muted yx-prc-small">Pass mark</span>
          <strong className="yx-prc-mono">{live.passMark} / 100</strong>
        </div>
        {live.viewer === 'owner' ? (
          <div className="yx-prc-box">
            <span className="yx-prc-muted yx-prc-small">Raw marks (test writers only)</span>
            <strong className="yx-prc-mono">{r.score != null && r.maxScore != null ? `${r.score} / ${r.maxScore}` : '—'}</strong>
          </div>
        ) : (
          <div className="yx-prc-box">
            <span className="yx-prc-muted yx-prc-small">Raw marks</span>
            <span className="yx-prc-small">Not shown to recruiters. Compare candidates on the score.</span>
          </div>
        )}
      </div>
      {r.sections.length > 0 && (
        <BarChart title="Sections" orientation="horizontal" categories={r.sections.map((s) => s.title)} series={[{ name: 'Score %', values: r.sections.map((s) => Math.round(s.percentage ?? 0)) }]} max={100} valueLabels />
      )}
      {pct != null && <Meter value={pct} max={100} label={`Score against pass mark ${live.passMark}`} warnAt={live.passMark} />}
      </FillBody>
      </FillPage>
    </PrcFrame>
  );
}
