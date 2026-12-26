'use client';

import { Building2, CalendarDays, FileText, ListTodo, Package, ReceiptText, TreePalm, Wallet } from 'lucide-react';
import { useAuth } from '@/providers/AuthProvider';
import Dialog from '@/components/ui/Dialog';
const actions = [
  { label: 'Task', href: '/dashboard?create=1', icon: ListTodo, admin: false },
  { label: 'Time off', href: '/hr?tab=leave&create=1', icon: TreePalm, admin: false },
  { label: 'Invoice or quote', href: '/invoices?create=1', icon: ReceiptText, admin: true },
  { label: 'Expense', href: '/accounts?create=1', icon: Wallet, admin: true },
  { label: 'Customer', href: '/crm?create=1', icon: Building2, admin: true },
  { label: 'Meeting', href: '/meetings?create=1', icon: CalendarDays, admin: true },
  { label: 'Tender', href: '/tenders?create=1', icon: FileText, admin: true },
  { label: 'Asset', href: '/inventory?create=1', icon: Package, admin: true }
];
export default function QuickCreate({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  // Full navigation lets the page read ?create=1 even when it is already open.
  return <Dialog title="Create new" onClose={onClose}><div className="quick-create-grid">{actions.filter(action => !action.admin || user?.role === 'Admin').map(({ href, label, icon: Icon }) => <a href={href} key={href}><Icon size={20} /><span>{label}</span></a>)}</div></Dialog>;
}
