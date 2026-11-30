import { test, expect, Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';

const seed = JSON.parse(readFileSync('../backend/seed.json', 'utf8'));

async function mockApi(page: Page) {
  const activities = [...seed.activities];
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const json = (body: unknown, status = 200, headers = {}) =>
      route.fulfill({ status, json: body, headers });
    if (url.pathname === '/api/leads') {
      const q = (url.searchParams.get('q') ?? '').toLowerCase();
      const status = url.searchParams.get('status');
      const leads = seed.leads.filter(
        (lead: { status: string }) =>
          (!status || lead.status === status) && JSON.stringify(lead).toLowerCase().includes(q),
      );
      const size = Number(url.searchParams.get('_limit') ?? 20);
      const offset = (Number(url.searchParams.get('_page') ?? 1) - 1) * size;
      return json(leads.slice(offset, offset + size), 200, {
        'X-Total-Count': String(leads.length),
      });
    }
    if (url.pathname.startsWith('/api/leads/')) {
      const lead = seed.leads.find(
        (lead: { id: string }) => lead.id === url.pathname.split('/').pop(),
      );
      return json(lead ?? {}, lead ? 200 : 404);
    }
    if (request.method() === 'POST') {
      const saved = {
        ...request.postDataJSON(),
        createdAt: new Date().toISOString(),
        salespersonName: 'Demo Salesperson',
      };
      activities.push(saved);
      return json(saved, 201);
    }
    return json(
      activities.filter((activity) => activity.leadId === url.searchParams.get('leadId')),
    );
  });
}

async function audit(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(result.violations).toEqual([]);
}

test('page-size control agrees with the first API request and restored URLs', async ({ page }) => {
  await mockApi(page);
  for (const size of [10, 20, 50]) {
    const requests: string[] = [];
    const listener = (request: import('@playwright/test').Request) => {
      const url = new URL(request.url());
      if (url.pathname === '/api/leads') requests.push(url.searchParams.get('_limit')!);
    };
    page.on('request', listener);
    await page.goto(size === 10 ? '/leads' : `/leads?pageSize=${size}`);
    await expect(page.locator('article').first()).toBeVisible();
    await expect(page.locator('#page-size')).toHaveValue(String(size));
    expect(requests).toEqual([String(size)]);
    page.off('request', listener);
  }
});

async function tabTo(page: Page, selector: string) {
  for (let i = 0; i < 70; i++) {
    if (await page.locator(selector).evaluate((element) => element === document.activeElement))
      return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`Keyboard could not reach ${selector}`);
}

for (const viewport of [
  { width: 1280, height: 900 },
  { width: 320, height: 780 },
]) {
  test(`keyboard inbox-to-save and axe audit at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await mockApi(page);
    await page.goto('/leads');
    await expect(page.locator('article').first()).toBeVisible();
    await audit(page);
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('main')).toBeFocused();
    await tabTo(page, '#lead-search');
    await page.keyboard.type('Alex');
    await expect(page.locator('article')).toHaveCount(1);
    await expect(page.locator('#lead-search')).toBeFocused();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await page.screenshot({ path: `test-results/inbox-${viewport.width}.png`, fullPage: true });
    await tabTo(page, 'article a');
    const outline = await page
      .locator('article a')
      .evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(outline).not.toBe('none');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Lead details', exact: true })).toBeFocused();
    await expect(page.getByRole('heading', { name: 'Alex Morgan' })).toBeVisible();
    await audit(page);
    await tabTo(page, '#activity-type');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Tab');
    await expect(page.locator('#activity-notes')).toBeFocused();
    await page.keyboard.type('Called customer using the keyboard');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(page.locator('[aria-live="polite"]')).toContainText('Activity saved');
    await expect(page.locator('ol')).toContainText('Called customer using the keyboard');
    await expect(page.locator('#activity-notes')).toHaveValue('');
    await audit(page);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await page.screenshot({ path: `test-results/details-${viewport.width}.png`, fullPage: true });
    await page.reload();
    await expect(page.locator('ol')).toContainText('Called customer using the keyboard');
  });
}

test('validation, empty, unknown-lead and failed-save states are accessible', async ({ page }) => {
  await mockApi(page);
  await page.goto('/leads?q=no-matching-customer');
  await expect(page.getByText('No leads match your search or filters.')).toBeVisible();
  await audit(page);
  await page.goto('/leads/missing');
  await expect(page.getByRole('alert')).toHaveText('Lead not found');
  await audit(page);
  await page.goto('/leads/lead-1');
  await expect(page.locator('form')).toBeVisible();
  await page.getByRole('button', { name: 'Save activity', exact: true }).click();
  await expect(page.locator('#activity-type')).toBeFocused();
  await expect(page.locator('#activity-type')).toHaveAttribute('aria-invalid', 'true');
  await audit(page);
  await page.locator('#activity-type').selectOption('call');
  await page.locator('#activity-notes').fill('Keep these notes');
  await page.route('**/api/activities', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({ status: 400, json: {} })
      : route.fallback(),
  );
  await page.getByRole('button', { name: 'Save activity', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Your notes have been kept');
  await expect(page.locator('#activity-notes')).toHaveValue('Keep these notes');
  await audit(page);
});
