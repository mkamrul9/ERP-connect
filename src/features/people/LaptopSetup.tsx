'use client';

import { useEffect, useState } from 'react';
import { Copy } from 'lucide-react';
import Dialog from '@/components/ui/Dialog';
import { api, errorText } from '@/lib/http';

/** Shows the command that installs the background attendance check on a laptop. */
export default function LaptopSetup({ onClose, notify }: { onClose: () => void; notify: (text: string) => void }) {
  const [system, setSystem] = useState<'windows' | 'mac'>(() => /Mac|Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent) ? 'mac' : 'windows');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    api<{ code: string }>('/api/attendance/setup-code', 'POST').then(result => setCode(result.code)).catch(failure => setError(errorText(failure)));
  }, []);
  const url = `${window.location.origin}/api/attendance/download-script?code=${code}&os=`;
  const command = system === 'windows' ? `$d="$env:LOCALAPPDATA\\ERP-connect"; New-Item -ItemType Directory -Force -Path $d | Out-Null; Invoke-WebRequest -UseBasicParsing -Uri "${url}ps1" -OutFile "$d\\attendance.ps1"; $s="$env:APPDATA\\Microsoft\\Windows\\Start Menu\\Programs\\Startup\\ERP-connect attendance.vbs"; 'CreateObject("WScript.Shell").Run "powershell.exe -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & CreateObject("WScript.Shell").ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\\ERP-connect\\attendance.ps1""", 0, False' | Out-File $s -Encoding ascii; Start-Process wscript "\`"$s\`""; Write-Host "Attendance is set up."` : `curl -fsS "${url}mac" -o ~/erp-connect-attendance.sh && chmod +x ~/erp-connect-attendance.sh && ~/erp-connect-attendance.sh`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      notify('Command copied.');
    } catch {
      setError('Copying was blocked. Select the command and copy it by hand.');
    }
  };
  return <Dialog title="Check in from your laptop" onClose={onClose}>{error && <div className="form-error" role="alert">{error}</div>}
    <p className="dialog-note">Installs a small program that starts with your computer and checks you in on the office network. It sends your computer’s name and system, and nothing else.</p>
    <div className="segmented" role="group" aria-label="Computer type"><button aria-pressed={system === 'windows'} onClick={() => setSystem('windows')}>Windows</button><button aria-pressed={system === 'mac'} onClick={() => setSystem('mac')}>Mac or Linux</button></div>
    <ol className="setup-steps"><li>Open {system === 'windows' ? 'PowerShell from the Start menu' : 'Terminal'}.</li><li>Paste this command and press Enter. It works for 15 minutes.</li></ol>
    <pre className="command-block">{code ? command : 'Preparing your command…'}</pre>
    <div className="dialog-footer"><button className="btn btn-primary" disabled={!code} onClick={copy}><Copy size={16} />Copy command</button></div></Dialog>;
}
