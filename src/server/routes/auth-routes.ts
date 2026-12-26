import type { Application, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getJwtSecret, isDemoMode } from '../config.js';
import { dbGet, dbRun } from '../database/database.js';
import { authenticateToken, currentUser } from '../middleware/authentication.js';
import { getCleanClientIp } from '../lib/network.js';
import { emailPattern, passwordProblem } from '../lib/validation.js';
import { getWorkspaceProfile, saveWorkspaceProfile } from '../services/workspace-settings.js';
import { isValidCurrency, isValidTimeZone } from '../../shared/workspace.js';
const WINDOW = 15 * 60 * 1000;
const publicMember = (member: any) => ({ id: member.id, name: member.name, email: member.email, role: member.role, avatar_color: member.avatar_color });
const WEEK = 7 * 24 * 60 * 60 * 1000;

/** The browser session lives in a cookie that page scripts cannot read. */
function startSession(req: Request, res: Response, member: any) {
  const token = jwt.sign({ id: member.id, tenant_id: member.tenant_id }, getJwtSecret(), { expiresIn: '7d' });
  res.cookie('token', token, { httpOnly: true, sameSite: 'strict', secure: req.secure, path: '/', maxAge: WEEK });
  return token;
}

/** Passwords that earlier versions assigned automatically must be replaced. */
const SHIPPED_PASSWORDS = ['admin123', 'emp123', 'password123', 'Admin@123', 'Employee@123'];
export function registerAuthRoutes(app: Application) {
  const failures = new Map<string, { count: number; reset: number }>();
  const limited = (key: string, limit: number) => {
    const entry = failures.get(key);
    if (entry && entry.reset < Date.now()) failures.delete(key);
    return (failures.get(key)?.count || 0) >= limit;
  };
  const fail = (key: string) => {
    if (failures.size > 5000) for (const [id, entry] of failures) if (entry.reset < Date.now()) failures.delete(id);
    const entry = failures.get(key) || { count: 0, reset: Date.now() + WINDOW };
    entry.count++;
    failures.set(key, entry);
  };
  const needsSetup = async () => !(await dbGet('SELECT id FROM members LIMIT 1'));
  app.get('/api/health', async (_req, res) => {
    await dbGet('SELECT 1 AS ok');
    res.json({ status: 'ok' });
  });
  app.get('/api/setup/status', async (_req, res) => {
    res.json({ needs_setup: await needsSetup(), demo: isDemoMode(), company_name: (await getWorkspaceProfile()).company_name });
  });
  let settingUp = false;
  app.post('/api/setup', async (req, res) => {
    const { company_name, currency, timezone, name, email, password } = req.body || {};
    if (!String(company_name || '').trim() || !String(name || '').trim()) return void res.status(400).json({ error: 'Enter your company name and your own name.' });
    if (!emailPattern.test(String(email || '').trim())) return void res.status(400).json({ error: 'Enter a valid work email.' });
    const problem = passwordProblem(password);
    if (problem) return void res.status(400).json({ error: problem });
    if (!isValidCurrency(String(currency)) || !isValidTimeZone(String(timezone))) return void res.status(400).json({ error: 'Choose a currency and time zone.' });
    if (settingUp || !(await needsSetup())) return void res.status(409).json({ error: 'This workspace is already set up. Please sign in.' });
    settingUp = true;
    try {
      const hash = await bcrypt.hash(password, 12);
      const { lastID } = await dbRun(`INSERT INTO members (name, email, password_hash, role, avatar_color) VALUES (?, ?, ?, 'Admin', '#4f46e5')`, [String(name).trim(), String(email).trim().toLowerCase(), hash]);
      await saveWorkspaceProfile({ company_name, currency, timezone });
      const member = await dbGet('SELECT * FROM members WHERE id = ?', [lastID]);
      res.status(201).json({ token: startSession(req, res, member), user: publicMember(member) });
    } finally {
      settingUp = false;
    }
  });
  app.post('/api/auth/login', async (req: Request, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || !password) return void res.status(400).json({ error: 'Email and password are required.' });
    // Only failed attempts count, so a whole office behind one address is never locked out.
    const address = `ip:${getCleanClientIp(req)}`;
    const account = `account:${email}`;
    if (limited(address, 50) || limited(account, 8)) return void res.status(429).json({ error: 'Too many failed attempts. Try again in 15 minutes.' });
    const member = await dbGet('SELECT * FROM members WHERE LOWER(TRIM(email)) = ?', [email]);
    const valid = await bcrypt.compare(password, member?.password_hash || '$2b$10$CwTycUXWue0Thq9StjUM0uJ8Z8W4h1rj0Qm3s5w1r5rN0G8mJ9k5e');
    if (!member || !valid) {
      fail(address);
      fail(account);
      return void res.status(401).json({ error: 'That email and password don’t match. Please try again.' });
    }
    failures.delete(account);
    if (SHIPPED_PASSWORDS.includes(password) && !isDemoMode()) await dbRun('UPDATE members SET must_change_password = 1 WHERE id = ?', [member.id]);
    res.json({ token: startSession(req, res, member), user: publicMember(member) });
  });
  app.post('/api/auth/logout', (_req, res) => {
    res.clearCookie('token', { path: '/' });
    res.json({ ok: true });
  });
  app.get('/api/auth/me', authenticateToken, async (req, res) => {
    const member = await dbGet('SELECT * FROM members WHERE id = ?', [currentUser(req).id]);
    res.json({ user: publicMember(member), workspace: await getWorkspaceProfile(), must_change_password: !isDemoMode() && Boolean(Number(member.must_change_password)) });
  });
  app.post('/api/auth/password', authenticateToken, async (req, res) => {
    const member = await dbGet('SELECT * FROM members WHERE id = ?', [currentUser(req).id]);
    const account = `password:${member.id}`;
    if (limited(account, 8)) return void res.status(429).json({ error: 'Too many failed attempts. Try again in 15 minutes.' });
    if (!(await bcrypt.compare(String(req.body?.current_password || ''), member.password_hash || ''))) {
      fail(account);
      return void res.status(400).json({ error: 'Your current password is not correct.' });
    }
    const problem = passwordProblem(req.body?.new_password);
    if (problem) return void res.status(400).json({ error: problem });
    await dbRun('UPDATE members SET password_hash = ?, password_changed_at = ?, must_change_password = 0 WHERE id = ?', [await bcrypt.hash(req.body.new_password, 12), Date.now(), member.id]);
    res.json({ token: startSession(req, res, member) });
  });
}
