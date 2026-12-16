'use client';

import { useMemo, useState } from 'react';
import { planLimits, withinLimit } from '@devora/shared';
import { usePrefs } from '@/components/providers';
import { ScreenFrame } from '@/components/dev/screen-frame';
import { PageHeader } from '@/components/shell/app-shell';
import { SettingsView } from '@/components/settings/settings-view';
import type { ActionResult, PasswordResult, SettingsActions, SettingsBranch, SettingsCenter, SettingsMember, SettingsTab, TeamData } from '@/components/settings/types';
import { BRANCHES, CENTER, TEAM, TEAM_SELF_ID } from '@/mock/data';

type View = 'normal' | 'loading' | 'error' | 'limit' | 'single' | 'empty' | 'solo';

function seed(view: View): SettingsBranch[] {
  const all: SettingsBranch[] = BRANCHES.map((b) => ({ ...b, rooms: b.rooms.map((r) => ({ ...r, branchId: b.id })) }));
  if (view === 'single') return [all[0]!];
  if (view === 'empty') return [{ ...all[0]!, rooms: [] }];
  return all;
}

const same = (a: string, b: string) => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();
const ok: ActionResult = { ok: true };
const taken: ActionResult = { ok: false, code: 'NAME_TAKEN', fields: { name: ['taken'] } };
const limit: ActionResult = { ok: false, code: 'PLAN_LIMIT_REACHED' };

/** W15 wireframe: the real SettingsView with in-memory data that follows the slice 3 API rules. */
export function SettingsScreen({ state, tab }: { state?: string; tab?: string }) {
  const { t } = usePrefs();
  const view = (['loading', 'error', 'limit', 'single', 'empty', 'solo'].includes(state ?? '') ? state : 'normal') as View;
  const [center, setCenter] = useState<SettingsCenter>({
    id: 'c1', name: CENTER.name, defaultLocale: 'ar', numeralSystem: 'LATIN', timezone: 'Africa/Cairo', absenceNoticeDelayMin: 15, plan: view === 'limit' ? 'trial' : view === 'solo' ? 'solo' : 'center',
  });
  const [branches, setBranches] = useState<SettingsBranch[]>(() => seed(view));
  const [members, setMembers] = useState<SettingsMember[]>(() =>
    view === 'solo' ? TEAM.filter((m) => m.id === 'm1' || m.id === 'm2' || m.id === 'm5').map((m) => ({ ...m, allBranches: true, branchIds: [] })) : TEAM);
  const limits = planLimits(center.plan);

  const actions = useMemo<SettingsActions>(() => {
    const later = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(v), 250));
    const activeBranches = () => branches.filter((b) => b.active).length;
    const activeRooms = (branchId: string) => branches.find((b) => b.id === branchId)!.rooms.filter((r) => r.active).length;
    const branchOf = (roomId: string) => branches.find((b) => b.rooms.some((r) => r.id === roomId))!;
    const patchRoom = (roomId: string, patch: object) =>
      setBranches((l) => l.map((b) => ({ ...b, rooms: b.rooms.map((r) => (r.id === roomId ? { ...r, ...patch } : r)) })));
    return {
      saveCenter: async (d) => { setCenter((c) => ({ ...c, ...d })); return later(ok); },
      createBranch: async (d) => {
        if (!withinLimit(activeBranches(), limits.maxBranches)) return later(limit);
        if (branches.some((b) => same(b.name, d.name))) return later(taken);
        setBranches((l) => [...l, { id: `b${Date.now()}`, name: d.name, address: d.address || null, phone: d.phone || null, active: true, rooms: [] }]);
        return later(ok);
      },
      updateBranch: async (id, d) => {
        if (branches.some((b) => b.id !== id && same(b.name, d.name))) return later(taken);
        setBranches((l) => l.map((b) => (b.id === id ? { ...b, name: d.name, address: d.address || null, phone: d.phone || null } : b)));
        return later(ok);
      },
      setBranchActive: async (id, active) => {
        if (active && !withinLimit(activeBranches(), limits.maxBranches)) return later(limit);
        if (!active && activeBranches() <= 1) return later<ActionResult>({ ok: false, code: 'LAST_ACTIVE_BRANCH' });
        setBranches((l) => l.map((b) => (b.id === id ? { ...b, active } : b)));
        return later(ok);
      },
      createRoom: async (branchId, d) => {
        const b = branches.find((x) => x.id === branchId)!;
        if (!withinLimit(activeRooms(branchId), limits.maxRoomsPerBranch)) return later(limit);
        if (b.rooms.some((r) => same(r.name, d.name))) return later(taken);
        setBranches((l) => l.map((x) => (x.id === branchId ? { ...x, rooms: [...x.rooms, { id: `r${Date.now()}`, branchId, active: true, ...d }] } : x)));
        return later(ok);
      },
      updateRoom: async (id, d) => {
        if (branchOf(id).rooms.some((r) => r.id !== id && same(r.name, d.name))) return later(taken);
        patchRoom(id, d);
        return later(ok);
      },
      setRoomActive: async (id, active) => {
        if (active && !withinLimit(activeRooms(branchOf(id).id), limits.maxRoomsPerBranch)) return later(limit);
        patchRoom(id, { active });
        return later(ok);
      },
    };
  }, [branches, limits]);

  const team = useMemo<TeamData>(() => {
    const later = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(v), 250));
    const temp = () => `Dv-${Math.random().toString(36).slice(2, 6)}-${Math.random().toString(36).slice(2, 6)}`;
    const teacherCount = () => members.filter((m) => m.active && m.roles.includes('TEACHER')).length;
    const teacherFull = () => !withinLimit(teacherCount(), limits.maxTeachers);
    return {
      members,
      selfUserId: TEAM_SELF_ID,
      actions: {
        invite: async (d) => {
          if (members.some((m) => (d.email && m.email === d.email) || (d.phone && m.phone === d.phone))) {
            return later<PasswordResult>({ ok: false, code: 'MEMBER_ALREADY_EXISTS' });
          }
          if (d.roles.includes('TEACHER') && teacherFull()) return later<PasswordResult>({ ok: false, code: 'PLAN_LIMIT_REACHED' });
          setMembers((l) => [...l, { id: `m${Date.now()}`, userId: `u${Date.now()}`, name: d.name, email: d.email ?? null, phone: d.phone ?? null, active: true, roles: d.roles, allBranches: d.allBranches, branchIds: d.branchIds }]);
          return later<PasswordResult>({ ok: true, temporaryPassword: temp() });
        },
        update: async (id, d) => {
          const m = members.find((x) => x.id === id)!;
          if (m.active && !m.roles.includes('TEACHER') && d.roles.includes('TEACHER') && teacherFull()) return later(limit);
          setMembers((l) => l.map((x) => (x.id === id ? { ...x, ...d } : x)));
          return later(ok);
        },
        setActive: async (id, active) => {
          const m = members.find((x) => x.id === id)!;
          if (active && m.roles.includes('TEACHER') && teacherFull()) return later(limit);
          setMembers((l) => l.map((x) => (x.id === id ? { ...x, active } : x)));
          return later(ok);
        },
        resetPassword: async () => later<PasswordResult>({ ok: true, temporaryPassword: temp() }),
      },
    };
  }, [members, limits]);

  const initialTab: SettingsTab = tab === 'plan' || tab === 'team' ? tab : tab === 'general' || tab === 'center' ? 'general' : 'branches';

  return (
    <ScreenFrame mobileTitle={t.settings.title}>
      <PageHeader eyebrow={t.nav.groupManage} title={t.settings.title} description={t.settings.description} />
      <SettingsView
        center={view === 'loading' ? null : center}
        branches={branches}
        actions={actions}
        loading={view === 'loading'}
        error={view === 'error'}
        onRetry={() => undefined}
        initialTab={initialTab}
        team={team}
      />
    </ScreenFrame>
  );
}
