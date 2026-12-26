import BrandMark from '@/components/layout/BrandMark';
export default function OfflinePage() {
  return <main className="shell-loading"><BrandMark size={44} /><h1>You’re offline</h1><p>Your records stay on the server. Reconnect to carry on.</p><a className="btn btn-primary" href="/">Try again</a></main>;
}
