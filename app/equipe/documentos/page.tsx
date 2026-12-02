import Link from 'next/link';
import { redirect } from 'next/navigation';
import { readerDocumentsWorkspace, type EditableReaderDocument } from '@/lib/database/d1-reader-documents';
import { publicRules } from '@/lib/policies/public-rules';
import { publicTerms } from '@/lib/policies/public-terms';
import ReaderDocumentEditor from './reader-document-editor';

export const dynamic = 'force-dynamic';

export default async function TeamDocumentsPage({ searchParams }: {
  searchParams: Promise<{ item?: string }>;
}) {
  const workspace = await readerDocumentsWorkspace();
  if (!workspace) redirect('/equipe/central');
  const { item } = await searchParams;
  const rows = await workspace.db.prepare(`SELECT id,kind,title,category,draft,revision,published_at
    FROM reader_policy_documents WHERE (kind='guide' AND ?1=1) OR (kind IN ('rules','terms') AND ?2=1)
    ORDER BY kind,title LIMIT 100`).bind(Number(workspace.guides),Number(workspace.policies)).all<EditableReaderDocument>();
  if (!rows.success) throw Error('Cannot load team documents');
  const existing = new Map(rows.results.map(row => [row.id,row]));
  const defaults: EditableReaderDocument[] = workspace.policies ? [
    { id:'rules',kind:'rules',title:'Políticas do Nooklie',category:'',draft:publicRules,revision:0,published_at:null },
    { id:'terms',kind:'terms',title:'Termos de Uso',category:'',draft:publicTerms,revision:0,published_at:null },
  ] : [];
  const documents = [...defaults.map(row => existing.get(row.id) ?? row), ...rows.results.filter(row => row.kind==='guide')];
  const selected = item === 'novo' && workspace.guides
    ? { id:'',kind:'guide' as const,title:'',category:'',draft:'',revision:0,published_at:null }
    : documents.find(row => row.id===item) ?? documents[0];

  return <main className="nook-page">
    <Link href="/equipe/central" className="text-ui-accent underline">Central da Equipe</Link>
    <h1 className="mt-3">Regras, termos e guias</h1>
    <div className="mt-6 grid items-start gap-5 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <nav aria-label="Documentos" className="nook-card grid gap-2">
        {workspace.guides && <Link className="nook-primary" href="?item=novo">Novo guia para o leitor</Link>}
        {documents.map(row => <Link key={row.id} className="rounded-lg border border-[var(--ui-border)] p-2 text-sm aria-current:bg-ui-accent/15"
          aria-current={selected?.id===row.id ? 'page' : undefined} href={`?item=${row.id}`}>{row.title}</Link>)}
        <Link className="text-sm text-ui-accent underline" href="/ajuda">Ver Ajuda ao leitor</Link>
      </nav>
      {selected && <ReaderDocumentEditor key={`${selected.id}:${selected.revision}`} initial={selected} publish={workspace.owner || selected.kind==='guide'} />}
    </div>
  </main>;
}
