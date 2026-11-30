import type { Metadata } from 'next';
import { Suspense } from 'react';
import EntreNooks from './EntreNooks';

export const metadata: Metadata = {
  title: 'Entre Nooks',
  description: 'Clubinhos, encontros de escrita e boas conversas no Nooklie.',
};

export default function EntreNooksPage() {
  return <Suspense fallback={<main className="p-8" aria-busy="true"><h1>Entre Nooks</h1></main>}><EntreNooks /></Suspense>;
}
