import { DatabaseBackup } from 'lucide-react';
export default function DataSettings(_props: { notify: (text: string) => void }) {
  return <section className="overview-panel form-panel"><h2>Backup</h2><p className="panel-note">Downloads every record in one file: people, tasks, attendance, customers, invoices, expenses and more. Sign-in passwords are left out, but saved access details are included, so keep the file somewhere safe.</p><div className="form-actions"><a className="btn btn-primary" href="/api/workspace/export" download><DatabaseBackup size={16} />Download backup</a></div></section>;
}
