import type { Viewport } from 'next';
import { redirect } from 'next/navigation';
import { nookdocsActor } from '@/lib/database/d1-nookdocs';
import Studio from './studio';
import './library.css';

export const viewport: Viewport = { width: 'device-width', initialScale: 1, interactiveWidget: 'resizes-content' };
export const dynamic = 'force-dynamic';
export const metadata = { title: 'NookDocs', robots: { index: false, follow: false } };

export default async function NookDocsPage({ searchParams }: { searchParams: Promise<{ documento?: string }> }) {
  const session = await nookdocsActor();
  const { documento } = await searchParams;
  const next = '/nookdocs' + (documento ? '?documento=' + encodeURIComponent(documento) : '');
  if (!session) redirect('/login?next=' + encodeURIComponent(next));
  return <Studio initialDocument={documento} accountId={session.actor.user_id} name={session.actor.display_name?.trim() || session.actor.username} />;
}
