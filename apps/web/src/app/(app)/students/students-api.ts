'use client';

import type {
  GuardianMatch, NewStudentActions, ProfileActions, Result, StudentDetail, StudentPage, StudentQuery, StudentRoutes,
} from '@/components/students/types';
import { api, isSessionError, signOut, type ApiResult } from '@/lib/api-client';
import { listQuery } from '@/lib/student-query';

export const STUDENT_ROUTES: StudentRoutes = {
  list: '/students',
  create: '/students/new',
  profile: (id) => `/students/${id}`,
};

/** API result → view result. A dead session sends the user to sign in (the view still gets the error). */
export function toResult<T>(r: ApiResult<T>): Result<T> {
  if (r.ok) return r;
  if (isSessionError(r)) void signOut(window.location.pathname, r);
  return { ok: false, code: r.code, fields: r.fields, details: r.details };
}

export const fetchStudents = async (q: StudentQuery): Promise<Result<StudentPage>> => toResult(await api<StudentPage>(`students?${listQuery(q)}`));

export const fetchStudent = async (id: string): Promise<Result<StudentDetail>> => toResult(await api<StudentDetail>(`students/${id}`));

const lookupGuardian = async (phone: string): Promise<Result<GuardianMatch | null>> => {
  const r = toResult(await api<{ guardian: GuardianMatch | null }>(`guardians/lookup?${new URLSearchParams({ phone })}`));
  return r.ok ? { ok: true, data: r.data.guardian } : r;
};

export const newStudentActions: NewStudentActions = {
  lookupGuardian,
  create: async (d) => toResult(await api<StudentDetail>('students', 'POST', d)),
};

/** Profile mutations for one student; every call answers with the fresh student. */
export function profileActions(id: string): ProfileActions {
  const call = async (path: string, method: 'POST' | 'PATCH' | 'DELETE', body?: unknown) => toResult(await api<StudentDetail>(path, method, body));
  return {
    update: (d) => call(`students/${id}`, 'PATCH', d),
    setActive: (active) => call(`students/${id}/${active ? 'activate' : 'deactivate'}`, 'POST'),
    linkGuardian: (g) => call(`students/${id}/guardians`, 'POST', g),
    setPrimary: (gid) => call(`students/${id}/guardians/${gid}`, 'PATCH', { primary: true }),
    unlinkGuardian: (gid) => call(`students/${id}/guardians/${gid}`, 'DELETE'),
    // The guardian record (shared with siblings) and this student's link are two resources.
    updateGuardian: async (gid, d) => {
      const g = toResult(await api(`guardians/${gid}`, 'PATCH', { name: d.name, phone: d.phone }));
      if (!g.ok) return g;
      return call(`students/${id}/guardians/${gid}`, 'PATCH', { relation: d.relation });
    },
    lookupGuardian,
  };
}
