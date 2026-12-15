import { test, expect, type Page } from '@playwright/test';
import { signIn } from './fixtures/sign-in';
import { RECRUITER_EMAIL, RECRUITER_PASSWORD, Staff, agreeToConsent, fakeCamera, startTest } from './fixtures/exam-api';

const PANEL_EMAIL = process.env.E2E_PANEL_EMAIL ?? 'panel@demo-org.test';
const PANEL_PASSWORD = process.env.E2E_PANEL_PASSWORD ?? 'Passw0rd!2026';

async function takeTest(page: Page, token: string, question: string) {
  await page.context().clearCookies();
  await fakeCamera(page);
  await page.goto(`/start?token=${token}`);
  await agreeToConsent(page);
  await startTest(page);
  await expect(page).toHaveURL(/\/exam$/);
  await expect(page.getByText(question)).toBeVisible();
  await page.getByRole('radio', { name: /^4/ }).check();
  await page.getByRole('button', { name: /^Finish/ }).first().click();
  await page.getByRole('dialog', { name: 'Finish the test?' }).getByRole('button', { name: 'Finish test' }).click();
  await expect(page).toHaveURL(/\/submitted$/);
}

test('a results reader sees who took a test, compares two people, and exports; a panel member not on its job sees no one', async ({ page, request }) => {
  const staff = await Staff.signIn(request);
  const stamp = Date.now();
  const question = 'Panel path: 2 + 2?';
  const q = await staff.question(question, ['4', '5']);
  const title = `Panel Path Exam ${stamp}`;
  const examId = await staff.publishedTest(title, [q]);
  const a = await staff.invite(examId, 'Panel Path Candidate One', `panel-path-a-${stamp}@example.com`);
  const b = await staff.invite(examId, 'Panel Path Candidate Two', `panel-path-b-${stamp}@example.com`);
  await takeTest(page, a.token, question);
  await takeTest(page, b.token, question);

  await page.context().clearCookies();
  await signIn(page, RECRUITER_EMAIL, RECRUITER_PASSWORD);
  await page.goto(`/yx/hiring/assessments/results?test=${examId}`);
  const table = page.getByRole('table', { name: 'Results' });
  await expect(table.getByText('Panel Path Candidate One')).toBeVisible({ timeout: 20_000 });
  await expect(table.getByText('Panel Path Candidate Two')).toBeVisible();

  await table.getByRole('row', { name: /Panel Path Candidate One/ }).getByRole('checkbox').check();
  await table.getByRole('row', { name: /Panel Path Candidate Two/ }).getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Compare 2' }).click();
  const compare = page.getByRole('dialog', { name: 'Compare candidates' });
  await expect(compare.getByRole('row', { name: /^Score Panel Path Candidate One .* Panel Path Candidate Two / })).toBeVisible();
  await page.keyboard.press('Escape');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export' }).click();
  await page.getByRole('menuitem', { name: 'CSV' }).click();
  await download;

  // Results are scoped to the reader's own jobs: a panel member not on this test's job sees no one.
  await page.context().clearCookies();
  await signIn(page, PANEL_EMAIL, PANEL_PASSWORD);
  await page.goto(`/yx/hiring/assessments/results?test=${examId}`);
  await expect(page.getByRole('table', { name: 'Results' })).toBeVisible();
  await expect(page.getByText('No one has taken this test yet.')).toBeVisible();
  await expect(page.getByText('Panel Path Candidate One')).toHaveCount(0);
});

test('a person who does not read results is told so, and sees no rows', async ({ page }) => {
  await signIn(page, 'arjun@demo-org.test', PANEL_PASSWORD);
  await page.goto('/yx/hiring/assessments/results');
  await expect(page.getByText(/test results/i).first()).toBeVisible();
  await expect(page.getByRole('table', { name: 'Results' })).toHaveCount(0);
});
