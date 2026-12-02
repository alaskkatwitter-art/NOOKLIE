import Link from 'next/link';
import EditorialDocument from '@/components/EditorialDocument';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import type { PublicReaderDocument } from '@/lib/database/d1-reader-documents';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Ajuda ao leitor | Nooklie' };

export default async function ReaderHelp() {
  const db = getD1PreviewDatabase('auth');
  const rows = await db?.prepare(`SELECT id,published_title AS title,published_category AS category,
    published_body AS body,published_at FROM reader_policy_documents
    WHERE kind='guide' AND published_at IS NOT NULL ORDER BY published_category,published_at DESC LIMIT 100`)
    .all<PublicReaderDocument>();
  return <main className="nook-page">
    <h1>Ajuda ao leitor</h1>
    <p className="nook-muted mt-2">Tutoriais e guias preparados pela equipe do Nooklie.</p>
    <div className="my-5 flex flex-wrap gap-3">
      <Link href="/ouvidoria" className="discovery-secondary">Falar com a equipe</Link>
      <Link href="/politicas" className="discovery-secondary">Políticas da comunidade</Link>
    </div>
    <section className="grid gap-4">
      {rows?.results.map(guide => <details key={guide.id} className="nook-card">
        <summary className="cursor-pointer text-lg font-bold">{guide.title}{guide.category && <span className="ml-2 text-sm text-[var(--ui-muted)]">{guide.category}</span>}</summary>
        <div className="mt-5"><EditorialDocument text={guide.body} /></div>
      </details>)}
      {!rows?.results.length && <p className="nook-muted">Os guias publicados pela equipe aparecerão aqui.</p>}
    </section>
  </main>;
}
