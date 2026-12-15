import { BarChart3, CalendarCheck2, GraduationCap, LayoutGrid, Settings, Sun, Users, Wallet, type LucideIcon } from 'lucide-react';
import type { Messages } from '@/i18n';
import type { CenterRole } from '@devora/shared';

export interface NavItem {
  id: keyof Messages['nav'];
  href: string;
  icon: LucideIcon;
  roles: CenterRole[];
}

/** Sidebar grouped by tasks, filtered by role (docs/UX.md §ب). */
export const NAV: NavItem[] = [
  { id: 'today', href: '/dev/screens/today', icon: Sun, roles: ['OWNER', 'STAFF', 'TEACHER', 'ACCOUNTANT'] },
  { id: 'attendance', href: '/dev/screens/attendance', icon: CalendarCheck2, roles: ['OWNER', 'STAFF', 'TEACHER'] },
  { id: 'students', href: '/dev/screens/students', icon: Users, roles: ['OWNER', 'STAFF', 'TEACHER', 'ACCOUNTANT'] },
  { id: 'groups', href: '#groups', icon: LayoutGrid, roles: ['OWNER', 'STAFF', 'TEACHER'] },
  { id: 'finance', href: '/dev/screens/collect', icon: Wallet, roles: ['OWNER', 'STAFF', 'ACCOUNTANT'] },
  { id: 'teachers', href: '#teachers', icon: GraduationCap, roles: ['OWNER', 'ACCOUNTANT', 'TEACHER'] },
  { id: 'reports', href: '#reports', icon: BarChart3, roles: ['OWNER', 'ACCOUNTANT', 'TEACHER'] },
  { id: 'settings', href: '#settings', icon: Settings, roles: ['OWNER', 'STAFF', 'TEACHER', 'ACCOUNTANT'] },
];
