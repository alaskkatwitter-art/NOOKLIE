import { parseDocument } from 'htmlparser2';

export const definitionAttribute = 'data-chapter-definition';
export const definitionLimit = 1000;
type ChapterNode = ReturnType<typeof parseDocument>['children'][number];

export function escapeHtml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function markChapterTerm(html: string, term: string, meaning: string) {
  const document = parseDocument(html, { withStartIndices: true, withEndIndices: true });
  const needle = escapeHtml(term);
  if (!needle) return null;
  function locate(nodes: ChapterNode[]): number | undefined {
    for (const node of nodes) {
      if (node.type === 'text' && node.startIndex != null && node.endIndex != null) {
        const value = html.slice(node.startIndex, node.endIndex + 1);
        const entities = Array.from(value.matchAll(/&(?:#[0-9]+|#x[0-9a-f]+|[a-z][a-z0-9]*);/gi));
        for (let position = value.indexOf(needle); position >= 0; position = value.indexOf(needle, position + needle.length)) {
          const end = position + needle.length;
          const splits = entities.some(entity => {
            const boundary = entity.index + entity[0].length;
            return (position > entity.index && position < boundary) || (end > entity.index && end < boundary);
          });
          if (!splits) return node.startIndex + position;
        }
      }
      if (node.type === 'tag' && node.name !== 'mark') {
        const nested = locate(node.children);
        if (nested !== undefined) return nested;
      }
    }
  }
  const start = locate(document.children);
  if (start === undefined) return null;
  return html.slice(0, start) + '<mark ' + definitionAttribute + '="' + escapeHtml(meaning) + '">' +
    needle + '</mark>' + html.slice(start + needle.length);
}
