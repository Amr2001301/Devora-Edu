'use client';

import type { BookedSlot } from '@devora/shared';
import type {
  GroupDetail, GroupDetailActions, GroupFormActions, GroupListItem, GroupRoutes, RoomOption, StudentPick, TeacherOption,
} from '@/components/groups/types';
import type { JoinableGroup, Result, StudentDetail, StudentGroupActions, StudentPage } from '@/components/students/types';
import { api } from '@/lib/api-client';
import { listQuery } from '@/lib/student-query';
import { toResult } from '../students/students-api';

export const GROUP_ROUTES: GroupRoutes = {
  list: '/groups',
  schedule: '/groups/schedule',
  create: '/groups/new',
  detail: (id) => `/groups/${id}`,
  edit: (id) => `/groups/${id}/edit`,
  student: (id) => `/students/${id}`,
};

export const fetchGroups = async (): Promise<Result<GroupListItem[]>> => toResult(await api<GroupListItem[]>('groups?status=all'));

export const fetchGroup = async (id: string): Promise<Result<GroupDetail>> => toResult(await api<GroupDetail>(`groups/${id}`));

export const fetchRooms = async (): Promise<Result<RoomOption[]>> => toResult(await api<RoomOption[]>('rooms'));

interface MemberRow { id: string; roles: string[]; active: boolean; allBranches: boolean; branches: { branchId: string }[]; user: { name: string } }

/** Active teachers of the center (owner and front desk only: the members list is theirs). */
export async function fetchTeachers(): Promise<Result<TeacherOption[]>> {
  const r = toResult(await api<MemberRow[]>('members'));
  if (!r.ok) return r;
  return {
    ok: true,
    data: r.data
      .filter((m) => m.active && m.roles.includes('TEACHER'))
      .map((m) => ({ id: m.id, name: m.user.name, allBranches: m.allBranches, branchIds: m.branches.map((b) => b.branchId) })),
  };
}

/** For a teacher (who cannot list members): the teachers that appear in the groups they can see. */
export function teachersOf(groups: GroupListItem[]): TeacherOption[] {
  const seen = new Map<string, TeacherOption>();
  for (const g of groups) if (!seen.has(g.teacherId)) seen.set(g.teacherId, { id: g.teacherId, name: g.teacherName, allBranches: true, branchIds: [] });
  return [...seen.values()];
}

/** Active groups' times, for the form's live clash check (the API checks again on save). */
export function bookedOf(groups: GroupListItem[]): BookedSlot[] {
  return groups.filter((g) => g.active).flatMap((g) => g.slots.map((s) => ({
    weekday: s.weekday, startMin: s.startMin, endMin: s.endMin, roomId: s.roomId, groupId: g.id, groupName: g.name, teacherId: g.teacherId,
  })));
}

const write = async (path: string, method: 'POST' | 'PATCH' | 'DELETE', body?: unknown) => toResult(await api<GroupDetail>(path, method, body));

export const groupFormActions: GroupFormActions = {
  create: (d) => write('groups', 'POST', d),
  update: (id, d) => write(`groups/${id}`, 'PATCH', d),
};

async function searchStudents(q: string): Promise<Result<StudentPick[]>> {
  const r = toResult(await api<StudentPage>(`students?${listQuery({ q, grade: '', branchId: '', status: 'all', sort: 'name', dir: 'asc', page: 1, pageSize: 8 })}`));
  return r.ok ? { ok: true, data: r.data.items.map(({ id, code, name, grade, active }) => ({ id, code, name, grade, active })) } : r;
}

/** Mutations of one group; every call answers with the fresh group. */
export function groupDetailActions(id: string): GroupDetailActions {
  return {
    setActive: (active) => write(`groups/${id}/${active ? 'activate' : 'deactivate'}`, 'POST'),
    enroll: (studentId) => write(`groups/${id}/students`, 'POST', { studentId }),
    unenroll: (studentId) => write(`groups/${id}/students/${studentId}`, 'DELETE'),
    searchStudents,
  };
}

/** The student profile's groups section: join or leave, then re-read the student. */
export function studentGroupActions(studentId: string): StudentGroupActions {
  const fresh = async (r: Result<unknown>): Promise<Result<StudentDetail>> =>
    r.ok ? toResult(await api<StudentDetail>(`students/${studentId}`)) : r;
  return {
    joinable: async (): Promise<Result<JoinableGroup[]>> => {
      const r = toResult(await api<GroupListItem[]>('groups?status=active'));
      return r.ok
        ? { ok: true, data: r.data.map(({ id, name, subject, grade, teacherName, branchName, capacity, enrolled, slots }) => ({ id, name, subject, grade, teacherName, branchName, capacity, enrolled, slots })) }
        : r;
    },
    join: async (groupId) => fresh(await write(`groups/${groupId}/students`, 'POST', { studentId })),
    leave: async (groupId) => fresh(await write(`groups/${groupId}/students/${studentId}`, 'DELETE')),
  };
}
