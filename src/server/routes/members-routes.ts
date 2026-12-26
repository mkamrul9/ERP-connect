import type { Application } from 'express';
import bcrypt from 'bcryptjs';
import { currentUser, isAdmin, requireRole } from '../middleware/authentication.js';
import { dbAll, dbGet, dbRun } from '../database/database.js';
import { emailPattern, passwordProblem } from '../lib/validation.js';
const colors = ['#4f46e5', '#0d9488', '#c2410c', '#2563eb', '#be185d', '#7c3aed', '#15803d', '#b45309'];
export function registerMembersRoutes(app: Application) {
  const readMember = (body: any) => ({
    name: String(body?.name || '').trim().slice(0, 120),
    email: String(body?.email || '').trim().toLowerCase(),
    role: String(body?.role || 'Employee').trim().slice(0, 60),
    job_title: String(body?.job_title || '').trim().slice(0, 120)
  });
  const problemWith = async (member: ReturnType<typeof readMember>, id = 0) => {
    if (!member.name) return 'Enter a name.';
    if (!emailPattern.test(member.email)) return 'Enter a valid email. It is used to sign in.';
    // Sign-in looks people up by email alone, so an address is unique across the installation.
    const taken = await dbGet('SELECT id FROM members WHERE LOWER(TRIM(email)) = ? AND id <> ? AND tenant_id IS NOT NULL', [member.email, id]);
    return taken ? 'Another member already uses this email.' : null;
  };
  const otherAdmins = async (id: number) => Number((await dbGet(`SELECT COUNT(*) AS c FROM members WHERE role = 'Admin' AND id <> ?`, [id])).c);
  app.get('/api/members', async (req, res) => {
    const members = await dbAll('SELECT id, name, email, role, job_title, avatar_color, created_at FROM members ORDER BY name');
    res.json(isAdmin(req) ? members : members.map(({ created_at, ...member }) => member));
  });
  app.post('/api/members', requireRole('Admin'), async (req, res) => {
    const member = readMember(req.body);
    const problem = (await problemWith(member)) || passwordProblem(req.body?.password);
    if (problem) return void res.status(400).json({ error: problem });
    const color = colors[Math.floor(Math.random() * colors.length)];
    const { lastID } = await dbRun(`INSERT INTO members (name, email, role, job_title, avatar_color, password_hash, must_change_password) VALUES (?, ?, ?, ?, ?, ?, ?)`, [member.name, member.email, member.role, member.job_title, color, await bcrypt.hash(req.body.password, 12), 1]);
    res.status(201).json({ id: lastID });
  });
  app.put('/api/members/:id', requireRole('Admin'), async (req, res) => {
    const id = Number(req.params.id);
    const existing = await dbGet('SELECT id, role FROM members WHERE id = ?', [id]);
    if (!existing) return void res.status(404).json({ error: 'This member no longer exists.' });
    const member = readMember(req.body);
    const problem = (await problemWith(member, id)) || (req.body?.password ? passwordProblem(req.body.password) : null);
    if (problem) return void res.status(400).json({ error: problem });
    if (existing.role === 'Admin' && member.role !== 'Admin' && !(await otherAdmins(id))) return void res.status(400).json({ error: 'Your workspace needs at least one administrator.' });
    await dbRun('UPDATE members SET name = ?, email = ?, role = ?, job_title = ? WHERE id = ?', [member.name, member.email, member.role, member.job_title, id]);
    if (req.body?.password) await dbRun('UPDATE members SET password_hash = ?, password_changed_at = ?, must_change_password = ? WHERE id = ?', [await bcrypt.hash(req.body.password, 12), Date.now(), id === currentUser(req).id ? 0 : 1, id]);
    res.json({ success: true });
  });
  app.delete('/api/members/:id', requireRole('Admin'), async (req, res) => {
    const id = Number(req.params.id);
    if (id === currentUser(req).id) return void res.status(400).json({ error: 'You can’t remove your own account.' });
    const existing = await dbGet('SELECT id, role FROM members WHERE id = ?', [id]);
    if (!existing) return void res.status(404).json({ error: 'This member no longer exists.' });
    if (existing.role === 'Admin' && !(await otherAdmins(id))) return void res.status(400).json({ error: 'Your workspace needs at least one administrator.' });
    await dbRun('UPDATE tasks SET assigned_to = NULL WHERE assigned_to = ?', [id]);
    await dbRun('DELETE FROM active_sessions WHERE member_id = ?', [id]);
    await dbRun('DELETE FROM members WHERE id = ?', [id]);
    res.json({ success: true });
  });
}
