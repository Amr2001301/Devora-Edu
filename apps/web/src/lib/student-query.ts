import type { StudentQuery } from '@/components/students/types';

/** Query string for GET /students; empty filters are left out so the API applies its defaults. */
export function listQuery(q: StudentQuery): string {
  const p = new URLSearchParams();
  if (q.q.trim()) p.set('q', q.q.trim());
  if (q.grade) p.set('grade', q.grade);
  if (q.branchId) p.set('branchId', q.branchId);
  p.set('status', q.status);
  p.set('sort', q.sort);
  p.set('dir', q.dir);
  p.set('page', String(q.page));
  p.set('pageSize', String(q.pageSize));
  return p.toString();
}
