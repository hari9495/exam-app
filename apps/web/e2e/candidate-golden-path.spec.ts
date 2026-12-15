import { test, expect } from '@playwright/test';
import { Staff, agreeToConsent, attemptFor, fakeCamera, startTest } from './fixtures/exam-api';

// The candidate's path (W-020 flow): the link opens the consent first; Ready to start offers an optional practice and
// Start test. The staff side is set up through the API (fixtures/exam-api.ts).

test('candidate redeems an invitation, takes the test, and submits', async ({ page, request }) => {
  const staff = await Staff.signIn(request);
  const stamp = Date.now();
  const q = await staff.question('What is the capital of France?', ['Paris', 'London']);
  const title = `Candidate Path Exam ${stamp}`;
  const examId = await staff.publishedTest(title, [q]);
  const { token } = await staff.invite(examId, 'Candidate Path Person', `candidate-path-${stamp}@example.com`);

  await fakeCamera(page);
  await page.goto(`/start?token=${token}`);
  await agreeToConsent(page);
  await expect(page.getByText(title).first()).toBeVisible();
  await startTest(page);
  await expect(page).toHaveURL(/\/exam$/);

  await expect(page.getByText('What is the capital of France?')).toBeVisible();
  await page.getByRole('radio', { name: /Paris/ }).check();
  await page.getByRole('checkbox', { name: 'Mark for review' }).check();
  await expect(page.getByRole('checkbox', { name: 'Mark for review' })).toBeChecked();

  await page.getByRole('button', { name: /^Finish/ }).first().click();
  const finish = page.getByRole('dialog', { name: 'Finish the test?' });
  await expect(finish.getByText(/1 question still marked for review/)).toBeVisible();
  await finish.getByRole('button', { name: 'Finish test' }).click();
  await expect(page).toHaveURL(/\/submitted$/);
  await expect(page.getByRole('heading', { name: /submitted/i }).first()).toBeVisible();
});

test('a candidate who does not agree to the consent cannot reach Ready to start', async ({ page, request }) => {
  const staff = await Staff.signIn(request);
  const stamp = Date.now();
  const q = await staff.question('Consent path: 2 + 2?', ['4', '5']);
  const examId = await staff.publishedTest(`Consent Path Exam ${stamp}`, [q]);
  const { token } = await staff.invite(examId, 'Consent Path Person', `consent-path-${stamp}@example.com`);

  await fakeCamera(page);
  await page.goto(`/start?token=${token}`);
  await expect(page).toHaveURL(/\/welcome$/);
  // Nothing ticked: Agree stays clickable (no disabled confirm buttons) and says what is missing, in place.
  await page.getByRole('button', { name: 'Agree and continue' }).click();
  await expect(page.getByRole('heading', { name: 'Ready to start' })).not.toBeVisible();
  await expect(page.getByRole('button', { name: 'Start test' })).not.toBeVisible();
});

test('candidate sees the paused view when the proctor pauses, and the blocked view when the test is blocked', async ({ page, request }) => {
  const staff = await Staff.signIn(request);
  const stamp = Date.now();
  const q = await staff.question('Pause path: 2 + 2?', ['4', '5']);
  const examId = await staff.publishedTest(`Pause Path Exam ${stamp}`, [q]);
  const { token } = await staff.invite(examId, 'Pause Path Person', `pause-path-${stamp}@example.com`);

  await fakeCamera(page);
  let blocked = false;
  // A block comes from repeated violations; the camera here is fake, so the server's answer is changed instead.
  await page.route('**/attempt/current', async (route) => {
    if (route.request().method() !== 'GET' || !blocked) return route.continue();
    const response = await route.fetch();
    const body = await response.json();
    if ('status' in body) Object.assign(body, { status: 'blocked', webcamViolationCount: 3 });
    await route.fulfill({ response, json: body });
  });
  await page.goto(`/start?token=${token}`);
  await agreeToConsent(page);
  await startTest(page);
  await expect(page).toHaveURL(/\/exam$/);
  const attemptId = await attemptFor(examId);

  await staff.call('POST', `/attempts/${attemptId}/pause`, { reason: 'Checking the room', message: 'Please wait a moment' });
  await expect(page.getByText('Your test is paused').first()).toBeVisible({ timeout: 40_000 });
  await expect(page.getByText(/Please wait a moment/).first()).toBeVisible();

  await staff.call('POST', `/attempts/${attemptId}/resume`, { reason: 'Room is fine' });
  blocked = true;
  await page.reload();
  await expect(page.getByText(/A recruiter needs to unblock your session/).first()).toBeVisible({ timeout: 40_000 });
});
