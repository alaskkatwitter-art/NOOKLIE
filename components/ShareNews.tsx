'use client';
import { useState } from 'react';
import NookPostComposer from './NookPostComposer';
export default function ShareNews({ slug, title }: { slug: string; title?: string }) {
  const [open, setOpen] = useState(false),
    [done, setDone] = useState(false);
  return (
    <div className="my-6">
      <button
        className="nook-primary"
        onClick={() => {
          setDone(false);
          setOpen(true);
        }}
      >
        Compartilhar no feed
      </button>
      {done && (
        <p role="status" className="mt-3 text-sm text-ui-accent">
          Matéria compartilhada no seu feed.
        </p>
      )}
      <NookPostComposer
        key={String(open)}
        open={open}
        initialNewsSlug={slug}
        initialNewsTitle={title}
        onClose={() => setOpen(false)}
        onPublished={() => setDone(true)}
      />
    </div>
  );
}
