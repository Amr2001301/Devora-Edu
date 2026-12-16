import type { SettingsTab } from '@/components/settings/types';
import { SettingsClient } from './settings-client';

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const initialTab: SettingsTab = tab === 'general' || tab === 'plan' || tab === 'team' ? tab : 'branches';
  return <SettingsClient initialTab={initialTab} />;
}
