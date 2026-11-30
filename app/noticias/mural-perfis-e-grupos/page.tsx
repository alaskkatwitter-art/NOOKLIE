import type { Metadata } from 'next';
import Link from 'next/link';
import NewsComments from '@/components/NewsComments';
import ShareNews from '@/components/ShareNews';
import { muralEditionSlug, newsArticles } from '@/lib/news/articles';

const { title, description } = newsArticles[muralEditionSlug];

export const metadata: Metadata = {
  title: title + ' | Jornal Nooklie',
  description,
  alternates: { canonical: 'https://nooklie.app/noticias/' + muralEditionSlug },
};

export default function MuralEdition() {
  return (
    <main className="min-h-screen bg-[#100b12] px-5 py-10 text-white sm:py-16">
      <div className="mx-auto max-w-3xl">
        <Link href="/noticias" className="inline-flex min-h-11 items-center text-sm font-semibold text-ui-accent hover:underline">
          Voltar ao Jornal Nooklie
        </Link>
        <article className="mt-6 rounded-2xl border border-ui-accent/20 bg-gradient-to-br from-[#38192e] via-[#21131e] to-[#171018] p-5 sm:p-10">
          <header>
            <p className="text-sm font-bold uppercase tracking-widest text-ui-accent">Jornal Nooklie</p>
            <p className="mt-3 text-sm text-white/65"><time dateTime="2026-11-29">29 de novembro de 2026</time> · Equipe Nooklie</p>
            <h1 className="mt-5 break-words text-3xl font-black leading-tight sm:text-5xl">{title}</h1>
            <p className="mt-6 text-lg leading-8 text-ui-accent">
              Já dá para continuar uma conversa sem sair do mural de alguém. Nesta atualização, também chegaram os pronomes, a troca de @, os números de leitura no resumo das histórias e mais espaço nos grupos de mensagens.
            </p>
          </header>

          <div className="mt-9 space-y-9 text-base leading-8 text-white/85">
            <section aria-labelledby="mural">
              <h2 id="mural" className="text-2xl font-bold text-ui-accent">Converse e nookle direto pelo mural</h2>
              <p className="mt-3">
                Abra os comentários de uma publicação e toque em <strong>Responder</strong> abaixo do comentário que quiser responder. O mesmo vale para mensagens deixadas por visitantes no mural. Se quiser republicar um post, use o botão <strong>Nooklar</strong> ali mesmo, com ou sem um comentário seu.
              </p>
            </section>

            <section aria-labelledby="perfil">
              <h2 id="perfil" className="text-2xl font-bold text-ui-accent">Bio, pronomes e contagem de posts no perfil</h2>
              <p className="mt-3">
                Sua bio aparece logo abaixo do nome, e a contagem de posts fica perto dos números de obras e seguidores. Toque em <strong>Posts</strong> para abrir o mural. Se quiser informar seus pronomes, preencha o campo opcional em <Link href="/configuracoes/perfil" className="font-semibold text-ui-accent underline underline-offset-4">Editar perfil</Link>. Eles aparecem no seu perfil e nas suas publicações no feed.
              </p>
            </section>

            <section aria-labelledby="conta">
              <h2 id="conta" className="text-2xl font-bold text-ui-accent">Troque seu @ nas configurações da conta</h2>
              <p className="mt-3">
                Abra <Link href="/configuracoes" className="font-semibold text-ui-accent underline underline-offset-4">Configurações</Link> e, em <strong>Minha conta</strong>, toque em <strong>Alterar username</strong>. Escolha um @ disponível e confirme com sua senha. Você passa a usar o novo @ para entrar, e os links antigos do seu perfil continuam funcionando.
              </p>
              <p className="mt-3">
                As configurações também têm a opção <strong>Excluir conta</strong>. A exclusão pede a senha e uma confirmação por escrito, encerra todas as sessões e retira o perfil de circulação permanentemente. Registros associados à conta podem permanecer armazenados.
              </p>
            </section>

            <section aria-labelledby="estatisticas">
              <h2 id="estatisticas" className="text-2xl font-bold text-ui-accent">Veja as estatísticas de cada história</h2>
              <p className="mt-3">
                O resumo da obra agora mostra <strong>visitas registradas</strong>, <strong>leitores únicos</strong> e <strong>curtidas</strong>. As visitas contam uma vez por conta conectada a cada dia. Cada conta com leitura registrada entra uma vez na contagem de leitores, mesmo que volte em outros dias. Quem escreve também pode acompanhar os números em <strong>Minhas histórias</strong>.
              </p>
            </section>

            <section aria-labelledby="grupos">
              <h2 id="grupos" className="text-2xl font-bold text-ui-accent">Grupos de mensagens com até 30 pessoas</h2>
              <p className="mt-3">
                O limite passou de 15 para <strong>30 pessoas</strong>, contando quem criou o grupo e os convites pendentes. A mudança vale para grupos novos e para os que já existem.
              </p>
            </section>
          </div>
        </article>
        <ShareNews slug={muralEditionSlug} />
        <NewsComments article={muralEditionSlug} />
      </div>
    </main>
  );
}
