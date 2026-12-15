import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { COOKIE } from '@/server/bff-rules';

// Signed in → the app; otherwise sign in. Wireframes stay at /dev/screens.
export default async function Home() {
  const jar = await cookies();
  redirect(jar.get(COOKIE.refresh)?.value ? '/settings' : '/login');
}
