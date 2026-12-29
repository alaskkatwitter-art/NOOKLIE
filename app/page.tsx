import { UiText, LanguagePicker } from '@/components/Language';
import Link from 'next/link';
import { ArrowRight, BookOpen, CalendarHeart, Compass, Newspaper, Search, Smartphone, Sparkles } from 'lucide-react';
import { redirect } from 'next/navigation';
import { DiscoveryCategory } from '@/components/DiscoveryCategory';
import EditorialShortcut from '@/components/EditorialShortcut';
import { HolidayLogo } from '@/components/HolidayArtwork';
import PublicShowcase from '@/components/PublicShowcase';
import { getAuthenticatedUserContext } from '@/lib/auth/session';

const fandoms = ['House of the Dragon', 'Game of Thrones', 'Harry Potter', 'Marvel', 'DC', 'K-pop'];
const genres = ['Romance', 'Fantasia', 'Drama', 'Aventura', 'Mistério', 'Terror', 'Comédia', 'Ficção'];

export default async function Home() {
  const session = await getAuthenticatedUserContext().catch(() => null);
  if (session) redirect('/inicio');

  return (
    <main className="editorial-home">
      <div className="editorial-home-inner">
        <div className="flex justify-end"><LanguagePicker /></div>
        <section aria-labelledby="editorial-title" className="editorial-hero">
          <div className="editorial-hero-copy">
            <h1 id="editorial-title">
              <UiText source="Encontre uma história." /><br /><em><UiText source="Ou escreva a sua." /></em>
            </h1>
            <p><UiText source="Descubra fanfics e obras originais e encontre sua próxima leitura." /></p>
            <div className="editorial-hero-actions">
              <Link href="/explorar" className="editorial-action" data-primary><Search size={18} aria-hidden="true" /> <UiText source="Explorar histórias" /> <ArrowRight size={17} aria-hidden="true" /></Link>
              <Link href="/login" className="editorial-action"><UiText source="Entrar ou criar conta" /></Link>
              <Link href="/baixar" className="editorial-action"><Smartphone size={18} aria-hidden="true" /> <UiText source="Baixar para Android" /></Link>
            </div>
          </div>
          <div aria-hidden="true" className="editorial-art">
            <span className="editorial-art-orbit" />
            <span className="editorial-book editorial-book-back" />
            <span className="editorial-book editorial-book-front">
              <HolidayLogo className="editorial-book-logo" />
              <span>NOOKLIE</span>
            </span>
            <Sparkles className="editorial-art-spark editorial-art-spark-top" size={34} />
            <Sparkles className="editorial-art-spark editorial-art-spark-bottom" size={24} />
          </div>
        </section>

        <nav className="editorial-shortcuts editorial-home-shortcuts" aria-label="Atalhos do Nooklie">
          <EditorialShortcut href="/fandoms" icon={Compass}><UiText source="Universos" /></EditorialShortcut>
          <EditorialShortcut href="/explorar?kind=original" icon={BookOpen}><UiText source="Obras originais" /></EditorialShortcut>
          <EditorialShortcut href="/eventos" icon={CalendarHeart}><UiText source="Eventos literários" /></EditorialShortcut>
          <EditorialShortcut href="/noticias" icon={Newspaper}><UiText source="Jornal Nooklie" /></EditorialShortcut>
        </nav>

        <PublicShowcase />

        <section aria-labelledby="public-fandoms-title" className="editorial-discovery-section pb-12">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 id="public-fandoms-title" className="text-2xl font-bold">Fandoms</h2>
            <Link href="/fandoms" className="text-sm font-semibold text-ui-accent hover:underline"><UiText source="Ver universos" /></Link>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {fandoms.map((title, index) => <DiscoveryCategory key={title} title={title} index={index} href={`/explorar?fandom=${encodeURIComponent(title)}`} />)}
          </div>
        </section>

        <section aria-labelledby="public-genres-title" className="editorial-discovery-section pb-14">
          <h2 id="public-genres-title" className="mb-4 text-2xl font-bold"><UiText source="Gêneros" /></h2>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {genres.map((title, index) => <DiscoveryCategory key={title} title={title} index={index} href={`/explorar?genre=${encodeURIComponent(title)}`} />)}
          </div>
        </section>
      </div>
    </main>
  );
}
