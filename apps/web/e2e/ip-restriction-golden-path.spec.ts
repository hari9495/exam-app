import { test, expect } from '@playwright/test';
import { Staff, agreeToConsent } from './fixtures/exam-api';

test('a candidate on a network the test does not allow is stopped, and gets in once the restriction is cleared', async ({ page, request }) => {
  const staff = await Staff.signIn(request);
  const stamp = Date.now();
  const q = await staff.question('IP path: 2 + 2?', ['4', '5']);
  const title = `IP Restriction Exam ${stamp}`;
  const examId = await staff.publishedTest(title, [q], { allowedIpRange: '203.0.113.0/24' });
  const { token } = await staff.invite(examId, 'IP Path Candidate', `ip-path-${stamp}@example.com`);

  await page.goto(`/start?token=${token}`);
  await expect(page.getByText(/is not approved for this exam/i)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Agree and continue' })).not.toBeVisible();

  await staff.editPublished(examId, title, { allowedIpRange: '' });
  await page.goto(`/start?token=${token}`);
  await agreeToConsent(page);
  await expect(page.getByText(title).first()).toBeVisible();
});
