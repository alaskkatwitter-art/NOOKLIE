'use client';

import { useEffect, useState } from 'react';

type Stats = { stories: number; chapters: number; seconds: number; days: number };

export default function NookReadingStats() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [status, setStatus] = useState('Carregando atividade…');

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/android/widgets?kinds=STATS', { cache: 'no-store', signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error('Atividade indisponível');
        const data = await response.json() as { STATS: Stats | null };
        if (!data.STATS) throw new Error('Atividade indisponível');
        setStats(data.STATS);
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus('Não foi possível carregar a atividade agora.');
      });
    return () => controller.abort();
  }, []);

  const number = new Intl.NumberFormat('pt-BR');
  const time = stats ? Math.floor(stats.seconds / 60) : 0;

  return (
    <section id="estatisticas-de-leitura" className="scroll-mt-8 rounded-xl border border-white/10 px-4 py-3 mb-4">
      <h2 className="font-bold">Sua atividade de leitura</h2>
      {stats ? (
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <div><dt>Histórias</dt><dd className="font-bold text-ui-accent">{number.format(stats.stories)}</dd></div>
          <div><dt>Capítulos registrados</dt><dd className="font-bold text-ui-accent">{number.format(stats.chapters)}</dd></div>
          <div><dt>Tempo registrado</dt><dd className="font-bold text-ui-accent">
            {time === 0 ? stats.seconds + ' s' : time < 60 ? time + ' min' : Math.floor(time / 60) + ' h ' + time % 60 + ' min'}
          </dd></div>
          <div><dt>Dias ativos</dt><dd className="font-bold text-ui-accent">{number.format(stats.days)}</dd></div>
        </dl>
      ) : <p role="status" className="mt-2 text-sm">{status}</p>}
    </section>
  );
}
