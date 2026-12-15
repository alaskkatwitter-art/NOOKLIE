'use client';
import { nookCareFetch } from '@/lib/nookcare/client';

import { useState } from 'react';
import Link from 'next/link';
import LinkedStoryCard from './LinkedStoryCard';
import { NooklieCloud } from './NooklieCloud';
import { readCommunityCard } from '@/lib/community/entre-nooks';

export default function CommunityChatCard({ text, incoming }: { text:string; incoming:boolean }) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const card = readCommunityCard(text);
  if (!card) return <p className="chat-message-text">{text}</p>;

  async function act(path: string, payload: object, success: string) {
    setBusy(true);
    try {
      const response = await nookCareFetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      setStatus(response.ok ? success : 'Não foi possível concluir. Tente novamente.');
    } catch { setStatus('Não foi possível concluir. Tente novamente.'); }
    finally { setBusy(false); }
  }

  return <div className="min-w-0 space-y-2">
    <p className="flex items-center gap-2 font-bold"><NooklieCloud size={19} /> {card.title}</p>
    <p className="chat-message-text">{card.body}</p>
    {card.story && <LinkedStoryCard storyId={card.story} />}
    {incoming && card.story && status !== 'Salva na biblioteca.' && <button type="button" disabled={busy}
      className="min-h-11 font-bold underline" onClick={() => void act('/api/library',{story_id:card.story},'Salva na biblioteca.')}>Salvar na biblioteca</button>}
    {incoming && card.share && status !== 'Publicado no feed.' && <button type="button" disabled={busy} className="min-h-11 font-bold underline"
      onClick={() => {
        if (window.confirm('Publicar o texto deste cartão de agradecimento no seu feed?')) {
          void act('/api/nook-posts',{body:`Cartão que recebi no Entre Nooks\n\n${card.body}`},'Publicado no feed.');
        }
      }}>Publicar o cartão no feed</button>}
    {status && <p role="status">{status} {status === 'Publicado no feed.' && <Link href="/feed" className="underline">Abrir feed</Link>}</p>}
  </div>;
}
