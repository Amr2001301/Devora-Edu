import type { Metadata } from 'next';
import { safeNext } from '@/server/bff-rules';
import { LoginFlow } from './login-flow';

export const metadata: Metadata = { title: 'تسجيل الدخول' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; reason?: string }> }) {
  const { next, reason } = await searchParams;
  return <LoginFlow next={safeNext(next, '/settings')} replaced={reason === 'replaced'} />;
}
