import Link from 'next/link';

export const metadata = { title: 'Excluir conta | Nooklie' };

export default function ExcluirContaPage() {
  return (
    <main className="info-page min-h-screen px-5 py-12 text-white">
      <article className="info-document mx-auto max-w-3xl space-y-5">
        <h1 className="text-4xl font-black">Excluir sua conta do Nooklie</h1>
        <p className="leading-8 text-white/75">
          Entre na sua conta pelo site, abra Configurações e selecione Excluir conta.
          Informe sua senha e digite EXCLUIR para confirmar. No app Android, a opção também fica em Configurações.
        </p>
        <p className="leading-8 text-white/75">
          A exclusão encerra suas sessões e retira seu perfil de circulação. Consulte a política de privacidade
          para saber como o Nooklie trata os dados associados à conta.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link className="rounded-xl border border-white/15 px-4 py-3 text-ui-accent" href="/configuracoes">Abrir Configurações</Link>
          <Link className="rounded-xl border border-white/15 px-4 py-3 text-ui-accent" href="/privacidade">Política de privacidade</Link>
          <Link className="rounded-xl border border-white/15 px-4 py-3 text-ui-accent" href="/ajuda">Ajuda para acessar minha conta</Link>
        </div>
      </article>
    </main>
  );
}
