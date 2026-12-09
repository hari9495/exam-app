import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';

// Set-up for the candidate walk-throughs (W-022 item 2): the staff side is made through the API, as the old console
// pages these specs once clicked through are retired. What the candidate sees is still driven page by page.

export const API_BASE = process.env.E2E_API_BASE ?? 'http://localhost:3001/api/v1';
export const RECRUITER_EMAIL = process.env.E2E_RECRUITER_EMAIL ?? 'recruiter@demo-org.test';
export const RECRUITER_PASSWORD = process.env.E2E_RECRUITER_PASSWORD ?? 'Passw0rd!2026';
export const ORG_SLUG = process.env.E2E_ORG_SLUG ?? 'demo-org';

function databaseUrl(): string {
  if (process.env.E2E_DATABASE_URL) return process.env.E2E_DATABASE_URL;
  const env = readFileSync(join(__dirname, '../../../api/.env'), 'utf8');
  const line = env.split(/\r?\n/).find((l) => l.startsWith('MIGRATION_DATABASE_URL=')) ?? env.split(/\r?\n/).find((l) => l.startsWith('DATABASE_URL='));
  if (!line) throw new Error('Set E2E_DATABASE_URL or DATABASE_URL in apps/api/.env');
  return line.slice(line.indexOf('=') + 1).replace(/^"|"$/g, '');
}

let prisma: PrismaClient | null = null;
const db = () => (prisma ??= new PrismaClient({ datasources: { db: { url: databaseUrl() } } }));

/** The newest attempt on a test (no staff list gives its id directly). */
export async function attemptFor(examId: string): Promise<string> {
  const rows = await db().$transaction([
    db().$executeRaw`SELECT set_config('app.is_super_admin', 'on', true)`,
    db().$queryRaw<{ id: string }[]>`SELECT id::text FROM attempts WHERE exam_id = ${examId}::uuid ORDER BY started_at DESC NULLS LAST LIMIT 1`,
  ]);
  const id = (rows[1] as { id: string }[])[0]?.id;
  if (!id) throw new Error(`no attempt on ${examId}`);
  return id;
}

/** The invitations a person has on a test (a walk-in registration makes one). */
export async function invitationsFor(examId: string, email: string): Promise<string[]> {
  const rows = await db().$transaction([
    db().$executeRaw`SELECT set_config('app.is_super_admin', 'on', true)`,
    db().$queryRaw<{ id: string }[]>`SELECT i.id::text FROM invitations i JOIN candidates c ON c.id = i.candidate_id WHERE i.exam_id = ${examId}::uuid AND lower(c.email) = lower(${email})`,
  ]);
  return (rows[1] as { id: string }[]).map((r) => r.id);
}

/**
 * A walk-in's link goes only by email (the database keeps its hash, answer 3201). In place of opening that email, give
 * the invitation a new link this test knows, as "resend the link" does.
 */
export async function newLinkFor(invitationId: string): Promise<string> {
  const raw = randomBytes(24).toString('base64url');
  await db().$transaction([
    db().$executeRaw`SELECT set_config('app.is_super_admin', 'on', true)`,
    db().$executeRaw`UPDATE invitations SET token = ${createHash('sha256').update(raw).digest('hex')} WHERE id = ${invitationId}::uuid`,
  ]);
  return raw;
}

export class Staff {
  constructor(private readonly request: APIRequestContext, readonly token: string) {}

  static async signIn(request: APIRequestContext, email = RECRUITER_EMAIL, password = RECRUITER_PASSWORD, organizationSlug = ORG_SLUG): Promise<Staff> {
    const r = await request.post(`${API_BASE}/auth/staff/login`, { data: { organizationSlug, email, password } });
    expect(r.ok(), `staff sign-in for ${email}: ${r.status()}`).toBeTruthy();
    return new Staff(request, (await r.json()).accessToken);
  }

  /** Any call as this person; returns the status and the parsed body. */
  async raw(method: string, path: string, data?: unknown): Promise<{ status: number; body: any }> {
    const r = await this.request.fetch(`${API_BASE}${path}`, { method, data, headers: { Authorization: `Bearer ${this.token}` } });
    const text = await r.text();
    return { status: r.status(), body: text ? JSON.parse(text) : null };
  }

  async call(method: string, path: string, data?: unknown): Promise<any> {
    const { status, body } = await this.raw(method, path, data);
    expect(status, `${method} ${path}: ${JSON.stringify(body)?.slice(0, 300)}`).toBeLessThan(300);
    return body;
  }

  /**
   * A single-answer question that tests may use. A question becomes usable only when a second person approves it in
   * the question bank (answer 2121); that review is not what these walk-throughs check, so it is marked approved here.
   */
  async question(text: string, options: string[], correct = 0, marks = 5): Promise<string> {
    return this.approvedQuestion({ type: 'single_mcq', text, difficulty: 'easy', marks, options: options.map((o, i) => ({ text: o, isCorrect: i === correct })) });
  }

  /** Any question body (code, essay…), made usable the same way. */
  async approvedQuestion(body: Record<string, unknown>): Promise<string> {
    const q = await this.call('POST', '/questions', { difficulty: 'easy', options: [], ...body });
    await this.approve(q.id);
    return q.id;
  }

  async approve(questionId: string): Promise<void> {
    await db().$transaction([
      db().$executeRaw`SELECT set_config('app.is_super_admin', 'on', true)`,
      db().$executeRaw`UPDATE questions SET status = 'active', last_approved_at = now() WHERE id = ${questionId}::uuid AND status = 'draft'`,
    ]);
  }

  /** A published test with one section holding the questions; `settings` go on the test before it is published. */
  async publishedTest(title: string, questionIds: string[], settings: Record<string, unknown> = {}, section = 'Section One'): Promise<string> {
    // Camera off unless a spec asks for it: CI serves a production build, where the page's e2e switch for the webcam
    // monitor is compiled out (so a candidate cannot use it), and the fake camera then reads as "face not visible".
    const exam = await this.call('POST', '/exams', { title, webcamProctoringEnabled: false, ...settings });
    const s = await this.call('POST', `/exams/${exam.id}/sections`, { title: section });
    await this.call('PUT', `/exams/${exam.id}/sections/${s.id}/questions`, { questionIds });
    await this.call('POST', `/exams/${exam.id}/publish`);
    return exam.id;
  }

  /** A published test's details change only while it is unpublished: unpublish, change, publish again. */
  async editPublished(examId: string, title: string, patch: Record<string, unknown>): Promise<void> {
    await this.call('POST', `/exams/${examId}/unpublish`);
    await this.call('PATCH', `/exams/${examId}`, { title, ...patch });
    await this.call('POST', `/exams/${examId}/publish`);
  }

  /** Adds a candidate and invites them; returns the invitation's link token and id. */
  async invite(examId: string, name: string, email: string): Promise<{ token: string; invitationId: string; candidateId: string }> {
    const c = await this.call('POST', '/candidates', { email, name });
    const inv = await this.call('POST', `/exams/${examId}/invitations`, { candidateIds: [c.id] });
    return { token: inv.created[0].token, invitationId: inv.created[0].id ?? inv.created[0].invitationId, candidateId: c.id };
  }
}

/** A camera that always answers, and no webcam monitor (a fake stream is not a real MediaStream). */
export async function fakeCamera(page: Page): Promise<void> {
  await page.addInitScript(() => {
    // Real Chromium exposes navigator.mediaDevices as a non-configurable accessor: defineProperty is needed.
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia: async () => ({ getTracks: () => [{ stop: () => undefined }] }) },
      configurable: true,
    });
    (window as unknown as { __DISABLE_WEBCAM_MONITOR__?: boolean }).__DISABLE_WEBCAM_MONITOR__ = true;
  });
}

/** The consent comes first (W-020): tick every box it asks for, then Agree and continue, to Ready to start. */
export async function agreeToConsent(page: Page): Promise<void> {
  await expect(page).toHaveURL(/\/welcome$/);
  const agree = page.getByRole('button', { name: 'Agree and continue' });
  await agree.waitFor({ timeout: 30_000 });
  for (const box of await page.getByRole('checkbox').all()) if (!(await box.isChecked())) await box.check();
  await agree.click();
  await expect(page.getByRole('heading', { name: 'Ready to start' })).toBeVisible();
}

/** From Ready to start: turn the camera on when the test watches it, then Start test. Practice is optional and skipped. */
export async function startTest(page: Page): Promise<void> {
  const camera = page.getByRole('button', { name: 'Turn on camera' });
  const start = page.getByRole('button', { name: 'Start test' });
  await camera.or(start).first().waitFor();
  if (await camera.isVisible()) await camera.click();
  await start.click();
}

/** Stands in for repeated flags: the runtime blocks an attempt after too many (W-022b e2e). */
export async function blockAttempt(attemptId: string): Promise<void> {
  await db().$transaction([
    db().$executeRaw`SELECT set_config('app.is_super_admin', 'on', true)`,
    db().$executeRaw`UPDATE attempts SET status = 'blocked', paused_at = now() WHERE id = ${attemptId}::uuid`,
  ]);
}

/** An attempt's status and whether it is excused from proctoring. */
export async function attemptState(attemptId: string): Promise<{ status: string; bypassed: boolean }> {
  const rows = await db().$transaction([
    db().$executeRaw`SELECT set_config('app.is_super_admin', 'on', true)`,
    db().$queryRaw<{ status: string; bypassed: boolean }[]>`SELECT status::text, (proctoring_bypassed_at IS NOT NULL) AS bypassed FROM attempts WHERE id = ${attemptId}::uuid`,
  ]);
  return (rows[1] as { status: string; bypassed: boolean }[])[0]!;
}

/** The audit rows of one action on one attempt (newest first). */
export async function auditOf(action: string, entityId: string): Promise<{ metadata: unknown }[]> {
  const rows = await db().$transaction([
    db().$executeRaw`SELECT set_config('app.is_super_admin', 'on', true)`,
    db().$queryRaw<{ metadata: unknown }[]>`SELECT metadata_json AS metadata FROM audit_logs WHERE action = ${action} AND entity_id = ${entityId} ORDER BY created_at DESC`,
  ]);
  return rows[1] as { metadata: unknown }[];
}

/** Opens a page on a phone; the first phone visit shows a one-time "Add to home screen" step, passed here. */
export async function openOnPhone(page: Page, url: string): Promise<void> {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(url);
  const once = page.getByRole('button', { name: 'Go to Home' });
  if (await once.waitFor({ timeout: 10_000 }).then(() => true, () => false)) {
    await once.click();
    await page.goto(url);
  }
}

/**
 * Sets (or with null clears) a company-wide setting directly, for a spec that needs a company's choice; returns what
 * was there so the spec puts it back. Stands in for HR changing it in Settings.
 */
export async function setCompanySetting(orgSlug: string, key: string, value: string | null): Promise<string | null> {
  const rows = await db().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.is_super_admin', 'on', true)`;
    const org = (await tx.$queryRaw<{ id: string }[]>`SELECT id::text FROM organizations WHERE slug = ${orgSlug}`)[0]!.id;
    const before = await tx.$queryRaw<{ value: unknown }[]>`SELECT value FROM settings WHERE organization_id = ${org}::uuid AND key = ${key} AND scope_type = 'tenant'`;
    await tx.$executeRaw`DELETE FROM settings WHERE organization_id = ${org}::uuid AND key = ${key} AND scope_type = 'tenant'`;
    if (value !== null) await tx.$executeRaw`INSERT INTO settings (organization_id, scope_type, scope_id, key, value) VALUES (${org}::uuid, 'tenant', ${org}::uuid, ${key}, to_jsonb(${value}::text))`;
    return before;
  });
  const v = rows[0]?.value;
  return v === undefined ? null : String(v);
}
