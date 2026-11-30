const fs = require('node:fs');
const path = require('node:path');
const jsonServer = require('json-server');
const { randomUUID } = require('node:crypto');

function createServer(database = path.join(__dirname, 'db.json')) {
  if (!fs.existsSync(database)) fs.copyFileSync(path.join(__dirname, 'seed.json'), database);
  const server = jsonServer.create();
  const router = jsonServer.router(database);
  server.use((req, res, next) => {
    const started = Date.now();
    const incoming = req.get('X-Correlation-ID');
    const correlationId = typeof incoming === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(incoming) ? incoming : randomUUID();
    res.setHeader('X-Correlation-ID', correlationId);
    const resource = req.path.split('/')[1];
    const operation = ['leads', 'activities', 'health'].includes(resource) ? `${req.method}.${resource}` : 'unknown';
    res.on('finish', () => console.info(JSON.stringify({ operation, correlationId, outcome: res.statusCode < 400 ? 'success' : 'error', status: res.statusCode, durationMs: Date.now() - started })));
    next();
  });
  server.use(jsonServer.defaults({ logger: false }));
  server.use(jsonServer.bodyParser);
  server.get('/health', (_req, res) => res.json({ status: 'ok' }));
  server.use((req, res, next) => {
    if (!['GET', 'HEAD'].includes(req.method)) return next();
    for (const [key, max] of [['_page', Number.MAX_SAFE_INTEGER], ['_limit', 100]]) {
      if (req.query[key] !== undefined && (!/^[1-9]\d*$/.test(req.query[key]) || !Number.isSafeInteger(Number(req.query[key])) || Number(req.query[key]) > max)) {
        return res.status(400).json({ message: `${key} must be a positive integer${key === '_limit' ? ' no greater than 100' : ''}.` });
      }
    }
    if (req.path === '/activities' && req.query.leadId !== undefined && !router.db.get('leads').find({ id: req.query.leadId }).value()) {
      return res.status(404).json({ message: 'Lead not found.' });
    }
    if (req.path === '/leads') {
      req.query._page ??= '1';
      req.query._limit ??= '20';
      req.query._sort ??= 'receivedAt,id';
      req.query._order ??= 'desc,asc';
    }
    if (req.path === '/activities') {
      req.query._sort ??= 'createdAt,id';
      req.query._order ??= 'asc,asc';
    }
    next();
  });
  server.use((req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    if (req.method !== 'POST' || req.path !== '/activities') return res.status(405).json({ message: 'Only activity creation is supported.' });
    const { id, leadId, type, notes } = req.body || {};
    if (typeof id !== 'string' || !id.trim() || typeof leadId !== 'string' || !['call', 'email', 'sms', 'visit', 'note'].includes(type) || typeof notes !== 'string' || !notes.trim() || notes.trim().length > 2000) {
      return res.status(400).json({ message: 'Provide id, leadId, a valid type, and notes between 1 and 2000 characters.' });
    }
    if (!router.db.get('leads').find({ id: leadId }).value()) return res.status(404).json({ message: 'Lead not found.' });
    if (router.db.get('activities').find({ id }).value()) return res.status(409).json({ message: 'Activity already exists.' });
    req.body = { id, leadId, type, notes: notes.trim(), createdAt: new Date().toISOString(), salespersonName: 'Demo Salesperson' };
    next();
  });
  server.use(router);
  server.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err.status >= 400 && err.status < 500 ? err.status : 500;
    res.status(status).json({ message: status === 400 ? 'Malformed JSON request.' : 'Request could not be processed.' });
  });
  return server;
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  createServer().listen(port, '127.0.0.1', () => console.info(`Mock API: http://127.0.0.1:${port}`));
}
module.exports = { createServer };
