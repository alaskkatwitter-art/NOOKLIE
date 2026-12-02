import { getD1PreviewDatabase } from './preview';
import { isWorkspaceOwner } from './d1-team-access';
import { teamWorkspace } from './d1-team-work';

export type ReaderDocumentKind = 'rules' | 'terms' | 'guide';
export type EditableReaderDocument = {
  id: string; kind: ReaderDocumentKind; title: string; category: string; draft: string;
  revision: number; published_at: string | null;
};
export type PublicReaderDocument = {
  id: string; title: string; category: string; body: string; published_at: string;
};

export async function readerDocumentsWorkspace() {
  const workspace = await teamWorkspace();
  if (!workspace) return null;
  const owner = isWorkspaceOwner(workspace.staff);
  const departments = new Set(workspace.departments.map(item => item.slug));
  const policies = owner || departments.has('politicas-e-regras');
  const guides = owner || departments.has('suporte') || departments.has('comunidade') || departments.has('equipe-editorial');
  return policies || guides ? { ...workspace, owner, policies, guides } : null;
}

export async function publicReaderDocument(id: 'rules' | 'terms') {
  const db = getD1PreviewDatabase('auth');
  if (!db) return null;
  return db.prepare(`SELECT id,published_title AS title,published_category AS category,
    published_body AS body,published_at FROM reader_policy_documents WHERE id=? AND published_at IS NOT NULL`)
    .bind(id).first<PublicReaderDocument>().catch(() => null);
}
