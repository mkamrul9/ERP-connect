/**
 * Company profile and regional settings shared by the API and the browser.
 * The active locale is held here so formatting helpers stay synchronous.
 */
export interface WorkspaceProfile {
  company_name: string;
  currency: string;
  timezone: string;
  weekend_days: string;
  company_email: string;
  company_phone: string;
  company_address: string;
  tax_id: string;
  tax_label: string;
  default_tax_rate: string;
  invoice_footer: string;
}
export const workspaceDefaults: WorkspaceProfile = {
  company_name: 'My workspace',
  currency: 'BDT',
  timezone: 'Asia/Dhaka',
  weekend_days: '5,6',
  company_email: '',
  company_phone: '',
  company_address: '',
  tax_id: '',
  tax_label: 'VAT',
  default_tax_rate: '0',
  invoice_footer: 'Thank you for your business.'
};
export const currencies = ['BDT', 'USD', 'EUR', 'GBP', 'INR', 'PKR', 'LKR', 'NPR', 'AED', 'SAR', 'QAR', 'KWD', 'OMR', 'MYR', 'SGD', 'IDR', 'THB', 'PHP', 'VND', 'CNY', 'JPY', 'KRW', 'AUD', 'NZD', 'CAD', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'TRY', 'EGP', 'NGN', 'KES', 'GHS', 'ZAR', 'BRL', 'MXN'];
const active = {
  currency: workspaceDefaults.currency,
  timezone: workspaceDefaults.timezone,
  weekend: [5, 6]
};
export function isValidTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}
export const isValidCurrency = (value: string) => /^[A-Z]{3}$/.test(value);
export function setWorkspaceLocale(profile: Partial<WorkspaceProfile>) {
  if (profile.currency && isValidCurrency(profile.currency)) active.currency = profile.currency;
  if (profile.timezone && isValidTimeZone(profile.timezone)) active.timezone = profile.timezone;
  if (profile.weekend_days !== undefined) active.weekend = String(profile.weekend_days).split(',').filter(day => /^[0-6]$/.test(day.trim())).map(Number);
}
export const workspaceTimeZone = () => active.timezone;
export const workspaceCurrency = () => active.currency;
export const isWeekendDay = (dayOfWeek: number) => active.weekend.includes(dayOfWeek);

/** Calendar date (YYYY-MM-DD) in the company's time zone. */
export const workspaceDate = (date: Date = new Date()) => date.toLocaleDateString('en-CA', { timeZone: active.timezone });
export const workspaceZoneLabel = () => new Intl.DateTimeFormat('en-US', { timeZone: active.timezone, timeZoneName: 'short' }).formatToParts(new Date()).find(part => part.type === 'timeZoneName')?.value || '';
export function formatMoney(value: number | string | null | undefined, decimals?: number) {
  const amount = Number(value || 0);
  const digits = decimals ?? (Number.isInteger(amount) ? 0 : 2);
  return new Intl.NumberFormat('en', { style: 'currency', currency: active.currency, currencyDisplay: 'narrowSymbol', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(amount);
}
function offsetAt(instant: Date) {
  const name = new Intl.DateTimeFormat('en-US', { timeZone: active.timezone, timeZoneName: 'longOffset' }).formatToParts(instant).find(part => part.type === 'timeZoneName')?.value || 'GMT';
  return name === 'GMT' ? '+00:00' : name.replace('GMT', '');
}

/** Adds the company's UTC offset to a wall-clock string such as 2026-10-18T09:00. */
export function withWorkspaceOffset(value: string) {
  const local = value.trim().replace(' ', 'T');
  if (/Z$|[+-]\d{2}:?\d{2}$/.test(local.slice(10))) return local;
  const complete = local.length === 10 ? `${local}T00:00:00` : local.length === 16 ? `${local}:00` : local;
  const guess = new Date(complete + 'Z');
  if (isNaN(guess.getTime())) return local;
  // The second pass corrects dates that fall next to a daylight-saving change.
  const first = offsetAt(guess);
  return complete + offsetAt(new Date(complete + first));
}

/** The moment a stored date refers to. Values without an offset are company-local. */
export const workspaceInstant = (value: string) => new Date(withWorkspaceOffset(value));

/** Company-local value for a datetime-local input. */
export function workspaceInput(value: string | null | undefined) {
  if (!value) return '';
  const instant = workspaceInstant(value);
  if (isNaN(instant.getTime())) return '';
  return `${workspaceDate(instant)}T${instant.toLocaleTimeString('en-GB', { timeZone: active.timezone, hour: '2-digit', minute: '2-digit' })}`;
}
export const formatDateTime = (value: string | null | undefined) => {
  const instant = value ? workspaceInstant(value) : null;
  return instant && !isNaN(instant.getTime()) ? instant.toLocaleString('en-GB', { timeZone: active.timezone, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
};
