import type { Metadata } from 'next';
import { safeNext } from '@/server/bff-rules';
import { LoginFlow } from './login-flow';

export const metadata: Metadata = { title: 'تسجيل الدخول' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return <LoginFlow next={safeNext(next, '/settings')} />;
}
