import { test as base, expect } from '@playwright/test';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { createServer } from '../../backend/server.cjs';

export const test = base.extend<{
  backend: { url: string; restart(): Promise<void>; empty(): Promise<void> };
}>({
  backend: async ({}, use) => {
    const directory = mkdtempSync(join(tmpdir(), 'keyloop-journey-'));
    const database = join(directory, 'db.json');
    writeFileSync(database, readFileSync('../backend/seed.json'));
    let server = createServer(database).listen(0, '127.0.0.1');
    await once(server, 'listening');
    const port = server.address().port;
    const close = () => new Promise<void>((resolve) => server.close(() => resolve()));
    const start = async () => {
      server = createServer(database).listen(port, '127.0.0.1');
      await once(server, 'listening');
    };
    try {
      await use({
        url: `http://127.0.0.1:${port}`,
        restart: async () => {
          await close();
          await start();
        },
        empty: async () => {
          await close();
          writeFileSync(database, JSON.stringify({ leads: [], activities: [] }));
          await start();
        },
      });
    } finally {
      await close();
      rmSync(directory, { recursive: true, force: true });
    }
  },
  page: async ({ page, backend }, use) => {
    await page.route('**/api/**', async (route) => {
      const url = new URL(route.request().url());
      const response = await route.fetch({
        url: backend.url + url.pathname.replace(/^\/api/, '') + url.search,
      });
      await route.fulfill({ response });
    });
    await use(page);
  },
});

export { expect };
