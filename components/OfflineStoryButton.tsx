'use client';

import { useState } from 'react';
import { Download } from 'lucide-react';

async function saveStory(id: string) {
  if (!('serviceWorker' in navigator)) {
    throw new Error('Este navegador não oferece leitura offline.');
  }
  const registration = await navigator.serviceWorker.register('/nooklie-push.js');
  const pending = registration.installing ?? registration.waiting;
  if (pending && pending.state !== 'activated') {
    await new Promise<void>((resolve, reject) => {
      function changed() {
        if (pending?.state === 'activated') resolve();
        if (pending?.state === 'redundant') reject(new Error('Não foi possível iniciar a leitura offline.'));
      }
      pending.addEventListener('statechange', changed);
      changed();
    });
  }
  const worker = registration.active;
  if (!worker) throw new Error('Não foi possível iniciar a leitura offline.');

  const channel = new MessageChannel();
  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error('O salvamento demorou demais. Tente novamente.')), 70000);
      channel.port1.onmessage = ({ data }) => {
        window.clearTimeout(timeout);
        if (data.saved) resolve();
        else reject(new Error(data.error ?? 'Não foi possível salvar a história.'));
      };
      worker.postMessage({ type: 'nooklie-offline', action: 'save', id }, [channel.port2]);
    });
  } finally {
    channel.port1.close();
  }
}

export default function OfflineStoryButton({ id }: { id: string }) {
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [message, setMessage] = useState('');

  async function save() {
    setState('saving');
    setMessage('');
    try {
      await saveStory(id);
      setState('saved');
      setMessage('História salva neste dispositivo.');
    } catch (error) {
      setState('idle');
      setMessage(error instanceof Error && error.name === 'Error' ? error.message : 'Não foi possível salvar a história. Tente novamente.');
    }
  }

  return (
    <div className="mt-4">
      {state === 'saved' ? (
        <a href={'/leitura-offline.html?story=' + encodeURIComponent(id)} className="inline-flex min-h-11 items-center rounded-xl border border-ui-accent/30 px-4 text-sm font-bold text-ui-accent">
          Ler história offline
        </a>
      ) : (
        <button type="button" disabled={state === 'saving'} onClick={save} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-ui-accent/30 px-4 text-sm font-bold text-ui-accent disabled:opacity-60">
          <Download size={16} aria-hidden="true" />
          {state === 'saving' ? 'Salvando capítulos…' : 'Salvar para ler offline'}
        </button>
      )}
      <p role="status" className="mt-1 text-xs text-white/70">{message || 'Salva o texto dos capítulos publicados na Biblioteca offline.'}</p>
    </div>
  );
}
