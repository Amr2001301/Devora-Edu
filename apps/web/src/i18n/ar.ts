/**
 * Arabic UI copy — the source of truth (the product is designed in Arabic first).
 * Tone: clear, respectful, close to polite Egyptian; short. Terms follow the glossary in docs/DESIGN.md.
 */
export const ar = {
  app: { name: 'Devora Edu', tagline: 'إدارة السنتر بهدوء ووضوح' },
  common: {
    save: 'حفظ', cancel: 'إلغاء', confirm: 'تأكيد', close: 'إغلاق', back: 'رجوع', next: 'التالي',
    search: 'بحث', filter: 'تصفية', export: 'تصدير', more: 'المزيد', undo: 'تراجع', retry: 'جرّب تاني',
    loading: 'جاري التحميل…', required: 'مطلوب', optional: 'اختياري', all: 'الكل', today: 'النهارده',
    edit: 'تعديل', add: 'إضافة', view: 'عرض', yes: 'أيوه', no: 'لأ', of: 'من', page: 'صفحة',
    egp: 'ج.م', minutes: 'دقيقة', students: 'طالب', viewAll: 'عرض الكل', print: 'طباعة',
  },
  nav: {
    today: 'النهارده', attendance: 'الحضور', students: 'الطلاب', groups: 'المجموعات', finance: 'المالية',
    teachers: 'المدرسين', reports: 'التقارير', settings: 'الإعدادات', menu: 'القايمة الرئيسية',
    collapse: 'طي القايمة', expand: 'فتح القايمة',
    groupDaily: 'اليوم', groupMoney: 'الحسابات', groupManage: 'الإدارة', switchBranch: 'تغيير الفرع', newNotifications: 'فيه إشعارات جديدة',
  },
  header: {
    search: 'ابحث عن طالب، مجموعة، أو إيصال…', searchShort: 'بحث', notifications: 'الإشعارات',
    branch: 'الفرع', allBranches: 'كل الفروع', theme: 'المظهر', light: 'فاتح', dark: 'داكن',
    language: 'اللغة', account: 'الحساب', signOut: 'تسجيل الخروج', profile: 'حسابي',
  },
  palette: {
    placeholder: 'اكتب اسم طالب أو كود أو أمر…', students: 'الطلاب', groups: 'المجموعات', actions: 'إجراءات',
    noResults: 'مفيش نتايج. جرّب اسم أو كود تاني.', hint: 'للتنقل', select: 'للاختيار', close: 'للإغلاق',
  },
  attendance: {
    present: 'حاضر', absent: 'غائب', late: 'متأخر', excused: 'بعذر', unmarked: 'لسه',
    liveSummary: 'ملخص الحصة', shortcutsShort: 'اختصارات الكيبورد',
    markAllPresent: 'الكل حاضر', saveAttendance: 'حفظ الحضور', saved: 'تم تسجيل الحضور',
    codePlaceholder: 'كود الطالب ثم Enter', byCode: 'بالكود', shortcuts: 'اختصارات: ح حاضر · غ غائب · ت متأخر · ع بعذر',
    notInGroup: 'الطالب ده مش في المجموعة.', addAsGuest: 'تسجيل كضيف', syncing: 'جاري المزامنة…', offline: 'مفيش نت — الحضور متسجّل على الجهاز وهيتبعت أول ما النت يرجع.',
    summary: '{present} حاضر · {absent} غائب · {late} متأخر', absentNotice: 'هيتبعت إشعار غياب لأولياء أمور {count} طالب.',
  },
  money: {
    collect: 'تحصيل', collectPayment: 'تحصيل مصروف', due: 'المستحق', paid: 'المدفوع', overdue: 'متأخرات',
    receipt: 'إيصال', receiptNo: 'إيصال رقم', amount: 'المبلغ', method: 'طريقة الدفع', cash: 'كاش',
    total: 'الإجمالي', discount: 'خصم', remaining: 'الباقي', confirmCollect: 'تأكيد التحصيل',
    collected: 'تم التحصيل وإصدار الإيصال', noDue: 'مفيش مستحقات على الطالب ده. كل حاجة مدفوعة.',
    monthly: 'شهري', perSession: 'بالحصة', course: 'كورس', installment: 'قسط', void: 'إلغاء الإيصال',
    voidConfirm: 'إلغاء الإيصال بيتسجل ومينفعش يترجع. اكتب السبب.', voidReason: 'سبب الإلغاء', voided: 'ملغي',
  },
  students: {
    title: 'الطلاب', new: 'طالب جديد', code: 'الكود', name: 'الاسم', grade: 'المرحلة', parent: 'ولي الأمر',
    phone: 'الموبايل', groups: 'المجموعات', balance: 'الرصيد', status: 'الحالة', active: 'منتظم',
    inactive: 'منقطع', emptyTitle: 'لسه مفيش طلاب', emptyBody: 'ابدأ بتسجيل أول طالب، وهتقدر تضيفه لمجموعة وتحصّل منه على طول.',
    noMatchTitle: 'مفيش طالب بالبحث ده', noMatchBody: 'جرّب جزء من الاسم أو الكود أو رقم الموبايل.', searchPlaceholder: 'ابحث بالاسم أو الكود أو الموبايل',
    count: '{count} طالب',
  },
  today: {
    greeting: 'صباح الخير يا {name}', subtitle: 'ده ملخص يومك في {branch}', collectedToday: 'اتحصّل النهارده',
    sessionsToday: 'حصص النهارده', absences: 'غياب النهارده', overdue: 'متأخرات محتاجة متابعة',
    quickActions: 'إجراءات سريعة', takeAttendance: 'تسجيل حضور', newStudent: 'طالب جديد', next: 'الحصة الجاية',
    startsIn: 'بتبدأ كمان {min} دقيقة', inProgress: 'شغّالة دلوقتي', done: 'خلصت', upcoming: 'جاية',
    room: 'قاعة', noSessionsTitle: 'مفيش حصص النهارده', noSessionsBody: 'استمتع باليوم الهادي، أو راجع جدول الأسبوع.', openSchedule: 'جدول الأسبوع',
    vsYesterday: 'عن امبارح',
    vsLastWeek: 'عن الأسبوع اللي فات',
    last7Days: 'آخر 7 أيام', receipts: '{count} إيصال', monthTarget: 'من هدف الشهر', monthProgress: 'تحصيل الشهر',
    attendanceRate: 'نسبة الحضور', activeStudents: 'طلاب منتظمين', newThisMonth: '+{count} الشهر ده',
    checkedIn: '{present} من {total} سجّلوا حضور', live: 'مباشر', followUp: 'محتاجين متابعة', notified: 'أولياء الأمور هيوصلهم إشعار',
    call: 'اتصال', whatsapp: 'واتساب', callParent: 'اتصال بـ{name}', whatsappParent: 'واتساب لـ{name}',
    remindShort: 'تذكير', reminded: 'اتبعت', reminderSent: 'اتبعت تذكير لـ{name}', overdueFor: 'متأخر من {days} يوم', overdueForFew: 'متأخر من {days} أيام',
    reminderMessage: 'أهلًا {parent}، ده تذكير من {center} إن فيه مبلغ {amount} مستحق على {student}. لو حضرتك دفعت تجاهل الرسالة دي، وشكرًا.',
  },
  auth: {
    title: 'تسجيل الدخول', subtitle: 'أهلًا بيك تاني في Devora Edu', identifier: 'البريد أو رقم الموبايل',
    password: 'كلمة المرور', signIn: 'دخول', forgot: 'نسيت كلمة المرور؟', showPassword: 'إظهار كلمة المرور',
    hidePassword: 'إخفاء كلمة المرور', otpTitle: 'كود التحقق', otpBody: 'اكتب الكود المكوّن من 6 أرقام من تطبيق المصادقة.',
    verify: 'تحقق', secure: 'الاتصال مشفّر، وبياناتك محمية.',
    trustEncrypted: 'اتصال مشفّر', trust2fa: 'تحقق بخطوتين', trustRoles: 'صلاحيات لكل دور',
  },
  parent: {
    greeting: 'أهلًا يا {name}', children: 'أولادك', attendedToday: 'حضر النهارده', absentToday: 'غاب النهارده',
    noSessionToday: 'مفيش حصة النهارده', dueAmount: 'عليه', allPaid: 'مفيش متأخرات', lastGrade: 'آخر درجة',
    todaySummary: 'ملخص النهارده', totalDue: 'إجمالي المستحق', feesDetails: 'تفاصيل المصروفات',
    home: 'الرئيسية', attendance: 'الحضور', fees: 'المصروفات', announcements: 'الإعلانات', latest: 'آخر إعلان',
  },
  settings: {
    title: 'الإعدادات', tabCenter: 'السنتر', tabBranches: 'الفروع والقاعات', tabPlan: 'الباقة', sections: 'أقسام الإعدادات',
    centerInfo: 'بيانات السنتر', centerInfoBody: 'بتظهر على الإيصالات وفي تطبيق ولي الأمر.', centerName: 'اسم السنتر',
    defaultLanguage: 'لغة السنتر الافتراضية', langAr: 'العربية', langEn: 'English',
    digits: 'شكل الأرقام', digitsLatin: 'أرقام غربية', digitsArabic: 'أرقام عربية', digitsHint: 'بتأثر على الإيصالات والتقارير ورسايل أولياء الأمور.',
    timezone: 'المنطقة الزمنية', timezoneValue: 'القاهرة (Africa/Cairo)', timezoneHint: 'بتتغيّر عن طريق دعم Devora.', saved: 'اتحفظت الإعدادات',
    branchesTitle: 'الفروع', branchesUsage: '{used} من {limit} فروع شغّالة في باقتك', newBranch: 'فرع جديد', editBranch: 'تعديل الفرع',
    branchName: 'اسم الفرع', address: 'العنوان', branchPhone: 'تليفون الفرع', branchPhoneHint: 'بيظهر على إيصالات الفرع ده.',
    active: 'شغّال', inactive: 'متوقف', deactivate: 'إيقاف', activate: 'تفعيل', branchSaved: 'اتحفظ الفرع', roomSaved: 'اتحفظت القاعة',
    deactivateBranch: 'إيقاف {name}؟', deactivateBranchBody: 'الفرع وقاعاته هيختفوا من الحضور والتحصيل والجداول. البيانات القديمة بتفضل زي ما هي، وتقدر تفعّله تاني في أي وقت.',
    deactivated: 'اتوقف {name}', activated: 'اتفعّل {name}',
    rooms: 'القاعات', newRoom: 'قاعة جديدة', editRoom: 'تعديل القاعة', roomName: 'اسم القاعة', roomNamePlaceholder: 'مثلًا: قاعة 1',
    capacity: 'عدد الكراسي', capacityHint: 'بننبّهك لو المجموعة أكبر من القاعة.', seats: '{count} كرسي', roomsUsage: '{used} من {limit} قاعة',
    noRoomsTitle: 'لسه مفيش قاعات في الفرع ده', noRoomsBody: 'ضيف القاعات عشان تحط فيها مواعيد المجموعات ونمنع التعارض.',
    hiddenRooms: 'قاعات الفرع ده: {count}', singleBranchNote: 'لما تضيف فرع تاني، اختيار الفرع هيظهر في أعلى الشاشة.',
    limitTitle: 'وصلت لحد الباقة', limitBody: 'باقتك بتسمح بـ{limit} فروع شغّالة. رقّي الباقة أو وقّف فرع مش مستخدم.', upgrade: 'ترقية الباقة',
    planTitle: 'باقتك الحالية', planNote: 'الأسعار والحدود النهائية لسه بتتحدد.', usage: 'الاستخدام',
    branchesMeter: 'الفروع الشغّالة', roomsMeter: 'القاعات في {branch}', unlimited: 'غير محدود',
    planTrial: 'تجريبية', planSolo: 'مدرس مستقل', planCenter: 'سنتر', planNetwork: 'شبكة سناتر',
    actionsFor: '{action} — {name}', capacityInvalid: 'اكتب رقم من 1 لـ 1000.', nameRequired: 'اكتب الاسم.',
  },
  states: {
    emptyDefault: 'لسه مفيش حاجة هنا', errorTitle: 'حصلت مشكلة', errorBody: 'مقدرناش نحمّل البيانات. اتأكد من النت وجرّب تاني.',
    forbiddenTitle: 'الصفحة دي مش متاحة لك', forbiddenBody: 'لو محتاجها، كلّم صاحب السنتر يديك الصلاحية.',
  },
  dev: {
    styleguide: 'دليل المكوّنات', screens: 'الشاشات (Wireframes)', mockNotice: 'شاشة تجريبية ببيانات وهمية — مش متوصلة بالـAPI.',
  },
};

type Widen<T> = { [K in keyof T]: T[K] extends string ? string : Widen<T[K]> };
export type Messages = Widen<typeof ar>;
