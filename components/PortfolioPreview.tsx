'use client';

import { useEffect, useRef, useState } from 'react';

export default function PortfolioPreview({ image, title }: { image: string; title: string }) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const entry = useRef('');

  useEffect(() => {
    if (!open) return;
    const closeOnBack = () => dialog.current?.close();
    window.addEventListener('popstate', closeOnBack);
    return () => window.removeEventListener('popstate', closeOnBack);
  }, [open]);

  function close() {
    setOpen(false);
    if (history.state?.nookliePortfolioPreview === entry.current) history.back();
  }

  return <>
    <button type="button" className="w-full text-left" onClick={() => {
      entry.current = crypto.randomUUID();
      history.pushState({ ...history.state, nookliePortfolioPreview: entry.current }, '');
      setOpen(true);
      dialog.current?.showModal();
    }}>
      <img src={image} alt="" loading="lazy" className="cv-portfolio" />
      <strong className="mt-2 block">{title}</strong>
      <span className="cv-muted">Ampliar imagem</span>
    </button>
    <dialog ref={dialog} className="nook-dialog max-h-[90dvh] max-w-3xl" aria-label={title} onClose={close}>
      {open && <div className="grid gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="break-words text-lg font-bold">{title}</h2>
          <button type="button" className="cv-secondary shrink-0" onClick={() => dialog.current?.close()}>Voltar</button>
        </div>
        <img src={image} alt={title} className="mx-auto max-h-[72dvh] w-full object-contain" />
      </div>}
    </dialog>
  </>;
}
