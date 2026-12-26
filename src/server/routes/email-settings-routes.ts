import type { Application } from 'express';
import { requireRole } from '../middleware/authentication.js';
import { setSetting } from '../services/workspace-settings.js';
import { emailPattern } from '../lib/validation.js';
import { isEmailConfigured, sendBrevoEmail } from '../services/email-service.js';
export function registerEmailSettingsRoutes(app: Application) {
  app.get('/api/settings/email', requireRole('Admin'), (_req, res) => {
    res.json({
      configured: isEmailConfigured(),
      sender_email: process.env.BREVO_SENDER_EMAIL || ''
    });
  });
  app.post('/api/settings/email', requireRole('Admin'), async (req, res) => {
    const key = String(req.body?.api_key || '').trim();
    const sender = String(req.body?.sender_email || '').trim();
    if (!key && !process.env.BREVO_API_KEY) return void res.status(400).json({ error: 'Enter your Brevo API key.' });
    if (!emailPattern.test(sender)) return void res.status(400).json({ error: 'Enter the sender email you verified with Brevo.' });
    if (key) {
      await setSetting('brevo_api_key', key);
      process.env.BREVO_API_KEY = key;
    }
    await setSetting('brevo_sender_email', sender);
    process.env.BREVO_SENDER_EMAIL = sender;
    res.json({ configured: isEmailConfigured(), sender_email: sender });
  });
  app.post('/api/test-email', requireRole('Admin'), async (req, res) => {
    const {
      to
    } = req.body;
    const recipient = to || '';
    if (!recipient) return res.status(400).json({
      error: 'Recipient email address is required.'
    });
    if (!isEmailConfigured()) return res.status(400).json({
      error: 'Save a Brevo API key and sender email first.'
    });
    try {
      const result = await sendBrevoEmail({
        to: recipient,
        subject: 'ERP-connect: Test Email',
        htmlContent: `<h2>Test Email</h2><p>Email notifications are working correctly. Sent at ${new Date().toISOString()}</p>`
      });
      res.json({
        success: result.success,
        messageId: result.messageId,
        error: result.error,
        brevo_configured: !!process.env.BREVO_API_KEY,
        recipient
      });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        error: err.message
      });
    }
  });
}
