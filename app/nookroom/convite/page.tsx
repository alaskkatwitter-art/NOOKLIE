import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BookOpen } from 'lucide-react';
import { nookroomAccess } from '@/lib/community/nookroom-access';
import { uuid } from '@/lib/discovery/server';
import ConfirmVisit from './visit';
import '../room.css';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Um convite para o Nooklie',
  robots: { index: false, follow: false },
  referrer: 'no-referrer' as const,
};

export default async function NookRoomInvitation({ searchParams }: { searchParams: Promise<{ codigo?: string }> }) {
  const { codigo } = await searchParams;
  if (typeof codigo !== 'string' || !uuid.test(codigo)) notFound();
  const room = await nookroomAccess();
  const next = '/nookroom/convite?codigo=' + encodeURIComponent(codigo);
  return <main className="nr-page nr-landing">
    <section className="nr-card">
      <BookOpen size={32} aria-hidden="true" />
      <h1>Um convite para o Nooklie</h1>
      <p>Encontre fanfics e histórias originais, organize suas leituras e crie seu próprio cantinho.</p>
      {room
        ? <ConfirmVisit token={codigo} />
        : <Link className="nr-primary" href={'/login?next=' + encodeURIComponent(next)}>Entrar para confirmar a visita</Link>}
      <Link className="nr-quiet" href="/explorar" prefetch={false}>Explorar histórias</Link>
    </section>
  </main>;
}
