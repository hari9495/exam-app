import { test, expect } from '@playwright/test';
import { Staff, agreeToConsent, attemptFor, fakeCamera, startTest } from './fixtures/exam-api';

/** A code question needs a code runner with the language installed; without one these tests cannot run. */
async function codeQuestion(staff: Staff, body: Record<string, unknown>): Promise<string> {
  const r = await staff.raw('POST', '/questions', { difficulty: 'easy', options: [], ...body });
  // 400: the runner lacks the language; 503: there is no runner at all (CI has none).
  test.skip((r.status === 400 && /Unsupported language/.test(JSON.stringify(r.body))) || r.status === 503, `The code runner here cannot run ${(body.allowedLanguages as string[]).join('/')}`);
  expect(r.status, JSON.stringify(r.body)).toBeLessThan(300);
  await staff.approve(r.body.id);
  return r.body.id;
}

test('a candidate writes, runs and submits code, and the marker grades it', async ({ page, request }) => {
  const staff = await Staff.signIn(request);
  const stamp = Date.now();
  const q = await codeQuestion(staff, { type: 'code', text: 'Write a function that reverses a string.', marks: 10, languageMode: 'fixed', allowedLanguages: ['javascript'], starterCode: 'function reverse(str) {\n  \n}' });
  const examId = await staff.publishedTest(`Code Path Exam ${stamp}`, [q]);
  const { token } = await staff.invite(examId, 'Code Path Candidate', `code-path-${stamp}@example.com`);

  await fakeCamera(page);
  await page.goto(`/start?token=${token}`);
  await agreeToConsent(page);
  await startTest(page);
  await expect(page).toHaveURL(/\/exam$/);
  await expect(page.getByText('Write a function that reverses a string.')).toBeVisible();

  await page.locator('.monaco-editor .view-lines').first().click();
  await page.keyboard.press('ControlOrMeta+A');
  const saved = page.waitForResponse((r) => r.url().includes('/attempt/answer') && r.request().method() === 'POST');
  await page.keyboard.insertText('function reverse(str) {\n  return str.split("").reverse().join("");\n}');
  await saved;
  await page.getByRole('button', { name: 'Run' }).click();
  await expect(page.getByText(/Exit code:|Couldn't run your code right now/).first()).toBeVisible({ timeout: 15_000 });

  await page.getByRole('button', { name: /^Finish/ }).first().click();
  await page.getByRole('dialog', { name: 'Finish the test?' }).getByRole('button', { name: 'Finish test' }).click();
  await expect(page).toHaveURL(/\/submitted$/);

  // Code is marked by a person; finishing the marking also asks for the marker's second factor, which test accounts lack.
  const attemptId = await attemptFor(examId);
  await staff.call('POST', `/attempts/${attemptId}/answers/${q}/grade`, { marksAwarded: 9, feedback: 'Works; mind empty strings.' });
  const over = await staff.raw('POST', `/attempts/${attemptId}/answers/${q}/grade`, { marksAwarded: 11 });
  expect(over.status).toBe(400);
});

test('a candidate must pick a language for a multi-language question before the editor appears', async ({ page, request }) => {
  const staff = await Staff.signIn(request);
  const stamp = Date.now();
  const text = 'Print the word hello in whichever language you pick.';
  const q = await codeQuestion(staff, { type: 'code', text, marks: 10, languageMode: 'fixed', allowedLanguages: ['javascript', 'python'] });
  const examId = await staff.publishedTest(`Multi-Lang Exam ${stamp}`, [q]);
  const { token } = await staff.invite(examId, 'Multi Lang Candidate', `multi-lang-${stamp}@example.com`);

  await fakeCamera(page);
  await page.goto(`/start?token=${token}`);
  await agreeToConsent(page);
  await startTest(page);
  await expect(page).toHaveURL(/\/exam$/);
  await expect(page.getByText(text)).toBeVisible();
  await expect(page.locator('.monaco-editor')).toHaveCount(0);
  const language = page.getByLabel('Choose a language before you start');
  await expect(language).toBeVisible();
  await language.selectOption('python');
  await expect(page.locator('.monaco-editor')).toBeVisible();
});
