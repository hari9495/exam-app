import { test, expect } from '@playwright/test';
import { API_BASE, ORG_SLUG, Staff, agreeToConsent, fakeCamera, invitationsFor, newLinkFor, startTest } from './fixtures/exam-api';

test('a walk-in candidate registers on the public page, then opens the consent and starts the test', async ({ page, request }) => {
  const staff = await Staff.signIn(request);
  const stamp = Date.now();
  const q = await staff.question('Walk-in test question: 2 + 2?', ['4', '5']);
  const title = `Walk-in E2E Exam ${stamp}`;
  const examId = await staff.publishedTest(title, [q]);
  await staff.call('PATCH', `/exams/${examId}/walk-in`, { walkInEnabled: true });

  await page.goto(`/walk-in/${ORG_SLUG}`);
  const email = `walk-in-${stamp}@example.com`;
  await page.getByLabel('First Name').fill('Walk');
  await page.getByLabel('Last Name').fill('In Person');
  await page.getByLabel('Email').fill(email);
  const exam = page.getByLabel('Exam', { exact: true });
  if (await exam.isVisible().catch(() => false)) await exam.selectOption({ label: title });
  const agree = page.getByRole('checkbox', { name: 'I have read and agree to the above.' });
  if (await agree.isVisible().catch(() => false)) await agree.check();
  await page.getByRole('button', { name: 'Email me my exam link' }).click();
  await expect(page.getByText(/Your exam link is on its way to/)).toBeVisible();

  const [invitationId] = await invitationsFor(examId, email);
  const token = await newLinkFor(invitationId);
  await fakeCamera(page);
  await page.goto(`/start?token=${token}`);
  await agreeToConsent(page);
  await expect(page.getByText(title).first()).toBeVisible();
  await startTest(page);
  await expect(page).toHaveURL(/\/exam$/);
  await expect(page.getByText('Walk-in test question: 2 + 2?')).toBeVisible();
});

test('registering twice with the same email for the same test keeps one invitation', async ({ request }) => {
  const staff = await Staff.signIn(request);
  const stamp = Date.now();
  const q = await staff.question('Walk-in resume question: 2 + 2?', ['4', '5']);
  const examId = await staff.publishedTest(`Walk-in Resume Exam ${stamp}`, [q]);
  await staff.call('PATCH', `/exams/${examId}/walk-in`, { walkInEnabled: true });
  const email = `resume-${stamp}@example.com`;
  for (let i = 0; i < 2; i++) {
    const r = await request.post(`${API_BASE}/public/walk-in/${ORG_SLUG}/register`, { data: { examId, name: 'Resume Person', email, consentAccepted: true } });
    expect(r.status()).toBeLessThan(300);
  }
  expect(await invitationsFor(examId, email)).toHaveLength(1);
});

test('a test that is not open for walk-ins cannot be registered for', async ({ request }) => {
  const staff = await Staff.signIn(request);
  const stamp = Date.now();
  const q = await staff.question('Walk-in closed question: 2 + 2?', ['4', '5']);
  const examId = await staff.publishedTest(`Walk-in Closed Exam ${stamp}`, [q]);
  const email = `closed-${stamp}@example.com`;
  const r = await request.post(`${API_BASE}/public/walk-in/${ORG_SLUG}/register`, { data: { examId, name: 'Closed Person', email, consentAccepted: true } });
  expect(r.status()).toBeGreaterThanOrEqual(400);
  expect(await invitationsFor(examId, email)).toHaveLength(0);
});
