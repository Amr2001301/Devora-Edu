import { listQuery } from './student-query';

describe('student list query', () => {
  it('sends filters and paging, leaving empty ones out', () => {
    const q = listQuery({ q: '  احمد ', grade: '', branchId: '', status: 'active', sort: 'name', dir: 'asc', page: 2, pageSize: 25 });
    expect(Object.fromEntries(new URLSearchParams(q))).toEqual({ q: 'احمد', status: 'active', sort: 'name', dir: 'asc', page: '2', pageSize: '25' });
  });

  it('includes grade and branch when chosen', () => {
    const q = new URLSearchParams(listQuery({ q: '', grade: 'PREP_1', branchId: 'b-1', status: 'all', sort: 'code', dir: 'desc', page: 1, pageSize: 50 }));
    expect(q.get('grade')).toBe('PREP_1');
    expect(q.get('branchId')).toBe('b-1');
    expect(q.has('q')).toBe(false);
  });
});
