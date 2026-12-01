import { publishedNews } from '@/lib/database/d1-team-work';
import { connection } from 'next/server';
import { entreNooksNewsRelease } from '@/lib/news/entre-nooks-release';
import NoticiasClient from './NoticiasClient';

export default async function NoticiasPage() {
  await connection();
  const [release, articles] = await Promise.all([entreNooksNewsRelease(), publishedNews()]);
  return <NoticiasClient showEntreNooks={Boolean(release)} articles={articles} />;
}
