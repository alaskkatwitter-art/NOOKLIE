import { mentionPattern } from './mentions';

const hashtag = /^[\p{L}\p{N}_]{1,64}$/u;

export function normalizeHashtag(value: string) {
  const tag = value.trim().replace(/^#/, '');
  return hashtag.test(tag) ? tag.toLocaleLowerCase('pt-BR') : '';
}

export function extractHashtags(body: string) {
  return [...new Set((body.match(/#[\p{L}\p{N}_-]+/gu) ?? []).map(normalizeHashtag).filter(Boolean))];
}

const linkToken = /https?:\/\/[^\s<>]+/;
const hashtagToken = /(?<![\p{L}\p{N}_])#[\p{L}\p{N}_]{1,64}(?![\p{L}\p{N}_])/u;
export const feedTokenPattern = new RegExp(`(${linkToken.source}|${hashtagToken.source}|${mentionPattern.source})`, 'gu');

export function linkedVideoId(value: string, currentOrigin: string) {
  const url = URL.parse(value);
  if (!url || (url.origin !== currentOrigin && url.origin !== 'https://nooklie.vercel.app')) return null;
  return /^\/video\/([0-9a-f-]{36})\/?$/i.exec(url.pathname)?.[1] ?? null;
}

export function quotedPostExcerpt<T extends { body: string | null; media: { id: string; media_type: string }[] }>(post: T) {
  const videoIds = new Set(post.media.filter(item => item.media_type === 'video').map(item => item.id));
  const linkedVideos: string[] = [];
  for (const [url] of (post.body ?? '').matchAll(new RegExp(linkToken, 'g'))) {
    const id = linkedVideoId(url, 'https://nooklie.app');
    if (!id || videoIds.has(id)) continue;
    linkedVideos.push(id);
    videoIds.add(id);
    if (linkedVideos.length === 4) break;
  }
  return { ...post, body: post.body?.slice(0, 400) ?? null, linked_video_ids: linkedVideos };
}
