export type AuEntry = {
  id: string;
  text: string;
  media: boolean;
  parent?: string;
  order: number;
};

export function pastedThread(value: string): AuEntry[] {
  return value
    .trim()
    .split(/\r?\n[ \t]*\r?\n+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .map((text, i) => ({ id: String(i), text, media: false, order: i }));
}

// X exports a JavaScript assignment. Read only its JSON payload.
export function archiveThread(source: string, start: string): AuEntry[] {
  const first = start
    .trim()
    .match(
      /^(?:https?:\/\/(?:www\.|mobile\.)?(?:x\.com|twitter\.com)\/[\w]+\/status\/)?(\d{1,24})(?:[/?#].*)?$/i,
    )?.[1];
  if (!first)
    throw Error('Informe o link do primeiro post da AU ou o ID numérico.');
  const input = source
    .trim()
    .replace(/^window\.YTD\.tweets?\.part\d+\s*=\s*/, '')
    .replace(/;\s*$/, '');
  let records;
  try {
    records = JSON.parse(input);
  } catch {
    throw Error(
      'Arquivo inválido. Use tweets.js extraído do arquivo do X ou um JSON de posts.',
    );
  }
  if (!Array.isArray(records)) throw Error('Esperava uma lista de posts do X.');
  const entries = new Map<string, AuEntry>();
  const children = new Map<string, string[]>();
  for (const item of records) {
    const t = item?.tweet ?? item;
    const id = t?.id_str ?? t?.id;
    if (typeof id !== 'string' || !/^\d+$/.test(id) || entries.has(id))
      continue;
    const parent = t.in_reply_to_status_id_str ?? t.in_reply_to_status_id;
    let text = t.full_text ?? t.text;
    if (typeof text !== 'string') continue;
    const attachments = t.extended_entities?.media ?? t.entities?.media;
    const media = Array.isArray(attachments) && attachments.length > 0;
    if (media)
      for (const m of attachments)
        if (typeof m?.url === 'string' && m.url) text = text.replace(m.url, '');
    text = text
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .trim();
    entries.set(id, {
      id,
      parent,
      text,
      media,
      order: Date.parse(t.created_at) || 0,
    });
    if (typeof parent === 'string') {
      const list = children.get(parent) ?? [];
      list.push(id);
      children.set(parent, list);
    }
  }
  if (!entries.has(first))
    throw Error(
      'Post não encontrado neste arquivo. Confira o link ou cole os textos.',
    );
  const seen = new Set<string>(),
    queue = [first],
    result: AuEntry[] = [];
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i];
    if (seen.has(id)) continue;
    seen.add(id);
    result.push(entries.get(id)!);
    for (const child of children.get(id) ?? []) queue.push(child);
  }
  return result.sort(
    (a, b) =>
      a.order - b.order ||
      a.id.length - b.id.length ||
      a.id.localeCompare(b.id),
  );
}
