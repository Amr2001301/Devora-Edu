'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePrefs } from '@/components/providers';
import { PageHeader } from '@/components/shell/app-shell';
import { SettingsView } from '@/components/settings/settings-view';
import {
  TEAM_ROLES, type ActionResult, type PasswordResult, type SettingsActions, type SettingsBranch, type SettingsMember, type SettingsRoom,
  type SettingsTab, type TeamData, type TeamRole,
} from '@/components/settings/types';
import { EmptyState } from '@/components/ui';
import { api, isSessionError, signOut, type ApiResult } from '@/lib/api-client';
import { useSession } from '../app-session';

interface BranchRow { id: string; name: string; address: string | null; phone: string | null; active: boolean }
interface MemberRow {
  id: string; roles: string[]; active: boolean; allBranches: boolean; branches: { branchId: string }[];
  user: { id: string; name: string; email: string | null; phone: string | null };
}

/** Staff-side members only (students and parents get their own screens later). */
function toMembers(rows: MemberRow[]): SettingsMember[] {
  return rows
    .map((m) => ({ ...m, roles: m.roles.filter((r): r is TeamRole => (TEAM_ROLES as string[]).includes(r)) }))
    .filter((m) => m.roles.length > 0)
    .map((m) => ({
      id: m.id, userId: m.user.id, name: m.user.name, email: m.user.email, phone: m.user.phone,
      roles: m.roles, active: m.active, allBranches: m.allBranches, branchIds: m.branches.map((b) => b.branchId),
    }));
}

function toPassword(r: ApiResult<{ temporaryPassword: string | null }>): PasswordResult {
  if (r.ok) return { ok: true, temporaryPassword: r.data.temporaryPassword };
  if (isSessionError(r)) void signOut(window.location.pathname, r);
  return { ok: false, code: r.code, fields: r.fields };
}

/** Turns an API result into the view's result; a dead session sends the user to sign in. */
function toAction(r: ApiResult<unknown>): ActionResult {
  if (r.ok) return { ok: true };
  if (isSessionError(r)) void signOut(window.location.pathname, r);
  return { ok: false, code: r.code, fields: r.fields };
}

/** W15 bound to the real API. Branch and plan management is the owner's; others see the forbidden state. */
export function SettingsClient({ initialTab }: { initialTab: SettingsTab }) {
  const { t } = usePrefs();
  const { me, center, reload } = useSession();
  const isOwner = center.roles.includes('OWNER');
  const [branches, setBranches] = useState<SettingsBranch[] | null>(null);
  const [members, setMembers] = useState<SettingsMember[] | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setError(false);
    const [b, r, m] = await Promise.all([api<BranchRow[]>('branches'), api<SettingsRoom[]>('rooms'), api<MemberRow[]>('members')]);
    if (!b.ok || !r.ok || !m.ok) {
      const failed = !b.ok ? b : !r.ok ? r : m;
      if (isSessionError(failed)) return signOut(window.location.pathname, failed);
      return setError(true);
    }
    setBranches(b.data.map((x) => ({
      id: x.id, name: x.name, address: x.address, phone: x.phone, active: x.active,
      rooms: r.data.filter((room) => room.branchId === x.id),
    })));
    setMembers(toMembers(m.data));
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

  // Always defined for the owner (members load together with branches, so `loading` covers it).
  const team = useMemo<TeamData>(() => {
    const after = async <T extends { ok: boolean }>(r: T): Promise<T> => { if (r.ok) await load(); return r; };
    return {
      members: members ?? [],
      selfUserId: me.id,
      actions: {
        invite: async (d) => after(toPassword(await api<{ temporaryPassword: string | null }>('members', 'POST', d))),
        update: async (id, d) => after(toAction(await api(`members/${id}`, 'PATCH', d))),
        setActive: async (id, active) => after(toAction(await api(`members/${id}/${active ? 'activate' : 'deactivate'}`, 'POST'))),
        resetPassword: async (id) => toPassword(await api<{ temporaryPassword: string }>(`members/${id}/reset-password`, 'POST')),
      },
    };
  }, [members, me.id, load]);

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
          team={team}
        />
      ) : (
        <div className="surface rounded-2xl p-6">
          <EmptyState kind="error" title={t.states.forbiddenTitle} body={t.states.forbiddenBody} />
        </div>
      )}
    </>
  );
}
