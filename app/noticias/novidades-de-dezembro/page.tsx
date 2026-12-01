import type { Metadata } from 'next';
import Link from 'next/link';
import NewsComments from '@/components/NewsComments';
import ShareNews from '@/components/ShareNews';
import { decemberEditionSlug, newsArticles } from '@/lib/news/articles';

const slug = decemberEditionSlug;
const { title, description } = newsArticles[slug];

export const metadata: Metadata = {
  title: title + ' | Jornal Nooklie',
  description,
  alternates: { canonical: 'https://nooklie.app/noticias/' + slug },
};

export default function DecemberEdition() {
  return <main className="min-h-screen px-5 py-10 text-[var(--ui-text)] sm:py-16">
    <div className="mx-auto max-w-3xl">
      <Link href="/noticias" className="inline-flex min-h-11 items-center text-sm font-semibold text-ui-accent hover:underline">
        Voltar ao Jornal Nooklie
      </Link>
      <article className="mt-6 rounded-3xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-6 sm:p-10">
        <header>
          <p className="text-sm font-bold text-ui-accent">Jornal Nooklie</p>
          <p className="mt-2 text-sm text-[var(--ui-muted)]"><time dateTime="2026-12-01">1º de dezembro de 2026</time> · Equipe Nooklie</p>
          <h1 className="mt-5 text-3xl font-black leading-tight sm:text-5xl">{title}</h1>
          <p className="mt-5 text-lg leading-8">{description}</p>
        </header>

        <div className="mt-8 space-y-8 leading-7">
          <section>
            <h2 className="text-2xl font-bold">Seu post pode ganhar uma nova versão</h2>
            <p className="mt-3">Use <strong>Editar publicação</strong> em um post seu no feed ou no mural. Depois da primeira edição, quem pode abrir a publicação também pode tocar em <strong>Ver versões anteriores</strong>. A exclusão de publicações continua desativada.</p>
            <p className="mt-3">Para renooklar com imagem, escolha <strong>Nooklar com comentário</strong> e depois <strong>Anexar foto</strong>. A publicação original aparece junto com a sua foto, e a legenda é opcional.</p>
            <p className="mt-3">A <Link href="/notificacoes" className="font-semibold text-ui-accent underline">caixa de notificações</Link> ficou mais compacta. Os seguidores deixaram de receber avisos quando alguém publica no próprio mural.</p>
          </section>

          <section>
            <h2 className="text-2xl font-bold">Edits, enquetes e links nos Stories</h2>
            <p className="mt-3">Ao criar um Story no feed, você já pode escolher um vídeo MP4 ou WebM de até 20 MB. Também dá para incluir um link HTTPS ou montar uma enquete com duas a quatro opções. Cada pessoa pode votar uma vez.</p>
            <p className="mt-3">Se você já tem uma conversa aceita com quem publicou, use <strong>Responder pelo chat</strong> no próprio Story. A resposta chega na conversa privada.</p>
          </section>

          <section>
            <h2 className="text-2xl font-bold">Um segundo fandom e atalhos para escrever</h2>
            <p className="mt-3">Agora você pode informar dois fandoms ao criar ou editar uma fanfic. Em <strong>Avisos e permissões</strong>, indique se aceita críticas e resenhas. A preferência aparece na página da obra quando você decide informá-la.</p>
            <p className="mt-3">No editor de capítulos, abra <strong>Localizar, substituir e atalhos de símbolos</strong> para encontrar um trecho, substituir uma ocorrência ou trocar todas de uma vez. Você também pode configurar um atalho para transformar, por exemplo, dois hífens em um travessão enquanto digita. Os atalhos ficam salvos neste dispositivo.</p>
            <p className="mt-3">Para trocar o nome de uma lista, abra-a em <Link href="/listas-de-leitura" className="font-semibold text-ui-accent underline">Minhas listas</Link> e escolha <strong>Renomear lista</strong>.</p>
          </section>

          <section>
            <h2 className="text-2xl font-bold">Seu perfil, seu mood e seu @</h2>
            <p className="mt-3">Na lista de seguidores, a marca <strong>Segue você</strong> identifica quem acompanha seu perfil. Em <Link href="/configuracoes#idade-e-mood" className="font-semibold text-ui-accent underline">Configurações → Idade e mood</Link>, você pode escrever um mood para o seu perfil e informar sua idade, se quiser. Só você vê a idade.</p>
            <p className="mt-3">Quando você troca de @, o nome antigo fica disponível para outra pessoa. O endereço antigo leva ao seu perfil enquanto o @ estiver livre. Se alguém assumir esse nome, o endereço passa a abrir o perfil do novo titular.</p>
            <p className="mt-3">Quem tem a doação confirmada pela equipe recebe o selo <strong>Apoiador do Nooklie</strong> no perfil. Se você já doou, envie seu comprovante pela página de <Link href="/doacoes" className="font-semibold text-ui-accent underline">Doação voluntária</Link>.</p>
          </section>

          <section>
            <h2 className="text-2xl font-bold">Pedidos de design com mais contexto</h2>
            <p className="mt-3">Em <Link href="/designers-e-servicos" className="font-semibold text-ui-accent underline">Designers e serviços</Link>, o formulário de pedido pergunta sobre a obra, a peça desejada, o estilo, os detalhes e o prazo. Ao ampliar uma capa no portfólio, a imagem abre dentro do Nooklie. Toque em <strong>Voltar</strong> para retornar ao portfólio.</p>
          </section>
        </div>
      </article>
      <ShareNews slug={slug} />
      <NewsComments article={slug} />
    </div>
  </main>;
}
