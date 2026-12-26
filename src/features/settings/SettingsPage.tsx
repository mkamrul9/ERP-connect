'use client';

import { useEffect, useState } from 'react';
import { Building2, DatabaseBackup, Mail, Sparkles, Users, Wifi } from 'lucide-react';
import AppHeader from '@/components/layout/AppHeader';
import PageHeader from '@/components/ui/PageHeader';
import useToast from '@/components/ui/useToast';
import AssistantSettings from './sections/AssistantSettings';
import AttendanceSettings from './sections/AttendanceSettings';
import CompanySettings from './sections/CompanySettings';
import DataSettings from './sections/DataSettings';
import EmailSettings from './sections/EmailSettings';
import TeamSettings from './sections/TeamSettings';
const sections = {
  company: { label: 'Company', icon: Building2, Section: CompanySettings },
  team: { label: 'Team', icon: Users, Section: TeamSettings },
  attendance: { label: 'Attendance', icon: Wifi, Section: AttendanceSettings },
  email: { label: 'Email', icon: Mail, Section: EmailSettings },
  assistant: { label: 'Assistant', icon: Sparkles, Section: AssistantSettings },
  data: { label: 'Backup', icon: DatabaseBackup, Section: DataSettings }
};
type Tab = keyof typeof sections;
export default function SettingsPage() {
  const [tab, setTab] = useState<Tab>('company');
  const { show, toast } = useToast();
  useEffect(() => {
    const wanted = new URL(window.location.href).searchParams.get('tab');
    if (wanted && wanted in sections) setTab(wanted as Tab);
  }, []);
  const choose = (next: Tab) => {
    setTab(next);
    window.history.replaceState(null, '', `?tab=${next}`);
  };
  const { Section } = sections[tab];
  return <><AppHeader /><div className="scroll"><div className="narrow-page"><PageHeader title="Settings" />
    <div className="settings-layout"><nav className="settings-tabs" aria-label="Settings sections">{(Object.keys(sections) as Tab[]).map(key => {
          const { label, icon: Icon } = sections[key];
          return <button key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => choose(key)}><Icon size={17} />{label}</button>;
        })}</nav><div className="settings-body"><Section notify={show} /></div></div>
  </div></div>{toast}</>;
}
