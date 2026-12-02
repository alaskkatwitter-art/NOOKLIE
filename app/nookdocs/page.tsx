import type { Viewport } from 'next';
import { notFound } from 'next/navigation';
import { nookdocsActor } from '@/lib/database/d1-nookdocs';
import Studio from './studio';
import './library.css';

export const viewport: Viewport = { width: 'device-width', initialScale: 1, interactiveWidget: 'resizes-content' };
export const dynamic = 'force-dynamic';
export const metadata = { title: 'NookDocs', robots: { index: false, follow: false } };

export default async function NookDocsPage() {
  const session = await nookdocsActor();
  if (!session) notFound();
  return <Studio accountId={session.actor.user_id} name={session.actor.display_name?.trim() || session.actor.username} />;
}
