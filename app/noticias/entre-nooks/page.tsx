import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import Link from 'next/link';
import NewsComments from '@/components/NewsComments';
import ShareNews from '@/components/ShareNews';
import { entreNooksEditionSlug, newsArticles } from '@/lib/news/articles';
import { entreNooksNewsRelease } from '@/lib/news/entre-nooks-release';

const {title,description} = newsArticles[entreNooksEditionSlug];

export const metadata: Metadata = {
  title: `${title} | Jornal Nooklie`,
  description,
  alternates:{canonical:'https://nooklie.app/noticias/entre-nooks'},
};

export default async function EntreNooksEdition() {
  await connection();
  const edition = await entreNooksNewsRelease();
  if (!edition) notFound();
  const date = new Date(edition.published_at);
  const formatted = new Intl.DateTimeFormat('pt-BR',{dateStyle:'long',timeZone:'America/Sao_Paulo'}).format(date);
  return <main className="min-h-screen px-5 py-10 text-[var(--ui-text)] sm:py-16">
    <div className="mx-auto max-w-3xl">
      <Link href="/noticias" className="inline-flex min-h-11 items-center text-sm font-semibold text-ui-accent hover:underline">Voltar ao Jornal Nooklie</Link>
      <article className="mt-6 rounded-3xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-6 sm:p-10">
        <header>
          <p className="text-sm font-bold text-ui-accent">Jornal Nooklie</p>
          <p className="mt-2 text-sm text-[var(--ui-muted)]"><time dateTime={edition.published_at}>{formatted}</time> · Equipe Nooklie</p>
          <h1 className="mt-5 text-4xl font-black sm:text-5xl">{title}</h1>
          <p className="mt-5 text-lg leading-8">{description}</p>
        </header>
        <div className="mt-8 space-y-7 leading-7">
          <section>
            <h2 className="text-2xl font-bold">O que marcou seu mês</h2>
            <p className="mt-2">Em <strong>Meu mês</strong>, veja sua retrospectiva de leitura e prepare um post com os capítulos que você publicou. O <strong>Círculo de interação</strong> reúne, em pequenas nuvens, pessoas que reagiram ou comentaram no seu cantinho. Você escolhe quem entra na prévia e o que vai para o feed.</p>
          </section>
          <section>
            <h2 className="text-2xl font-bold">Histórias para ler em companhia</h2>
            <p className="mt-2">Abra um clubinho de sete dias para uma história ou entre em um que já existe. A conversa geral fica separada das salas de capítulo com aviso de spoiler. Em <strong>Em comum</strong>, encontre quem favoritou publicamente no Nookview histórias que você também favoritou.</p>
          </section>
          <section>
            <h2 className="text-2xl font-bold">Do primeiro parágrafo à primeira resenha</h2>
            <p className="mt-2">Em <strong>Escreva comigo</strong>, convide companhia para uma sessão de 25 ou 50 minutos e conte como foi depois que o tempo acabar. Na <strong>Rodada de resenhas</strong>, autoras podem pedir um tipo de retorno específico, e qualquer leitor pode responder. A <strong>Pergunta da semana</strong> é aberta a quem quiser entrar na conversa.</p>
          </section>
          <section>
            <h2 className="text-2xl font-bold">Um bilhete ou um agradecimento</h2>
            <p className="mt-2">Indique uma história para alguém com um recado na conversa privada. A pessoa pode responder ou salvar a história pela própria mensagem. Em <strong>Meu mês</strong>, escolha um comentário nos seus capítulos para mandar um cartão de agradecimento. Quem recebe pode compartilhar o cartão no feed se você der essa permissão ao enviar.</p>
          </section>
          <Link href="/entre-nooks" className="inline-flex min-h-11 items-center rounded-xl bg-ui-action px-5 font-bold text-ui-on-action">Abrir Entre Nooks</Link>
        </div>
      </article>
      <ShareNews slug={entreNooksEditionSlug} />
      <NewsComments article={entreNooksEditionSlug} />
    </div>
  </main>;
}
