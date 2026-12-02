import Link from 'next/link';
import EditorialDocument from '@/components/EditorialDocument';
import { publicReaderDocument } from '@/lib/database/d1-reader-documents';
import { publicTerms } from '@/lib/policies/public-terms';
export const dynamic = 'force-dynamic';
export const metadata = { title: "Termos de Uso | Nooklie" };
export default async function Page() { const document = await publicReaderDocument('terms'); return <main className="info-page min-h-screen px-5 py-12 text-white"><article className="info-document mx-auto max-w-3xl"><p className="text-sm font-semibold uppercase tracking-widest text-ui-accent">Nooklie</p><h1 className="mt-4 text-4xl font-black">Termos de Uso</h1><p className="mt-5 text-lg leading-8 text-white/75">Estas condições explicam como usar o Nooklie e quais responsabilidades acompanham a participação na comunidade.</p><p className="mt-4 text-xs text-[var(--ui-muted)]">Atualizado em {document
  ? new Date(document.published_at).toLocaleDateString('pt-BR',{ dateStyle:'long',timeZone:'America/Sao_Paulo' })
  : '2 de novembro de 2026'}</p><div className="mt-10"><EditorialDocument text={document?.body ?? publicTerms} /></div><nav aria-label="Informações da plataforma" className="mt-10 flex flex-wrap gap-3 border-t border-white/10 pt-6">{[['/sobre','Sobre'],['/termos','Termos'],['/privacidade','Privacidade'],['/politicas','Políticas da comunidade']].map(([href,label])=><Link key={href} href={href} className="min-h-11 rounded-xl border border-white/15 px-4 py-3 text-ui-accent hover:bg-white/5">{label}</Link>)}</nav></article></main>; }
