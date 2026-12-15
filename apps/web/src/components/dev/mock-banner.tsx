'use client';

import { FlaskConical } from 'lucide-react';
import { usePrefs } from '../providers';

/** Marks every wireframe as prototype data (never mistaken for the real product). */
export function MockBanner() {
  const { t } = usePrefs();
  return (
    <div className="flex items-center justify-center gap-2 border-b border-line bg-card2 px-4 py-1.5 text-xs font-medium text-ink2">
      <FlaskConical aria-hidden className="size-3.5 text-info" />
      {t.dev.mockNotice}
    </div>
  );
}
