/** Root document: fonts, global styles, and the providers every page relies on. */
import type { ReactNode } from 'react';
import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import '@/styles/base.css';
import '@/styles/workspace.css';
import '@/styles/readability.css';
import '@/styles/shell.css';
import AuthenticatedLayout from '@/components/layout/AuthenticatedLayout';
import { AuthProvider } from '@/providers/AuthProvider';
import { DisplayPreferencesProvider } from '@/providers/DisplayPreferencesProvider';
import { ThemeProvider, themeScript } from '@/providers/ThemeProvider';
const inter = Inter({ subsets: ['latin'] });
export const metadata: Metadata = {
  title: 'ERP-connect',
  description: 'Tasks, people, customers, invoices and expenses for your company.',
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'ERP-connect' },
  formatDetection: { telephone: false }
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#ffffff' };
export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en" data-theme="light" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head><body className={inter.className}><AuthProvider><ThemeProvider><DisplayPreferencesProvider><AuthenticatedLayout>{children}</AuthenticatedLayout></DisplayPreferencesProvider></ThemeProvider></AuthProvider></body></html>;
}
