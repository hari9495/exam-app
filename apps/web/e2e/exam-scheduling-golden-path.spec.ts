import { test, expect } from '@playwright/test';
import { Staff, agreeToConsent, fakeCamera, startTest } from './fixtures/exam-api';

test('a candidate cannot start before the window opens, and can once it is open', async ({ page, request }) => {
  test.setTimeout(150_000); // includes waiting out the 30 s attempt-preview poll
  const staff = await Staff.signIn(request);
  const stamp = Date.now();
  const q = await staff.question('What is 2 + 2?', ['4', '5'], 0, 10);
  const opens = new Date(Date.now() + 10 * 60_000).toISOString();
  const closes = new Date(Date.now() + 60 * 60_000).toISOString();
  const TITLE = `Scheduling Golden Path Exam ${stamp}`;
  const examId = await staff.publishedTest(TITLE, [q], { schedulingEnabled: true, availabilityWindowStart: opens, availabilityWindowEnd: closes });
  const { token } = await staff.invite(examId, 'Scheduling Candidate', `scheduling-golden-path-${stamp}@example.com`);

  await fakeCamera(page);
  await page.goto(`/start?token=${token}`);
  await agreeToConsent(page);
  await expect(page.getByText('Not open yet')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start test' })).not.toBeVisible();

  await staff.editPublished(examId, TITLE, { availabilityWindowStart: new Date(Date.now() - 60_000).toISOString() });
  await page.waitForTimeout(31_000);
  await page.reload();
  // A reload opens the consent again: agree, then the test can start.
  await agreeToConsent(page);
  await startTest(page);
  await expect(page).toHaveURL(/\/exam$/);
});
