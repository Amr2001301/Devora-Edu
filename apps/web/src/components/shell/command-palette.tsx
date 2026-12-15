'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarCheck2, CornerDownLeft, Search, UserPlus, Users, Wallet } from 'lucide-react';
import { cn } from '@/lib/cn';
import { usePrefs } from '../providers';
import { Avatar, Kbd } from '../ui';
import { STUDENTS, GROUPS } from '@/mock/data';

interface Entry { id: string; section: string; label: string; sub?: string; icon: React.ReactNode; href: string }

/** Ctrl/⌘+K quick search: students (name/code/phone), groups, and commands. */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, locale } = usePrefs();
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) { el.showModal(); setQ(''); setActive(0); }
    if (!open && el.open) el.close();
  }, [open]);

  const entries = useMemo<Entry[]>(() => {
    const term = q.trim().toLowerCase();
    const actions: Entry[] = [
      { id: 'a-att', section: t.palette.actions, label: t.today.takeAttendance, icon: <CalendarCheck2 className="size-4" />, href: '/dev/screens/attendance' },
      { id: 'a-pay', section: t.palette.actions, label: t.money.collectPayment, icon: <Wallet className="size-4" />, href: '/dev/screens/collect' },
      { id: 'a-new', section: t.palette.actions, label: t.students.new, icon: <UserPlus className="size-4" />, href: '/dev/screens/students' },
    ];
    const match = (s: string) => !term || s.toLowerCase().includes(term);
    const students = STUDENTS.filter((s) => match(s.name) || match(s.code) || match(s.parentPhone)).slice(0, 5).map<Entry>((s) => ({
      id: s.id, section: t.palette.students, label: s.name, sub: `${s.code} · ${s.grade[locale]}`, icon: <Avatar name={s.name} size="sm" />, href: '/dev/screens/collect',
    }));
    const groups = GROUPS.filter((g) => match(g.name[locale]) || match(g.teacher)).slice(0, 3).map<Entry>((g) => ({
      id: g.id, section: t.palette.groups, label: g.name[locale], sub: g.teacher, icon: <Users className="size-4" />, href: '/dev/screens/attendance',
    }));
    return [...actions.filter((a) => match(a.label)), ...students, ...groups];
  }, [q, t, locale]);

  function go(e: Entry) {
    onClose();
    router.push(e.href);
  }

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-label={t.header.searchShort}
      className="mx-auto mt-[12vh] w-[calc(100%-var(--space-8))] max-w-xl overflow-hidden rounded-2xl border border-line bg-card p-0 text-ink shadow-lg backdrop:bg-overlay open:animate-enter"
    >
      <div className="flex items-center gap-3 border-b border-line px-4">
        <Search aria-hidden className="size-5 text-ink2" />
        <input
          autoFocus
          value={q}
          onChange={(e) => { setQ(e.target.value); setActive(0); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, entries.length - 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
            if (e.key === 'Enter' && entries[active]) go(entries[active]!);
          }}
          placeholder={t.palette.placeholder}
          aria-label={t.palette.placeholder}
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-list"
          aria-activedescendant={entries[active] ? `pal-${entries[active]!.id}` : undefined}
          className="h-14 flex-1 bg-transparent text-md outline-none placeholder:text-ink2"
        />
        <Kbd>Esc</Kbd>
      </div>
      <ul id="palette-list" role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
        {entries.length === 0 && <li className="px-3 py-8 text-center text-sm text-ink2">{t.palette.noResults}</li>}
        {entries.map((e, i) => (
          <li key={e.id}>
            {(i === 0 || entries[i - 1]!.section !== e.section) && <p className="px-3 pb-1 pt-3 text-xs font-medium text-ink2">{e.section}</p>}
            <div
              id={`pal-${e.id}`}
              role="option"
              aria-selected={i === active}
              onMouseEnter={() => setActive(i)}
              onClick={() => go(e)}
              className={cn('flex cursor-pointer items-center gap-3 rounded-md px-3 py-2.5', i === active && 'bg-card2')}
            >
              <span className="flex size-8 items-center justify-center rounded-sm text-ink2">{e.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{e.label}</span>
                {e.sub && <span className="block truncate text-xs text-ink2" dir="auto">{e.sub}</span>}
              </span>
              {i === active && <CornerDownLeft aria-hidden className="flip-rtl size-4 text-ink2" />}
            </div>
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-4 border-t border-line bg-card2 px-4 py-2 text-xs text-ink2">
        <span className="flex items-center gap-1"><Kbd>↑</Kbd><Kbd>↓</Kbd> {t.palette.hint}</span>
        <span className="flex items-center gap-1"><Kbd>Enter</Kbd> {t.palette.select}</span>
      </div>
    </dialog>
  );
}
