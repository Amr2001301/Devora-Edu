'use client';

import { useEffect, useState } from 'react';
import { dayIn, minuteIn } from '@devora/shared';
import { useSession } from '../app-session';

/** The center's own date (YYYY-MM-DD) and minute of the day, ticking every 30 s. */
export function useCenterClock() {
  const { timezone } = useSession().center;
  const read = () => { const now = new Date(); return { today: dayIn(now, timezone), nowMin: minuteIn(now, timezone) }; };
  const [clock, setClock] = useState(read);
  useEffect(() => {
    const id = setInterval(() => setClock(read()), 30_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timezone]);
  return clock;
}
