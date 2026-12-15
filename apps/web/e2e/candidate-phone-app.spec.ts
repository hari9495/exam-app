import { test, expect, type Page } from '@playwright/test';
import { Staff, fakeCamera } from './fixtures/exam-api';

// Answer 3336 (PRC-31): on a phone the candidate's own pages show the candidate app (the phone frame around the live
// candidate screens). A test that records the screen or needs the lockdown browser is laptop only there.
test.use({ viewport: { width: 390, height: 844 } });

async function inviteAll(staff: Staff, stamp: number) {
  const q = await staff.question('Phone app e2e question?', ['Right', 'Wrong'], 0, 5);
  const plain = await staff.publishedTest(`Phone plain ${stamp}`, [q], { durationMinutes: 30 });
  const capture = await staff.publishedTest(`Phone capture ${stamp}`, [q], { durationMinutes: 30, enableAntiCheating: true, screenCaptureEnabled: true });
  const seb = await staff.publishedTest(`Phone SEB ${stamp}`, [q], { durationMinutes: 30, lockdownRequired: true });
  const c = await staff.call('POST', '/candidates', { email: `phone-app-${stamp}@example.com`, name: 'Phone App Person' });
  const token = async (examId: string): Promise<string> => (await staff.call('POST', `/exams/${examId}/invitations`, { candidateIds: [c.id] })).created[0].token;
  return { plain: await token(plain), capture: await token(capture), seb: await token(seb) };
}

async function myTestsFrom(page: Page, token: string) {
  await page.goto(`/start?token=${token}`);
  await expect(page).toHaveURL(/\/welcome$/);
  await page.goto('/my-tests');
  await expect(page.locator('.yx-phone')).toBeVisible();
}

test('on a phone My tests is the candidate app with the real test; a screen-capture or lockdown test is laptop only', async ({ page, request }) => {
  const staff = await Staff.signIn(request);
  const stamp = Date.now();
  const tokens = await inviteAll(staff, stamp);
  await fakeCamera(page);

  // Positive: the plain test is open, so the readiness check is one tap and the test is listed.
  await myTestsFrom(page, tokens.plain);
  await expect(page.getByText(`Phone plain ${stamp}`).first()).toBeVisible();
  await expect(page.getByText('Laptop only')).toHaveCount(0);
  await page.getByRole('button', { name: 'Run readiness check' }).click();
  await expect(page).toHaveURL(/\/readiness$/);
  await expect(page.locator('.yx-phone')).toBeVisible();

  // Negative: each laptop-only test says so and offers no way to start it on the phone.
  for (const [key, title] of [['capture', `Phone capture ${stamp}`], ['seb', `Phone SEB ${stamp}`]] as const) {
    await myTestsFrom(page, tokens[key]);
    const card = page.locator('.yx-card', { hasText: 'Laptop only' });
    await expect(card).toContainText(title);
    await expect(card).toContainText("can't be taken on a phone");
    await expect(page.getByRole('button', { name: 'Run readiness check' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Start/ })).toHaveCount(0);
  }

  // The privacy page fits the phone's width: no sideways scroll.
  await page.goto('/privacy');
  await expect(page.locator('.yx-phone')).toBeVisible();
  const over = await page.evaluate(() => document.scrollingElement!.scrollWidth - document.scrollingElement!.clientWidth);
  expect(over, 'the privacy page scrolls sideways at 390 px').toBeLessThanOrEqual(1);
});
