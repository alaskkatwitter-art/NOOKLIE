import type { Metadata } from 'next';
import Link from 'next/link';
import NewsComments from '@/components/NewsComments';
import ShareNews from '@/components/ShareNews';
import { newsArticles, readingEditionSlug } from '@/lib/news/articles';

const { title, description } = newsArticles[readingEditionSlug];

export const metadata: Metadata = {
  title: title + ' | Jornal Nooklie',
  description,
  alternates: { canonical: 'https://nooklie.app/noticias/' + readingEditionSlug },
};

export default function ReadingEdition() {
  return <main className="min-h-screen px-5 py-10 text-[var(--ui-text)] sm:py-16">
    <div className="mx-auto max-w-3xl">
      <Link href="/noticias" className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--ui-accent)] hover:underline">
        Voltar ao Jornal Nooklie
      </Link>
      <article className="mt-6 rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-5 sm:p-10">
        <header>
          <p className="text-sm font-bold text-[var(--ui-accent)]">Jornal Nooklie</p>
          <p className="mt-2 text-sm text-[var(--ui-muted)]"><time dateTime="2026-11-29">29 de novembro de 2026</time> · Equipe Nooklie</p>
          <h1 className="mt-5 text-3xl font-black leading-tight sm:text-5xl">{title}</h1>
          <p className="mt-6 text-lg leading-8">{description}</p>
        </header>

        <div className="mt-9 space-y-8 leading-7">
          <section>
            <h2 className="text-2xl font-bold">Mais espaço para ler e melhorias no editor</h2>
            <p className="mt-3">Ampliamos a área de leitura dos capítulos e ajustamos o contraste dos títulos e das sinopses no tema branco e rosa. No leitor, escolha <strong>Seguir o tema do Nooklie</strong> para acompanhar a aparência do site.</p>
            <p className="mt-3">Também ajustamos o salvamento de capítulos e de imagens inseridas no texto. Se precisar enviar muitas imagens, você pode salvar em partes para manter a ordem e continuar editando.</p>
          </section>
          <section>
            <h2 className="text-2xl font-bold">Troca de username</h2>
            <p className="mt-3">Ao trocar seu @, o Nooklie agora informa separadamente quando o nome já está em uso, quando ele está reservado para manter links antigos de outro perfil e quando você precisa entrar de novo na conta.</p>
          </section>
          <section>
            <h2 className="text-2xl font-bold">O selo do Natal voltou</h2>
            <p className="mt-3">As obras inscritas no <Link href="/eventos" className="font-semibold text-[var(--ui-accent)] underline">Natal entre Histórias</Link> têm um selo sobre a capa. Na edição da obra, quem publicou pode escolher o canto superior ou inferior direito.</p>
          </section>
          <section>
            <h2 className="text-2xl font-bold">Você pode ocultar fanfics que sinalizam IA</h2>
            <p className="mt-3">Em <Link href="/configuracoes" className="font-semibold text-[var(--ui-accent)] underline">Configurações</Link>, ative <strong>Não mostrar fanfics com IA sinalizada</strong>. A escolha fica salva na sua conta e vale para fanfics que sinalizam IA na obra, na capa ou nas duas.</p>
          </section>
          <section>
            <h2 className="text-2xl font-bold">Doação voluntária por Pix</h2>
            <p className="mt-3">A chave Pix está na página de <Link href="/doacoes" className="font-semibold text-[var(--ui-accent)] underline">Doação voluntária</Link>. Ela é temporária. Durante a semana, vamos abrir uma conta bancária exclusiva para os gastos do Nooklie.</p>
            <p className="mt-3">Se você fizer uma doação e quiser o selo <strong>Apoio ao Nooklie</strong> no perfil, fale com a gente pela Ouvidoria usando sua conta. Assim que a contribuição for confirmada, você recebe o selo e um agradecimento individual nas notificações.</p>
          </section>
        </div>
      </article>
      <ShareNews slug={readingEditionSlug} />
      <NewsComments article={readingEditionSlug} />
    </div>
  </main>;
}
