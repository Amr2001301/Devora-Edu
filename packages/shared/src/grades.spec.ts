import { GRADES, GRADE_LABELS } from './grades';

describe('grades', () => {
  it('every grade has an Arabic and English label', () => {
    for (const g of GRADES) {
      expect(GRADE_LABELS[g].ar.length).toBeGreaterThan(0);
      expect(GRADE_LABELS[g].en.length).toBeGreaterThan(0);
    }
    expect(Object.keys(GRADE_LABELS).sort()).toEqual([...GRADES].sort());
  });
});
