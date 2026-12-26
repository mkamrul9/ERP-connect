export function parseDbDate(raw: string | Date): Date {
  if (!raw) return new Date();
  if (raw instanceof Date) return raw;
  let s = String(raw).trim();
  if (s.endsWith('Z') || s.includes('+') || s.includes('-') && s.lastIndexOf('-') > 10) {
    return new Date(s);
  }
  if (s.includes('T')) return new Date(s + 'Z');
  return new Date(s.replace(' ', 'T') + 'Z');
}
