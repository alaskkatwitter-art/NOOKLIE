'use client';
import { UiText } from '@/components/Language';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { fetchProfileResource } from '@/lib/profile/client-fetch';
export default function MyProfilePage() {
  const router = useRouter();
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetchProfileResource('/api/auth/me?summary=1', controller.signal).then(async response => {
      if (response.status === 401) { router.replace('/login'); return; }
      const data = await response.json();
      if (!response.ok || !data.user?.username) throw Error('Não foi possível abrir seu perfil.');
      if (!controller.signal.aborted) router.replace('/perfil/' + encodeURIComponent(data.user.username));
    }).catch(() => { if (!controller.signal.aborted) setError('Não foi possível abrir seu perfil.'); });
    return () => controller.abort();
  }, [router, revision]);
  return <main className="nook-page">
    <p role={error ? 'alert' : 'status'}>{error || 'Abrindo seu perfil…'}</p>
    {error && <button type="button" className="editorial-action mt-4"
      onClick={() => { setError(''); setRevision(value => value + 1); }}><UiText source="Tentar novamente" /></button>}
  </main>;
}
