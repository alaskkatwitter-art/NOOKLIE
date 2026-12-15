import type { D1Statement, NooklieD1 } from '../database/d1';
import { classify, type Classification, type Sensitivity, type Surface } from './classifier.ts';

export type Attachment = { media_url: string; media_type: string };
export type PostInput = {
  body: string; origin: 'feed' | 'mural'; image: string | null; story: string | null;
  news: string | null; tags: string[]; designCredit?: string | null; quote?: string;
  media?: Attachment[]; ownedMedia?: string[]; parts?: Array<{ id: string; body: string; hashtags: string[]; position: number }>;
};
export type PostChanges = {
  body?: string; image_url?: string | null; story_id?: string | null;
  news_slug?: string | null; pinned?: boolean;
};
export type Draft =
  | { kind: 'post'; input: PostInput }
  | { kind: 'comment'; post: string; parent: string | null; text: string; image: string | null; ownedMedia?: string[] }
  | { kind: 'editPost'; updates: PostChanges; version: string; tags?: string[] }
  | { kind: 'editComment'; text: string; version: string };

export const careHeaders = { 'Cache-Control': 'private, no-store' };
export const careResponse = (body: object, status = 200) => Response.json(body, { status, headers: careHeaders });
export const heldResponse = () => careResponse({
  nookCare: 'pending', message: 'Seu conteúdo está aguardando análise da equipe antes de ser publicado.',
}, 202);

export type Settings = {
  enabled: number; surfaces: string; sensitivity: Sensitivity; expressions: string; revision: number;
};
export function getCareSettings(db: NooklieD1) {
  return db.prepare('SELECT enabled,surfaces,sensitivity,expressions,revision FROM nookcare_settings WHERE id=1').first<Settings>();
}

type Care = {
  id: string; actor: string; surface: Surface; classification: Classification; text: string | string[];
};
export type Gate = { care?: Care; response?: Response };

export async function checkCare(db: NooklieD1, request: Request, actor: string, surface: Surface,
  text: string | string[], target: unknown = null): Promise<Gate> {
  if (process.env.NOOKLIE_NOOKCARE !== '1' || !text.length) return {};
  const settings = await getCareSettings(db);
  if (!settings?.enabled || !JSON.parse(settings.surfaces).includes(surface)) return {};
  const expressions: string[] = JSON.parse(settings.expressions);
  const assessed = (typeof text === 'string' ? [text] : text)
    .map(part => classify(part, settings.sensitivity, expressions));
  const classification = assessed.reduce<Classification>((highest, item) => item.level > highest.level ? item : highest,
    { level: 0, reasons: [] });
  if (!classification.level) return {};
  const attempt = request.headers.get('x-nookcare-attempt') ?? '';
  // Confirmation records intent only. Every request is classified again, and
  // level 3 always uses the private queue regardless of headers.
  const nonce = /^[a-f0-9-]{36}$/i.test(attempt) ? attempt : '';
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(
    JSON.stringify([actor, surface, target, text, nonce, settings.revision]),
  ));
  const id = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  if (request.headers.get('x-nookcare-confirm') !== id) {
    return { response: careResponse({
      nookCare: 'confirm', token: id, level: classification.level,
      error: classification.level === 3 ? 'Confirme o envio para análise pelo NookCare.' : 'Revise o conteúdo e confirme o envio pelo NookCare.',
    }, 409) };
  }
  if (classification.level >= 2) {
    const existing = await db.prepare('SELECT status,level FROM nookcare_cases WHERE id=?').bind(id)
      .first<{status: string; level: number}>();
    if (existing) return { response: existing.level === 3 && ['pending', 'forwarded'].includes(existing.status)
      ? heldResponse()
      : careResponse({ nookCare: 'submitted', message: 'Este conteúdo já foi enviado.' }, 202) };
  }
  return { care: { id, actor, surface, classification, text } };
}

function caseStatement(db: NooklieD1, care: Care, kind: 'post' | 'comment', id: string, draft?: Draft) {
  return db.prepare(`INSERT INTO nookcare_cases(id,author_id,surface,level,reasons,content_type,content_id,status,payload)
    SELECT ?,?,?,?,?,?,?,?,? ${draft ? 'WHERE EXISTS(SELECT 1 FROM d1_social_actors WHERE profile_id=?)' : 'WHERE changes()>0'}`)
    .bind(care.id, care.actor, care.surface, care.classification.level, JSON.stringify(care.classification.reasons),
      kind, id, draft ? 'pending' : 'flagged', draft ? JSON.stringify(draft) : JSON.stringify({ text: care.text }), ...(draft ? [care.actor] : []));
}

export async function holdCare(db: NooklieD1, care: Care | undefined, kind: 'post' | 'comment', id: string, draft: Draft) {
  if (care?.classification.level !== 3) return null;
  // A repeated confirmation can race an earlier request. Its uploads are
  // discarded by the caller when it did not create the queue entry.
  const statement = caseStatement(db, care, kind, id, draft);
  try {
    const saved = await statement.run();
    if (!saved.success || !saved.meta.changes) throw Error('NookCare queue unavailable');
    return { response: heldResponse(), stored: true };
  } catch (error) {
    const existing = await db.prepare('SELECT status FROM nookcare_cases WHERE id=?').bind(care.id).first<{status: string}>();
    if (!existing) throw error;
    return { response: ['pending','forwarded'].includes(existing.status) ? heldResponse()
      : careResponse({ nookCare: 'submitted', message: 'Este conteúdo já foi enviado.' }, 202), stored: false };
  }
}

export async function writeCare(db: NooklieD1, care: Care | undefined, kind: 'post' | 'comment',
  id: string, statement: D1Statement, extra: D1Statement[] = []) {
  const steps = [statement];
  if (care?.classification.level === 2) steps.push(caseStatement(db, care, kind, id));
  steps.push(...extra);
  const results = await db.batch(steps);
  if (results.some(result => !result.success)) throw Error('NookCare publication failed');
  return results[0];
}

export async function readCareWrite<T>(db: NooklieD1, care: Care | undefined, kind: 'post' | 'comment',
  id: string, statement: D1Statement): Promise<T | null> {
  if (care?.classification.level !== 2) return statement.first<T>();
  const result = await writeCare(db, care, kind, id, statement);
  return (result as typeof result & { results?: T[] }).results?.[0] ?? null;
}
