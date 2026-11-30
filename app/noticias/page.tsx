import { connection } from 'next/server';
import { entreNooksNewsRelease } from '@/lib/news/entre-nooks-release';
import NoticiasClient from './NoticiasClient';

export default async function NoticiasPage() {
  await connection();
  return <NoticiasClient showEntreNooks={Boolean(await entreNooksNewsRelease())} />;
}
