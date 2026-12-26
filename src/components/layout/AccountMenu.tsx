'use client';

import { useState } from 'react';
import { Download, KeyRound, LogOut, Moon, SlidersHorizontal, Sun } from 'lucide-react';
import Avatar from '@/components/ui/Avatar';
import Dialog from '@/components/ui/Dialog';
import useInstallPrompt from '@/hooks/useInstallPrompt';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/providers/ThemeProvider';
import DisplaySettings from './DisplaySettings';
import { useShell } from './ShellContext';
export default function AccountMenu() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { open } = useShell();
  const install = useInstallPrompt();
  const [dialog, setDialog] = useState<'display' | 'install' | null>(null);
  const close = () => document.getElementById('account-menu')?.hidePopover();
  const choose = (action: () => void) => () => {
    close();
    action();
  };
  return <>
    <button className="shell-account" popoverTarget="account-menu" aria-label="Your account"><Avatar name={user?.name} size={34} /></button>
    <div id="account-menu" className="menu-popover" popover="auto">
      <div className="menu-person"><Avatar name={user?.name} size={38} /><span><strong>{user?.name}</strong><small>{user?.email}</small></span></div>
      <button onClick={toggleTheme}>{theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}{theme === 'dark' ? 'Light appearance' : 'Dark appearance'}</button>
      <button onClick={choose(() => setDialog('display'))}><SlidersHorizontal size={17} />Text size and spacing</button>
      <button onClick={choose(() => open('password'))}><KeyRound size={17} />Change password</button>
      {!install.installed && <button onClick={choose(() => install.prompt ? install.prompt() : setDialog('install'))}><Download size={17} />Install app</button>}
      <button onClick={logout}><LogOut size={17} />Sign out</button>
    </div>
    {dialog === 'display' && <DisplaySettings onClose={() => setDialog(null)} />}
    {dialog === 'install' && <Dialog title="Install on this device" onClose={() => setDialog(null)}><div className="prose"><p><strong>iPhone or iPad:</strong> open this page in Safari, tap Share, then “Add to Home Screen”.</p><p><strong>Android:</strong> open the browser menu and tap “Install app” or “Add to Home screen”.</p><p><strong>Computer:</strong> in Chrome or Edge, use the install icon at the end of the address bar.</p><p className="muted">Installing needs a secure address that starts with https.</p></div></Dialog>}
  </>;
}
