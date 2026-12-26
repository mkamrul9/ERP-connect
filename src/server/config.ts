/** Runtime configuration. Secrets are never shipped with a built-in default. */
import { randomBytes } from 'node:crypto';
let jwtSecret = process.env.JWT_SECRET || '';
export function getJwtSecret() {
  if (!jwtSecret) throw new Error('The signing secret has not been loaded.');
  return jwtSecret;
}
export function setJwtSecret(value: string) {
  jwtSecret = value;
}
export const createSecret = () => randomBytes(48).toString('base64url');
export const isProduction = () => process.env.NODE_ENV === 'production';

/** Demo accounts and sample data exist in development, or when explicitly requested. */
export const isDemoMode = () => process.env.DEMO_MODE ? process.env.DEMO_MODE === 'true' : process.env.NEXT_PUBLIC_DEMO_MODE === 'true' || !isProduction();
