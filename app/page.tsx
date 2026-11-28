import Link from 'next/link';
import { ArrowRight, CalendarHeart, Search } from 'lucide-react';
import { redirect } from 'next/navigation';
import { DiscoveryCategory } from '@/components/DiscoveryCategory';
import { HolidayLogo, HolidaySprig } from '@/components/HolidayArtwork';
import PublicShowcase from '@/components/PublicShowcase';
import { getAuthenticatedUserContext } from '@/lib/auth/session';

const fandoms = ['House of the Dragon', 'Game of Thrones', 'Harry Potter', 'Marvel', 'DC', 'K-pop'];
const genres = ['Romance', 'Fantasia', 'Drama', 'Aventura', 'Mistério', 'Terror', 'Comédia', 'Ficção'];

export default async function Home() {
  const session = await getAuthenticatedUserContext().catch(() => null);
  if (session) redirect('/inicio');

  return (
    <main className="min-h-screen bg-[#120d15] text-white">
      <div className="mx-auto max-w-6xl px-4 sm:px-8">
        <section className="relative my-5 isolate overflow-hidden rounded-[2rem] border border-[#ff78b9]/20 bg-[radial-gradient(ellipse_at_top_right,#4a233c,transparent_70%),#1b111d] px-6 py-10 sm:my-8 sm:px-10 sm:py-14">
          <HolidayLogo className="pointer-events-none absolute right-[8%] top-[19%] -z-10 hidden h-52 w-64 rotate-[-10deg] text-[#f493be]/40 lg:block" />
          <HolidaySprig className="pointer-events-none absolute -bottom-2 -right-4 -z-10 h-36 w-48 opacity-45 sm:right-1" />
          <h1 className="max-w-2xl text-4xl font-black leading-[1.1] sm:text-5xl lg:text-6xl">
            Encontre uma história.<br /><span className="text-[#ffacd3]">Ou escreva a sua.</span>
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-6 text-white/75 sm:text-base">Descubra fanfics e obras originais, encontre novos autores e transforme suas ideias em capítulos.</p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link href="/explorar" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#ffacd3] px-5 text-sm font-bold text-[#261323] transition-colors hover:bg-[#ffd1e7]"><Search size={17} aria-hidden="true" /> Explorar histórias</Link>
            <Link href="/login" className="inline-flex min-h-11 items-center rounded-full border border-white/20 bg-white/5 px-5 text-sm font-semibold hover:bg-white/10">Entrar ou criar conta</Link>
          </div>
        </section>

        <PublicShowcase />

        <Link href="/eventos" className="relative isolate mb-12 flex items-center gap-4 overflow-hidden rounded-2xl border border-[#e991b9]/25 bg-[#2b1927] p-5 hover:border-[#ffacd3] focus-visible:outline-2 focus-visible:outline-[#ffacd3]">
          <HolidaySprig className="pointer-events-none absolute right-6 -top-5 -z-10 h-32 w-40 opacity-35" />
          <CalendarHeart size={23} className="shrink-0 text-[#ffacd3]" aria-hidden="true" />
          <span className="min-w-0 grow"><span className="block font-bold">Eventos literários</span><span className="mt-1 block text-sm text-white/75">Descubra mostras e desafios da comunidade.</span></span>
          <ArrowRight size={19} className="shrink-0 text-[#ffacd3]" aria-hidden="true" />
        </Link>

        <section aria-labelledby="public-fandoms-title" className="pb-12">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 id="public-fandoms-title" className="text-2xl font-bold">Fandoms</h2>
            <Link href="/fandoms" className="text-sm font-semibold text-[#ffacd3] hover:underline">Ver universos</Link>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {fandoms.map((title, index) => <DiscoveryCategory key={title} title={title} index={index} href={`/explorar?fandom=${encodeURIComponent(title)}`} />)}
          </div>
        </section>

        <section aria-labelledby="public-genres-title" className="pb-14">
          <h2 id="public-genres-title" className="mb-4 text-2xl font-bold">Gêneros</h2>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {genres.map((title, index) => <DiscoveryCategory key={title} title={title} index={index} href={`/explorar?genre=${encodeURIComponent(title)}`} />)}
          </div>
        </section>
      </div>
    </main>
  );
}
