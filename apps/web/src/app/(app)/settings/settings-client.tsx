'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePrefs } from '@/components/providers';
import { PageHeader } from '@/components/shell/app-shell';
import { SettingsView } from '@/components/settings/settings-view';
import type { ActionResult, SettingsActions, SettingsBranch, SettingsRoom, SettingsTab } from '@/components/settings/types';
import { EmptyState } from '@/components/ui';
import { api, isSessionError, signOut, type ApiResult } from '@/lib/api-client';
import { useSession } from '../app-session';

interface BranchRow { id: string; name: string; address: string | null; phone: string | null; active: boolean }

/** Turns an API result into the view's result; a dead session sends the user to sign in. */
function toAction(r: ApiResult<unknown>): ActionResult {
  if (r.ok) return { ok: true };
  if (isSessionError(r)) void signOut(window.location.pathname, r);
  return { ok: false, code: r.code, fields: r.fields };
}

/** W15 bound to the real API. Branch and plan management is the owner's; others see the forbidden state. */
export function SettingsClient({ initialTab }: { initialTab: SettingsTab }) {
  const { t } = usePrefs();
  const { center, reload } = useSession();
  const isOwner = center.roles.includes('OWNER');
  const [branches, setBranches] = useState<SettingsBranch[] | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setError(false);
    const [b, r] = await Promise.all([api<BranchRow[]>('branches'), api<SettingsRoom[]>('rooms')]);
    if (!b.ok || !r.ok) {
      const failed = !b.ok ? b : r;
      if (isSessionError(failed)) return signOut(window.location.pathname, failed);
      return setError(true);
    }
    setBranches(b.data.map((x) => ({
      id: x.id, name: x.name, address: x.address, phone: x.phone, active: x.active,
      rooms: r.data.filter((room) => room.branchId === x.id),
    })));
  }, []);

  useEffect(() => { if (isOwner) void load(); }, [isOwner, load]);

  const actions = useMemo<SettingsActions>(() => {
    /** Runs a mutation, then refreshes the lists (and the session when the center itself changed). */
    const run = async (call: Promise<ApiResult<unknown>>, refreshSession = false): Promise<ActionResult> => {
      const res = toAction(await call);
      if (res.ok) await Promise.all([load(), refreshSession ? reload() : Promise.resolve()]);
      return res;
    };
    const branchBody = (d: { name: string; address: string; phone: string }) => ({ name: d.name, address: d.address.trim(), phone: d.phone.trim() });
    return {
      saveCenter: (d) => run(api('center', 'PATCH', d), true),
      createBranch: (d) => {
        const body = branchBody(d);
        // Create: leave empty optional fields out rather than sending "".
        return run(api('branches', 'POST', { name: body.name, ...(body.address ? { address: body.address } : {}), ...(body.phone ? { phone: body.phone } : {}) }), true);
      },
      updateBranch: (id, d) => run(api(`branches/${id}`, 'PATCH', branchBody(d)), true),
      setBranchActive: (id, active) => run(api(`branches/${id}/${active ? 'activate' : 'deactivate'}`, 'POST'), true),
      createRoom: (branchId, d) => run(api('rooms', 'POST', { branchId, ...d })),
      updateRoom: (id, d) => run(api(`rooms/${id}`, 'PATCH', d)),
      setRoomActive: (id, active) => run(api(`rooms/${id}/${active ? 'activate' : 'deactivate'}`, 'POST')),
    };
  }, [load, reload]);

  return (
    <>
      <PageHeader eyebrow={t.nav.groupManage} title={t.settings.title} description={t.settings.description} />
      {isOwner ? (
        <SettingsView
          center={center}
          branches={branches ?? []}
          actions={actions}
          loading={branches === null && !error}
          error={error}
          onRetry={() => void load()}
          initialTab={initialTab}
        />
      ) : (
        <div className="surface rounded-2xl p-6">
          <EmptyState kind="error" title={t.states.forbiddenTitle} body={t.states.forbiddenBody} />
        </div>
      )}
    </>
  );
}
