import { getSessionTokenHash } from '@/lib/auth/session';
import { getD1PreviewDatabase } from './preview';

export type DocumentAccess = 'owner' | 'read' | 'edit';
export type DocumentSummary = { id: string; title: string; updated_at: string; archived: number; access: DocumentAccess };
export type DocumentCard = DocumentSummary & { preview: string; revision: number };
export type DocumentDraft = { title: string; body: string; notes: string; word_goal: number; alignment: 'left' | 'justify' };
export type NookDocument = DocumentSummary & DocumentDraft & { revision: number };
export type DocumentVersion = DocumentDraft & { revision: number; saved_at: string };
export type DocumentMember = { username: string; permission: 'read' | 'edit' };
export const documentFields = 'id,title,body,notes,word_goal,alignment,revision,archived,updated_at';

export async function nookdocsActor() {
  const [hash, db] = await Promise.all([getSessionTokenHash(), Promise.resolve(getD1PreviewDatabase('auth'))]);
  if (!db || !hash) return null;
  const actor = await db.prepare(`SELECT s.user_id,p.username,p.display_name
    FROM d1_social_actors s JOIN profiles p ON p.id=s.profile_id
    WHERE s.token_hash=?`).bind(hash)
    .first<{ user_id: string; username: string; display_name: string | null }>();
  return actor ? { db, hash, actor } : null;
}
