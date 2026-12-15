import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { COOKIE } from '@/server/bff-rules';
import { AppSession } from './app-session';

/**
 * Real app area. A cheap server-side gate (no session cookie → sign in); the API still checks
 * the session, roles and center on every request, so this is UX, not security.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  if (!jar.get(COOKIE.refresh)?.value) redirect('/login');
  return <AppSession>{children}</AppSession>;
}
