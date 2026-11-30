const fs = require('node:fs');
const path = require('node:path');
const jsonServer = require('json-server');

function createServer(database = path.join(__dirname, 'db.json')) {
  if (!fs.existsSync(database)) fs.copyFileSync(path.join(__dirname, 'seed.json'), database);
  const server = jsonServer.create();
  const router = jsonServer.router(database);
  server.use((req, res, next) => {
    const started = Date.now();
    res.on('finish', () => console.info(JSON.stringify({ method: req.method, resource: req.path.split('/')[1], status: res.statusCode, durationMs: Date.now() - started })));
    next();
  });
  server.use(jsonServer.defaults({ logger: false }));
  server.use(jsonServer.bodyParser);
  server.get('/health', (_req, res) => res.json({ status: 'ok' }));
  server.use((req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    if (req.method !== 'POST' || req.path !== '/activities') return res.status(405).json({ message: 'Only activity creation is supported.' });
    const { id, leadId, type, notes } = req.body;
    if (typeof id !== 'string' || !id.trim() || typeof leadId !== 'string' || !['call', 'email', 'sms', 'visit', 'note'].includes(type) || typeof notes !== 'string' || !notes.trim() || notes.trim().length > 2000) {
      return res.status(400).json({ message: 'Provide id, leadId, a valid type, and notes between 1 and 2000 characters.' });
    }
    if (!router.db.get('leads').find({ id: leadId }).value()) return res.status(404).json({ message: 'Lead not found.' });
    if (router.db.get('activities').find({ id }).value()) return res.status(409).json({ message: 'Activity already exists.' });
    req.body = { id, leadId, type, notes: notes.trim(), createdAt: new Date().toISOString(), salespersonName: 'Demo Salesperson' };
    next();
  });
  server.use(router);
  return server;
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  createServer().listen(port, '127.0.0.1', () => console.info(`Mock API: http://127.0.0.1:${port}`));
}
module.exports = { createServer };
