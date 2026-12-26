import 'dotenv/config';
import { closeDB, dbGet, initDB } from '../src/server/database/database.js';
import { seedDemoRecords } from '../src/server/database/demo-records.js';

// Adds the sample company to the database in SQLITE_DB_PATH, or erp.db.
await initDB();
const existing = Number((await dbGet('SELECT COUNT(*) AS c FROM tasks')).c);
if (existing && !process.argv.includes('--force')) {
  console.log(`This database already has ${existing} tasks, so nothing was added. Use --force to add the samples anyway.`);
} else {
  await seedDemoRecords();
  console.log('Sample records added.');
}
await closeDB();
