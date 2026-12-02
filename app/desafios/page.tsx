import { Suspense } from 'react';
import WritingChallenges from './writing-challenges';

export const metadata = { title: 'Desafios de escrita | Nooklie' };
export default function ChallengesPage() {
  return <Suspense fallback={<p role="status">Carregando desafios…</p>}><WritingChallenges /></Suspense>;
}
