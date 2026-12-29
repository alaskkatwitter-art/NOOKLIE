"use client";
import { useTranslation } from '@/components/Language';

import CreateLinks from '@/components/CreateLinks';


import { NooklieCloud } from "@/components/NooklieCloud";
import Link from "next/link";
import AuthStatus from "../../components/AuthStatus";

export default function EscreverPage() {
  const t = useTranslation();
  return (
    <main className="min-h-screen bg-[#100b12] text-white">
      <div className="mx-auto max-w-7xl px-4 py-7 md:py-12">
        <section className="relative overflow-hidden rounded-[2rem] border border-ui-accent/15 bg-gradient-to-br from-[#291522] via-[#21131e] to-[#171018] p-6 md:p-10">
          <div className="pointer-events-none absolute -right-40 -top-40 h-[500px] w-[500px] rounded-full bg-ui-accent/10 blur-[120px]" />

          <div className="relative max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-ui-accent">
              {t("Área de escrita")}
            </p>

            <h1 className="mt-4 text-3xl font-bold leading-tight md:text-5xl">
              {t("Transforme uma ideia em uma história.")}
            </h1>

            <p className="mt-6 max-w-2xl text-base leading-7 text-white/50 md:text-lg">
              {t("Publique uma obra original ou fanfic, organize capítulos e publique suas histórias no Nooklie.")}
            </p>

            <CreateLinks />
            <div className="flex flex-wrap gap-3">
              <Link
                href="/minhas-historias"
                className="rounded-full border border-white/10 bg-white/5 px-7 py-3.5 text-center font-bold text-white/70 transition hover:border-ui-accent/30 hover:bg-ui-accent/10 hover:text-white"
              >
                {t("Minhas histórias")}
              </Link>
            </div>
          </div>
        </section>

        <section className="mt-12 grid gap-4 md:grid-cols-3">
          <WritingCard
            number="01"
            title={t("Crie sua obra")}
            description={t("Comece com título, descrição, capa, classificação e informações da história.")}
          />

          <WritingCard
            number="02"
            title={t("Escreva capítulos")}
            description={t("Use o editor do Nooklie para escrever e organizar seus capítulos.")}
          />

          <WritingCard
            number="03"
            title={t("Publique")}
            description={t("Quando estiver pronta, publique sua história para que leitores possam encontrá-la.")}
          />
        </section>

        <section className="mt-12 rounded-[2rem] border border-white/10 bg-[#171018] p-8 md:p-10">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-ui-accent">
            {t("Seu espaço")}
          </p>

          <h2 className="mt-3 text-2xl font-black">
            {t("Escreva do seu jeito.")}
          </h2>

          <p className="mt-3 max-w-2xl leading-7 text-white/40">
            O Nooklie foi pensado para que a criação da história não fique
            escondida atrás de uma interface complicada. Você cria a obra,
            entra no editor e começa a escrever.
          </p>
        </section>
      </div>

      <footer className="border-t border-white/10 bg-[#0b080d]">
        <div className="mx-auto max-w-7xl px-5 py-10 text-center">
          <p className="text-sm text-white/30">
            {t("De escritor para escritor.")}
          </p>

          <p className="mt-2 text-xs text-white/15">
            © {new Date().getFullYear()} Nooklie
          </p>
        </div>
      </footer>
    </main>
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
      className={`rounded-full px-5 py-2.5 text-sm font-medium transition ${
        active
          ? "bg-gradient-to-r from-ui-action to-ui-action-end text-ui-on-action"
          : "text-white/60 hover:bg-ui-accent/10 hover:text-ui-accent"
      }`}
    >
      {label}
    </Link>
  );
}

function WritingCard({
  number,
  title,
  description,
}: {
  number: string;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#171018] p-6 transition hover:border-ui-accent/20 hover:bg-[#1b131a]">
      <span className="text-sm font-bold text-ui-accent">
        {number}
      </span>

      <h2 className="mt-4 text-xl font-bold">
        {title}
      </h2>

      <p className="mt-3 text-sm leading-6 text-white/40">
        {description}
      </p>
    </div>
  );
}

function CloudLogo() {
  return (
    <NooklieCloud width="44" height="30" aria-label="Logo Nooklie" className="nooklie-brand-mark" />
  );
}
