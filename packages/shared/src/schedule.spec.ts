import { findConflicts, hhmmToMinutes, minutesToHhmm, selfOverlaps, slotsOverlap, validSlot, type BookedSlot } from './schedule';

const at = (weekday: number, start: string, end: string, roomId = 'r1') => ({ weekday, startMin: hhmmToMinutes(start)!, endMin: hhmmToMinutes(end)!, roomId });
const booked = (o: Partial<BookedSlot> & ReturnType<typeof at>): BookedSlot => ({ groupId: 'g-other', groupName: 'تانية', teacherId: 't2', ...o });

describe('schedule rules', () => {
  it('validates slot bounds and length', () => {
    expect(validSlot(at(6, '16:00', '17:30'))).toBe(true);
    expect(validSlot(at(6, '23:00', '24:00'))).toBe(true);
    expect(validSlot(at(7, '16:00', '17:00'))).toBe(false);
    expect(validSlot(at(6, '17:00', '16:00'))).toBe(false);
    expect(validSlot(at(6, '16:00', '16:10'))).toBe(false); // under 15 minutes
    expect(validSlot(at(6, '08:00', '14:01'))).toBe(false); // over 6 hours
    expect(validSlot({ weekday: 1, startMin: 10.5, endMin: 70 })).toBe(false);
  });

  it('treats slots as half-open intervals on the same day', () => {
    expect(slotsOverlap(at(6, '16:00', '17:00'), at(6, '17:00', '18:00'))).toBe(false);
    expect(slotsOverlap(at(6, '16:00', '17:01'), at(6, '17:00', '18:00'))).toBe(true);
    expect(slotsOverlap(at(6, '16:00', '18:00'), at(6, '16:30', '17:00'))).toBe(true);
    expect(slotsOverlap(at(6, '16:00', '18:00'), at(0, '16:00', '18:00'))).toBe(false);
  });

  it('finds room clashes with any teacher and teacher clashes in any room', () => {
    const slots = [at(6, '16:00', '17:30', 'r1'), at(2, '16:00', '17:30', 'r1')];
    const conflicts = findConflicts({ teacherId: 't1', slots }, [
      booked(at(6, '17:00', '18:00', 'r1')), // same room, other teacher → room
      booked({ ...at(2, '17:00', '18:00', 'r9'), teacherId: 't1', groupName: 'منى' }), // same teacher, other room → teacher
      booked(at(2, '17:00', '18:00', 'r9')), // other room, other teacher → fine
      booked(at(6, '17:30', '19:00', 'r1')), // starts when we end → fine
    ]);
    expect(conflicts).toEqual([
      expect.objectContaining({ kind: 'room', slot: 0, weekday: 6 }),
      expect.objectContaining({ kind: 'teacher', slot: 1, groupName: 'منى' }),
    ]);
  });

  it('ignores the group itself when editing', () => {
    expect(findConflicts({ teacherId: 't1', selfId: 'g1', slots: [at(6, '16:00', '17:00')] }, [booked({ ...at(6, '16:00', '17:00'), groupId: 'g1', teacherId: 't1' })])).toEqual([]);
  });

  it('flags a group whose own sessions overlap', () => {
    expect(selfOverlaps([at(6, '16:00', '17:00'), at(2, '16:00', '17:00'), at(6, '16:30', '18:00', 'r2')])).toEqual([0, 2]);
    expect(selfOverlaps([at(6, '16:00', '17:00'), at(6, '17:00', '18:00')])).toEqual([]);
  });

  it('converts times both ways', () => {
    expect(minutesToHhmm(990)).toBe('16:30');
    expect(minutesToHhmm(0)).toBe('00:00');
    expect(hhmmToMinutes('4:05')).toBe(245);
    expect(hhmmToMinutes('24:00')).toBe(1440);
    expect(hhmmToMinutes('24:01')).toBeNull();
    expect(hhmmToMinutes('12:60')).toBeNull();
    expect(hhmmToMinutes('noon')).toBeNull();
  });
});
