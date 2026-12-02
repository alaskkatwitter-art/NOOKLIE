import { Fragment } from 'react';
import { nookdocsImage } from '@/lib/nookdocs-format';

function inline(text: string) {
  const pattern = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g;
  return text.split(pattern).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (/^\*[^*]+\*$/.test(part)) return <em key={index}>{part.slice(1, -1)}</em>;
    const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
    if (link) return <a key={index} href={link[2]} rel="noreferrer" className="font-medium text-ui-accent underline">{link[1]}</a>;
    return <Fragment key={index}>{part}</Fragment>;
  });
}

export default function EditorialDocument({ text, images = false }: { text: string; images?: boolean }) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const elements = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    const key = index++;
    if (!line.trim()) continue;
    const image = images ? line.match(nookdocsImage) : null;
    if (image) {
      // Private manuscript images are served by a route that checks document access.
      // eslint-disable-next-line @next/next/no-img-element
      elements.push(<img key={key} src={image[2]} alt={image[1]} loading="lazy" className="max-h-[70vh] max-w-full rounded-lg object-contain" />);
    } else if (line.startsWith('### ')) {
      elements.push(<h3 key={key} className="text-xl font-bold">{inline(line.slice(4))}</h3>);
    } else if (line.startsWith('## ')) {
      elements.push(<h2 key={key} className="text-2xl font-bold">{inline(line.slice(3))}</h2>);
    } else if (line === '---') {
      elements.push(<hr key={key} className="border-[var(--ui-border)]" />);
    } else if (line.startsWith('> ')) {
      elements.push(<blockquote key={key} className="border-l-2 border-ui-accent pl-4 italic">{inline(line.slice(2))}</blockquote>);
    } else if (/^(?:- |\d+\. )/.test(line)) {
      const ordered = /^\d+\. /.test(line);
      const marker = ordered ? /^\d+\. / : /^- /;
      const List = ordered ? 'ol' : 'ul';
      const items = [line];
      while (index < lines.length && marker.test(lines[index])) items.push(lines[index++]);
      elements.push(<List key={key} className={ordered ? 'list-decimal pl-6' : 'list-disc pl-6'}>
        {items.map((item, offset) => <li key={offset}>{inline(item.replace(marker, ''))}</li>)}
      </List>);
    } else {
      const paragraph = [line];
      while (index < lines.length && lines[index].trim() && !/^(?:#{2,3} |> |- |\d+\. |---$)/.test(lines[index]) &&
        !(images && nookdocsImage.test(lines[index]))) {
        paragraph.push(lines[index++]);
      }
      elements.push(<p key={key} className="whitespace-pre-wrap">{inline(paragraph.join('\n'))}</p>);
    }
  }
  return <div className="space-y-4 break-words leading-relaxed">{elements}</div>;
}
