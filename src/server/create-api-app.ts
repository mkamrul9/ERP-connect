import type { Application } from 'express';
import express from 'express';
import { fileURLToPath } from 'node:url';
import { initDB, dbGet, tenantStorage } from './database/database.js';
import { authenticateToken, requireRole } from './middleware/authentication.js';
import { registerRecordRoutes } from './routes/directory-routes.js';
import { startReminderScheduler } from './services/reminder-scheduler.js';
import { registerSearchRoutes } from './routes/search-routes.js';
import { registerAuthRoutes } from './routes/auth-routes.js';
import { registerMembersRoutes } from './routes/members-routes.js';
import { registerTasksRoutes } from './routes/tasks-routes.js';
import { registerEmailSettingsRoutes } from './routes/email-settings-routes.js';
import { registerAttendanceRoutes } from './routes/attendance-routes.js';
import { registerLeavesRoutes } from './routes/leaves-routes.js';
import { registerNotificationsRoutes } from './routes/notifications-routes.js';
import { registerFinanceRoutes } from './routes/finance-routes.js';
import { registerCredentialsRoutes } from './routes/credentials-routes.js';
import { registerMeetingsRoutes } from './routes/meetings-routes.js';
import { registerTendersRoutes } from './routes/tenders-routes.js';
import { registerInvoicesRoutes } from './routes/invoices-routes.js';
import { registerWorkspaceRoutes } from './routes/workspace-routes.js';
import { registerAssistantRoutes } from './routes/assistant-routes.js';
import { getWorkspaceProfile, loadSigningSecret } from './services/workspace-settings.js';
import { setWorkspaceLocale } from '../shared/workspace.js';
import { registerWorkflowsRoutes } from './routes/workflows-routes.js';
export async function createApiApp({
  backgroundJobs = true
}: {
  backgroundJobs?: boolean;
} = {}): Promise<express.Application> {
  const app = express();
  app.disable('x-powered-by');
  // Accepts a number of proxies or an address list; Render always sits behind one.
  const proxy = process.env.TRUST_PROXY || (process.env.RENDER ? '1' : '');
  if (proxy) app.set('trust proxy', /^\d+$/.test(proxy) ? Number(proxy) : proxy);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), payment=()');
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    next();
  });
  app.use('/api', (_req, res, next) => {
    // Business records must never be kept by shared or browser caches.
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use(express.json({ limit: '1mb' }));
  app.use(express.static(fileURLToPath(new URL('../../public', import.meta.url))));
  await initDB();
  await loadSigningSecret();
  setWorkspaceLocale(await getWorkspaceProfile());
  try {
    const saved = await dbGet('SELECT value FROM settings WHERE key = ?', ['brevo_api_key']);
    if (saved?.value && !process.env.BREVO_API_KEY) process.env.BREVO_API_KEY = saved.value;
    const sender = await dbGet('SELECT value FROM settings WHERE key = ?', ['brevo_sender_email']);
    if (sender?.value && !process.env.BREVO_SENDER_EMAIL) process.env.BREVO_SENDER_EMAIL = sender.value;
    if (!process.env.BREVO_API_KEY) console.warn('[Email] No API key configured; email is simulated.');
  } catch (error) {
    console.error('[Email] Could not load email settings:', error);
  }
  registerAuthRoutes(app);
  // These routes verify their own credential (webhook secret, device token, or setup code).
  const PUBLIC_PATHS = ['/attendance/wifi-webhook', '/attendance/client-ping', '/attendance/download-script'];
  app.use('/api', (req, res, next) => {
    if (PUBLIC_PATHS.includes(req.path)) return next();
    authenticateToken(req, res, next);
  });
  app.use('/api', (req, _res, next) => {
    const user = (req as any).user;
    if (user?.tenant_id) tenantStorage.run(user.tenant_id, next);else next();
  });
  registerMembersRoutes(app);
  registerTasksRoutes(app);
  registerEmailSettingsRoutes(app);
  registerAttendanceRoutes(app);
  registerLeavesRoutes(app);
  registerNotificationsRoutes(app);
  registerFinanceRoutes(app);
  registerCredentialsRoutes(app);
  registerMeetingsRoutes(app);
  registerTendersRoutes(app);
  registerWorkflowsRoutes(app);
  registerRecordRoutes(app, requireRole('Admin'));
  registerInvoicesRoutes(app);
  registerWorkspaceRoutes(app);
  registerAssistantRoutes(app);
  registerSearchRoutes(app);
  app.use('/api', (_req, res) => {
    res.status(404).json({
      error: 'This action is not available.'
    });
  });
  const handleApiError: express.ErrorRequestHandler = (error, _req, res, _next) => {
    if (error?.type === 'entity.parse.failed' || error?.type === 'entity.too.large') return void res.status(400).json({
      error: 'That request could not be read.'
    });
    console.error('[API] Request failed:', error);
    if (!res.headersSent) res.status(500).json({
      error: 'Unable to complete this action. Please try again.'
    });
  };
  app.use('/api', handleApiError);
  if (backgroundJobs) app.locals.stopBackgroundJobs = startReminderScheduler();
  return app;
}
