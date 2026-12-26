const sqlite3 = require('sqlite3');
const db = new sqlite3.Database(process.env.SQLITE_DB_PATH || 'erp.db');
db.all("SELECT name FROM sqlite_master WHERE type='table'", (err, rows) => {
  console.log(rows.map(r => r.name));
  db.close();
});
