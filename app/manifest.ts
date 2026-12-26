import type { MetadataRoute } from 'next';
export default function manifest(): MetadataRoute.Manifest {
  const icons = [192, 512].flatMap(size => (['any', 'maskable'] as const).map(purpose => ({ src: `/icon-${size}x${size}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose })));
  return {
    id: '/',
    name: 'ERP-connect',
    short_name: 'ERP-connect',
    description: 'Tasks, people, customers, invoices and expenses for your company.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#f4f6f5',
    theme_color: '#ffffff',
    categories: ['business', 'productivity'],
    icons,
    shortcuts: [{ name: 'Tasks', url: '/dashboard' }, { name: 'Record an expense', url: '/accounts?create=1' }, { name: 'Ask the assistant', url: '/assistant' }]
  };
}
