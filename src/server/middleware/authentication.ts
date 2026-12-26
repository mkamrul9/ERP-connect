import type express from 'express';
import jwt from 'jsonwebtoken';
import { getJwtSecret } from '../config.js';
import { dbGet } from '../database/database.js';
export interface SessionUser {
  id: number;
  name: string;
  email: string;
  role: string;
  tenant_id: number;
}
export const currentUser = (req: express.Request) => (req as any).user as SessionUser;
export const isAdmin = (req: express.Request) => currentUser(req)?.role === 'Admin';
function readToken(req: express.Request) {
  const header = req.headers.authorization;
  if (header) return header.replace(/^Bearer\s+/i, '');
  const cookie = req.headers.cookie?.match(/(?:^|;\s*)token=([^;]+)/)?.[1];
  return cookie ? decodeURIComponent(cookie) : '';
}

/**
 * Resolves a token to the member as stored today, so removed members, role
 * changes, and password resets take effect immediately.
 */
export async function resolveSession(token: string, kind: 'session' | 'device' = 'session'): Promise<SessionUser | null> {
  let claims: any;
  try {
    claims = jwt.verify(token, getJwtSecret());
  } catch {
    return null;
  }
  // Attendance agents hold long-lived tokens that must never open the application.
  if (Boolean(claims.script) !== (kind === 'device')) return null;
  const member = await dbGet('SELECT id, name, email, role, tenant_id, password_changed_at FROM members WHERE id = ?', [claims.id]);
  if (!member || claims.tenant_id !== undefined && Number(claims.tenant_id) !== Number(member.tenant_id)) return null;
  if (kind === 'session' && member.password_changed_at && claims.iat < Math.floor(Number(member.password_changed_at) / 1000)) return null;
  return { id: Number(member.id), name: member.name, email: member.email, role: member.role, tenant_id: Number(member.tenant_id) };
}
export const authenticateToken = async (req: express.Request, res: express.Response, next: express.NextFunction) => {
  const token = readToken(req);
  if (!token) return void res.status(401).json({ error: 'Please sign in to continue.' });
  const user = await resolveSession(token);
  if (!user) return void res.status(401).json({ error: 'Your session has ended. Please sign in again.' });
  (req as any).user = user;
  next();
};
export const requireRole = (role: string) => (req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (currentUser(req)?.role !== role) return void res.status(403).json({ error: `Access denied. ${role} role required.` });
  next();
};
