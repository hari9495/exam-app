import { test, expect } from '@playwright/test';
import { signIn } from './fixtures/sign-in';
import { stepUp } from './fixtures/time-db';
import { RECRUITER_EMAIL, RECRUITER_PASSWORD, Staff, agreeToConsent, attemptFor, attemptState, auditOf, blockAttempt, fakeCamera, openOnPhone, startTest } from './fixtures/exam-api';

// W-022b: the live console unblocks a blocked attempt and excuses one candidate from proctoring, each with a reason
// the audit log keeps and the second factor; people without the live-console keys are refused (403).
const EMPLOYEE_EMAIL = process.env.E2E_EMPLOYEE_EMAIL ?? 'arjun@demo-org.test';
const EMPLOYEE_PASSWORD = process.env.E2E_PANEL_PASSWORD ?? 'Passw0rd!2026';

test('a recruiter unblocks a blocked candidate and excuses another from proctoring, each with a reason', async ({ page, browser, request }) => {
  test.setTimeout(240_000);
  const staff = await Staff.signIn(request);
  const stamp = Date.now();
  const q = await staff.question('Unblock path: 3 + 3?', ['6', '7']);
  const examId = await staff.publishedTest(`Unblock Path Exam ${stamp}`, [q]);
  const one = await staff.invite(examId, 'Blocked Path Candidate', `unblock-path-${stamp}@example.com`);
  const context = await browser.newContext();
  const candidate = await context.newPage();
  await fakeCamera(candidate);
  await candidate.goto(`/start?token=${one.token}`);
  await agreeToConsent(candidate);
  await startTest(candidate);
  await expect(candidate).toHaveURL(/\/exam$/);
  const attemptId = await attemptFor(examId);
  await blockAttempt(attemptId);

  await signIn(page, RECRUITER_EMAIL, RECRUITER_PASSWORD);
  await stepUp(RECRUITER_EMAIL);
  await page.goto(`/yx/hiring/assessments/tests/${examId}/live`);
  await page.getByRole('button', { name: /^Blocked Path Candidate,/ }).click();
  await expect(page.getByText('Blocked after repeated flags')).toBeVisible();
  await page.getByRole('button', { name: 'Unblock' }).click();
  const dialog = page.getByRole('dialog', { name: 'Unblock Blocked Path Candidate?' });
  await dialog.getByRole('button', { name: 'Unblock' }).click();
  await expect(dialog.getByText(/at least 10 characters/)).toBeVisible();
  await dialog.getByLabel(/^Reason/).fill('Camera glitch, checked the frames.');
  await dialog.getByRole('button', { name: 'Unblock' }).click();
  await expect(page.getByText('Blocked Path Candidate unblocked.').first()).toBeVisible();
  await expect.poll(async () => (await attemptState(attemptId)).status).toBe('in_progress');
  expect(JSON.stringify(await auditOf('attempt.unblock', attemptId))).toContain('Camera glitch, checked the frames.');

  await page.getByRole('button', { name: 'Excuse from proctoring' }).click();
  const excuse = page.getByRole('dialog', { name: 'Excuse Blocked Path Candidate from proctoring?' });
  await excuse.getByLabel(/^Reason/).fill('Medical device sets off the camera.');
  await excuse.getByRole('button', { name: 'Excuse from proctoring' }).click();
  await expect(page.getByText('Blocked Path Candidate excused from proctoring.').first()).toBeVisible();
  await expect.poll(async () => (await attemptState(attemptId)).bypassed).toBe(true);
  expect(JSON.stringify(await auditOf('attempt.proctoring_bypassed', attemptId))).toContain('Medical device sets off the camera.');
  await page.screenshot({ path: '../../.builder-tmp/w022/console-desk.png' });
  await openOnPhone(page, page.url());
  await page.getByRole('button', { name: /^Blocked Path Candidate,/ }).click();
  await expect(page.getByText('Excused from proctoring')).toBeVisible();
  await page.waitForTimeout(800); // the drawer's open animation, so the shot is not caught mid-fade
  await page.screenshot({ path: '../../.builder-tmp/w022/console-phone.png' });
  await context.close();
});

test('negative: no reason or a person without the live-console keys gets nothing done (400 / 403)', async ({ request }) => {
  const staff = await Staff.signIn(request);
  await stepUp(RECRUITER_EMAIL);
  const fake = '00000000-0000-4000-8000-000000000000';
  const employee = await Staff.signIn(request, EMPLOYEE_EMAIL, EMPLOYEE_PASSWORD);
  expect((await employee.raw('POST', `/attempts/${fake}/unblock`, { reason: 'Camera glitch, checked the frames.' })).status).toBe(403);
  expect((await employee.raw('POST', `/attempts/${fake}/proctoring-bypass`, { reason: 'Medical device sets off the camera.' })).status).toBe(403);
  expect((await staff.raw('POST', `/attempts/${fake}/proctoring-bypass`, { reason: 'too short' })).status).toBe(400);
  expect((await staff.raw('POST', `/attempts/${fake}/unblock`, {})).status).toBe(400);
});
