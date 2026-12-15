import { test, expect } from '@playwright/test';
import { signIn } from './fixtures/sign-in';
import { RECRUITER_EMAIL, RECRUITER_PASSWORD, Staff, agreeToConsent, fakeCamera, startTest } from './fixtures/exam-api';

test('the live console shows a candidate as they start, and only the candidates of that test', async ({ page, browser, request }) => {
  const staff = await Staff.signIn(request);
  const stamp = Date.now();
  const q = await staff.question('Live path: 2 + 2?', ['4', '5']);
  const examId = await staff.publishedTest(`Live Path Exam ${stamp}`, [q]);
  const other = await staff.publishedTest(`Live Path Other Exam ${stamp}`, [q]);
  const { token } = await staff.invite(examId, 'Live Path Candidate', `live-path-${stamp}@example.com`);
  const elsewhere = await staff.invite(other, 'Other Test Candidate', `live-other-${stamp}@example.com`);

  await signIn(page, RECRUITER_EMAIL, RECRUITER_PASSWORD);
  await page.goto(`/yx/hiring/assessments/tests/${examId}/live`);
  await expect(page.getByRole('heading', { name: 'Live console' })).toBeVisible();
  await expect(page.getByText('No candidates in this test yet.')).toBeVisible();

  for (const [t, name] of [[token, 'Live Path Candidate'], [elsewhere.token, 'Other Test Candidate']] as const) {
    const context = await browser.newContext();
    const candidate = await context.newPage();
    await fakeCamera(candidate);
    await candidate.goto(`/start?token=${t}`);
    await agreeToConsent(candidate);
    await startTest(candidate);
    await expect(candidate).toHaveURL(/\/exam$/);
    await context.close();
    void name;
  }

  await expect(page.getByText('Live Path Candidate').first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Other Test Candidate')).toHaveCount(0);
});
