import type { Metadata } from 'next';
import Link from 'next/link';
import NewsComments from '@/components/NewsComments';
import ShareNews from '@/components/ShareNews';
import { newsArticles, openingEditionSlug } from '@/lib/news/articles';

const { title, description } = newsArticles[openingEditionSlug];
const articlePath = '/noticias/' + openingEditionSlug;
const textLink = 'font-semibold text-ui-accent underline underline-offset-4';

export const metadata: Metadata = {
  title: title + ' | Jornal Nooklie',
  description,
  alternates: { canonical: 'https://nooklie.app' + articlePath },
};

export default function OpeningEdition() {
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
              O Nooklie está de portas abertas em <Link href="/" className={textLink}>nooklie.app</Link>.
              Quem chega pela primeira vez já pode conhecer histórias da comunidade e descobrir os autores do mês na vitrine da página inicial, antes de criar uma conta.
              Se quiser ficar para ler, escrever e conversar com a gente, o cadastro é gratuito e usa apenas nome de usuário e senha.
            </p>
          </header>

          <div className="mt-9 space-y-9 text-base leading-8 text-white/85">
            <section aria-labelledby="novidades-28">
              <h2 id="novidades-28" className="text-2xl font-bold text-ui-accent">O que chegou em 28 de novembro</h2>
              <p className="mt-3">
                Redesenhamos a página inicial de quem já tem conta, a área de Explorar, a biblioteca e os atalhos do feed.
                O menu lateral passou a reunir seções relacionadas, como os calendários de lançamentos e de eventos literários.
                Os atalhos de itens salvos, ajuda e comunidade também foram ajustados.
                As capas dos perfis voltaram a ter o degradê, e a nuvem oficial do Nooklie ganhou um gorro de Natal.
              </p>
              <p className="mt-3">
                Para quem escreve, a edição de cada obra agora inclui um espaço privado de planejamento.
                Ali, você pode organizar ideias, acompanhar metas e consultar o calendário da história. Só a autoria responsável pela obra acessa o planejamento.
              </p>
              <p className="mt-3">
                Também liberamos os <strong>alertas do navegador</strong>, que são opcionais.
                Para receber avisos em um aparelho compatível, entre na sua conta, abra <Link href="/configuracoes#notificacoes" className={textLink}>Configurações → Notificações</Link> e toque em <strong>Ativar notificações</strong>.
                No iPhone e no iPad, adicione o site à Tela de Início e abra o Nooklie por lá para fazer a ativação.
              </p>
              <p className="mt-3">
                À noite, chegaram <strong>12 temas decorativos</strong>. Para experimentar, abra o menu lateral e procure <strong>Tema do aplicativo → Temas decorativos</strong>.
              </p>
            </section>

            <section aria-labelledby="novidades-29">
              <h2 id="novidades-29" className="text-2xl font-bold text-ui-accent">O que chegou em 29 de novembro</h2>
              <p className="mt-3">
                A equipe ganhou uma Central de Repreensões para analisar ocorrências, registrar as justificativas e acompanhar o histórico de cada caso.
                A pessoa afetada recebe um aviso privado com a medida e o motivo. As evidências ficam restritas à equipe autorizada.
              </p>

              <h3 className="mt-6 text-xl font-bold text-ui-accent">Os cinco níveis de repreensão</h3>
              <ol className="mt-3 list-decimal space-y-3 pl-6 marker:font-bold marker:text-ui-accent">
                <li><strong>Orientação formal.</strong> Um aviso educativo explica qual regra foi desrespeitada. A conta segue com acesso normal.</li>
                <li><strong>Advertência oficial.</strong> A advertência fica registrada no histórico disciplinar, e a pessoa pode pedir revisão.</li>
                <li><strong>Strike disciplinar.</strong> A conta fica impedida de comentar, publicar no feed e enviar mensagens por 24 horas.</li>
                <li><strong>Suspensão temporária.</strong> A conta perde o acesso por 3, 7, 15 ou 30 dias, conforme a gravidade. O prazo termina automaticamente.</li>
                <li><strong>Banimento permanente.</strong> O acesso da conta fica bloqueado por tempo indeterminado. A administração pode rever ou revogar a medida.</li>
              </ol>
              <p className="mt-4">
                Secretários da Comunidade podem aplicar os três primeiros níveis e encaminhar casos graves. Moderadores e a administração podem aplicar os cinco níveis.
                A equipe considera o contexto, a gravidade e o histórico. Uma infração grave pode justificar uma suspensão ou um banimento imediato.
              </p>
            </section>

            <section aria-labelledby="como-recorrer">
              <h2 id="como-recorrer" className="text-2xl font-bold text-ui-accent">Como consultar uma medida ou recorrer</h2>
              <p className="mt-3">
                Com a conta conectada, abra <Link href="/minhas-repreensoes" className={textLink}>Minhas repreensões</Link> pelo aviso recebido ou pela página de notificações.
                Se a medida aceitar recurso, toque em <strong>Contestar medida</strong> e explique por que ela deve ser revista. A administração analisa o pedido.
                Se sua conta estiver suspensa ou banida, entre com seu usuário e sua senha na tela de login. O motivo e a opção de recorrer aparecem ali, mesmo com o acesso bloqueado.
              </p>
              <p className="mt-3">
                As <Link href="/politicas" className={textLink}>Políticas do Nooklie</Link> explicam as regras da comunidade.
                Para sinalizar uma possível violação, use o botão de denúncia onde estiver disponível ou procure a <Link href="/ouvidoria" className={textLink}>Ouvidoria</Link>.
              </p>
            </section>
          </div>

          <footer className="mt-9 border-t border-ui-accent/20 pt-6 text-white/85">
            <p>Obrigada por ler, escrever e ajudar a cuidar deste espaço com a gente.</p>
            <p className="mt-3 font-bold text-ui-accent">Equipe Nooklie</p>
          </footer>
        </article>
        <ShareNews slug={openingEditionSlug} />
        <NewsComments article={openingEditionSlug} />
      </div>
    </main>
  );
}
