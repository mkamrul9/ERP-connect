import type { ReactNode } from 'react';
const inline = (text: string): ReactNode[] => text.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((part, index) => part.startsWith('**') && part.length > 4 ? <strong key={index}>{part.slice(2, -2)}</strong> : part.startsWith('`') && part.length > 2 ? <code key={index}>{part.slice(1, -1)}</code> : part);

/** Renders the small part of Markdown that models use, as text nodes only. */
export default function MessageText({ text }: { text: string }) {
  const blocks: { list: boolean; lines: string[] }[] = [];
  for (const line of text.split('\n')) {
    const item = /^\s*(?:[-*•]|\d+[.)])\s+/.exec(line);
    const last = blocks.at(-1);
    if (item) {
      if (last?.list) last.lines.push(line.slice(item[0].length));else blocks.push({ list: true, lines: [line.slice(item[0].length)] });
    } else if (line.trim()) blocks.push({ list: false, lines: [line.replace(/^#+\s*/, '')] });
  }
  return <>{blocks.map((block, index) => block.list ? <ul key={index}>{block.lines.map((line, position) => <li key={position}>{inline(line)}</li>)}</ul> : <p key={index}>{inline(block.lines[0]!)}</p>)}</>;
}
