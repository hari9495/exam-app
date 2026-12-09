import { test, expect } from '@playwright/test';
import { signIn } from './fixtures/sign-in';
import { API_BASE, ORG_SLUG, RECRUITER_EMAIL, RECRUITER_PASSWORD, Staff, openOnPhone, setCompanySetting } from './fixtures/exam-api';

// W-022a: a new drive is not a dead end. From the drive: add a test, list it on the public walk-in page, create a
// session, open the test's live board and results. Another company cannot see or change any of it.

const OTHER_ORG = process.env.E2E_OTHER_ORG_SLUG ?? 'ganga-textiles';
const OTHER_EMAIL = process.env.E2E_OTHER_ADMIN_EMAIL ?? 'admin@ganga-textiles.test';
const OTHER_PASSWORD = process.env.E2E_OTHER_ADMIN_PASSWORD ?? 'DevAdmin123!';

test('from a new drive: add a test, list it publicly, create a session, open live board and results', async ({ page, request }) => {
  const staff = await Staff.signIn(request);
  const stamp = Date.now();
  const q = await staff.question('Drive path: 2 + 2?', ['4', '5']);
  const title = `Drive Plan Test ${stamp}`;
  const examId = await staff.publishedTest(title, [q]);
  const drive = await staff.call('POST', '/walk-in-groups', { name: `Drive Plan ${stamp}` });

  await signIn(page, RECRUITER_EMAIL, RECRUITER_PASSWORD);
  await page.goto(`/yx/hiring/assessments/drives/${drive.id}`);
  // A drive with no test opens on its tests and sessions.
  await expect(page.getByRole('tab', { name: /Tests and sessions/ })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('No test in this drive yet.')).toBeVisible();

  // Negative: Add test with nothing chosen says what is missing and adds nothing.
  await page.getByRole('button', { name: 'Add a test' }).click();
  const add = page.getByRole('dialog', { name: 'Add a test to this drive' });
  await add.getByRole('button', { name: 'Add test' }).click();
  await expect(add.getByText('Choose a test.')).toBeVisible();
  await add.getByRole('combobox').click();
  await page.getByRole('option', { name: title }).click();
  await add.getByRole('button', { name: 'Add test' }).click();
  await expect(add).toBeHidden();
  const tests = page.getByRole('table', { name: 'Tests in this drive' });
  // Answer 3219: by default (the company setting is off) a test added to a drive is link-only until it is listed.
  const row = tests.getByRole('row', { name: new RegExp(title) });
  await expect(row).toContainText('Drive link only');
  await row.getByRole('button', { name: /More actions/ }).click();
  await page.getByRole('menuitem', { name: 'List on the public walk-in page' }).click();
  await expect(row).toContainText('Listed');
  await row.getByRole('button', { name: /More actions/ }).click();
  await page.getByRole('menuitem', { name: 'Take off the public walk-in page' }).click();
  await expect(row).toContainText('Drive link only');
  await row.getByRole('button', { name: /More actions/ }).click();
  await page.getByRole('menuitem', { name: 'List on the public walk-in page' }).click();
  await expect(row).toContainText('Listed');

  // Negative: a session with no name is not created.
  await page.getByRole('button', { name: 'New session' }).click();
  const session = page.getByRole('dialog', { name: 'New session' });
  await session.getByRole('button', { name: 'Create session' }).click();
  await expect(session.getByText('Name the session.')).toBeVisible();
  await session.getByLabel('Name').fill('Erode morning');
  const day = new Date(Date.now() + 2 * 86_400_000);
  await session.getByLabel('Day').fill(`${day.getDate()}/${day.getMonth() + 1}/${day.getFullYear()}`);
  await session.getByLabel('Day').press('Tab');
  await session.getByRole('button', { name: 'Create session' }).click();
  await expect(session).toBeHidden();
  const sessions = page.getByRole('table', { name: 'Sessions' });
  await expect(sessions.getByRole('row', { name: /Erode morning/ })).toContainText('Scheduled');
  await sessions.getByText('Erode morning').click();
  await expect(page.getByText('No one in this session yet.')).toBeVisible();
  await page.keyboard.press('Escape');

  // Proof for the review: the plan tab at a 150 % laptop (no page scroll) and on a phone.
  await page.setViewportSize({ width: 1278, height: 635 });
  await page.screenshot({ path: '../../.builder-tmp/w022/drive-plan-desk.png' });
  console.log('drive plan desk page scroll', await page.evaluate(() => document.documentElement.scrollHeight - innerHeight));
  const driveUrl = page.url();
  await openOnPhone(page, driveUrl);
  await expect(page.getByRole('table', { name: 'Tests in this drive' })).toBeVisible();
  await page.screenshot({ path: '../../.builder-tmp/w022/drive-plan-phone.png', fullPage: true });
  console.log('drive plan phone url kept', page.url() === driveUrl);
  await page.setViewportSize({ width: 1278, height: 635 });
  await page.goto(driveUrl);

  // The public walk-in page offers the listed test, and the drive's own link offers it too.
  const listed = await request.get(`${API_BASE}/public/walk-in/${ORG_SLUG}/exams`);
  expect((await listed.json()).exams.map((e: { id: string; walkInListed: boolean }) => e.id)).toContain(examId);
  const own = await request.get(`${API_BASE}/public/walk-in/${ORG_SLUG}/exams?group=${drive.id}`);
  expect((await own.json()).exams.map((e: { id: string }) => e.id)).toEqual([examId]);

  await tests.getByRole('row', { name: new RegExp(title) }).getByRole('button', { name: 'Live board' }).click();
  await expect(page).toHaveURL(new RegExp(`/tests/${examId}/live$`));
  await expect(page.getByRole('heading', { name: 'Live console' })).toBeVisible();
  await page.goBack();
  await page.getByRole('tab', { name: /Tests and sessions/ }).click();
  await page.getByRole('table', { name: 'Tests in this drive' }).getByRole('row', { name: new RegExp(title) }).getByRole('button', { name: 'Results' }).click();
  await expect(page).toHaveURL(new RegExp(`/results\\?test=${examId}$`));
  await expect(page.getByRole('heading', { name: 'Test results' })).toBeVisible();
});

test('another company cannot see or change a drive, its tests or its sessions', async ({ request }) => {
  const staff = await Staff.signIn(request);
  const stamp = Date.now();
  const drive = await staff.call('POST', '/walk-in-groups', { name: `Drive Tenant ${stamp}` });
  const now = Date.now();
  const session = await staff.call('POST', `/walk-in-groups/${drive.id}/drives`, { name: 'Tenant check', startsAt: new Date(now + 86_400_000).toISOString(), endsAt: new Date(now + 90_000_000).toISOString() });
  const q = await staff.question('Drive tenant: 2 + 2?', ['4', '5']);
  const examId = await staff.publishedTest(`Drive Tenant Test ${stamp}`, [q]);

  const other = await Staff.signIn(request, OTHER_EMAIL, OTHER_PASSWORD, OTHER_ORG);
  const sees = await other.raw('GET', `/walk-in-groups/${drive.id}/drives`);
  expect(sees.status === 404 || (sees.status === 200 && sees.body.length === 0)).toBeTruthy();
  expect((await other.raw('GET', '/walk-in-groups')).body.map((g: { id: string }) => g.id)).not.toContain(drive.id);
  expect((await other.raw('POST', `/walk-in-groups/${drive.id}/drives`, { name: 'Intruder', startsAt: new Date(now + 2 * 86_400_000).toISOString(), endsAt: new Date(now + 2 * 86_400_000 + 3_600_000).toISOString() })).status).toBe(404);
  expect((await other.raw('PUT', `/walk-in-groups/${drive.id}/exams`, { examIds: [examId] })).status).toBeGreaterThanOrEqual(400);
  expect((await other.raw('GET', `/drives/${session.id}/live`)).status).toBe(404);
  expect((await other.raw('PATCH', `/exams/${examId}/walk-in-listed`, { walkInListed: true })).status).toBe(404);
  // The drive is unchanged.
  expect(await staff.call('GET', `/walk-in-groups/${drive.id}/drives`)).toHaveLength(1);
});

// Answer 3219: the company setting "List new drive tests on the walk-in page automatically" (default off).
test('a test added to a drive follows its own company setting, never another company\'s', async ({ request }) => {
  const staff = await Staff.signIn(request);
  const stamp = Date.now();
  const q = await staff.question('Drive listing: 2 + 2?', ['4', '5']);
  const listed = async (examId: string) =>
    ((await staff.call('GET', '/walk-in-groups/eligible-exams')) as { id: string; walkInListed: boolean }[]).find((e) => e.id === examId)?.walkInListed;
  const addToNewDrive = async (name: string) => {
    const examId = await staff.publishedTest(`${name} ${stamp}`, [q]);
    const drive = await staff.call('POST', '/walk-in-groups', { name: `${name} drive ${stamp}` });
    await staff.call('PATCH', `/exams/${examId}/walk-in`, { walkInEnabled: true });
    await staff.call('PUT', `/walk-in-groups/${drive.id}/exams`, { examIds: [examId] });
    return examId;
  };
  const ours = await setCompanySetting(ORG_SLUG, 'asmt.walkin_auto_list', null);
  const theirs = await setCompanySetting(OTHER_ORG, 'asmt.walkin_auto_list', 'on');
  try {
    // Negative: another company having it on changes nothing here; ours is off by default, so link-only.
    expect(await listed(await addToNewDrive('Listing Default'))).toBe(false);
    // Positive: with ours on, a test added to a drive is listed straight away.
    await setCompanySetting(ORG_SLUG, 'asmt.walkin_auto_list', 'on');
    expect(await listed(await addToNewDrive('Listing On'))).toBe(true);
  } finally {
    await setCompanySetting(ORG_SLUG, 'asmt.walkin_auto_list', ours);
    await setCompanySetting(OTHER_ORG, 'asmt.walkin_auto_list', theirs);
  }
});
