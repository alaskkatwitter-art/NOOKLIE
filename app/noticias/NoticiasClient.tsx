"use client";


import { NooklieCloud } from "@/components/NooklieCloud";
import Link from "next/link";
import { decemberEditionSlug, entreNooksEditionSlug, muralEditionSlug, newsArticles, openingEditionSlug, readingAndConnectionsEditionSlug, readingEditionSlug } from "@/lib/news/articles";
import AuthStatus from "../../components/AuthStatus";

const menu = [
  { label: "Início", href: "/" },
  { label: "Explorar", href: "/explorar" },
  { label: "Escrever", href: "/escrever" },
  { label: "Fandoms", href: "/fandoms" },
  { label: "Notícias", href: "/noticias" },
];

const muralEdition = newsArticles[muralEditionSlug];
const openingEdition = newsArticles[openingEditionSlug];
const reopeningEdition = newsArticles["nooklie-de-volta"];
const donationsEdition = newsArticles["doacoes-e-novidades"];

const welcome = {
  title: "Bem-vindo ao Nooklie 1.0",
  description:
    "O primeiro guia do Jornal Nooklie, com capturas da plataforma e passos para ler, escrever e participar da comunidade.",
};

export default function NoticiasClient({showEntreNooks}: {showEntreNooks:boolean}) {
  return (
    <main className="min-h-screen bg-[#100b12] text-white">
      <header className="sticky top-0 z-50 border-b border-white/10 bg-[#100b12]/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center gap-6 px-5 py-4">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2"
          >
            <CloudLogo />

            <span className="text-xl font-black tracking-[0.18em] text-ui-accent">
              NOOKLIE
            </span>
          </Link>

          <nav className="hidden flex-1 items-center justify-center gap-1 md:flex">
            {menu.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-full px-5 py-2.5 text-sm font-medium transition ${
                  item.href === "/noticias"
                    ? "bg-gradient-to-r from-ui-action to-ui-action-end text-ui-on-action"
                    : "text-white/60 hover:bg-ui-accent/10 hover:text-ui-accent"
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="ml-auto">
            <AuthStatus />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-12 md:py-16">
        <section className="relative overflow-hidden rounded-[2rem] border border-ui-accent/15 bg-gradient-to-br from-[#291522] via-[#21131e] to-[#171018] p-8 md:p-12">
          <div className="pointer-events-none absolute -right-40 -top-40 h-96 w-96 rounded-full bg-ui-accent/10 blur-[110px]" />

          <div className="relative">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-ui-accent">
              Nooklie
            </p>

            <h1 className="mt-3 text-4xl font-black md:text-5xl">
              Notícias e novidades.
            </h1>

            <p className="mt-4 max-w-2xl leading-7 text-white/50">
              Acompanhe novidades da plataforma, atualizações e tudo o que
              está acontecendo dentro do Nooklie.
            </p>
          </div>
        </section>

        <section className="mt-12" aria-label="Edições do Jornal Nooklie">
          <article className="mb-5 rounded-3xl border border-ui-accent/40 bg-gradient-to-br from-[#4e203e] via-[#291522] to-[#171018] p-7 sm:p-10">
            <p className="text-sm font-bold text-ui-accent">Novidades da plataforma · <time dateTime="2026-12-01">1º de dezembro de 2026</time></p>
            <h2 className="mt-4 text-3xl font-black">{newsArticles[decemberEditionSlug].title}</h2>
            <p className="mt-4 max-w-xl leading-7 text-white/75">{newsArticles[decemberEditionSlug].description}</p>
            <Link href={`/noticias/${decemberEditionSlug}`} className="mt-6 inline-flex min-h-11 items-center font-bold text-ui-accent hover:underline">Ler a edição de dezembro</Link>
          </article>
          <article className="mb-5 rounded-3xl border border-ui-accent/40 bg-gradient-to-br from-[#4e203e] via-[#291522] to-[#171018] p-7 sm:p-10">
            <p className="text-sm font-bold text-ui-accent">Novidades da plataforma · <time dateTime="2026-11-30">30 de novembro de 2026</time></p>
            <h2 className="mt-4 text-3xl font-black">{newsArticles[readingAndConnectionsEditionSlug].title}</h2>
            <p className="mt-4 max-w-xl leading-7 text-white/75">{newsArticles[readingAndConnectionsEditionSlug].description}</p>
            <Link href={`/noticias/${readingAndConnectionsEditionSlug}`} className="mt-6 inline-flex min-h-11 items-center font-bold text-ui-accent hover:underline">Ler a edição</Link>
          </article>
          {showEntreNooks && <article className="mb-5 rounded-3xl border border-ui-accent/40 bg-gradient-to-br from-[#4e203e] via-[#291522] to-[#171018] p-7 sm:p-10">
            <p className="text-sm font-bold uppercase tracking-widest text-ui-accent">Novidades da plataforma</p>
            <h2 className="mt-4 text-3xl font-black">{newsArticles[entreNooksEditionSlug].title}</h2>
            <p className="mt-4 max-w-xl leading-7 text-white/70">{newsArticles[entreNooksEditionSlug].description}</p>
            <Link href={`/noticias/${entreNooksEditionSlug}`} className="mt-6 inline-flex min-h-11 items-center font-bold text-ui-accent hover:underline">Ler a edição</Link>
          </article>}
          <article className="mb-5 rounded-3xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-7 text-[var(--ui-text)] sm:p-10">
            <p className="text-sm font-bold text-[var(--ui-accent)]">Novidades da plataforma · <time dateTime="2026-11-29">29 de novembro de 2026</time></p>
            <h2 className="mt-4 text-3xl font-black">{newsArticles[readingEditionSlug].title}</h2>
            <p className="mt-4 max-w-xl leading-7 text-[var(--ui-muted)]">{newsArticles[readingEditionSlug].description}</p>
            <Link href={`/noticias/${readingEditionSlug}`} className="mt-6 inline-flex min-h-11 items-center font-bold text-[var(--ui-accent)] hover:underline">Ler a edição</Link>
          </article>
          <article className="mb-5 rounded-3xl border border-ui-accent/40 bg-gradient-to-br from-[#4e203e] via-[#291522] to-[#171018] p-7 sm:p-10">
            <p className="text-sm font-bold uppercase tracking-widest text-ui-accent">Novidades da plataforma · <time dateTime="2026-11-29">29 de novembro de 2026</time></p>
            <h2 className="mt-4 text-3xl font-black">{muralEdition.title}</h2>
            <p className="mt-4 max-w-xl leading-7 text-white/75">{muralEdition.description}</p>
            <Link href={`/noticias/${muralEditionSlug}`} className="mt-6 inline-flex min-h-11 items-center font-bold text-ui-accent hover:underline">Ler sobre a atualização</Link>
          </article>
          <article className="mb-5 rounded-3xl border border-ui-accent/40 bg-gradient-to-br from-[#4e203e] via-[#291522] to-[#171018] p-7 sm:p-10">
            <p className="text-sm font-bold uppercase tracking-widest text-ui-accent">Novidades da plataforma · <time dateTime="2026-11-29">29 de novembro de 2026</time></p>
            <h2 className="mt-4 text-3xl font-black">{openingEdition.title}</h2>
            <p className="mt-4 max-w-xl leading-7 text-white/75">{openingEdition.description}</p>
            <Link href={`/noticias/${openingEditionSlug}`} className="mt-6 inline-flex min-h-11 items-center font-bold text-ui-accent hover:underline">Ler sobre a abertura do Nooklie</Link>
          </article>
          <article className="mb-5 rounded-3xl border border-ui-accent/30 bg-gradient-to-br from-[#421c35] via-[#291522] to-[#171018] p-7 sm:p-10">
            <p className="text-sm font-bold uppercase tracking-widest text-ui-accent">Comunidade · <time dateTime="2026-11-20">20 de novembro de 2026</time></p>
            <h2 className="mt-4 text-3xl font-black">{newsArticles['convites-e-vagas-moderacao'].title}</h2>
            <p className="mt-4 max-w-xl leading-7 text-white/75">{newsArticles['convites-e-vagas-moderacao'].description}</p>
            <Link href="/noticias/convites-e-vagas-moderacao" className="mt-6 inline-flex min-h-11 items-center font-bold text-ui-accent hover:underline">Conhecer os convites e a seleção</Link>
          </article>
          <article className="mb-5 rounded-3xl border border-ui-accent/30 bg-gradient-to-br from-[#421c35] via-[#291522] to-[#171018] p-7 sm:p-10">
            <p className="text-xs font-bold uppercase tracking-widest text-ui-accent">Novidades · <time dateTime="2026-11-14">14 de novembro de 2026</time></p>
            <h2 className="mt-4 text-3xl font-black">{reopeningEdition.title}</h2>
            <p className="mt-4 max-w-xl leading-7 text-white/75">{reopeningEdition.description}</p>
            <Link href="/noticias/nooklie-de-volta" className="mt-6 inline-flex min-h-11 items-center font-bold text-ui-accent hover:underline">Ler a nova edição →</Link>
          </article>
          <article className="mb-5 rounded-3xl border border-ui-accent/30 bg-gradient-to-br from-[#421c35] via-[#291522] to-[#171018] p-7 sm:p-10">
            <p className="text-xs font-bold uppercase tracking-widest text-ui-accent">Novidades · <time dateTime="2026-11-07">7 de novembro de 2026</time></p>
            <h2 className="mt-4 text-3xl font-black">{donationsEdition.title}</h2>
            <p className="mt-4 max-w-xl leading-7 text-white/75">{donationsEdition.description}</p>
            <Link href="/noticias/doacoes-e-novidades" className="mt-6 inline-flex min-h-11 items-center font-bold text-ui-accent hover:underline">Ler a matéria →</Link>
          </article>
          <article className="mb-5 rounded-3xl border border-ui-accent/30 bg-gradient-to-br from-[#421c35] via-[#291522] to-[#171018] p-7 sm:p-10">
            <p className="text-xs font-bold uppercase tracking-widest text-ui-accent">Novidades · 6 de novembro de 2026</p>
            <h2 className="mt-4 text-3xl font-black">Vocês testaram, nós ouvimos.</h2>
            <p className="mt-4 max-w-xl leading-7 text-white/75">Novas cores e recortes para o perfil, correções nos capítulos, respostas aos comentários e convites de grupos. Veja o que mudou e converse com a gente nos comentários da notícia.</p>
            <Link href="/noticias/atualizacao-6-novembro-2026" className="mt-6 inline-flex min-h-11 items-center font-bold text-ui-accent hover:underline">Conhecer as mudanças →</Link>
          </article>
          <article className="mb-5 rounded-3xl border border-ui-accent/20 bg-gradient-to-br from-[#321729] to-[#171018] p-7 sm:p-10">
            <p className="text-xs font-bold uppercase tracking-widest text-ui-accent">Obras da comunidade</p>
            <h2 className="mt-4 text-3xl font-black">Conheça os originais do Nooklie</h2>
            <p className="mt-4 max-w-xl leading-7 text-white/75">Encontre novos livros, contos e poemas e veja como publicar sua própria história.</p>
            <Link href="/noticias/originais" className="mt-6 inline-flex font-bold text-ui-accent hover:underline">Ler a matéria →</Link>
          </article>
          <article className="rounded-3xl border border-ui-accent/25 bg-[#171018] p-7 sm:p-10">
            <p className="text-xs font-bold uppercase tracking-widest text-ui-accent">Jornal Nooklie · Edição 01</p>
            <h2 className="mt-4 text-3xl font-black">{welcome.title}</h2>
            <p className="mt-4 max-w-xl leading-7 text-white/75">{welcome.description}</p>
            <Link href="/noticias/boas-vindas" className="mt-6 inline-flex font-bold text-ui-accent hover:underline">
              Ler o guia de boas-vindas →
            </Link>
          </article>
        </section>

        <section className="mt-12 rounded-[2rem] border border-white/10 bg-[#171018] p-8 text-center md:p-12">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-ui-accent">
            Fique por dentro
          </p>

          <h2 className="mt-3 text-2xl font-black md:text-3xl">
            O Nooklie está apenas começando.
          </h2>

          <p className="mx-auto mt-4 max-w-2xl leading-7 text-white/40">
            Novas ferramentas, comunidades e experiências serão adicionadas
            conforme a plataforma crescer.
          </p>

          <Link
            href="/explorar"
            className="mt-7 inline-flex rounded-full bg-gradient-to-r from-ui-action to-ui-action-end px-7 py-3.5 font-bold text-ui-on-action transition hover:-translate-y-0.5 hover:brightness-110"
          >
            Explorar o Nooklie
          </Link>
        </section>
      </div>

      <footer className="border-t border-white/10 bg-[#0b080d]">
        <div className="mx-auto max-w-7xl px-5 py-10 text-center">
          <p className="text-sm text-white/30">
            De escritor para escritor.
          </p>

          <p className="mt-2 text-xs text-white/15">
            © {new Date().getFullYear()} Nooklie
          </p>
        </div>
      </footer>
    </main>
  );
}

function CloudLogo() {
  return (
    <NooklieCloud width="44" height="30" aria-label="Logo Nooklie" className="nooklie-brand-mark" />
  );
}
