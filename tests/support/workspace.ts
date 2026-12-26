import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import jwt from 'jsonwebtoken';

/** Starts the real API on an isolated, temporary database. Each test file gets its own process. */
export async function startWorkspace(environment: Record<string, string> = {}) {
  for (const key of ['DATABASE_URL', 'POSTGRES_URL', 'BREVO_API_KEY', 'BREVO_SENDER_EMAIL', 'OLLAMA_URL', 'OLLAMA_MODEL', 'TRUST_PROXY', 'RENDER']) delete process.env[key];
  const folder = await mkdtemp(path.join(tmpdir(), 'erp-workspace-check-'));
  Object.assign(process.env, { SQLITE_DB_PATH: path.join(folder, 'verification.db'), JWT_SECRET: 'verification-secret', DEMO_MODE: 'true', ...environment });
  const { createApiApp } = await import('../../src/server/create-api-app.js');
  const database = await import('../../src/server/database/database.js');
  const app = await createApiApp({ backgroundJobs: false });
  const server = await new Promise<Server>(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const base = `http://127.0.0.1:${address.port}`;
  const token = (id = 101, claims: object = {}) => jwt.sign({ id, ...claims }, 'verification-secret', { expiresIn: '5m' });
  async function request(route: string, method = 'GET', body?: object, auth: string | null = token(), headers: Record<string, string> = {}) {
    const response = await fetch(`${base}/api/${route}`, { method, headers: { ...(auth ? { Authorization: `Bearer ${auth}` } : {}), 'Content-Type': 'application/json', ...headers }, ...(body ? { body: JSON.stringify(body) } : {}) });
    const text = await response.text();
    let data: any = text;
    try { data = JSON.parse(text); } catch { /* scripts and streams are plain text */ }
    return { status: response.status, data, text, headers: response.headers };
  }
  const addMember = async (member: { id: number; tenant_id?: number; role?: string; name?: string; email?: string }) => {
    const { id, tenant_id = 1, role = 'Employee', name = `Member ${id}`, email = `member${id}@company.test` } = member;
    await database.dbRun('INSERT OR IGNORE INTO tenants (id, name) VALUES (?, ?)', [tenant_id, `Tenant ${tenant_id}`]);
    await database.dbRun('INSERT INTO members (id, tenant_id, name, email, role, password_hash) VALUES (?, ?, ?, ?, ?, ?)', [id, tenant_id, name, email, role, 'unusable']);
  };
  const stop = async () => {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
    await database.closeDB();
    assert.equal(path.dirname(path.resolve(folder)), path.resolve(tmpdir()));
    await rm(folder, { recursive: true, force: true });
  };
  return { request, token, addMember, database, base, stop };
}
