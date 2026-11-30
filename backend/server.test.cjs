const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const { createServer } = require('./server.cjs');
const { resetDatabase } = require('./reset.cjs');
const seed = require('./seed.json');

test('validates activities, rejects duplicates, persists across restart', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'keyloop-api-'));
  const database = path.join(directory, 'db.json');
  let server;
  async function start() {
    server = createServer(database).listen(0, '127.0.0.1');
    await once(server, 'listening');
    return `http://127.0.0.1:${server.address().port}`;
  }
  const post = (base, body) => fetch(`${base}/activities`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  try {
    let base = await start();
    assert.equal((await fetch(`${base}/leads`).then(r => r.json())).length, Math.min(20, seed.leads.length));
    const page = await fetch(`${base}/leads?_page=2&_limit=1`);
    assert.equal(page.headers.get('X-Total-Count'), String(seed.leads.length));
    assert.equal((await page.json())[0].id, 'lead-2');
    const filtered = await fetch(`${base}/leads?q=Taylor&status=new`).then(r => r.json());
    assert.deepEqual(filtered.map(lead => lead.id), ['lead-4']);
    const sorted = await fetch(`${base}/leads?_sort=receivedAt&_order=asc`).then(r => r.json());
    assert.equal(sorted[0].id, [...seed.leads].sort((a, b) => a.receivedAt.localeCompare(b.receivedAt))[0].id);
    const paginationIds = [];
    for (let pageNumber = 1; pageNumber <= Math.ceil(seed.leads.length / 10); pageNumber++) {
      const rows = await fetch(`${base}/leads?_page=${pageNumber}&_limit=10`).then(r => r.json());
      paginationIds.push(...rows.map(row => row.id));
    }
    assert.equal(paginationIds.length, seed.leads.length);
    assert.equal(new Set(paginationIds).size, seed.leads.length);
    assert.equal((await fetch(`${base}/leads/lead-1`).then(r => r.json())).customerName, 'Alex Morgan');
    assert.equal((await fetch(`${base}/leads/missing`)).status, 404);
    assert.equal((await fetch(`${base}/activities?leadId=missing`)).status, 404);
    const history = await fetch(`${base}/activities?leadId=lead-2`).then(r => r.json());
    assert.deepEqual(history.map(activity => activity.id), ['activity-1', 'activity-2']);
    assert.deepEqual(await fetch(`${base}/activities?leadId=lead-1`).then(r => r.json()), []);
    for (const query of ['_page=0', '_page=abc', '_limit=101', '_limit=-1']) {
      assert.equal((await fetch(`${base}/leads?${query}`)).status, 400);
    }
    assert.equal((await fetch(`${base}/leads/lead-1`, { method: 'DELETE' })).status, 405);
    const malformed = await fetch(`${base}/activities`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' });
    assert.equal(malformed.status, 400);
    assert.equal((await malformed.json()).message, 'Malformed JSON request.');
    assert.equal((await post(base, {})).status, 400);
    const activity = { id: 'test-activity', leadId: 'lead-1', type: 'call', notes: 'Called customer' };
    for (const invalid of [{ ...activity, notes: ' ' }, { ...activity, notes: 'a'.repeat(2001) }, { ...activity, type: 'invalid' }, { ...activity, id: '' }]) {
      assert.equal((await post(base, invalid)).status, 400);
    }
    assert.equal((await post(base, { ...activity, leadId: 'missing' })).status, 404);
    assert.equal((await post(base, activity)).status, 201);
    assert.equal((await post(base, activity)).status, 409);
    await new Promise(resolve => server.close(resolve));
    base = await start();
    const saved = await fetch(`${base}/activities?leadId=lead-1`).then(r => r.json());
    assert.equal(saved.length, 1);
    assert.equal(saved[0].notes, activity.notes);
    assert.equal(saved[0].salespersonName, 'Demo Salesperson');
    assert.ok(Number.isFinite(Date.parse(saved[0].createdAt)));
    // A second read models reopening or refreshing the browser.
    assert.deepEqual(await fetch(`${base}/activities?leadId=lead-1`).then(r => r.json()), saved);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(__dirname, 'seed.json'), 'utf8')), seed);
    await new Promise(resolve => server.close(resolve));
    resetDatabase(database);
    base = await start();
    assert.deepEqual(await fetch(`${base}/activities`).then(r => r.json()), seed.activities);
  } finally {
    if (server?.listening) await new Promise(resolve => server.close(resolve));
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('request diagnostics correlate safely without customer payloads or query strings', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'keyloop-logs-'));
  const logs = [];
  t.mock.method(console, 'info', line => logs.push(JSON.parse(line)));
  const server = createServer(path.join(directory, 'db.json')).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const correlationId = '12345678-1234-4234-8234-123456789abc';
    const result = await fetch(`${base}/leads?q=private@example.com`, { headers: { 'X-Correlation-ID': correlationId } });
    await result.json();
    assert.equal(result.headers.get('X-Correlation-ID'), correlationId);
    const invalid = await fetch(`${base}/activities`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Correlation-ID': 'private@example.com' }, body: JSON.stringify({ notes: 'private customer notes' }) });
    await invalid.json();
    assert.match(invalid.headers.get('X-Correlation-ID'), /^[0-9a-f-]{36}$/);
    assert.equal(logs.length, 2);
    assert.equal(logs[0].correlationId, correlationId);
    assert.equal(logs[1].outcome, 'error');
    assert.ok(logs.every(log => typeof log.durationMs === 'number' && typeof log.operation === 'string'));
    assert.ok(!JSON.stringify(logs).includes('private'));
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
