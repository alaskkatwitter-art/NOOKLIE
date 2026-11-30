'use client';


import { NooklieCloud } from "@/components/NooklieCloud";
import { DiscoveryCategory } from '@/components/DiscoveryCategory';
import AccountBadge from '@/components/AccountBadge';
import {contentMediaUrl} from '@/lib/security/content-media';
import Link from 'next/link';
import {
  usePathname,
  useRouter,
  useSearchParams,
} from 'next/navigation';
import { useEffect, useState } from 'react';

const fandoms = [
  {
    name: 'House of the Dragon',
    description:
      'Dragões, Targaryen e as disputas pelo Trono de Ferro.',
    slug: 'house-of-the-dragon',
  },
  {
    name: 'Game of Thrones',
    description:
      'Westeros, grandes casas, guerras e intrigas.',
    slug: 'game-of-thrones',
  },
  {
    name: 'Harry Potter',
    description:
      'Magia, Hogwarts e o mundo bruxo.',
    slug: 'harry-potter',
  },
  {
    name: 'Marvel',
    description:
      'Heróis, vilões e universos extraordinários.',
    slug: 'marvel',
  },
  {
    name: 'DC',
    description:
      'Gotham, Metropolis e os maiores heróis da DC.',
    slug: 'dc',
  },
  {
    name: 'K-pop',
    description:
      'Ídolos, grupos, música e histórias inspiradas no K-pop.',
    slug: 'k-pop',
  },
];

type CurrentUser = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  verified?: boolean;
  is_official?: boolean;
};

export default function FandomsContent() {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();

  const selected =
    searchParams.get('fandom') || '';

  const [currentUser, setCurrentUser] =
    useState<CurrentUser | null>(null);

  const [loadingUser, setLoadingUser] =
    useState(true);

  const filteredFandoms = selected
    ? fandoms.filter((fandom) =>
        fandom.name
          .toLowerCase()
          .includes(
            selected.toLowerCase()
          )
      )
    : fandoms;

  useEffect(() => {
    let cancelled = false;

    async function loadCurrentUser() {
      try {
        setLoadingUser(true);

        const response = await fetch(
          '/api/auth/me',
          {
            cache: 'no-store',
          }
        );

        if (!response.ok) {
          if (!cancelled) {
            setCurrentUser(null);
          }

          return;
        }

        const data = await response.json();

        if (!cancelled) {
          setCurrentUser(
            data?.authenticated &&
              data?.user
              ? data.user
              : null
          );
        }
      } catch {
        if (!cancelled) {
          setCurrentUser(null);
        }
      } finally {
        if (!cancelled) {
          setLoadingUser(false);
        }
      }
    }

    void loadCurrentUser();

    return () => {
      cancelled = true;
    };
  }, []);

  function updateSearch(value: string) {
    const params =
      new URLSearchParams(
        searchParams.toString()
      );

    if (value.trim()) {
      params.set(
        'fandom',
        value
      );
    } else {
      params.delete('fandom');
    }

    const queryString =
      params.toString();

    router.replace(
      queryString
        ? `${pathname}?${queryString}`
        : pathname
    );
  }

  return (
    <main className="min-h-screen overflow-x-hidden bg-[#100b12] text-white">
      <header className="sticky top-0 z-50 border-b border-white/10 bg-[#100b12]/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center gap-6 px-5 py-4">
          <Link
            href="/"
            className="group flex shrink-0 items-center gap-2"
            aria-label="Ir para o início"
          >
            <CloudLogo />

            <span className="text-xl font-black tracking-[0.18em] text-ui-accent transition group-hover:text-ui-accent">
              NOOKLIE
            </span>
          </Link>

          <nav className="hidden flex-1 items-center justify-center gap-1 md:flex">
            <NavLink
              href="/"
              label="Início"
            />

            <NavLink
              href="/explorar"
              label="Explorar"
            />

            <NavLink
              href="/escrever"
              label="Escrever"
            />

            <NavLink
              href="/fandoms"
              label="Fandoms"
              active
            />

            <NavLink
              href="/noticias"
              label="Notícias"
            />
          </nav>

          {loadingUser ? (
            <div className="ml-auto h-10 w-24 animate-pulse rounded-full bg-white/5" />
          ) : currentUser ? (
            <Link
              href={`/perfil/${encodeURIComponent(
                currentUser.username
              )}`}
              className="ml-auto flex shrink-0 items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-2 transition hover:border-ui-accent/30 hover:bg-ui-accent/10"
            >
              <Avatar
                src={
                  currentUser.avatar_url
                }
                name={
                  currentUser.display_name ||
                  currentUser.username
                }
                size="small"
              />

              <span className="hidden max-w-28 truncate text-sm font-semibold text-white/70 sm:block">
                {currentUser.display_name ||
                  currentUser.username}
              </span>

              <AccountBadge account={currentUser} />
            </Link>
          ) : (
            <Link
              href="/login"
              className="ml-auto shrink-0 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-white/70 transition hover:border-ui-accent/30 hover:bg-ui-accent/10 hover:text-ui-accent"
            >
              Entrar
            </Link>
          )}
        </div>

        <div className="overflow-x-auto border-t border-white/5 md:hidden">
          <nav className="mx-auto flex min-w-max items-center justify-center gap-1 px-4 py-2">
            <MobileNavLink
              href="/"
              label="Início"
            />

            <MobileNavLink
              href="/explorar"
              label="Explorar"
            />

            <MobileNavLink
              href="/escrever"
              label="Escrever"
            />

            <MobileNavLink
              href="/fandoms"
              label="Fandoms"
              active
            />

            <MobileNavLink
              href="/noticias"
              label="Notícias"
            />
          </nav>
        </div>
      </header>

      <div className="relative mx-auto max-w-7xl px-5">
        <div className="pointer-events-none absolute -left-40 top-0 h-[34rem] w-[34rem] rounded-full bg-ui-accent/10 blur-3xl" />

        <div className="pointer-events-none absolute -right-40 top-20 h-[32rem] w-[32rem] rounded-full bg-ui-accent/10 blur-3xl" />

        <section className="relative py-16 md:py-20">
          <p className="text-sm font-semibold uppercase tracking-[0.25em] text-ui-accent">
            Comunidades
          </p>

          <h1 className="mt-4 max-w-4xl text-4xl font-black leading-[1.05] md:text-6xl">
            Explore os{' '}
            <span className="bg-gradient-to-r from-ui-action to-ui-action-end bg-clip-text text-transparent">
              fandoms
            </span>
          </h1>

          <p className="mt-5 max-w-2xl text-base leading-7 text-white/50 md:text-lg">
            Encontre histórias, autores e leitores apaixonados pelos mesmos
            universos que você.
          </p>

          <div className="mt-9 flex items-center rounded-2xl border border-white/10 bg-[#191219] px-5 py-4 transition focus-within:border-ui-accent/30 focus-within:bg-[#1d141c]">
            <SearchIcon />

            <input
              value={selected}
              onChange={(event) =>
                updateSearch(
                  event.target.value
                )
              }
              placeholder="Pesquisar fandom..."
              className="ml-3 w-full bg-transparent text-sm outline-none placeholder:text-white/30"
            />
          </div>
        </section>

        <section className="relative pb-20">
          {filteredFandoms.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredFandoms.map((fandom, index) => (
                <DiscoveryCategory
                  key={fandom.slug}
                  title={fandom.name}
                  description={fandom.description}
                  href={`/explorar?fandom=${encodeURIComponent(fandom.name)}`}
                  index={index}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-white/10 bg-[#191219] px-6 py-12 text-center">
              <h2 className="text-xl font-bold">
                Nenhum fandom encontrado
              </h2>

              <p className="mt-2 text-sm text-white/40">
                Tente pesquisar por outro nome.
              </p>

              <Link
                href="/fandoms"
                className="mt-6 inline-flex rounded-full bg-gradient-to-r from-ui-action to-ui-action-end px-6 py-3 text-sm font-bold text-ui-on-action transition hover:-translate-y-0.5 hover:brightness-110"
              >
                Ver todos os fandoms
              </Link>
            </div>
          )}
        </section>

        <section className="relative mb-20 overflow-hidden rounded-[2rem] border border-ui-accent/15 bg-gradient-to-r from-[#291522] via-[#21131e] to-[#171018]">
          <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-ui-accent/10 blur-3xl" />

          <div className="relative p-8 md:p-12">
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-ui-accent">
              Nooklie
            </p>

            <h2 className="mt-3 text-3xl font-black md:text-4xl">
              Não encontrou o que procura?
            </h2>

            <p className="mt-4 max-w-2xl leading-7 text-white/50">
              Explore todas as histórias do Nooklie e use os filtros para
              encontrar exatamente o que você quer ler.
            </p>

            <Link
              href="/explorar"
              className="mt-7 inline-flex rounded-full bg-gradient-to-r from-ui-action to-ui-action-end px-7 py-3.5 font-bold text-ui-on-action transition duration-300 hover:-translate-y-0.5 hover:brightness-110"
            >
              Ir para Explorar
            </Link>
          </div>
        </section>
      </div>

      <footer className="border-t border-white/10 bg-[#0b080d]">
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-4 px-5 py-10 text-sm text-white/35">
          <div className="flex items-center gap-6">
            <Link
              href="/"
              className="transition hover:text-ui-accent"
            >
              Sobre
            </Link>

            <Link
              href="/"
              className="transition hover:text-ui-accent"
            >
              Termos
            </Link>

            <Link
              href="/"
              className="transition hover:text-ui-accent"
            >
              Privacidade
            </Link>
          </div>

          <p className="text-white/25">
            De escritor para escritor.
          </p>

          <p className="text-xs text-white/20">
            © {new Date().getFullYear()} Nooklie
          </p>
        </div>
      </footer>
    </main>
  );
}

function Avatar({
  src,
  name,
  size = 'normal',
}: {
  src: string | null;
  name: string;
  size?: 'small' | 'normal';
}) {
  const classes =
    size === 'small'
      ? 'h-7 w-7 text-[10px]'
      : 'h-12 w-12 text-sm';

  if (src) {
    return (
      <img
        src={contentMediaUrl(src)}
        alt=""
        className={`${classes} shrink-0 rounded-full object-cover ring-1 ring-white/10`}
      />
    );
  }

  return (
    <div
      className={`${classes} flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-ui-action to-ui-action-end font-black text-ui-on-action`}
    >
      {name.charAt(0).toUpperCase()}
    </div>
  );
}


function NavLink({
  href,
  label,
  active = false,
}: {
  href: string;
  label: string;
  active?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`relative rounded-full px-5 py-2.5 text-sm font-medium transition-all duration-300 ${
        active
          ? 'bg-gradient-to-r from-ui-action to-ui-action-end text-ui-on-action shadow-[0_0_20px_rgba(255,120,185,0.15)]'
          : 'text-white/60 hover:bg-gradient-to-r hover:from-ui-accent/15 hover:to-ui-accent/15 hover:text-ui-accent'
      }`}
    >
      {label}
    </Link>
  );
}

function MobileNavLink({
  href,
  label,
  active = false,
}: {
  href: string;
  label: string;
  active?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`rounded-full px-4 py-2 text-sm font-medium transition-all duration-300 ${
        active
          ? 'bg-gradient-to-r from-ui-action to-ui-action-end text-ui-on-action'
          : 'text-white/60 hover:bg-ui-accent/10 hover:text-ui-accent'
      }`}
    >
      {label}
    </Link>
  );
}

function CloudLogo() {
  return (
    <NooklieCloud width="48" height="32" aria-label="Logo Nooklie" className="nooklie-brand-mark" />
  );
}

function SearchIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0 text-white/35"
      aria-hidden="true"
    >
      <circle
        cx="11"
        cy="11"
        r="6.5"
        stroke="currentColor"
        strokeWidth="1.8"
      />

      <path
        d="M16 16L21 21"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}
