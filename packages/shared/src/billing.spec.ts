import { addMonths, allocateOldestFirst, daysLate, remainingOf, splitInstallments } from './billing';

describe('billing rules', () => {
  it('splits a course into installments that add up exactly, remainder first', () => {
    expect(splitInstallments(100_00, 3)).toEqual([3334, 3333, 3333]);
    expect(splitInstallments(90_000, 3)).toEqual([30_000, 30_000, 30_000]);
    expect(splitInstallments(5, 1)).toEqual([5]);
    for (const [t, n] of [[1_234_567, 7], [99, 12], [12, 12]] as const) {
      expect(splitInstallments(t, n).reduce((a, b) => a + b, 0)).toBe(t);
    }
  });
  it('rejects bad installment input', () => {
    expect(() => splitInstallments(0, 2)).toThrow(RangeError);
    expect(() => splitInstallments(10.5, 2)).toThrow(RangeError);
    expect(() => splitInstallments(100, 13)).toThrow(RangeError);
    expect(() => splitInstallments(100, 0)).toThrow(RangeError);
  });
  it('adds months, clamping to the last day of short months', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2026-11-15', 2)).toBe('2027-01-15');
    expect(addMonths('2026-03-10', 0)).toBe('2026-03-10');
  });
  it('allocates a payment oldest first, never past what is owed', () => {
    const charges = [{ id: 'a', remaining: 300 }, { id: 'b', remaining: 0 }, { id: 'c', remaining: 500 }];
    expect(allocateOldestFirst(charges, 600)).toEqual([{ chargeId: 'a', amount: 300 }, { chargeId: 'c', amount: 300 }]);
    expect(allocateOldestFirst(charges, 2000)).toEqual([{ chargeId: 'a', amount: 300 }, { chargeId: 'c', amount: 500 }]);
    expect(allocateOldestFirst(charges, 0)).toEqual([]);
  });
  it('remaining = amount − discount − paid; days late', () => {
    expect(remainingOf({ amount: 1000, discount: 200, paid: 300 })).toBe(500);
    expect(daysLate('2026-12-01', '2026-12-21')).toBe(20);
    expect(daysLate('2026-12-21', '2026-12-21')).toBe(0);
    expect(daysLate('2026-12-25', '2026-12-21')).toBe(0);
  });
});
