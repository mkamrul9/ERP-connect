/** Shared development/production entry point for Express APIs and Next.js pages. */
import 'dotenv/config';
import next from 'next';
import { createApiApp } from './src/server/create-api-app.js';
import { isDemoMode } from './src/server/config.js';
import { dbGet } from './src/server/database/database.js';
import { seedDemoRecords } from './src/server/database/demo-records.js';

const dev = process.env.NODE_ENV !== 'production' && !process.argv.includes('--production');
if (!dev) Object.assign(process.env, { NODE_ENV: 'production' });
const nextApp = next({ dev });
const handle = nextApp.getRequestHandler();

async function start() {
  // 1. Prepare Next.js
  await nextApp.prepare();

  // 2. Initialize the Backend Express App
  const app = await createApiApp();

  const port = parseInt(process.env.PORT || '3000', 10);

  // Let Next.js handle all other routes (like /, /dashboard, /hr)
  app.use((req, res, next) => {
    handle(req, res).catch(next);
  });

  // Sample records are for demonstrations only and never reach a real installation.
  if (isDemoMode() && !process.env.DATABASE_URL) {
    try {
      if (Number((await dbGet('SELECT COUNT(*) AS c FROM tasks')).c) === 0) await seedDemoRecords();
    } catch (error) {
      console.error('Sample records could not be added:', error);
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log('============================================================');
    console.log('ERP-CONNECT ERP SYSTEM READY (Next.js + Express)');
    console.log(`Running on http://0.0.0.0:${port}`);
    console.log('============================================================');
  });
}

start().catch(error => {
  console.error('ERP-connect could not start:', error);
  process.exit(1);
});
