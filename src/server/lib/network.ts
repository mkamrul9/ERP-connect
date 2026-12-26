import type express from 'express';

/**
 * Returns the caller's address. Forwarding headers are only honoured when the
 * deployment declares a proxy (see TRUST_PROXY), because anyone can send them.
 */
export function getCleanClientIp(req: express.Request): string {
  const cloudflare = process.env.RENDER ? req.headers['cf-connecting-ip'] : undefined;
  let address = typeof cloudflare === 'string' ? cloudflare.trim() : req.ip || req.socket?.remoteAddress || '';
  if (address.startsWith('::ffff:')) address = address.substring(7);
  return !address || address === '::1' ? '127.0.0.1' : address;
}
export function isIpMatching(clientIp: string, allowedIpsStr: string): boolean {
  if (!clientIp || !allowedIpsStr) return false;
  const list = allowedIpsStr.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  const clean = clientIp.toLowerCase();
  for (const item of list) {
    if (item === clean) return true;
    if ((item === '127.0.0.1' || item === '::1' || item === 'localhost') && (clean === '127.0.0.1' || clean === '::1')) return true;
    if (item.endsWith('*') && clean.startsWith(item.slice(0, -1))) return true;
    if (item.endsWith('.') && clean.startsWith(item)) return true;
  }
  return false;
}
