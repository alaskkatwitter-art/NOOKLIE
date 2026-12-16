'use client';

import { useEffect, useState } from 'react';
import { winterProfileEndsAt, winterProfileSeasonOpen } from './winter';

export function useWinterProfileSeason() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function refresh() {
      const now = Date.now();
      setOpen(winterProfileSeasonOpen(now));
      if (now < winterProfileEndsAt) {
        timer = setTimeout(refresh, Math.min(winterProfileEndsAt - now, 86_400_000));
      }
    }
    refresh();
    return () => clearTimeout(timer);
  }, []);

  return open;
}
