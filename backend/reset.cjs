const fs = require('node:fs');
const path = require('node:path');
function resetDatabase(database = path.join(__dirname, 'db.json')) {
  fs.copyFileSync(path.join(__dirname, 'seed.json'), database);
}
if (require.main === module) {
  resetDatabase();
  console.info('Local database restored from seed.');
}
module.exports = { resetDatabase };
