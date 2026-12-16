/**
 * Realistic mock data for wireframes only (/dev/*). Not connected to the API.
 * Names are fictional; mixes short and very long Arabic names on purpose.
 */
import type { AttendanceState } from '@/components/ui/attendance-status';

type L = { ar: string; en: string };

const FIRST = ['يوسف', 'مريم', 'عبد الرحمن', 'جنى', 'محمد', 'سلمى', 'عمر', 'حبيبة', 'زياد', 'ملك', 'أحمد', 'رقية', 'مصطفى', 'فرح', 'كريم', 'نور', 'إبراهيم', 'ليلى', 'آدم', 'شهد'];
const LAST = ['محمود عبد العزيز', 'السيد', 'عبد الفتاح الشرقاوي', 'حسن', 'إبراهيم الدسوقي', 'فوزي', 'عبد الله المنشاوي', 'رمضان', 'جمال الدين', 'سليمان'];

export const GRADES: L[] = [
  { ar: 'الثالث الثانوي', en: 'Grade 12' },
  { ar: 'الثاني الثانوي', en: 'Grade 11' },
  { ar: 'الثالث الإعدادي', en: 'Grade 9' },
];

export interface MockStudent {
  id: string;
  code: string;
  name: string;
  grade: L;
  parentName: string;
  parentPhone: string;
  groups: number;
  /** piasters; positive = owes */
  balance: number;
  /** Days since the oldest unpaid installment was due (0 when nothing is owed). */
  overdueDays: number;
  active: boolean;
  attendance: AttendanceState;
}

function seeded(i: number): number {
  const x = Math.sin(i * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

export const STUDENTS: MockStudent[] = Array.from({ length: 40 }, (_, i) => {
  const first = FIRST[i % FIRST.length]!;
  const last = LAST[(i * 3) % LAST.length]!;
  const r = seeded(i + 1);
  // Includes one very long name to test wrapping/truncation.
  const name = i === 7 ? 'عبد الرحمن محمد عبد الفتاح الشرقاوي أبو العينين' : `${first} ${last}`;
  return {
    id: `s${i + 1}`,
    code: `M-${String(1040 + i * 7).padStart(4, '0')}`,
    name,
    grade: GRADES[i % 5 === 0 ? 1 : 0]!,
    parentName: `${i % 2 ? 'أ.' : 'م.'} ${last.split(' ')[0]} ${first === 'محمد' ? 'علي' : 'محمد'}`,
    parentPhone: `010${String(10000000 + Math.floor(r * 89999999)).slice(0, 8)}`,
    groups: 1 + (i % 3),
    balance: r < 0.55 ? 0 : r < 0.8 ? 35000 : r < 0.93 ? 70000 : 125000,
    overdueDays: r < 0.55 ? 0 : 3 + Math.floor(seeded(i + 101) * 40),
    active: i % 13 !== 6,
    attendance: r < 0.72 ? 'PRESENT' : r < 0.84 ? 'ABSENT' : r < 0.94 ? 'LATE' : 'EXCUSED',
  };
});

export interface MockGroup { id: string; name: L; teacher: string; subject: L; grade: L; room: string; capacity: number; enrolled: number }

export const GROUPS: MockGroup[] = [
  { id: 'g1', name: { ar: 'فيزياء 3ث — مجموعة السبت 4م', en: 'Physics G12 — Sat 4pm' }, teacher: 'أ. منى عبد الحميد', subject: { ar: 'فيزياء', en: 'Physics' }, grade: GRADES[0]!, room: 'قاعة 2', capacity: 45, enrolled: 40 },
  { id: 'g2', name: { ar: 'رياضيات 3ث — مجموعة الأحد 6م', en: 'Math G12 — Sun 6pm' }, teacher: 'أ. سامح جرجس', subject: { ar: 'رياضيات', en: 'Math' }, grade: GRADES[0]!, room: 'قاعة 1', capacity: 40, enrolled: 38 },
  { id: 'g3', name: { ar: 'كيمياء 2ث — مجموعة الاثنين 3م', en: 'Chemistry G11 — Mon 3pm' }, teacher: 'أ. هالة الشافعي', subject: { ar: 'كيمياء', en: 'Chemistry' }, grade: GRADES[1]!, room: 'قاعة 3', capacity: 30, enrolled: 22 },
  { id: 'g4', name: { ar: 'لغة عربية 3ع — مجموعة الثلاثاء 5م', en: 'Arabic G9 — Tue 5pm' }, teacher: 'أ. محمود الفقي', subject: { ar: 'لغة عربية', en: 'Arabic' }, grade: GRADES[2]!, room: 'قاعة 1', capacity: 35, enrolled: 35 },
];

export type SessionStatus = 'done' | 'inProgress' | 'upcoming';
export interface MockSession { id: string; group: MockGroup; start: number; end: number; status: SessionStatus; present?: number; absent?: number }

/** Minutes from midnight, Cairo time. */
export const TODAY_SESSIONS: MockSession[] = [
  { id: 'x1', group: GROUPS[2]!, start: 13 * 60, end: 14 * 60 + 30, status: 'done', present: 19, absent: 3 },
  { id: 'x2', group: GROUPS[0]!, start: 16 * 60, end: 17 * 60 + 30, status: 'inProgress', present: 31, absent: 4 },
  { id: 'x3', group: GROUPS[1]!, start: 18 * 60, end: 19 * 60 + 30, status: 'upcoming' },
  { id: 'x4', group: GROUPS[3]!, start: 19 * 60 + 45, end: 21 * 60, status: 'upcoming' },
];

export const CENTER = { name: 'سنتر النخبة التعليمي', branches: [{ id: 'b1', name: 'فرع مدينة نصر' }, { id: 'b2', name: 'فرع المعادي' }] };
export const CURRENT_USER = { name: 'هبة عادل', role: { ar: 'سكرتارية', en: 'Front desk' } };

export interface DueItem { id: string; label: L; amount: number; overdue: boolean }
export const DUE_ITEMS: DueItem[] = [
  { id: 'd1', label: { ar: 'فيزياء — شهر نوفمبر', en: 'Physics — November' }, amount: 35000, overdue: true },
  { id: 'd2', label: { ar: 'فيزياء — شهر ديسمبر', en: 'Physics — December' }, amount: 35000, overdue: false },
  { id: 'd3', label: { ar: 'مذكرة المراجعة النهائية', en: 'Final revision booklet' }, amount: 12000, overdue: false },
];

export const KPIS = {
  collectedToday: 1845000, collectedYesterday: 1520000, receiptsToday: 42, absencesToday: 7, overdueStudents: 23, overdueTotal: 1260000,
  attendanceRate: 0.87, activeStudents: 412, newThisMonth: 18,
  monthCollected: 28400000, monthTarget: 36000000,
  /** Last 7 days (oldest → today), piasters. */
  week: [1210000, 1480000, 990000, 1655000, 1390000, 1520000, 1845000],
  /** Last 8 weeks (oldest → this week) for the KPI strip, plus last week's value for the delta. */
  trend: {
    attendance: [0.81, 0.83, 0.8, 0.84, 0.85, 0.83, 0.86, 0.87],
    absences: [12, 10, 11, 9, 10, 8, 9, 7],
    overdue: [1840000, 1710000, 1650000, 1590000, 1480000, 1420000, 1350000, 1260000],
    active: [371, 378, 384, 389, 395, 401, 406, 412],
  },
};

export interface MockChild { name: string; grade: L; status: 'present' | 'absent' | 'none'; due: number; lastGrade?: { subject: L; score: number; max: number }; next: L }
export const CHILDREN: MockChild[] = [
  { name: 'يوسف محمود', grade: GRADES[0]!, status: 'present', due: 0, lastGrade: { subject: { ar: 'فيزياء', en: 'Physics' }, score: 18, max: 20 }, next: { ar: 'رياضيات — الأحد 6:00م', en: 'Math — Sun 6:00pm' } },
  { name: 'جنى محمود', grade: GRADES[2]!, status: 'absent', due: 35000, lastGrade: { subject: { ar: 'لغة عربية', en: 'Arabic' }, score: 14, max: 20 }, next: { ar: 'لغة عربية — الثلاثاء 5:00م', en: 'Arabic — Tue 5:00pm' } },
];

export interface MockRoom { id: string; name: string; capacity: number; active: boolean }
export interface MockBranch { id: string; name: string; address: string; phone: string; active: boolean; rooms: MockRoom[] }

/** W15 — branches and rooms (matches the slice 3 API shape). */
export const BRANCHES: MockBranch[] = [
  {
    id: 'b1', name: 'فرع مدينة نصر', address: '12 شارع عباس العقاد، مدينة نصر، القاهرة', phone: '0222631540', active: true,
    rooms: [
      { id: 'r1', name: 'قاعة 1', capacity: 45, active: true },
      { id: 'r2', name: 'قاعة 2', capacity: 40, active: true },
      { id: 'r3', name: 'قاعة 3', capacity: 30, active: true },
      { id: 'r4', name: 'معمل الكيمياء والأحياء', capacity: 24, active: true },
      { id: 'r5', name: 'قاعة المراجعات الكبيرة', capacity: 120, active: true },
    ],
  },
  {
    id: 'b2', name: 'فرع المعادي', address: 'شارع 9، المعادي', phone: '0225198870', active: true,
    rooms: [
      { id: 'r6', name: 'قاعة A', capacity: 35, active: true },
      { id: 'r7', name: 'قاعة B', capacity: 30, active: true },
      { id: 'r8', name: 'قاعة C', capacity: 20, active: false },
    ],
  },
  {
    id: 'b3', name: 'فرع حلوان', address: 'شارع منصور، حلوان', phone: '0225560012', active: false,
    rooms: [{ id: 'r9', name: 'قاعة 1', capacity: 25, active: true }],
  },
];

/** Team (W15 → الفريق). Owner "أحمد سمير" is the signed-in user in this wireframe. */
export interface MockMember {
  id: string; userId: string; name: string; email: string | null; phone: string | null;
  roles: ('OWNER' | 'TEACHER' | 'STAFF' | 'ACCOUNTANT')[]; active: boolean; allBranches: boolean; branchIds: string[];
}
export const TEAM_SELF_ID = 'u1';
export const TEAM: MockMember[] = [
  { id: 'm1', userId: 'u1', name: 'أحمد سمير', email: 'ahmed@elnokhba.example', phone: null, roles: ['OWNER'], active: true, allBranches: true, branchIds: [] },
  { id: 'm2', userId: 'u2', name: 'منى عبد الحميد', email: null, phone: '01001234567', roles: ['TEACHER'], active: true, allBranches: true, branchIds: [] },
  { id: 'm3', userId: 'u3', name: 'سامح جرجس', email: 'sameh.g@gmail.example', phone: null, roles: ['TEACHER'], active: true, allBranches: false, branchIds: ['b1'] },
  { id: 'm4', userId: 'u4', name: 'هالة الشافعي', email: null, phone: '01112345678', roles: ['TEACHER'], active: true, allBranches: false, branchIds: ['b1', 'b2'] },
  { id: 'm5', userId: 'u5', name: 'هبة عادل', email: null, phone: '01223456789', roles: ['STAFF'], active: true, allBranches: false, branchIds: ['b1'] },
  { id: 'm6', userId: 'u6', name: 'كريم ناجي', email: 'karim.nagy@elnokhba.example', phone: null, roles: ['STAFF', 'ACCOUNTANT'], active: true, allBranches: true, branchIds: [] },
  { id: 'm7', userId: 'u7', name: 'ياسمين فؤاد عبد الرحمن', email: 'yasmine@elnokhba.example', phone: null, roles: ['ACCOUNTANT'], active: true, allBranches: true, branchIds: [] },
  { id: 'm8', userId: 'u8', name: 'محمود الفقي', email: null, phone: '01098765432', roles: ['TEACHER'], active: false, allBranches: true, branchIds: [] },
];

