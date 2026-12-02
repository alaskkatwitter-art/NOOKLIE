import type { ReactNode } from 'react';
import Link from 'next/link';
import { nookdocsActor } from '@/lib/database/d1-nookdocs';

export default async function WritingLayout({ children }: { children: ReactNode }) {
  const docs = await nookdocsActor();
  return <>
    {docs && <div className="border-b border-[var(--ui-border)] bg-[var(--ui-surface)] px-4 py-3 text-center text-sm">
      <Link className="font-bold text-ui-accent underline" href="/nookdocs">Abrir NookDocs</Link>
    </div>}
    {children}
  </>;
}
