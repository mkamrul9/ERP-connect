import type { Application } from 'express';
import jwt from 'jsonwebtoken';
import { getJwtSecret } from '../config.js';
import { currentUser, isAdmin, requireRole, resolveSession } from '../middleware/authentication.js';
import { getSetting, setSetting } from '../services/workspace-settings.js';
import { workspaceDate, workspaceTimeZone } from '../../shared/workspace.js';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { dbAll, dbGet, dbRun, tenantStorage } from '../database/database.js';
import { notifyAdmins } from '../services/notification-service.js';
import { getCleanClientIp, isIpMatching } from '../lib/network.js';
import { parseDbDate } from '../lib/dates.js';
const monthEnd = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10);
async function webhookSecret() {
  const saved = await getSetting('wifi_webhook_secret');
  if (saved) return saved;
  const created = randomBytes(24).toString('hex');
  await setSetting('wifi_webhook_secret', created);
  return created;
}
function matchesSecret(given: unknown, expected: string) {
  const left = Buffer.from(String(given || ''));
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}
export function registerAttendanceRoutes(app: Application) {
  // Timestamps are stored in UTC, so the query keeps a day of margin on both sides.
  const recordsBetween = async (first: string, last: string, memberId?: number) => {
    const from = new Date(`${first}T00:00:00Z`);
    const until = new Date(`${last}T00:00:00Z`);
    if (isNaN(from.getTime()) || isNaN(until.getTime())) return [];
    from.setUTCDate(from.getUTCDate() - 1);
    until.setUTCDate(until.getUTCDate() + 2);
    const rows = await dbAll(`SELECT a.*, m.name AS member_name, m.avatar_color
         FROM attendance a LEFT JOIN members m ON a.member_id = m.id
         WHERE a.timestamp >= ? AND a.timestamp < ?${memberId ? ' AND a.member_id = ?' : ''} ORDER BY a.timestamp ASC`, [from.toISOString().slice(0, 10), until.toISOString().slice(0, 10), ...(memberId ? [memberId] : [])]);
    return rows.map(row => ({ ...row, att_date: workspaceDate(parseDbDate(row.timestamp)) })).filter(row => row.att_date >= first && row.att_date <= last);
  };
  const month = (value: unknown) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(value)) ? String(value) : null;
  app.get('/api/attendance', async (req, res) => {
    const date = String(req.query.date || workspaceDate());
    res.json((await recordsBetween(date, date, isAdmin(req) ? undefined : currentUser(req).id)).reverse());
  });
  app.get('/api/attendance/monthly', async (req, res) => {
    const selected = month(req.query.month);
    const memberId = isAdmin(req) ? Number(req.query.member_id) : currentUser(req).id;
    if (!memberId || !selected) return void res.status(400).json({ error: 'member_id and month (YYYY-MM) are required.' });
    res.json(await recordsBetween(`${selected}-01`, monthEnd(selected), memberId));
  });
  app.get('/api/attendance/summary', async (req, res) => {
    const selected = month(req.query.month);
    if (!selected) return void res.status(400).json({ error: 'month (YYYY-MM) is required.' });
    res.json(await recordsBetween(`${selected}-01`, monthEnd(selected), isAdmin(req) ? undefined : currentUser(req).id));
  });
  app.post('/api/attendance', async (req, res) => {
    const {
      member_id,
      action_type
    } = req.body;
    if (!action_type || !['IN', 'OUT'].includes(action_type)) {
      return res.status(400).json({
        error: 'action_type must be IN or OUT.'
      });
    }
    if (!member_id) return res.status(400).json({
      error: 'member_id is required.'
    });
    const requestingUser = (req as any).user;
    if (requestingUser?.role !== 'Admin' && Number(member_id) !== Number(requestingUser?.id)) {
      return res.status(403).json({
        error: 'You can only check in/out for yourself.'
      });
    }
    const today = new Date().toLocaleDateString('en-CA', {
      timeZone: workspaceTimeZone()
    });
    const recentRows = (await dbAll(`SELECT id, action_type, timestamp FROM attendance WHERE member_id = ? AND action_type = ? ORDER BY id DESC LIMIT 20`, [member_id, action_type])) as any[];
    const duplicate = recentRows.find(r => {
      try {
        return new Date(r.timestamp).toLocaleDateString('en-CA', {
          timeZone: workspaceTimeZone()
        }) === today;
      } catch {
        return false;
      }
    });
    if (duplicate) {
      return res.status(409).json({
        error: action_type === 'IN' ? 'Already checked in today.' : 'Already checked out today.',
        code: 'ALREADY_RECORDED'
      });
    }
    if (action_type === 'OUT') {
      const inRows = (await dbAll(`SELECT id, timestamp FROM attendance WHERE member_id = ? AND action_type = 'IN' ORDER BY id DESC LIMIT 20`, [member_id])) as any[];
      const hasCheckedIn = inRows.some(r => {
        try {
          return new Date(r.timestamp).toLocaleDateString('en-CA', {
            timeZone: workspaceTimeZone()
          }) === today;
        } catch {
          return false;
        }
      });
      if (!hasCheckedIn) return res.status(400).json({
        error: 'Cannot check out before checking in.'
      });
    }
    const nowIso = new Date().toISOString();
    const {
      lastID
    } = await dbRun(`INSERT INTO attendance(member_id, action_type, timestamp) VALUES (?, ?, ?)`, [member_id, action_type, nowIso]);
    const rec = (await dbGet(`SELECT a.*, m.name AS member_name FROM attendance a LEFT JOIN members m ON a.member_id = m.id WHERE a.id = ?`, [lastID])) as any;
    const empName = rec?.member_name || 'An employee';
    const timeStr = new Date().toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: workspaceTimeZone()
    });
    await notifyAdmins(action_type === 'IN' ? `Check-In: ${empName} checked in at ${timeStr}.` : `Check-Out: ${empName} checked out at ${timeStr}.`, '/hr?tab=att');
    res.status(201).json(rec);
  });
  app.get('/api/settings/wifi', requireRole('Admin'), async (req, res) => {
    const rows = (await dbAll(`SELECT key, value FROM settings WHERE key IN ('office_wifi_ip','office_wifi_name','wifi_auto_attendance_enabled','auto_checkout_timeout_minutes')`)) as any[];
    const config: Record<string, string> = {};
    rows.forEach(r => {
      config[r.key] = r.value;
    });
    const clientIp = getCleanClientIp(req);
    res.json({
      office_wifi_ip: config['office_wifi_ip'] || '',
      office_wifi_name: config['office_wifi_name'] || 'Office Wi-Fi',
      wifi_auto_attendance_enabled: config['wifi_auto_attendance_enabled'] === 'true',
      auto_checkout_timeout_minutes: parseInt(config['auto_checkout_timeout_minutes'] || '40', 10),
      wifi_webhook_secret: await webhookSecret(),
      detected_client_ip: clientIp,
      is_matching_office_wifi: isIpMatching(clientIp, config['office_wifi_ip'] || '')
    });
  });
  app.post('/api/settings/wifi', requireRole('Admin'), async (req, res) => {
    try {
      const {
        office_wifi_ip,
        office_wifi_name,
        wifi_auto_attendance_enabled,
        auto_checkout_timeout_minutes
      } = req.body;
      const upsert = `INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`;
      if (office_wifi_ip !== undefined) await dbRun(upsert, ['office_wifi_ip', String(office_wifi_ip).trim()]);
      if (office_wifi_name !== undefined) await dbRun(upsert, ['office_wifi_name', String(office_wifi_name).trim()]);
      if (wifi_auto_attendance_enabled !== undefined) await dbRun(upsert, ['wifi_auto_attendance_enabled', String(wifi_auto_attendance_enabled)]);
      if (auto_checkout_timeout_minutes !== undefined) await dbRun(upsert, ['auto_checkout_timeout_minutes', String(auto_checkout_timeout_minutes)]);
      res.json({
        ok: true,
        message: 'Wi-Fi settings updated.'
      });
    } catch (err: any) {
      res.status(500).json({
        error: 'Failed to save Wi-Fi settings: ' + (err?.message || 'Unknown error')
      });
    }
  });
  app.get('/api/attendance/wifi-status', async (req, res) => {
    const clientIp = getCleanClientIp(req);
    const rows = (await dbAll(`SELECT key, value FROM settings WHERE key IN ('office_wifi_ip','office_wifi_name','wifi_auto_attendance_enabled')`)) as any[];
    const config: Record<string, string> = {};
    rows.forEach(r => {
      config[r.key] = r.value;
    });
    res.json({
      client_ip: clientIp,
      office_wifi_name: config['office_wifi_name'] || 'Office Wi-Fi',
      is_office_wifi: isIpMatching(clientIp, config['office_wifi_ip'] || ''),
      is_auto_enabled: config['wifi_auto_attendance_enabled'] === 'true'
    });
  });
  app.post('/api/attendance/wifi-heartbeat', async (req, res) => {
    const user = (req as any).user;
    if (!user?.id) return res.status(401).json({
      error: 'Authentication required.'
    });
    const clientIp = getCleanClientIp(req);
    const rows = (await dbAll(`SELECT key, value FROM settings WHERE key IN ('office_wifi_ip','wifi_auto_attendance_enabled')`)) as any[];
    const config: Record<string, string> = {};
    rows.forEach(r => {
      config[r.key] = r.value;
    });
    const isMatching = isIpMatching(clientIp, config['office_wifi_ip'] || '');
    const isEnabled = config['wifi_auto_attendance_enabled'] === 'true';
    if (!isEnabled) return res.json({
      is_office_wifi: isMatching,
      is_auto_enabled: false,
      auto_checked_in: false
    });
    const today = new Date().toLocaleDateString('en-CA', {
      timeZone: workspaceTimeZone()
    });
    if (isMatching) {
      const rows = (await dbAll(`SELECT * FROM attendance WHERE member_id = ?`, [user.id])) as any[];
      const existingIn = rows.find(r => parseDbDate(r.timestamp).toLocaleDateString('en-CA', {
        timeZone: workspaceTimeZone()
      }) === today && r.action_type === 'IN');
      let autoCheckedIn = false;
      if (!existingIn) {
        await dbRun(`INSERT INTO attendance(member_id, action_type, timestamp) VALUES (?, 'IN', ?)`, [user.id, new Date().toISOString()]);
        autoCheckedIn = true;
      }
      await dbRun(`INSERT INTO active_sessions(member_id, last_seen, ip, is_wifi) VALUES (?, CURRENT_TIMESTAMP, ?, 1)
           ON CONFLICT(member_id) DO UPDATE SET last_seen = CURRENT_TIMESTAMP, ip = excluded.ip, is_wifi = 1`, [user.id, clientIp]);
      return res.json({
        success: true,
        is_office_wifi: true,
        auto_checked_in: autoCheckedIn
      });
    }
    res.json({
      success: true,
      is_office_wifi: false,
      auto_checked_in: false
    });
  });
  app.post('/api/attendance/wifi-webhook', async (req, res) => {
    if (!matchesSecret(req.headers['x-webhook-secret'], await webhookSecret())) return res.status(401).json({
      error: 'A valid X-Webhook-Secret header is required.'
    });
    const {
      member_id,
      email,
      event,
      ip
    } = req.body;
    if (!event || !['CONNECT', 'DISCONNECT'].includes(event)) {
      return res.status(400).json({
        error: 'event must be CONNECT or DISCONNECT.'
      });
    }
    let member: any = null;
    if (member_id) member = await dbGet(`SELECT * FROM members WHERE id = ?`, [member_id]);else if (email) member = await dbGet(`SELECT * FROM members WHERE LOWER(TRIM(email)) = LOWER(?)`, [email]);
    if (!member) return res.status(404).json({
      error: 'Member not found.'
    });
    tenantStorage.enterWith(member.tenant_id);
    const today = new Date().toLocaleDateString('en-CA', {
      timeZone: workspaceTimeZone()
    });
    const nowIso = new Date().toISOString();
    const attRows = (await dbAll(`SELECT * FROM attendance WHERE member_id = ?`, [member.id])) as any[];
    const todayRows = attRows.filter(r => parseDbDate(r.timestamp).toLocaleDateString('en-CA', {
      timeZone: workspaceTimeZone()
    }) === today);
    const existingIn = todayRows.find(r => r.action_type === 'IN');
    const existingOut = todayRows.find(r => r.action_type === 'OUT');
    if (event === 'CONNECT') {
      if (!existingIn) {
        await dbRun(`INSERT INTO attendance(member_id, action_type, timestamp) VALUES (?, 'IN', ?)`, [member.id, nowIso]);
        await notifyAdmins(`Wi-Fi Auto Check-In: ${member.name} connected to Office Wi-Fi.`, '/hr?tab=att');
      }
      await dbRun(`INSERT INTO active_sessions(member_id, last_seen, ip, is_wifi) VALUES (?, CURRENT_TIMESTAMP, ?, 1)
           ON CONFLICT(member_id) DO UPDATE SET last_seen = CURRENT_TIMESTAMP, ip = excluded.ip, is_wifi = 1`, [member.id, ip || 'router-webhook']);
      return res.json({
        ok: true,
        action: 'IN',
        member_name: member.name
      });
    }
    if (existingIn && !existingOut) {
      await dbRun(`INSERT INTO attendance(member_id, action_type, timestamp) VALUES (?, 'OUT', ?)`, [member.id, nowIso]);
      await notifyAdmins(`Wi-Fi Auto Check-Out: ${member.name} disconnected from Office Wi-Fi.`, '/hr?tab=att');
    }
    await dbRun(`DELETE FROM active_sessions WHERE member_id = ?`, [member.id]);
    return res.json({
      ok: true,
      action: 'OUT',
      member_name: member.name
    });
  });
  app.post('/api/attendance/client-ping', async (req, res) => {
    const token = String(req.headers.authorization?.replace(/^Bearer\s+/i, '') || req.body?.token || '');
    const member = await resolveSession(token, 'device');
    if (!member) return res.status(401).json({
      error: 'This attendance agent is no longer valid. Download a new one.'
    });
    await tenantStorage.run(member.tenant_id, async () => {
    const action = req.body.action || 'PING';
    const hostname = String(req.body.hostname || '').slice(0, 100);
    const osName = String(req.body.os || req.body.os_name || 'Windows').slice(0, 50);
    const clientIp = getCleanClientIp(req);
    const rows = (await dbAll(`SELECT key, value FROM settings WHERE key IN ('office_wifi_ip','wifi_auto_attendance_enabled')`)) as any[];
    const config: Record<string, string> = {};
    rows.forEach(r => {
      config[r.key] = r.value;
    });
    const isMatching = isIpMatching(clientIp, config['office_wifi_ip'] || '');
    const isEnabled = config['wifi_auto_attendance_enabled'] === 'true';
    const today = new Date().toLocaleDateString('en-CA', {
      timeZone: workspaceTimeZone()
    });
    const nowIso = new Date().toISOString();
    const attRows = (await dbAll(`SELECT * FROM attendance WHERE member_id = ?`, [member.id])) as any[];
    const todayRecords = attRows.filter(r => parseDbDate(r.timestamp).toLocaleDateString('en-CA', {
      timeZone: workspaceTimeZone()
    }) === today);
    const existingIn = todayRecords.find(r => r.action_type === 'IN');
    const existingOut = todayRecords.find(r => r.action_type === 'OUT');
    if (action === 'SHUTDOWN') {
      let autoCheckedOut = false;
      if (existingIn && !existingOut) {
        await dbRun(`INSERT INTO attendance(member_id, action_type, timestamp) VALUES (?, 'OUT', ?)`, [member.id, nowIso]);
        autoCheckedOut = true;
        await notifyAdmins(`Laptop Auto Check-Out: ${member.name} turned off laptop (${hostname || 'Workstation'}).`, '/hr?tab=att');
      }
      await dbRun(`DELETE FROM active_sessions WHERE member_id = ?`, [member.id]);
      return res.json({
        success: true,
        action: 'OUT',
        auto_checked_out: autoCheckedOut,
        member_name: member.name
      });
    }
    if (isMatching && isEnabled) {
      let autoCheckedIn = false;
      if (!existingIn) {
        await dbRun(`INSERT INTO attendance(member_id, action_type, timestamp) VALUES (?, 'IN', ?)`, [member.id, nowIso]);
        autoCheckedIn = true;
        await notifyAdmins(`Laptop Auto Check-In: ${member.name} opened laptop (${hostname || 'Workstation'}).`, '/hr?tab=att');
      }
      await dbRun(`INSERT INTO active_sessions(member_id, last_seen, ip, is_wifi, hostname, os_name, device_type)
           VALUES (?, CURRENT_TIMESTAMP, ?, 1, ?, ?, 'LAPTOP')
           ON CONFLICT(member_id) DO UPDATE SET last_seen = CURRENT_TIMESTAMP, ip = excluded.ip, is_wifi = 1, hostname = excluded.hostname, os_name = excluded.os_name, device_type = 'LAPTOP'`, [member.id, clientIp, hostname, osName]);
      return res.json({
        success: true,
        is_office_wifi: true,
        auto_checked_in: autoCheckedIn,
        member_name: member.name
      });
    }
    return res.json({
      success: true,
      is_office_wifi: false,
      auto_checked_in: false,
      member_name: member.name
    });
    });
  });
  // A copy-and-paste installer needs a link that works outside the browser, so it
  // receives a code that expires quickly instead of the member's session.
  app.post('/api/attendance/setup-code', (req, res) => {
    res.json({ code: jwt.sign({ install: currentUser(req).id }, getJwtSecret(), { expiresIn: '15m' }) });
  });
  app.get('/api/attendance/download-script', async (req, res) => {
    let member: any = null;
    if (req.query.code) {
      try {
        const claims = jwt.verify(String(req.query.code), getJwtSecret()) as any;
        if (claims.install) member = await dbGet('SELECT id, name, tenant_id FROM members WHERE id = ?', [claims.install]);
      } catch {}
    } else {
      const cookie = req.headers.cookie?.match(/(?:^|;\s*)token=([^;]+)/)?.[1];
      if (cookie) member = await resolveSession(decodeURIComponent(cookie));
    }
    if (!member) return res.status(401).send('This setup link has expired. Open People & attendance to get a new one.');
    // The name is embedded in generated scripts, so only plain characters are kept.
    const safeName = String(member.name).replace(/[^\p{L}\p{N} .'-]/gu, '').replace(/'/g, '');
    const renderHostname = process.env.RENDER_EXTERNAL_HOSTNAME;
    let serverUrl: string;
    if (process.env.PUBLIC_URL) {
      serverUrl = process.env.PUBLIC_URL.replace(/\/+$/, '');
    } else if (renderHostname) {
      serverUrl = `https://${renderHostname}`;
    } else {
      const protocol = req.secure ? 'https' : 'http';
      serverUrl = `${protocol}://${req.headers.host || 'localhost:3000'}`;
    }
    const scriptToken = jwt.sign({
      id: member.id,
      tenant_id: member.tenant_id,
      script: true
    }, getJwtSecret(), {
      expiresIn: '365d'
    });
    const os = (req.query.os as string || 'windows').toLowerCase();
    const psScript = `# ERP-connect ERP - Automated Attendance Agent
  $serverUrl    = "${serverUrl}"
  $token        = "${scriptToken}"
  $employeeName = "${safeName}"
  $hostname_val = $env:COMPUTERNAME
  $os_val       = "Windows"
  
  function Send-Ping($action) {
      try {
          $body = @{ token = $token; action = $action; hostname = $hostname_val; os = $os_val } | ConvertTo-Json
          return Invoke-RestMethod -Uri "$serverUrl/api/attendance/client-ping" \`
              -Method Post -Body $body -ContentType "application/json" -TimeoutSec 15
      } catch { return $null }
  }
  
  Register-EngineEvent -SourceIdentifier ([System.Management.Automation.PsEngineEvent]::Exiting) -Action {
      Send-Ping "SHUTDOWN"
  } | Out-Null
  
  $maxRetries = 6; $initResp = $null
  for ($i = 0; $i -lt $maxRetries; $i++) {
      $initResp = Send-Ping "PING"
      if ($initResp) { break }
      Start-Sleep -Seconds 20
  }
  
  while ($true) {
      Start-Sleep -Seconds 60
      Send-Ping "PING" | Out-Null
  }
  `;
    if (os === 'ps1') {
      res.setHeader('Content-Type', 'text/plain');
      return res.send(psScript);
    }
    const psBase64 = Buffer.from(psScript, 'utf8').toString('base64');
    const vbsScript = `Set WshShell = CreateObject("WScript.Shell")\nWshShell.Run "powershell.exe -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & CreateObject("WScript.Shell").ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\\ERP-connectERP\\aol-attendance.ps1""", 0, False\n`;
    const vbsBase64 = Buffer.from(vbsScript, 'utf8').toString('base64');
    const batContent = `@echo off
  title ERP-connect ERP - Laptop Attendance Setup
  set "TARGET_DIR=%LOCALAPPDATA%\\ERP-connectERP"
  if not exist "%TARGET_DIR%" mkdir "%TARGET_DIR%"
  set "PS_SCRIPT=%TARGET_DIR%\\aol-attendance.ps1"
  set "VBS_SCRIPT=%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\Startup\\ERP-connectAttendance.vbs"
  echo [1/3] Installing agent...
  powershell -NoProfile -Command "$b64='${psBase64}'; [System.IO.File]::WriteAllBytes('%PS_SCRIPT%', [System.Convert]::FromBase64String($b64))"
  echo [2/3] Registering startup...
  powershell -NoProfile -Command "$b64='${vbsBase64}'; [System.IO.File]::WriteAllBytes('%VBS_SCRIPT%', [System.Convert]::FromBase64String($b64))"
  echo [3/3] Starting agent...
  wscript.exe "%VBS_SCRIPT%"
  echo SUCCESS! Automated Attendance is active.
  pause
  `;
    if (os === 'windows' || os === 'bat') {
      res.setHeader('Content-Disposition', `attachment; filename="ERP-connect-Attendance-${member.name.replace(/[^a-zA-Z0-9]/g, '_')}.bat"`);
      res.setHeader('Content-Type', 'application/x-bat');
      return res.send(batContent);
    }
    const shContent = `#!/bin/bash
  # ERP-connect ERP - Attendance Agent for ${safeName}
  SERVER_URL="${serverUrl}"
  TOKEN="${scriptToken}"
  HOSTNAME_VAL="$(hostname)"
  OS_NAME="$(uname -s)"
  send_ping() { curl -s -X POST "$SERVER_URL/api/attendance/client-ping" -H "Content-Type: application/json" -d "{\\"token\\":\\"$TOKEN\\",\\"action\\":\\"$1\\",\\"hostname\\":\\"$HOSTNAME_VAL\\",\\"os\\":\\"$OS_NAME\\"}" 2>/dev/null; }
  trap 'send_ping "SHUTDOWN"' EXIT SIGTERM
  send_ping "PING"
  while true; do sleep 60; send_ping "PING" > /dev/null; done
  `;
    res.setHeader('Content-Disposition', `attachment; filename="ERP-connect-Attendance-${member.name.replace(/[^a-zA-Z0-9]/g, '_')}.sh"`);
    res.setHeader('Content-Type', 'text/x-shellscript');
    return res.send(shContent);
  });
  app.get('/api/attendance/active-devices', requireRole('Admin'), async (_req, res) => {
    const rows = await dbAll(`SELECT a.*, m.name AS member_name, m.email, m.avatar_color
         FROM active_sessions a JOIN members m ON a.member_id = m.id
         WHERE a.is_wifi = 1 ORDER BY a.last_seen DESC`);
    res.json(rows);
  });
}
