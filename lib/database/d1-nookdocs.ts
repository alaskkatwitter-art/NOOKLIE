import { getSessionTokenHash } from '@/lib/auth/session';
import { getD1PreviewDatabase } from './preview';

// Stable account IDs for Bárbara, Tay, Ray and Mari. Renaming an account
// neither grants access to the old username nor removes an existing grant.
export const nookdocsTesters = [
  'be272a49-1f7b-49ca-998f-d265029f4b34',
  '5c55af8e-7e04-4673-988a-9805e3568ffe',
  'eefc06b0-b923-4d4c-aa24-2a0bc10a3a2e',
  '145959b8-4cb1-4ceb-a559-cc3401129e49',
];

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
    WHERE s.token_hash=? AND s.user_id IN (?,?,?,?)`).bind(hash, ...nookdocsTesters)
    .first<{ user_id: string; username: string; display_name: string | null }>();
  return actor ? { db, hash, actor } : null;
}
