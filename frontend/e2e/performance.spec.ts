import { test, expect } from '@playwright/test';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir, platform, release, cpus } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { performance } from 'node:perf_hooks';
import { createServer } from '../../backend/server.cjs';
import { generateDataset } from '../../backend/fixtures/generate.cjs';

test('1000 real mock-API leads remain bounded and responsive', async ({
  page,
  browser,
}, testInfo) => {
  const directory = mkdtempSync(join(tmpdir(), 'keyloop-performance-'));
  const database = join(directory, 'db.json');
  writeFileSync(database, JSON.stringify(generateDataset(1000)));
  const server = createServer(database).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const backend = `http://127.0.0.1:${server.address().port}`;
  const responses: { limit: number; count: number; total: string | undefined }[] = [];
  const telemetry: unknown[] = [];
  const pendingTelemetry: Promise<void>[] = [];
  page.on('console', (message) => {
    if (message.text().startsWith('[diagnostics]') && message.args()[1]) {
      pendingTelemetry.push(
        message
          .args()[1]
          .jsonValue()
          .then((value) => {
            telemetry.push(value);
          }),
      );
    }
  });
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    const response = await route.fetch({
      url: backend + url.pathname.replace(/^\/api/, '') + url.search,
    });
    if (url.pathname === '/api/leads') {
      const rows = await response.json();
      responses.push({
        limit: Number(url.searchParams.get('_limit')),
        count: rows.length,
        total: response.headers()['x-total-count'],
      });
    }
    await route.fulfill({ response });
  });
  const inboxMs: number[] = [];
  const detailMs: number[] = [];
  try {
    for (let sample = 0; sample < 5; sample++) {
      let started = performance.now();
      await page.goto('/leads?pageSize=10');
      await expect(page.locator('article')).toHaveCount(10);
      inboxMs.push(Math.round(performance.now() - started));
      started = performance.now();
      await page.locator('article a').first().click();
      await expect(page.locator('form')).toBeVisible();
      await expect(page.getByText('No follow-up activities yet.')).toBeVisible();
      detailMs.push(Math.round(performance.now() - started));
    }
    await page.getByRole('link', { name: 'Back to lead inbox' }).click();
    await expect(page.locator('article')).toHaveCount(10);
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(page.locator('article a').first()).toHaveText('Sample Customer 11');
    await page.locator('#page-size').selectOption('50');
    await expect(page.locator('article')).toHaveCount(50);
    await page.locator('#lead-status').selectOption('qualified');
    await expect(page.getByRole('status')).toContainText('333 leads found');
    await page.locator('#lead-search').fill('Sample Customer 999');
    await expect(page.locator('article')).toHaveCount(1);
    await page.locator('article a').click();
    await expect(page.locator('form')).toBeVisible();
    await page.locator('#activity-type').selectOption('note');
    await page.locator('#activity-notes').fill('Private benchmark notes must never be logged');
    const started = performance.now();
    await page.getByRole('button', { name: 'Save activity', exact: true }).click();
    await expect(page.locator('[aria-live="polite"]')).toContainText('Activity saved');
    const saveMs = Math.round(performance.now() - started);
    await Promise.all(pendingTelemetry);
    expect(
      responses.every(
        (response) =>
          response.limit > 0 && response.limit <= 100 && response.count <= response.limit,
      ),
    ).toBe(true);
    expect(responses[0].total).toBe('1000');
    expect(JSON.stringify(telemetry)).not.toContain('Private benchmark');
    expect(telemetry).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          operation: 'activities.save',
          outcome: 'success',
          correlationId: expect.any(String),
        }),
      ]),
    );
    const report = {
      datasetSize: 1000,
      samples: 5,
      environment: {
        os: `${platform()} ${release()}`,
        cpu: cpus()[0]?.model,
        node: process.version,
        browser: browser.version(),
        viewport: page.viewportSize(),
        mode: 'Angular development server, no throttling, real temporary JSON Server via Playwright forwarding',
      },
      inboxMs,
      detailMs,
      saveMs,
      responses,
      telemetry,
    };
    const reportPath = testInfo.outputPath('performance.json');
    writeFileSync(reportPath, JSON.stringify(report, null, 2));
    await testInfo.attach('performance', { path: reportPath, contentType: 'application/json' });
    console.log('PERFORMANCE_RESULT', JSON.stringify({ inboxMs, detailMs, saveMs }));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    rmSync(directory, { recursive: true, force: true });
  }
});
