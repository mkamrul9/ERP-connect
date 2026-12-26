import { dbAll, dbGet, dbRun } from '../database/database.js';
import { createSecret, setJwtSecret } from '../config.js';
import { setWorkspaceLocale, workspaceDefaults } from '../../shared/workspace.js';
import type { WorkspaceProfile } from '../../shared/workspace.js';
const profileKeys = Object.keys(workspaceDefaults) as (keyof WorkspaceProfile)[];
export async function getSetting(key: string): Promise<string | null> {
  return (await dbGet('SELECT value FROM settings WHERE key = ?', [key]))?.value ?? null;
}
export async function setSetting(key: string, value: string) {
  await dbRun('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, value]);
}
export async function getWorkspaceProfile(): Promise<WorkspaceProfile> {
  const rows = await dbAll(`SELECT key, value FROM settings WHERE key IN (${profileKeys.map(() => '?').join(', ')})`, profileKeys);
  return { ...workspaceDefaults, ...Object.fromEntries(rows.map(row => [row.key, row.value ?? ''])) };
}
export async function saveWorkspaceProfile(values: Partial<WorkspaceProfile>) {
  for (const key of profileKeys) if (values[key] !== undefined) await setSetting(key, String(values[key]).trim());
  const profile = await getWorkspaceProfile();
  setWorkspaceLocale(profile);
  return profile;
}

/** Uses JWT_SECRET when provided; otherwise creates one secret and keeps it with the workspace. */
export async function loadSigningSecret() {
  if (process.env.JWT_SECRET) return setJwtSecret(process.env.JWT_SECRET);
  await dbRun('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING', ['jwt_secret', createSecret()]);
  setJwtSecret((await getSetting('jwt_secret'))!);
}
