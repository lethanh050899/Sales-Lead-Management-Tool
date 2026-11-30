const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const { createServer } = require('./server.cjs');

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
    assert.equal((await fetch(`${base}/leads`).then(r => r.json())).length, 2);
    assert.equal((await post(base, {})).status, 400);
    const activity = { id: 'test-activity', leadId: 'lead-1', type: 'call', notes: 'Called customer' };
    assert.equal((await post(base, { ...activity, leadId: 'missing' })).status, 404);
    assert.equal((await post(base, activity)).status, 201);
    assert.equal((await post(base, activity)).status, 409);
    await new Promise(resolve => server.close(resolve));
    base = await start();
    const saved = await fetch(`${base}/activities?leadId=lead-1`).then(r => r.json());
    assert.equal(saved.length, 1);
    assert.equal(saved[0].notes, activity.notes);
  } finally {
    if (server?.listening) await new Promise(resolve => server.close(resolve));
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
