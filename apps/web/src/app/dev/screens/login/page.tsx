import { LoginScreen } from './login-screen';

export default async function Page({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const { state } = await searchParams;
  return <LoginScreen state={state} />;
}
