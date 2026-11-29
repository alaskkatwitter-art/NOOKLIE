'use client';

import PersonalReprimands from '@/components/PersonalReprimands';
import type { PersonalReprimand } from '@/lib/moderation/reprimands';

export default function ReprimandHistory({ cases }: { cases: PersonalReprimand[] }) {
  return <PersonalReprimands cases={cases} onAppeal={async (id, reason) => {
    const response = await fetch('/api/moderation/reprimands/mine', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, reason }),
    });
    if (!response.ok) throw Error((await response.json()).error);
  }} />;
}
