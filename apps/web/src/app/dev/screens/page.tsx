'use client';

import Link from 'next/link';
import { History, TrendingDown, Vault, ReceiptText, TriangleAlert, CalendarCheck2, ClipboardCheck, CalendarPlus, CalendarRange, IdCard, LayoutGrid, LogIn, Settings, Smartphone, Sun, UserPlus, Users, UsersRound, Wallet } from 'lucide-react';
import { DevToolbar } from '@/components/dev/dev-toolbar';
import { usePrefs } from '@/components/providers';
import { Badge, Card, IconTile } from '@/components/ui';

const SCREENS = [
  { id: 'W1', href: '/dev/screens/today', icon: Sun, ar: 'النهارده', en: 'Today', tpl: 'لوحة · Dashboard', states: ['loading', 'empty', 'error'] },
  { id: 'W18', href: '/dev/screens/attendance', icon: CalendarCheck2, ar: 'حصص اليوم (الحضور)', en: "The day's sessions", tpl: 'قايمة · List', states: ['loading', 'empty', 'error', 'past', 'future', 'teacher'] },
  { id: 'W2', href: '/dev/screens/attendance/g5?date=2026-12-21&start=1020', icon: ClipboardCheck, ar: 'تسجيل حضور حصة', en: 'Take attendance', tpl: 'تفاصيل · Detail', states: ['offline', 'locked', 'past', 'notfound'] },
  { id: 'W3', href: '/dev/screens/students', icon: Users, ar: 'قايمة الطلاب', en: 'Students list', tpl: 'قايمة · List', states: ['loading', 'empty', 'error'] },
  { id: 'W4', href: '/dev/screens/students/s1', icon: IdCard, ar: 'ملف طالب', en: 'Student profile', tpl: 'تفاصيل · Detail', states: ['loading', 'notfound'] },
  { id: 'W5', href: '/dev/screens/students/new', icon: UserPlus, ar: 'طالب جديد', en: 'New student', tpl: 'نموذج · Form', states: [] },
  { id: 'W10', href: '/dev/screens/groups', icon: LayoutGrid, ar: 'المجموعات', en: 'Groups', tpl: 'قايمة · List', states: ['loading', 'empty', 'error'] },
  { id: 'W11', href: '/dev/screens/groups/schedule', icon: CalendarRange, ar: 'الجدول الأسبوعي', en: 'Weekly schedule', tpl: 'لوحة · Dashboard', states: [] },
  { id: 'W12', href: '/dev/screens/groups/new', icon: CalendarPlus, ar: 'مجموعة جديدة / تعديل', en: 'New / edit group', tpl: 'نموذج · Form', states: [] },
  { id: 'W17', href: '/dev/screens/groups/g1', icon: UsersRound, ar: 'صفحة المجموعة', en: 'Group page', tpl: 'تفاصيل · Detail', states: ['loading', 'notfound'] },
  { id: 'W6', href: '/dev/screens/collect', icon: Wallet, ar: 'تحصيل مصروف', en: 'Collect payment', tpl: 'نموذج · Form', states: ['empty', 'staff'] },
  { id: 'W7', href: '/dev/screens/receipts', icon: ReceiptText, ar: 'الإيصالات', en: 'Receipts', tpl: 'قايمة · List', states: ['loading', 'empty', 'error', 'staff'] },
  { id: 'W7·', href: '/dev/screens/receipts/r-b1-1080', icon: ReceiptText, ar: 'إيصال (طباعة وإلغاء)', en: 'Receipt (print & void)', tpl: 'تفاصيل · Detail', states: ['staff'] },
  { id: 'W8', href: '/dev/screens/overdue', icon: TriangleAlert, ar: 'المتأخرات', en: 'Arrears', tpl: 'قايمة · List', states: ['loading', 'empty', 'error', 'staff'] },
  { id: 'W9', href: '/dev/screens/drawer', icon: Vault, ar: 'الخزنة وقفلها', en: 'Cash drawer & close', tpl: 'لوحة + نموذج · Dashboard + Form', states: ['loading', 'empty', 'error', 'stale', 'staff'] },
  { id: 'W9·', href: '/dev/screens/drawer/closes', icon: History, ar: 'سجل الأقفال وتقرير القفل', en: 'Close history & report', tpl: 'قايمة + تفاصيل · List + Detail', states: ['loading', 'empty', 'error', 'staff'] },
  { id: 'W19', href: '/dev/screens/expenses', icon: TrendingDown, ar: 'المصروفات', en: 'Expenses', tpl: 'قايمة + نموذج · List + Form', states: ['loading', 'empty', 'error', 'staff'] },
  { id: 'W15', href: '/dev/screens/settings', icon: Settings, ar: 'الإعدادات — السنتر والفروع والقاعات', en: 'Settings — center, branches, rooms', tpl: 'نموذج + قايمة · Form + List', states: ['loading', 'error', 'limit', 'single', 'empty'] },
  { id: 'W16', href: '/dev/screens/login', icon: LogIn, ar: 'الدخول + التحقق بخطوتين', en: 'Sign in + 2FA', tpl: 'نموذج · Form', states: ['error'] },
  { id: 'M1', href: '/dev/screens/parent', icon: Smartphone, ar: 'تطبيق ولي الأمر — الرئيسية', en: 'Parent app — Home', tpl: 'موبايل · Mobile', states: [] },
];

export default function ScreensIndex() {
  const { t, locale } = usePrefs();
  return (
    <>
      <DevToolbar />
      <main className="page-wash min-h-dvh"><div className="mx-auto max-w-5xl px-6 py-12">
        <p className="eyebrow">Devora Edu · Wireframes</p>
        <h1 className="display mt-2 text-2xl font-semibold sm:text-3xl">{t.dev.screens}</h1>
        <p className="mt-2 text-ink2">{t.dev.mockNotice}</p>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2">
          {SCREENS.map((s) => (
            <li key={s.id}>
              <Card className="h-full transition-base hover:shadow-md">
                <div className="flex items-start gap-4">
                  <IconTile tone="accent"><s.icon /></IconTile>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-ink2"><bdi dir="ltr">{s.id} · {s.tpl}</bdi></p>
                    <Link href={s.href} className="mt-0.5 block text-md font-semibold text-ink hover:text-brand">{locale === 'ar' ? s.ar : s.en}</Link>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {s.states.map((st) => (
                        <Link key={st} href={st === 'offline' ? `${s.href}?offline=1` : st === 'staff' ? `${s.href}?as=staff` : `${s.href}?state=${st}`} className="rounded-full">
                          <Badge size="sm">{st}</Badge>
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      </div></main>
    </>
  );
}
