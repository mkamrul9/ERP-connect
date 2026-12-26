import { Building2, CalendarDays, CircleHelp, FileText, KeyRound, LayoutDashboard, ListTodo, Package, ReceiptText, Settings2, Sparkles, Users, Wallet, Workflow } from 'lucide-react';
export const navigationGroups = ['Every day', 'Business', 'Manage'] as const;
export const navigation = [
  { href: '/', label: 'Overview', group: 'Every day', icon: LayoutDashboard, description: 'What needs attention today', admin: false },
  { href: '/assistant', label: 'Assistant', group: 'Every day', icon: Sparkles, description: 'Ask questions and prepare records with your local AI', admin: false },
  { href: '/dashboard', label: 'Tasks', group: 'Every day', icon: ListTodo, description: 'Assignments, priorities and progress', admin: false },
  { href: '/hr', label: 'People', group: 'Every day', icon: Users, description: 'Attendance, time off and your team', admin: false },
  { href: '/crm', label: 'Customers', group: 'Business', icon: Building2, description: 'Relationships and your sales pipeline', admin: true },
  { href: '/invoices', label: 'Invoices', group: 'Business', icon: ReceiptText, description: 'Quotes, invoices and payments received', admin: true },
  { href: '/accounts', label: 'Expenses', group: 'Business', icon: Wallet, description: 'What the company spends', admin: true },
  { href: '/meetings', label: 'Meetings', group: 'Business', icon: CalendarDays, description: 'Upcoming conversations', admin: true },
  { href: '/tenders', label: 'Tenders', group: 'Business', icon: FileText, description: 'Opportunities and submissions', admin: true },
  { href: '/inventory', label: 'Inventory', group: 'Business', icon: Package, description: 'Equipment, ownership and availability', admin: true },
  { href: '/credentials', label: 'Access & renewals', group: 'Manage', icon: KeyRound, description: 'Logins, licences and expiry dates', admin: true },
  { href: '/automations', label: 'Workflows', group: 'Manage', icon: Workflow, description: 'Rules that run when something happens', admin: true },
  { href: '/admin', label: 'Settings', group: 'Manage', icon: Settings2, description: 'Company, team, email and AI', admin: true },
  { href: '/chat', label: 'Help', group: 'Manage', icon: CircleHelp, description: 'Learn everyday tasks', admin: false }
];
export const isAdminRoute = (pathname: string) => navigation.some(item => item.admin && (pathname === item.href || pathname.startsWith(`${item.href}/`)));
