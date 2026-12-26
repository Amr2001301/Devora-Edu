import { BarChart3, CalendarCheck2, GraduationCap, LayoutGrid, ReceiptText, Settings, Sun, TrendingDown, TriangleAlert, Users, Vault, Wallet, type LucideIcon } from 'lucide-react';
import type { Messages } from '@/i18n';
import type { CenterRole } from '@devora/shared';

export interface NavItem {
  id: keyof Messages['nav'];
  href: string;
  /** Route in the real app; items without one are prototype-only and hidden there. */
  appHref?: string;
  icon: LucideIcon;
  roles: CenterRole[];
  /** Narrower roles for the real app while a screen is only built for some of them. */
  appRoles?: CenterRole[];
}

export interface NavGroup {
  id: 'groupDaily' | 'groupMoney' | 'groupManage';
  items: NavItem[];
}

/** Sidebar grouped by tasks, filtered by role (docs/UX.md §ب). */
export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'groupDaily',
    items: [
      { id: 'today', href: '/dev/screens/today', icon: Sun, roles: ['OWNER', 'STAFF', 'TEACHER', 'ACCOUNTANT'] },
      { id: 'attendance', href: '/dev/screens/attendance', appHref: '/attendance', icon: CalendarCheck2, roles: ['OWNER', 'STAFF', 'TEACHER'] },
      { id: 'students', href: '/dev/screens/students', appHref: '/students', appRoles: ['OWNER', 'STAFF'], icon: Users, roles: ['OWNER', 'STAFF', 'TEACHER', 'ACCOUNTANT'] },
      { id: 'groups', href: '/dev/screens/groups', appHref: '/groups', icon: LayoutGrid, roles: ['OWNER', 'STAFF', 'TEACHER'] },
    ],
  },
  {
    id: 'groupMoney',
    items: [
      { id: 'collect', href: '/dev/screens/collect', appHref: '/collect', icon: Wallet, roles: ['OWNER', 'STAFF', 'ACCOUNTANT'] },
      { id: 'receipts', href: '/dev/screens/receipts', appHref: '/receipts', icon: ReceiptText, roles: ['OWNER', 'STAFF', 'ACCOUNTANT'] },
      { id: 'overdue', href: '/dev/screens/overdue', appHref: '/overdue', icon: TriangleAlert, roles: ['OWNER', 'STAFF', 'ACCOUNTANT'] },
      { id: 'drawer', href: '/dev/screens/drawer', icon: Vault, roles: ['OWNER', 'STAFF', 'ACCOUNTANT'] },
      { id: 'expenses', href: '/dev/screens/expenses', icon: TrendingDown, roles: ['OWNER', 'STAFF', 'ACCOUNTANT'] },
      { id: 'teachers', href: '#teachers', icon: GraduationCap, roles: ['OWNER', 'ACCOUNTANT', 'TEACHER'] },
    ],
  },
  {
    id: 'groupManage',
    items: [
      { id: 'reports', href: '#reports', icon: BarChart3, roles: ['OWNER', 'ACCOUNTANT', 'TEACHER'] },
      { id: 'settings', href: '/dev/screens/settings', appHref: '/settings', icon: Settings, roles: ['OWNER', 'STAFF', 'TEACHER', 'ACCOUNTANT'] },
    ],
  },
];

export const NAV: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);
