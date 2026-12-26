import type React from 'react';
const hues = [168, 212, 262, 24, 340, 88, 190, 46];

/** Initials on a soft tint chosen from the name, so a person looks the same everywhere. */
export default function Avatar({ name, size = 32 }: { name?: string | null | undefined; size?: number }) {
  const text = name?.trim() || '?';
  const hue = hues[[...text].reduce((sum, character) => sum + character.charCodeAt(0), 0) % hues.length];
  return <span className="avatar" aria-hidden="true" style={{ '--hue': hue, width: size, height: size, fontSize: Math.max(10, size * 0.36) } as React.CSSProperties}>{text.split(/\s+/).map(word => word[0]).slice(0, 2).join('').toUpperCase()}</span>;
}
