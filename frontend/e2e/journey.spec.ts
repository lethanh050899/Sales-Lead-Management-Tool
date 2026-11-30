import { test, expect } from './real-api.fixture';

test('inbox to details to saved activity survives navigation, refresh and real API restart', async ({
  page,
  backend,
}) => {
  await page.goto('/leads');
  await page.getByRole('searchbox', { name: 'Search leads' }).fill('Alex Morgan');
  await page.getByRole('link', { name: 'Alex Morgan', exact: true }).click();
  await expect(page.getByText('No follow-up activities yet.')).toBeVisible();
  await page.getByLabel('Activity type').selectOption('call');
  await page.getByLabel('Notes', { exact: false }).fill('Called customer and booked a test drive');
  await page.getByRole('button', { name: 'Save activity', exact: true }).click();
  await expect(page.locator('[aria-live="polite"]')).toContainText('Activity saved');
  await expect(page.locator('ol li')).toHaveCount(1);
  await expect(page.locator('ol')).toContainText('Called customer and booked a test drive');
  await expect(page.getByLabel('Notes', { exact: false })).toHaveValue('');
  await page.getByRole('link', { name: 'Back to lead inbox' }).click();
  await expect(page.getByRole('searchbox')).toHaveValue('Alex Morgan');
  await page.getByRole('link', { name: 'Alex Morgan', exact: true }).click();
  await expect(page.locator('ol li')).toHaveCount(1);
  await page.reload();
  await expect(page.locator('ol')).toContainText('Called customer and booked a test drive');
  await backend.restart();
  await page.reload();
  await expect(page.locator('ol li')).toHaveCount(1);
  await expect(page.locator('ol')).toContainText('Called customer and booked a test drive');
});

test('empty data and unknown lead provide recovery routes', async ({ page, backend }) => {
  await backend.empty();
  await page.goto('/leads');
  await expect(page.getByText('No incoming leads.', { exact: true })).toBeVisible();
  await page.goto('/leads/unknown');
  await expect(page.getByRole('alert')).toHaveText('Lead not found');
  await page.getByRole('link', { name: 'Back to lead inbox' }).click();
  await expect(page.getByText('No incoming leads.', { exact: true })).toBeVisible();
});

test('read failures can be retried without losing inbox filters', async ({ page }) => {
  let failing = true;
  await page.route('**/api/leads?**', (route) =>
    failing ? route.fulfill({ status: 503, json: {} }) : route.fallback(),
  );
  await page.goto('/leads?status=new');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByLabel('Status', { exact: true })).toHaveValue('new');
  failing = false;
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(page.locator('article').first()).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByLabel('Status', { exact: true })).toHaveValue('new');
});

test('validation and rejected saves preserve notes for a safe retry', async ({ page, backend }) => {
  await page.goto('/leads/lead-1');
  await page.getByRole('button', { name: 'Save activity', exact: true }).click();
  await expect(page.getByText('Choose an activity type.', { exact: true })).toBeVisible();
  await expect(page.getByText('Enter follow-up notes.', { exact: true })).toBeVisible();
  let fail = true;
  await page.route('**/api/activities', (route) =>
    route.request().method() === 'POST' && fail
      ? route.fulfill({ status: 503, json: {} })
      : route.fallback(),
  );
  await page.getByLabel('Activity type').selectOption('email');
  await page.getByLabel('Notes', { exact: false }).fill('Sent financing options');
  await page.getByRole('button', { name: 'Save activity', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Your notes have been kept');
  await expect(page.getByLabel('Notes', { exact: false })).toHaveValue('Sent financing options');
  expect(
    await fetch(`${backend.url}/activities?leadId=lead-1`).then((response) => response.json()),
  ).toHaveLength(0);
  fail = false;
  await page.getByRole('button', { name: 'Try saving again' }).click();
  await expect(page.locator('[aria-live="polite"]')).toContainText('Activity saved');
  expect(
    await fetch(`${backend.url}/activities?leadId=lead-1`).then((response) => response.json()),
  ).toHaveLength(1);
});

test('lost response after a committed write reconciles conflict without a duplicate', async ({
  page,
  backend,
}) => {
  await page.goto('/leads/lead-1');
  let first = true;
  const submissions: string[] = [];
  await page.route('**/api/activities', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    submissions.push(route.request().postDataJSON().id);
    if (first) {
      first = false;
      const response = await route.fetch({ url: `${backend.url}/activities` });
      expect(response.status()).toBe(201);
      await route.abort('failed');
    } else await route.fallback();
  });
  await page.getByLabel('Activity type').selectOption('note');
  await page.getByLabel('Notes', { exact: false }).fill('Customer confirmed appointment');
  await page.getByRole('button', { name: 'Save activity', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Your notes have been kept');
  await expect(page.getByLabel('Notes', { exact: false })).toHaveValue(
    'Customer confirmed appointment',
  );
  await page.getByRole('button', { name: 'Try saving again' }).click();
  await expect(page.locator('[aria-live="polite"]')).toContainText('Activity saved');
  expect(submissions).toHaveLength(2);
  expect(submissions[0]).toBe(submissions[1]);
  expect(
    await fetch(`${backend.url}/activities?leadId=lead-1`).then((response) => response.json()),
  ).toHaveLength(1);
  await page.reload();
  await expect(page.locator('ol li')).toHaveCount(1);
});
