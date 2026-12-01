import Link from 'next/link';
import { Smartphone } from 'lucide-react';

export const metadata = {
  title: 'Instalar o Nooklie no iPhone',
  description: 'Adicione o Nooklie à Tela de Início do iPhone pelo Safari.',
};

export default function InstallOnIPhone() {
  return (
    <main className="mx-auto min-h-[60vh] max-w-xl px-5 py-12">
      <Smartphone size={28} className="mb-4 text-ui-accent" aria-hidden="true" />
      <h1 className="text-3xl font-bold">Instalar o Nooklie no iPhone</h1>
      <ol className="my-7 list-decimal space-y-4 pl-6 leading-7">
        <li>Abra <strong>nooklie.app</strong> no Safari.</li>
        <li>Toque em <strong>Compartilhar</strong> e selecione <strong>Adicionar à Tela de Início</strong>.</li>
        <li>Se aparecer a opção <strong>Abrir como App da Web</strong>, ative-a e toque em <strong>Adicionar</strong>.</li>
        <li>Abra o Nooklie pelo ícone da nuvem e entre com sua conta.</li>
      </ol>
      <Link prefetch={false} href="/" className="editorial-action inline-flex" data-primary>
        Abrir o Nooklie
      </Link>
    </main>
  );
}
