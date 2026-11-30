import type { Metadata } from 'next';
import Link from 'next/link';
import NewsComments from '@/components/NewsComments';
import ShareNews from '@/components/ShareNews';
import { newsArticles, readingAndConnectionsEditionSlug } from '@/lib/news/articles';

const slug = readingAndConnectionsEditionSlug;
const { title, description } = newsArticles[slug];

export const metadata: Metadata = {
  title: title + ' | Jornal Nooklie',
  description,
  alternates: { canonical: 'https://nooklie.app/noticias/' + slug },
};

export default function ReadingAndConnectionsEdition() {
  return <main className="min-h-screen px-5 py-10 text-[var(--ui-text)] sm:py-16">
    <div className="mx-auto max-w-3xl">
      <Link href="/noticias" className="inline-flex min-h-11 items-center text-sm font-semibold text-ui-accent hover:underline">
        Voltar ao Jornal Nooklie
      </Link>
      <article className="mt-6 rounded-3xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-6 sm:p-10">
        <header>
          <p className="text-sm font-bold text-ui-accent">Jornal Nooklie</p>
          <p className="mt-2 text-sm text-[var(--ui-muted)]"><time dateTime="2026-11-30">30 de novembro de 2026</time> · Equipe Nooklie</p>
          <h1 className="mt-5 text-3xl font-black leading-tight sm:text-5xl">{title}</h1>
          <p className="mt-5 text-lg leading-8">{description}</p>
        </header>

        <div className="mt-8 space-y-8 leading-7">
          <section>
            <h2 className="text-2xl font-bold">Grife a frase que ficou com você</h2>
            <p className="mt-3">Selecione uma palavra ou um trecho no leitor e toque em <strong>Grifar</strong>. A marcação é privada e fica salva na sua conta. Em <strong>Meus grifos</strong>, você pode voltar ao trecho ou remover a marcação.</p>
          </section>
          <section>
            <h2 className="text-2xl font-bold">Uma pergunta antes do próximo capítulo</h2>
            <p className="mt-3">No editor do capítulo, quem escreve pode criar uma enquete com uma pergunta e até seis opções. A votação aparece no fim da leitura, antes do botão de avançar. Quem quiser pode votar e ver o resultado ou seguir direto para o próximo capítulo.</p>
          </section>
          <section>
            <h2 className="text-2xl font-bold">Histórias escritas em dupla e fanfics de presente</h2>
            <p className="mt-3">Na edição da obra, use <strong>Coautoria</strong> para convidar alguém pelo @. A pessoa pode aceitar em <Link href="/minhas-historias" className="font-semibold text-ui-accent underline">Minhas histórias</Link>. Depois do aceite, a obra publicada aparece no perfil de quem escreveu junto, e a coautoria ganha crédito na página da história.</p>
            <p className="mt-3">Achou uma fanfic que tem a cara de alguém? Na página da obra publicada, escolha <strong>Presentear fanfic</strong>, informe o @ e escreva uma dedicatória, se quiser. A pessoa recebe o presente nas notificações.</p>
          </section>
          <section>
            <h2 className="text-2xl font-bold">Uma medida para cada imagem</h2>
            <p className="mt-3">O <Link href="/medidas-de-imagens" className="font-semibold text-ui-accent underline">guia de medidas de imagens</Link> reúne as dimensões recomendadas em pixels para foto e capa de perfil, capa de história, banner de capítulo e outras imagens do Nooklie. Ao criar ou editar uma obra, escolha entre <strong>capa vertical</strong> e <strong>capa horizontal</strong>. O guia indica quais medidas também encaixam para quem traz capas do Spirit.</p>
          </section>
          <section>
            <h2 className="text-2xl font-bold">Menos idas e vindas no feed</h2>
            <p className="mt-3">Ao voltar para o feed, você retorna à posição em que estava, com as páginas de publicações que já tinha carregado. Na lista de seguidores, dá para ver quem você já segue e tocar em <strong>Seguir de volta</strong> ali mesmo.</p>
            <p className="mt-3">Os stories agora passam de um perfil para o próximo automaticamente. Use <strong>Pausar</strong> se quiser ficar mais tempo em um deles. Também retiramos os avisos de quando alguém publica no próprio mural. Curtidas e comentários continuam gerando avisos conforme suas preferências.</p>
          </section>
        </div>
      </article>
      <ShareNews slug={slug} />
      <NewsComments article={slug} />
    </div>
  </main>;
}
