import { ImageResponse } from 'next/og';

/** The mark keeps clear of the edges so phones can crop it to any shape. */
export function appIcon(size: number) {
  const bar = (width: number, offset: number) => <div style={{ width: size * width, height: size * 0.085, borderRadius: size, background: '#fff', marginLeft: size * offset }} />;
  return new ImageResponse(<div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: size * 0.085, paddingLeft: size * 0.25, background: '#1f8a78' }}>{bar(0.31, 0)}{bar(0.5, 0)}{bar(0.31, 0.19)}</div>, { width: size, height: size });
}
