'use client';

import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';
import { Laptop } from 'lucide-react';
import { api, errorText } from '@/lib/http';
interface WifiSettings {
  office_wifi_ip: string;
  office_wifi_name: string;
  wifi_auto_attendance_enabled: boolean;
  auto_checkout_timeout_minutes: number | string;
  detected_client_ip?: string;
  is_matching_office_wifi?: boolean;
  wifi_webhook_secret?: string;
}
interface Device {
  member_id: number;
  member_name?: string;
  name?: string;
  hostname?: string;
  os_name?: string;
  last_seen: string;
}
export default function AttendanceSettings({ notify }: { notify: (text: string) => void }) {
  const [form, setForm] = useState<WifiSettings | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<WifiSettings>('/api/settings/wifi').then(setForm).catch(failure => setError(errorText(failure)));
    api<Device[]>('/api/attendance/active-devices').then(setDevices).catch(() => {/* The list is informational. */});
  }, []);
  const save = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/api/settings/wifi', 'POST', form);
      setForm(await api<WifiSettings>('/api/settings/wifi'));
      notify('Attendance settings saved.');
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  };
  if (!form) return <section className="overview-panel empty-state">{error || 'Loading attendance settings…'}</section>;
  const addresses = form.office_wifi_ip.split(',').map(item => item.trim()).filter(Boolean);
  const detected = form.detected_client_ip || '';
  return <><form className="overview-panel form-panel" onSubmit={save}><h2>Automatic attendance</h2><p className="panel-note">People are checked in when they open the app on the office network. Without it, everyone checks in with the button on Overview.</p>{error && <div className="form-error" role="alert">{error}</div>}
    <label className="check-row"><input type="checkbox" checked={form.wifi_auto_attendance_enabled} onChange={event => setForm({ ...form, wifi_auto_attendance_enabled: event.target.checked })} />Check people in automatically on the office network</label>
    <div className="form-grid"><label className="form-field full">Office IP addresses<input value={form.office_wifi_ip} onChange={event => setForm({ ...form, office_wifi_ip: event.target.value })} placeholder="Separate several with commas" /><small>{detected ? <>You are connected from {detected}. {!addresses.includes(detected) && <button type="button" className="btn-text" onClick={() => setForm({ ...form, office_wifi_ip: [...addresses, detected].join(', ') })}>Add this address</button>}</> : 'Connect from the office to see its address here.'}</small></label>
      <label className="form-field">Network name<input maxLength={100} value={form.office_wifi_name} onChange={event => setForm({ ...form, office_wifi_name: event.target.value })} /></label>
      <label className="form-field">Check out after (minutes away)<input type="number" min="1" max="1440" value={form.auto_checkout_timeout_minutes} onChange={event => setForm({ ...form, auto_checkout_timeout_minutes: event.target.value })} /></label></div>
    <details className="more-details"><summary>Connect a router or script</summary><p>Send a POST request to <code>/api/attendance/wifi-webhook</code> with <code>{'{"event":"CONNECT","email":"person@company.com"}'}</code> and this header:</p><p><code>X-Webhook-Secret: {form.wifi_webhook_secret || '—'}</code></p></details>
    <div className="form-actions"><button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</button></div></form>
    {devices.length > 0 && <section className="overview-panel"><div className="panel-heading"><h2>Connected now</h2></div><ul className="member-list">{devices.map(device => <li key={device.member_id}><span className="entity-icon"><Laptop size={16} /></span><div><strong>{device.member_name || device.name}</strong><small>{[device.hostname, device.os_name].filter(Boolean).join(' · ') || 'Browser'}</small></div></li>)}</ul></section>}</>;
}
