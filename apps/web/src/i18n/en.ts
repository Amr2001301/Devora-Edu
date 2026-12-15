import type { Messages } from './ar';

export const en: Messages = {
  app: { name: 'Devora Edu', tagline: 'Run your center with calm and clarity' },
  common: {
    save: 'Save', cancel: 'Cancel', confirm: 'Confirm', close: 'Close', back: 'Back', next: 'Next',
    search: 'Search', filter: 'Filter', export: 'Export', more: 'More', undo: 'Undo', retry: 'Try again',
    loading: 'Loading…', required: 'Required', optional: 'Optional', all: 'All', today: 'Today',
    edit: 'Edit', add: 'Add', view: 'View', yes: 'Yes', no: 'No', of: 'of', page: 'Page',
    egp: 'EGP', minutes: 'min', students: 'students', viewAll: 'View all', print: 'Print',
  },
  nav: {
    today: 'Today', attendance: 'Attendance', students: 'Students', groups: 'Groups', finance: 'Finance',
    teachers: 'Teachers', reports: 'Reports', settings: 'Settings', menu: 'Main menu',
    collapse: 'Collapse menu', expand: 'Expand menu',
    groupDaily: 'Daily', groupMoney: 'Accounts', groupManage: 'Manage', switchBranch: 'Switch branch', newNotifications: 'New notifications',
  },
  header: {
    search: 'Search students, groups or receipts…', searchShort: 'Search', notifications: 'Notifications',
    branch: 'Branch', allBranches: 'All branches', theme: 'Theme', light: 'Light', dark: 'Dark',
    language: 'Language', account: 'Account', signOut: 'Sign out', profile: 'My account',
  },
  palette: {
    placeholder: 'Type a student name, code or command…', students: 'Students', groups: 'Groups', actions: 'Actions',
    noResults: 'No results. Try another name or code.', hint: 'to navigate', select: 'to select', close: 'to close',
  },
  attendance: {
    present: 'Present', absent: 'Absent', late: 'Late', excused: 'Excused', unmarked: 'Not yet',
    liveSummary: 'Session summary', shortcutsShort: 'keyboard shortcuts',
    markAllPresent: 'All present', saveAttendance: 'Save attendance', saved: 'Attendance saved',
    codePlaceholder: 'Student code, then Enter', byCode: 'By code', shortcuts: 'Shortcuts: P present · A absent · L late · E excused',
    notInGroup: "This student isn't in the group.", addAsGuest: 'Mark as guest', syncing: 'Syncing…', offline: "You're offline — attendance is saved on this device and will sync when you're back online.",
    summary: '{present} present · {absent} absent · {late} late', absentNotice: 'Absence alerts will go to the parents of {count} students.',
  },
  money: {
    collect: 'Collect', collectPayment: 'Collect payment', due: 'Due', paid: 'Paid', overdue: 'Overdue',
    receipt: 'Receipt', receiptNo: 'Receipt no.', amount: 'Amount', method: 'Payment method', cash: 'Cash',
    total: 'Total', discount: 'Discount', remaining: 'Remaining', confirmCollect: 'Confirm payment',
    collected: 'Payment collected and receipt issued', noDue: 'Nothing due for this student. All paid up.',
    monthly: 'Monthly', perSession: 'Per session', course: 'Course', installment: 'Installment', void: 'Void receipt',
    voidConfirm: "Voiding is recorded and can't be undone. Enter a reason.", voidReason: 'Reason', voided: 'Voided',
  },
  students: {
    title: 'Students', new: 'New student', code: 'Code', name: 'Name', grade: 'Grade', parent: 'Parent',
    phone: 'Mobile', groups: 'Groups', balance: 'Balance', status: 'Status', active: 'Active',
    inactive: 'Dropped out', emptyTitle: 'No students yet', emptyBody: 'Register your first student — you can add them to a group and collect payment right away.',
    noMatchTitle: 'No student matches', noMatchBody: 'Try part of the name, the code or the mobile number.', searchPlaceholder: 'Search by name, code or mobile',
    count: '{count} students',
  },
  today: {
    greeting: 'Good morning, {name}', subtitle: "Here's your day at {branch}", collectedToday: 'Collected today',
    sessionsToday: "Today's sessions", absences: 'Absences today', overdue: 'Overdue payments to follow up',
    quickActions: 'Quick actions', takeAttendance: 'Take attendance', newStudent: 'New student', next: 'Next session',
    startsIn: 'Starts in {min} min', inProgress: 'In progress', done: 'Done', upcoming: 'Upcoming',
    room: 'Room', noSessionsTitle: 'No sessions today', noSessionsBody: 'Enjoy the quiet day, or review the weekly schedule.', openSchedule: 'Weekly schedule',
    vsYesterday: 'vs yesterday', remind: 'Remind parent',
    vsLastWeek: 'vs last week',
    last7Days: 'Last 7 days', receipts: '{count} receipts', monthTarget: 'of monthly target', monthProgress: 'This month',
    attendanceRate: 'Attendance rate', activeStudents: 'Active students', newThisMonth: '+{count} this month',
    checkedIn: '{present} of {total} checked in', live: 'Live', followUp: 'need follow-up', notified: 'Parents will be notified',
  },
  auth: {
    title: 'Sign in', subtitle: 'Welcome back to Devora Edu', identifier: 'Email or mobile number',
    password: 'Password', signIn: 'Sign in', forgot: 'Forgot your password?', showPassword: 'Show password',
    hidePassword: 'Hide password', otpTitle: 'Verification code', otpBody: 'Enter the 6-digit code from your authenticator app.',
    verify: 'Verify', secure: 'Your connection is encrypted and your data is protected.',
    trustEncrypted: 'Encrypted', trust2fa: 'Two-step verification', trustRoles: 'Role-based access',
  },
  parent: {
    greeting: 'Hello, {name}', children: 'Your children', attendedToday: 'Attended today', absentToday: 'Absent today',
    noSessionToday: 'No session today', dueAmount: 'Due', allPaid: 'Nothing overdue', lastGrade: 'Latest grade',
    todaySummary: 'Today at a glance', totalDue: 'Total due', feesDetails: 'Fee details',
    home: 'Home', attendance: 'Attendance', fees: 'Fees', announcements: 'News', latest: 'Latest announcement',
  },
  states: {
    emptyDefault: 'Nothing here yet', errorTitle: 'Something went wrong', errorBody: "We couldn't load the data. Check your connection and try again.",
    forbiddenTitle: "This page isn't available to you", forbiddenBody: 'If you need it, ask the center owner for access.',
  },
  dev: {
    styleguide: 'Component guide', screens: 'Screens (wireframes)', mockNotice: 'Prototype screen with mock data — not connected to the API.',
  },
};
