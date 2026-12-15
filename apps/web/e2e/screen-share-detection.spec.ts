import { test, expect } from '@playwright/test';
import { signIn } from './fixtures/sign-in';
import { RECRUITER_EMAIL, RECRUITER_PASSWORD, Staff, agreeToConsent, startTest } from './fixtures/exam-api';

test('a second display stops the start, and a display added mid-test raises a live flag', async ({ page, browser, request }) => {
  const staff = await Staff.signIn(request);
  const stamp = Date.now();
  const q = await staff.question('Screen path: 2 + 2?', ['4', '5']);
  const examId = await staff.publishedTest(`Screen Detection Exam ${stamp}`, [q]);
  const { token } = await staff.invite(examId, 'Screen Path Candidate', `screen-path-${stamp}@example.com`);

  const context = await browser.newContext();
  const candidate = await context.newPage();
  await candidate.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: async () => ({ getTracks: () => [{ stop: () => undefined }] }) }, configurable: true });
    const w = window as unknown as { __DISABLE_WEBCAM_MONITOR__?: boolean; __MOCK_IS_EXTENDED__?: boolean };
    w.__DISABLE_WEBCAM_MONITOR__ = true;
    w.__MOCK_IS_EXTENDED__ = true;
    Object.defineProperty(window.screen, 'isExtended', { get: () => w.__MOCK_IS_EXTENDED__, configurable: true });
  });
  await candidate.goto(`/start?token=${token}`);
  await agreeToConsent(candidate);
  await startTest(candidate);
  await expect(candidate.getByText('Please disconnect additional displays before starting the test.')).toBeVisible();
  await expect(candidate).toHaveURL(/\/welcome$/);

  await candidate.evaluate(() => ((window as unknown as { __MOCK_IS_EXTENDED__?: boolean }).__MOCK_IS_EXTENDED__ = false));
  await candidate.getByRole('button', { name: 'Start test' }).click();
  await expect(candidate).toHaveURL(/\/exam$/);
  await expect(candidate.getByText('Screen path: 2 + 2?')).toBeVisible();

  await signIn(page, RECRUITER_EMAIL, RECRUITER_PASSWORD);
  await page.goto(`/yx/hiring/assessments/tests/${examId}/live`);
  await expect(page.getByText('Screen Path Candidate').first()).toBeVisible({ timeout: 20_000 });
  await candidate.evaluate(() => ((window as unknown as { __MOCK_IS_EXTENDED__?: boolean }).__MOCK_IS_EXTENDED__ = true));
  await page.getByText('Screen Path Candidate').first().click();
  await expect(page.getByText(/multi monitor detected/i).first()).toBeVisible({ timeout: 30_000 });
  await context.close();
});
