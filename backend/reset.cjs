const fs = require('node:fs');
const path = require('node:path');
fs.copyFileSync(path.join(__dirname, 'seed.json'), path.join(__dirname, 'db.json'));
console.info('Local database restored from seed.');
