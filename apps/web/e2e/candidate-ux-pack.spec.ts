import { test, expect } from '@playwright/test';
import { Staff, agreeToConsent, fakeCamera, startTest } from './fixtures/exam-api';

test('a candidate with +50% extra time gets more time than the test length, and sees a section breakdown after submitting', async ({ page, request }) => {
  const staff = await Staff.signIn(request);
  const stamp = Date.now();
  const q = await staff.question('UX pack e2e question?', ['Correct', 'Wrong'], 0, 10);
  const examId = await staff.publishedTest(`UX Pack Exam ${stamp}`, [q], { durationMinutes: 60, feedbackVisibility: 'breakdown' });
  const { token, invitationId } = await staff.invite(examId, 'UX Pack Person', `ux-pack-${stamp}@example.com`);
  await staff.call('POST', `/invitations/${invitationId}/accommodation`, { extraTimePercent: 50 });

  await fakeCamera(page);
  await page.goto(`/start?token=${token}`);
  await agreeToConsent(page);
  await expect(page.getByText('Section One').first()).toBeVisible();
  // Listen before the click that loads /exam, so the first answer is not missed.
  const current = page.waitForResponse((r) => r.url().includes('/attempt/current') && r.request().method() === 'GET' && page.url().includes('/exam'));
  await startTest(page);
  await expect(page).toHaveURL(/\/exam$/);
  expect((await (await current).json()).remainingSeconds).toBeGreaterThan(3600);

  await page.getByRole('radio', { name: /Correct/ }).check();
  await page.getByRole('button', { name: /^Finish/ }).first().click();
  await page.getByRole('dialog', { name: 'Finish the test?' }).getByRole('button', { name: 'Finish test' }).click();
  await expect(page).toHaveURL(/\/submitted$/);
  await page.getByRole('link', { name: 'See your result' }).click();
  await expect(page.getByRole('heading', { name: 'Your result' })).toBeVisible();
  await expect(page.getByRole('definition').filter({ hasText: '10 of 10' })).toBeVisible();
  await expect(page.getByRole('term').filter({ hasText: 'Section One' })).toBeVisible();
});

test('without extra time the candidate gets no more than the test length', async ({ page, request }) => {
  const staff = await Staff.signIn(request);
  const stamp = Date.now();
  const q = await staff.question('UX pack plain question?', ['Correct', 'Wrong'], 0, 10);
  const examId = await staff.publishedTest(`UX Pack Plain Exam ${stamp}`, [q], { durationMinutes: 60 });
  const { token } = await staff.invite(examId, 'UX Plain Person', `ux-plain-${stamp}@example.com`);

  await fakeCamera(page);
  await page.goto(`/start?token=${token}`);
  await agreeToConsent(page);
  const current = page.waitForResponse((r) => r.url().includes('/attempt/current') && r.request().method() === 'GET' && page.url().includes('/exam'));
  await startTest(page);
  await expect(page).toHaveURL(/\/exam$/);
  expect((await (await current).json()).remainingSeconds).toBeLessThanOrEqual(3600);
});
