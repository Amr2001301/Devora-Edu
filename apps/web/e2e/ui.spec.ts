import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { DEVICES, LOCALES, SCREENS, THEMES, setPrefs, trackErrors } from './helpers';

const PAGES = [
  '/dev/styleguide',
  ...SCREENS.map((s) => `/dev/screens/${s}`),
  '/dev/screens/settings?tab=general',
  '/dev/screens/settings?tab=plan',
  '/dev/screens/settings?state=limit',
  '/dev/screens/settings?state=empty',
  '/dev/screens/settings?tab=team',
  '/dev/screens/settings?tab=team&state=solo',
  '/dev/screens/students/s1',
  '/dev/screens/students/s7',
  '/dev/screens/students/new',
  '/dev/screens/groups',
  '/dev/screens/groups/schedule',
  '/dev/screens/groups/new',
  '/dev/screens/groups/g1',
  '/dev/screens/groups/g9',
  '/dev/screens/groups/g2?as=teacher',
  '/dev/screens/attendance?date=2026-12-20&as=staff',
  '/dev/screens/attendance/g4?date=2026-12-21&start=900',
  '/dev/screens/attendance/g5?date=2026-12-21&start=1020',
  '/dev/screens/attendance/g3?date=2026-12-20&start=1080&as=staff',
  '/dev/screens/attendance/g3?date=2026-12-20&start=1080',
  '/dev/screens/collect?student=s1',
  '/dev/screens/collect?as=staff',
  '/dev/screens/receipts',
  '/dev/screens/receipts?state=empty',
  '/dev/screens/receipts/r-b1-1050',
  '/dev/screens/receipts/r-b1-1049?as=staff',
  '/dev/screens/overdue',
  '/dev/screens/overdue?state=error',
  '/dev/screens/drawer',
  '/dev/screens/drawer?as=staff',
  '/dev/screens/drawer?state=empty',
  '/dev/screens/drawer/closes',
  '/dev/screens/drawer/closes/dc-b1-2',
  '/dev/screens/expenses',
  '/dev/screens/expenses?as=staff',
];

test.describe('accessibility (axe, WCAG 2.1 AA)', () => {
  for (const locale of LOCALES) {
    for (const theme of THEMES) {
      for (const path of PAGES) {
        test(`${path} ${locale}/${theme}`, async ({ page, context, baseURL }) => {
          await setPrefs(context, baseURL!, locale, theme);
          const errors = trackErrors(page);
          await page.goto(path);
          await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
          await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
          const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
          const summary = results.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
          expect(summary).toEqual([]);
          expect(errors).toEqual([]);
        });
      }
    }
  }
});

test('no horizontal overflow on mobile', async ({ page }) => {
  await page.setViewportSize(DEVICES.mobile);
  for (const path of PAGES) {
    await page.goto(path);
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect({ path, width }).toEqual({ path, width: DEVICES.mobile.width });
  }
});

test('Ctrl+K opens quick search and finds a student by code', async ({ page }) => {
  await page.goto('/dev/screens/today');
  await page.keyboard.press('Control+k');
  const input = page.getByRole('dialog').getByRole('combobox');
  await expect(input).toBeFocused();
  await input.fill('M-1047');
  await expect(page.getByRole('dialog').getByRole('option').first()).toContainText('مريم');
});

const SHEET = '/dev/screens/attendance/g5?date=2026-12-21&start=1020';
const rowsOf = (page: import('@playwright/test').Page) => page.getByRole('list', { name: 'طلاب الحصة' }).locator('[tabindex="0"]');

test('attendance day (W18): sessions in time order, live one first to take, taken one shows counts', async ({ page }) => {
  await page.goto('/dev/screens/attendance');
  const cards = page.getByRole('list', { name: 'حصص اليوم' }).getByRole('article');
  await expect(cards).toHaveCount(3);
  await expect(cards.nth(0)).toContainText('خلصت');
  await expect(cards.nth(0)).toContainText('5 من 7 حضروا');
  await expect(cards.nth(0).getByRole('link', { name: 'تعديل الحضور' })).toBeVisible();
  await expect(cards.nth(1)).toContainText('شغّالة دلوقتي');
  await cards.nth(1).getByRole('link', { name: 'سجّل الحضور' }).click();
  await expect(page).toHaveURL(/attendance\/g5\?date=2026-12-21&start=1020/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('رياضيات 2ث');
});

test('attendance day: a teacher sees only their groups; a future day is view-only', async ({ page }) => {
  await page.goto('/dev/screens/attendance?as=teacher');
  await expect(page.getByRole('list', { name: 'حصص اليوم' }).getByRole('article')).toHaveCount(1);
  await page.goto('/dev/screens/attendance?date=2026-12-22');
  await expect(page.getByText('اليوم ده لسه ما جاش')).toBeVisible();
  await expect(page.getByRole('link', { name: 'سجّل الحضور' })).toHaveCount(0);
  await page.getByRole('link', { name: 'اليوم اللي قبله' }).click();
  await expect(page).toHaveURL(/date=2026-12-21/);
});

test('attendance sheet (W2): all present, shortcuts for exceptions, save sends only changes and queues the notice', async ({ page }) => {
  await page.goto(SHEET);
  const save = page.getByRole('complementary').getByRole('button', { name: /حفظ/ });
  await expect(save).toBeDisabled();
  await page.getByRole('button', { name: 'الكل حاضر' }).click();
  const first = rowsOf(page).first();
  await first.focus();
  // Arabic shortcut (غ = absent); Playwright has no key code for Arabic letters, so dispatch it.
  await first.dispatchEvent('keydown', { key: 'غ', bubbles: true });
  await expect(first).toHaveAttribute('aria-label', /غائب/);
  await expect(first).toContainText('مش محفوظ');
  const next = rowsOf(page).nth(1);
  await next.focus();
  await page.keyboard.press('l');
  await expect(next).toHaveAttribute('aria-label', /متأخر/);
  await expect(save).toHaveText('حفظ 6 تغيير');
  await save.click();
  await expect(page.getByRole('status').filter({ hasText: 'تم تسجيل الحضور' })).toBeVisible();
  await expect(save).toBeDisabled();
  await expect(first).toContainText('الإشعار هيتبعت');
  await expect(first).not.toContainText('مش محفوظ');
  // Correcting the absence before the alert goes out cancels it.
  await first.focus();
  await page.keyboard.press('p');
  await save.click();
  await expect(first).toContainText('اتلغى الإشعار');
});

test('attendance sheet: code + Enter marks present at once; outside the group offers "guest"; unknown code says so', async ({ page }) => {
  await page.goto(SHEET);
  const code = page.getByLabel('بالكود');
  const firstCode = (await rowsOf(page).first().locator('bdi').first().textContent())!.replace(/\D/g, '');
  await code.fill(firstCode);
  await code.press('Enter');
  await expect(page.getByText(/— حاضر$/)).toBeVisible();
  await expect(rowsOf(page).first()).toHaveAttribute('aria-label', /حاضر/);
  await expect(code).toHaveValue('');

  await code.fill('9999');
  await code.press('Enter');
  await expect(page.getByText('مفيش طالب بالكود ده.')).toBeVisible();

  await code.fill('1001');
  await code.press('Enter');
  await expect(page.getByText(/مش في المجموعة دي/)).toBeVisible();
  await page.getByRole('button', { name: 'تسجيل كضيف' }).click();
  await expect(page.getByText(/ضيف$/).first()).toBeVisible();
  const guest = rowsOf(page).filter({ hasText: 'ضيف' });
  await expect(guest).toHaveCount(1);
  // A guest can only be present or late.
  await expect(guest.getByRole('radio', { name: 'غائب' })).toBeDisabled();
  await expect(guest.getByRole('radio', { name: 'متأخر' })).toBeEnabled();
});

test('attendance sheet: a past day is locked for staff; the owner may correct it without alerts', async ({ page }) => {
  await page.goto('/dev/screens/attendance/g3?date=2026-12-20&start=1080&as=staff');
  await expect(page.getByText('الحضور ده مقفول للتعديل')).toBeVisible();
  await expect(page.getByLabel('بالكود')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /حفظ/ })).toHaveCount(0);
  await expect(rowsOf(page).first().getByRole('radio').first()).toBeDisabled();

  await page.goto('/dev/screens/attendance/g3?date=2026-12-20&start=1080');
  await expect(page.getByText('بتعدّل حضور يوم فات')).toBeVisible();
  await expect(page.getByText('تعديلات الأيام اللي فاتت مش بتبعت إشعارات غياب.')).toBeVisible();
  await expect(rowsOf(page).first().getByRole('radio').first()).toBeEnabled();
});

test('student profile: the month attendance card, month by month', async ({ page }) => {
  await page.goto('/dev/screens/students/s1');
  const card = page.getByRole('region', { name: 'الحضور' });
  await expect(card).toContainText('ديسمبر');
  await expect(card).toContainText('حصة الشهر ده');
  await expect(card.getByRole('button', { name: 'الشهر اللي بعده' })).toBeDisabled();
  await card.getByRole('button', { name: 'الشهر اللي قبله' }).click();
  await expect(card).toContainText('مفيش حصص متسجّلة له في الشهر ده.');
});

test('settings: the owner sets the absence alert delay (0–240 minutes)', async ({ page }) => {
  await page.goto('/dev/screens/settings?tab=general');
  const delay = page.getByLabel('ابعت الإشعار بعد');
  await expect(delay).toHaveValue('15');
  // Retry until hydrated: a fill before React takes over is reset to the saved value.
  await expect(async () => {
    await delay.fill('300');
    await expect(page.getByRole('button', { name: 'حفظ التغييرات' })).toBeVisible({ timeout: 1000 });
  }).toPass();
  await page.getByRole('button', { name: 'حفظ التغييرات' }).click();
  await expect(page.getByText(/اكتب رقم من/)).toBeVisible();
  await delay.fill('20');
  await page.getByRole('button', { name: 'حفظ التغييرات' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'اتحفظت الإعدادات' })).toBeVisible();
});

test('language switch flips direction', async ({ page }) => {
  await page.goto('/dev/styleguide');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Component guide');
});


test('overdue follow-up: one-tap call and WhatsApp links, reminder marks the row as sent', async ({ page }) => {
  await page.goto('/dev/screens/today');
  const list = page.locator('ul.\\@container');
  const call = list.getByRole('link', { name: /^اتصال/ }).first();
  await expect(call).toHaveAttribute('href', /^tel:\+201[0125]\d{8}$/);
  const wa = list.getByRole('link', { name: /^واتساب/ }).first();
  await expect(wa).toHaveAttribute('href', /^https:\/\/wa\.me\/201[0125]\d{8}\?text=/);
  await expect(wa).toHaveAttribute('rel', /noopener/);
  await list.getByRole('button', { name: 'تذكير' }).first().click();
  await expect(list.getByRole('button', { name: 'اتبعت' }).first()).toBeDisabled();
  await expect(page.getByText(/اتبعت تذكير لـ/)).toBeVisible();
});

test('settings: add a room with validation, then deactivate a branch', async ({ page }) => {
  await page.goto('/dev/screens/settings');
  const detail = page.getByRole('region', { name: 'فرع مدينة نصر' });
  await detail.getByRole('button', { name: 'قاعة جديدة' }).click();
  const dialog = page.getByRole('dialog', { name: 'قاعة جديدة' });
  await dialog.getByLabel('اسم القاعة').fill('  قاعة   1 ');
  await dialog.getByLabel('عدد الكراسي').fill('0');
  await dialog.getByRole('button', { name: 'حفظ' }).click();
  await expect(dialog.getByText('اكتب رقم من 1 لـ 1000.')).toBeVisible();
  await dialog.getByLabel('عدد الكراسي').fill('50');
  await dialog.getByRole('button', { name: 'حفظ' }).click();
  await expect(dialog.getByText('الاسم ده مستخدم قبل كده')).toBeVisible();
  await dialog.getByLabel('اسم القاعة').fill('قاعة 6');
  await dialog.getByRole('button', { name: 'حفظ' }).click();
  await expect(dialog).toBeHidden();
  await expect(detail.getByRole('cell', { name: 'قاعة 6', exact: true })).toBeVisible();

  await page.getByRole('navigation', { name: 'قايمة الفروع' }).getByRole('button', { name: /فرع المعادي/ }).click();
  const maadi = page.getByRole('region', { name: 'فرع المعادي' });
  await maadi.getByRole('button', { name: 'إيقاف', exact: true }).click();
  const confirm = page.getByRole('dialog', { name: 'إيقاف فرع المعادي؟' });
  await confirm.getByRole('button', { name: 'إيقاف', exact: true }).click();
  await expect(page.getByText('اتوقف فرع المعادي')).toBeVisible();
  await expect(maadi.getByRole('button', { name: 'تفعيل', exact: true })).toBeEnabled();
});

test('settings: unsaved changes bar appears, and discard restores the form', async ({ page }) => {
  await page.goto('/dev/screens/settings?tab=general');
  const name = page.getByLabel('اسم السنتر');
  const bar = page.getByRole('region', { name: 'عندك تغييرات مش محفوظة' });
  // Typing before hydration is lost under load: retry until React has the change.
  await expect(async () => {
    await name.fill('سنتر جديد');
    await expect(bar).toBeVisible({ timeout: 1000 });
  }).toPass();
  await bar.getByRole('button', { name: 'تجاهل' }).click();
  await expect(bar).toBeHidden();
  await expect(name).toHaveValue('سنتر النخبة التعليمي');
});

test('settings: at the plan limit, adding a branch is blocked with an explanation', async ({ page }) => {
  await page.goto('/dev/screens/settings?state=limit');
  await expect(page.getByRole('button', { name: 'فرع جديد' })).toBeDisabled();
  await expect(page.getByRole('status').filter({ hasText: 'وصلت لحد الباقة' })).toBeVisible();
});

test('login explains a sign-out caused by the device limit', async ({ page }) => {
  await page.goto('/login?reason=replaced');
  await expect(page.getByRole('status').filter({ hasText: 'اتسجّل الدخول على حسابك من جهاز تاني' })).toBeVisible();
  await page.goto('/login');
  await expect(page.getByRole('textbox', { name: 'كلمة المرور', exact: true })).toBeVisible();
  await expect(page.getByText('اتسجّل الدخول على حسابك من جهاز تاني')).toHaveCount(0);
});

test('team: add a member with validation, then hand over the one-time password', async ({ page }) => {
  await page.goto('/dev/screens/settings?tab=team');
  const table = page.getByRole('table', { name: 'أعضاء الفريق' });
  await expect(table.getByRole('row')).toHaveCount(9); // header + 8
  await page.getByRole('button', { name: 'عضو جديد' }).click();
  const dialog = page.getByRole('dialog', { name: 'إضافة عضو للفريق' });
  await dialog.getByRole('button', { name: 'عضو جديد' }).click();
  await expect(dialog.getByText('اكتب الاسم.')).toBeVisible();
  await expect(dialog.getByText('اختار صلاحية واحدة على الأقل.')).toBeVisible();
  await dialog.getByLabel('الاسم بالكامل').fill('رنا مصطفى');
  await dialog.getByLabel('البريد أو رقم الموبايل').fill('0100');
  await dialog.getByText('مدرس', { exact: true }).click();
  await dialog.getByText('فروع محددة').click();
  await dialog.getByRole('button', { name: 'عضو جديد' }).click();
  await expect(dialog.getByText('اكتب بريد صحيح أو رقم موبايل مصري.')).toBeVisible();
  await expect(dialog.getByText('اختار فرع واحد على الأقل.')).toBeVisible();
  await dialog.getByLabel('البريد أو رقم الموبايل').fill('٠١٠٢٢٣٣٤٤٥٥'); // Arabic-Indic digits are fine
  await dialog.getByRole('checkbox', { name: 'فرع المعادي' }).check();
  await dialog.getByRole('button', { name: 'عضو جديد' }).click();
  const pw = page.getByRole('dialog', { name: 'كلمة المرور المؤقتة لـرنا مصطفى' });
  await expect(pw.getByText('01022334455')).toBeVisible();
  await expect(pw.locator('code')).toHaveText(/^Dv-/);
  await pw.getByRole('button', { name: 'تمام' }).click();
  const row = table.getByRole('row', { name: /رنا مصطفى/ });
  await expect(row.getByText('مدرس')).toBeVisible();
});

test('team: search, role filter, pause with confirmation; no actions on yourself', async ({ page }) => {
  await page.goto('/dev/screens/settings?tab=team');
  const table = page.getByRole('table', { name: 'أعضاء الفريق' });
  await page.getByRole('searchbox', { name: 'دوّر بالاسم أو الموبايل أو البريد' }).fill('0111');
  await expect(table.getByRole('row')).toHaveCount(2);
  await page.getByRole('searchbox').fill('');
  await page.getByRole('group', { name: 'فلترة بالصلاحية' }).getByRole('button', { name: /محاسب/ }).click();
  await expect(table.getByRole('row')).toHaveCount(3); // كريم + ياسمين
  await page.getByRole('group', { name: 'فلترة بالصلاحية' }).getByRole('button', { name: /الكل/ }).click();

  const self = table.getByRole('row', { name: /أحمد سمير/ });
  await expect(self.getByText('أنت')).toBeVisible();
  await expect(self.getByRole('button')).toHaveCount(0);

  await page.getByRole('button', { name: 'إيقاف — هبة عادل' }).click();
  await page.getByRole('dialog', { name: 'إيقاف هبة عادل؟' }).getByRole('button', { name: 'إيقاف', exact: true }).click();
  await expect(page.getByText('اتوقف هبة عادل')).toBeVisible();
  await expect(page.getByRole('button', { name: 'تفعيل — هبة عادل' })).toBeVisible();
});

test('team: on the solo plan a second teacher cannot be added', async ({ page }) => {
  await page.goto('/dev/screens/settings?tab=team&state=solo');
  await expect(page.getByRole('term').filter({ hasText: 'المدرسين' })).toBeVisible();
  await page.getByRole('button', { name: 'عضو جديد' }).click();
  const dialog = page.getByRole('dialog', { name: 'إضافة عضو للفريق' });
  await expect(dialog.getByRole('checkbox', { name: 'مدرس', exact: true })).toBeDisabled();
  await expect(dialog.getByText('باقتك بتسمح بمدرس واحد بس.', { exact: false })).toBeVisible();
});

test('students list: Arabic-tolerant search, status tabs, open a profile', async ({ page }) => {
  await page.goto('/dev/screens/students');
  const table = page.getByRole('table', { name: 'الطلاب' });
  await expect(table.getByRole('row')).toHaveCount(26); // header + 25 per page
  await page.getByRole('searchbox', { name: 'ابحث بالاسم أو الكود أو الموبايل' }).fill('احمد محمود');
  await expect(table.getByRole('row').nth(1)).toContainText('أحمد محمود');
  await page.getByRole('searchbox').fill('');
  await page.getByRole('tab', { name: /منقطعين/ }).click();
  await expect(table.getByRole('row').nth(1)).toContainText('منقطع');
  const first = table.getByRole('row').nth(1).getByRole('link').first();
  const name = (await first.innerText()).trim();
  await first.click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'الطالب ده منقطع' })).toBeVisible();
});

test('new student: validation, then register with a new guardian and land on the code', async ({ page }) => {
  await page.goto('/dev/screens/students/new');
  await page.getByRole('button', { name: 'حفظ الطالب' }).click();
  await expect(page.getByText('اكتب اسم الطالب (كلمتين على الأقل).')).toBeVisible();
  await expect(page.getByText('اختار المرحلة.')).toBeVisible();
  await expect(page.getByText('اكتب رقم موبايل مصري صحيح (01xxxxxxxxx).')).toBeVisible();
  await expect(page.getByText('لازم تأكد موافقة ولي الأمر.')).toBeVisible();
  await expect(page.getByLabel('اسم الطالب بالكامل')).toBeFocused();

  await page.getByLabel('اسم الطالب بالكامل').fill('تميم أشرف الجندي');
  await page.getByLabel('المرحلة').selectOption('PREP_1');
  await page.getByLabel('موبايل ولي الأمر').fill('٠١٢٠٠٠٠١١٢٢');
  await page.getByLabel('اسم ولي الأمر').fill('أشرف الجندي');
  await page.getByRole('button', { name: 'ولي أمر تاني' }).click();
  await expect(page.getByRole('radio', { name: 'الأم' }).last()).toBeChecked();
  await page.getByLabel('موبايل ولي الأمر').last().fill('01200001122');
  await page.getByLabel('اسم ولي الأمر').last().fill('دينا');
  await page.getByText('ولي الأمر وافق على تسجيل بيانات الطالب في السنتر').click();
  await page.keyboard.press('Control+Enter');
  await expect(page.getByText('الرقم ده مكتوب لولي أمر تاني فوق.')).toBeVisible();
  await page.getByLabel('موبايل ولي الأمر').last().fill('01200003344');
  await page.keyboard.press('Control+Enter');

  const saved = page.getByRole('status').filter({ hasText: 'اتسجّل تميم أشرف الجندي' });
  await expect(saved).toBeVisible();
  await expect(saved.locator('bdi')).toHaveText(/^\d{4}$/);
  await page.getByRole('link', { name: 'افتح ملف الطالب' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'تميم أشرف الجندي' })).toBeVisible();
  const guardians = page.getByRole('listitem').filter({ hasText: 'دينا' });
  await expect(guardians).toContainText('الأم');
  await expect(page.getByRole('listitem').filter({ hasText: 'أشرف الجندي' }).filter({ hasText: 'التواصل الأساسي' })).toBeVisible();
});

test('new student: a known guardian number links the sibling; a twin warns before saving', async ({ page }) => {
  await page.goto('/dev/screens/students/s1');
  const name = (await page.getByRole('heading', { level: 1 }).innerText()).trim();
  const phone = (await page.getByRole('listitem').filter({ hasText: 'التواصل الأساسي' }).locator('bdi').innerText()).trim();
  await page.goto('/dev/screens/students/new');
  await page.getByLabel('اسم الطالب بالكامل').fill(name);
  await page.getByLabel('المرحلة').selectOption('SECONDARY_3');
  await page.getByLabel('موبايل ولي الأمر').fill(phone);
  await expect(page.getByRole('status').filter({ hasText: 'ولي أمر مسجّل' })).toContainText(name);
  await expect(page.getByLabel('اسم ولي الأمر')).toHaveCount(0);
  await page.getByText('ولي الأمر وافق على تسجيل بيانات الطالب في السنتر').click();
  await page.getByRole('button', { name: 'حفظ الطالب' }).click();
  const dialog = page.getByRole('dialog', { name: 'الطالب ده متسجّل قبل كده؟' });
  await expect(dialog.getByText(name)).toBeVisible();
  await dialog.getByRole('link', { name: 'افتح ملفه' }).click();
  await expect(page).toHaveURL(/\/dev\/screens\/students\/s1$/);
});

test('new student: saving right after typing a known guardian number waits for the lookup', async ({ page }) => {
  await page.goto('/dev/screens/students/s1');
  const phone = (await page.getByRole('listitem').filter({ hasText: 'التواصل الأساسي' }).locator('bdi').innerText()).trim();
  await page.goto('/dev/screens/students/new');
  await page.getByLabel('اسم الطالب بالكامل').fill('جنى سامح الشريف');
  await page.getByLabel('المرحلة').selectOption('PREP_1');
  await page.getByText('ولي الأمر وافق على تسجيل بيانات الطالب في السنتر').click();
  await page.getByLabel('موبايل ولي الأمر').fill(phone);
  await page.keyboard.press('Control+Enter'); // before the debounced lookup answers
  await expect(page.getByRole('status').filter({ hasText: 'اتسجّل جنى سامح الشريف' })).toBeVisible();
});

test('student profile: guardians (add, main contact, remove), edit details, drop out and back', async ({ page }) => {
  await page.goto('/dev/screens/students/s1');
  const name = (await page.getByRole('heading', { level: 1 }).innerText()).trim();
  await page.getByRole('button', { name: 'ولي أمر', exact: true }).click();
  const add = page.getByRole('dialog', { name: `إضافة ولي أمر لـ${name}` });
  await add.getByLabel('موبايل ولي الأمر').fill('01277778888');
  await add.getByLabel('اسم ولي الأمر').fill('هدى السيد');
  await add.getByRole('button', { name: 'حفظ' }).click();
  await expect(page.getByText('اتضاف هدى السيد')).toBeVisible();
  const hoda = page.getByRole('listitem').filter({ hasText: 'هدى السيد' });
  await expect(hoda).toContainText('الأم');

  await page.getByRole('button', { name: 'خلّي هدى السيد التواصل الأساسي' }).click();
  await expect(hoda).toContainText('التواصل الأساسي');
  await expect(page.getByRole('listitem').filter({ hasText: 'التواصل الأساسي' })).toHaveCount(1);
  await expect(hoda.getByRole('link', { name: 'واتساب لـهدى السيد' })).toHaveAttribute('href', 'https://wa.me/201277778888');

  await page.getByRole('button', { name: 'شيل هدى السيد من أولياء الأمور' }).click();
  await page.getByRole('dialog', { name: 'شيل هدى السيد؟' }).getByRole('button', { name: 'شيله' }).click();
  await expect(page.getByText('اتشال هدى السيد')).toBeVisible();
  await expect(page.getByRole('button', { name: /^شيل .* من أولياء الأمور$/ })).toHaveCount(0); // the last guardian stays

  await page.getByRole('button', { name: 'تعديل البيانات' }).click();
  const edit = page.getByRole('dialog', { name: `تعديل بيانات ${name}` });
  await edit.getByLabel('موبايل الطالب').fill('123');
  await edit.getByRole('button', { name: 'حفظ' }).click();
  await expect(edit.getByText('اكتب رقم موبايل مصري صحيح (01xxxxxxxxx).')).toBeVisible();
  await edit.getByLabel('موبايل الطالب').fill('');
  await edit.getByLabel('المدرسة').fill('مدرسة الأورمان');
  await edit.getByRole('button', { name: 'حفظ' }).click();
  await expect(page.getByText('اتحفظت التعديلات')).toBeVisible();
  await expect(page.getByText('مدرسة الأورمان')).toBeVisible();

  await page.getByRole('button', { name: 'إيقاف الطالب' }).click();
  await page.getByRole('dialog', { name: `إيقاف ${name}؟` }).getByRole('button', { name: 'إيقاف الطالب' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'الطالب ده منقطع' })).toBeVisible();
  await page.getByRole('button', { name: 'إعادة تفعيل' }).click();
  await expect(page.getByText(`رجع ${name} منتظم`)).toBeVisible();
});

test('groups list: search, paused tab, full group is flagged in words, open a group', async ({ page }) => {
  await page.goto('/dev/screens/groups');
  await expect(page.getByRole('heading', { level: 1, name: 'المجموعات' })).toBeVisible();
  await page.getByRole('tab', { name: /متوقفة/ }).click();
  await expect(page.getByRole('link', { name: /رياضيات 3ع/ })).toBeVisible();
  await page.getByRole('tab', { name: /شغّالة/ }).click();
  await page.getByPlaceholder('ابحث بالمجموعة أو المادة أو المدرس').fill('فيزيا'); // Arabic-tolerant
  await expect(page.getByRole('link', { name: /كيمياء/ })).toHaveCount(0);
  const full = page.getByRole('link', { name: /فيزياء 3ث — السبت والتلات 4م/ });
  await expect(page.getByRole('listitem').filter({ has: full })).toContainText('مليانة');
  await full.click();
  await expect(page).toHaveURL(/\/dev\/screens\/groups\/g1$/);
});

test('new group: validation, live room/teacher clash, then save a free time', async ({ page }) => {
  await page.goto('/dev/screens/groups/new');
  await page.getByRole('button', { name: 'حفظ المجموعة' }).click();
  await expect(page.getByText('اكتب المادة.')).toBeVisible();

  await page.getByLabel(/^المادة/).fill('فيزياء');
  await page.getByLabel(/^المرحلة/).selectOption({ label: 'الثالث الثانوي' });
  await page.getByLabel(/^المدرس/).selectOption({ label: 'منى عبد الحميد' });
  await page.getByLabel(/^اليوم/).selectOption({ label: 'السبت' });
  await page.getByRole('textbox', { name: 'من', exact: true }).fill('16:30');
  await page.getByLabel(/^لحد/).fill('18:00');
  await page.getByLabel(/^القاعة/).selectOption({ label: 'قاعة 2 (40)' });
  await expect(page.getByText(/قاعة 2 محجوزة لـ"فيزياء 3ث — السبت والتلات 4م"/)).toBeVisible();
  await page.getByLabel(/^القاعة/).selectOption({ label: 'قاعة 3 (30)' }); // free room, same teacher
  await expect(page.getByText(/المدرس عنده "فيزياء 3ث — السبت والتلات 4م"/)).toBeVisible();
  await page.getByLabel(/^أقصى عدد طلاب/).fill('20');
  // Price: monthly needs an amount; a course splits into installments (remainder on the first).
  await page.getByRole('radio', { name: /^كورس/ }).check();
  await page.getByLabel(/^سعر الكورس كله/).fill('1000');
  await page.getByLabel(/^عدد الأقساط/).selectOption('3');
  await expect(page.getByText('333.34', { exact: false }).first()).toBeVisible();
  await page.getByRole('radio', { name: /^شهري/ }).check();
  await page.getByLabel(/^سعر الشهر/).fill('');
  await page.getByRole('button', { name: 'حفظ المجموعة' }).click();
  await expect(page.getByText('اكتب السعر بالجنيه.')).toBeVisible();
  await page.getByLabel(/^سعر الشهر/).fill('350');
  await page.getByRole('button', { name: 'حفظ المجموعة' }).click();
  await expect(page.getByText('فيه ميعاد محتاج يتعدّل.').first()).toBeVisible();
  await expect(page).toHaveURL(/\/groups\/new$/);

  await page.getByRole('textbox', { name: 'من', exact: true }).fill('20:00');
  await page.getByLabel(/^لحد/).fill('21:30');
  await expect(page.getByText(/^القاعة والمدرس فاضيين ·/)).toBeVisible();
  await expect(page.getByLabel(/^اسم المجموعة/)).toHaveValue('فيزياء الثالث الثانوي — السبت 8:00 م'); // suggested from subject, grade and time
  await page.getByRole('button', { name: 'حفظ المجموعة' }).click();
  await expect(page).toHaveURL(/\/dev\/screens\/groups\/[\w-]+$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('فيزياء');
});

test('group page: a full group blocks adding; remove a student, then add one back', async ({ page }) => {
  await page.goto('/dev/screens/groups/g1');
  await page.getByRole('button', { name: 'إضافة طالب' }).click();
  const add = page.getByRole('dialog', { name: /^إضافة طالب لـ/ });
  await expect(add.getByRole('status')).toContainText('المجموعة مليانة');
  await add.getByRole('button', { name: 'إغلاق' }).click();

  const first = page.getByRole('button', { name: /^خروج .* من المجموعة$/ }).first();
  const label = (await first.getAttribute('aria-label'))!;
  const name = label.replace(/^خروج /, '').replace(/ من المجموعة$/, '');
  await first.click();
  await page.getByRole('dialog', { name: `خروج ${name}؟` }).getByRole('button', { name: 'خروج' }).click();
  await expect(page.getByText(`خرج ${name} من المجموعة`)).toBeVisible();

  await page.getByRole('button', { name: 'إضافة طالب' }).click();
  await add.getByRole('searchbox').fill(name.split(' ')[0]);
  await add.getByRole('button', { name: `ضيف ${name}` }).click();
  await expect(page.getByText(`اتضاف ${name}`)).toBeVisible();
});

test('group page: a teacher sees their group read-only', async ({ page }) => {
  await page.goto('/dev/screens/groups/g2?as=teacher');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('رياضيات');
  await expect(page.getByText('دي مجموعتك. التعديل وإضافة الطلاب من السكرتارية.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'إضافة طالب' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'تعديل المجموعة' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^خروج / })).toHaveCount(0);
});

test('weekly schedule on mobile: day tabs list that day\'s sessions', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/dev/screens/groups/schedule');
  await page.getByRole('tab', { name: /الجمعة/ }).click();
  await expect(page.getByRole('link', { name: /مراجعة نهائية فيزياء 3ث/ })).toBeVisible();
});

test('student profile: join a group (same grade first) and leave it', async ({ page }) => {
  await page.goto('/dev/screens/students/s1');
  await page.getByRole('button', { name: 'إضافة لمجموعة' }).click();
  const dialog = page.getByRole('dialog', { name: /لمجموعة$/ });
  await expect(dialog.getByRole('heading', { name: 'نفس مرحلته' })).toBeVisible();
  const join = dialog.getByRole('button', { name: /^ضيف / }).first();
  const group = (await join.getAttribute('aria-label'))!.replace(/^ضيف /, '');
  await join.click();
  await expect(page.getByText(`اتضاف لـ${group}`)).toBeVisible();
  await expect(page.getByRole('link', { name: group, exact: true })).toBeVisible();

  await page.getByRole('button', { name: `خروج من ${group}` }).click();
  await page.getByRole('dialog', { name: `خروج من ${group}؟` }).getByRole('button', { name: 'خروج' }).click();
  await expect(page.getByText(`خرج من ${group}`)).toBeVisible();
  await expect(page.getByRole('link', { name: group, exact: true })).toHaveCount(0);
});

test('collect: code + Enter, oldest items preselected, partial payment, then the receipt', async ({ page }) => {
  await page.goto('/dev/screens/collect');
  const search = page.getByRole('searchbox', { name: 'الطالب' });
  await expect(async () => {
    await search.fill('1001');
    await search.press('Enter');
    await expect(page.getByRole('heading', { name: 'يوسف محمود عبد العزيز' })).toBeVisible({ timeout: 1500 });
  }).toPass();
  // Items in two branches: one receipt per branch, so only the first branch's due items are picked.
  await expect(page.getByText('الطالب عليه بنود في أكتر من فرع.', { exact: false })).toBeVisible();
  const amount = page.getByLabel('المبلغ المدفوع');
  await expect(amount).toHaveValue('750');

  await amount.fill('abc');
  await page.getByRole('button', { name: /^تحصيل / }).last().click();
  await expect(page.getByText('اكتب مبلغ صحيح بالجنيه', { exact: false })).toBeVisible();
  await amount.fill('9000');
  await page.getByRole('button', { name: /^تحصيل / }).last().click();
  await expect(page.getByText('المبلغ أكبر من المتحدد', { exact: false })).toBeVisible();

  await amount.fill('٥٠٠'); // Arabic-Indic digits are fine
  await page.getByRole('radio', { name: 'محفظة' }).check({ force: true });
  await page.getByRole('button', { name: /^تحصيل / }).last().click();
  await expect(page.getByText('رقم العملية مطلوب للمحافظ وإنستاباي.')).toBeVisible();
  await page.getByLabel(/^رقم العملية/).fill('VF-778812');
  await page.getByRole('button', { name: /^تحصيل / }).last().click();

  const confirm = page.getByRole('dialog', { name: /^تأكيد تحصيل 500/ });
  await expect(confirm.getByText('دفع جزئي', { exact: false })).toBeVisible(); // 350 + 150 of 400, oldest first
  await confirm.getByRole('button', { name: 'تأكيد' }).click();
  await expect(page.getByRole('heading', { name: /^اتحصّل 500/ })).toBeVisible();
  await expect(page.getByLabel('المبلغ المدفوع')).toHaveValue('250'); // what is left on the picked items

  await page.getByRole('link', { name: 'طباعة الإيصال' }).click();
  await expect(page).toHaveURL(/\/dev\/screens\/receipts\/r-b1-\d+\?print=1$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('NSR-');
  await expect(page.getByText('VF-778812')).toBeVisible();
});

test('receipt: the desk voids its own receipt the same day, with a reason; never an older one', async ({ page }) => {
  await page.goto('/dev/screens/receipts/r-b1-1045?as=staff');
  await expect(page.getByText('السكرتارية بتلغي إيصالاتها في نفس اليوم بس.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'إلغاء الإيصال' })).toHaveCount(0);

  await page.goto('/dev/screens/receipts/r-b1-1049?as=staff');
  await expect(async () => {
    await page.getByRole('button', { name: 'إلغاء الإيصال' }).click();
    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 1000 });
  }).toPass();
  const dialog = page.getByRole('dialog', { name: 'إلغاء إيصال NSR-1049؟' });
  await dialog.getByLabel(/^سبب الإلغاء/).fill('غ');
  await dialog.getByRole('button', { name: 'إلغاء الإيصال' }).click();
  await expect(dialog.getByText('لازم سبب واضح', { exact: false }).first()).toBeVisible();
  await dialog.getByLabel(/^سبب الإلغاء/).fill('المبلغ اتكتب غلط');
  await dialog.getByRole('button', { name: 'إلغاء الإيصال' }).click();
  await expect(page.getByText('الإيصال ده ملغي')).toBeVisible();
  await expect(page.getByText('المبلغ اتكتب غلط', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'إلغاء الإيصال' })).toHaveCount(0);
});

test('receipts: range tabs, void filter, totals leave the void out', async ({ page }) => {
  await page.goto('/dev/screens/receipts');
  await expect(page.getByRole('cell', { name: 'NSR-1050' })).toBeVisible();
  await page.getByLabel('الحالة').selectOption({ label: 'ملغي' });
  await expect(page.getByRole('row')).toHaveCount(2); // header + the void one
  await page.getByRole('tab', { name: 'امبارح' }).click();
  await expect(page.getByLabel(/^من/)).toHaveValue('2026-12-20');
});

test('arrears: send a reminder once; a recent one cannot be sent again', async ({ page }) => {
  await page.goto('/dev/screens/overdue');
  await expect(page.getByRole('button', { name: 'اتبعت تذكير — إبراهيم جمال الدين' })).toBeDisabled(); // reminded this morning
  const first = page.getByRole('button', { name: /^تذكير — / }).and(page.locator(':enabled')).first();
  const name = (await first.getAttribute('aria-label'))!.replace(/^تذكير — /, '');
  await expect(async () => {
    await page.getByRole('button', { name: `تذكير — ${name}` }).click();
    await expect(page.getByText(/^التذكير اتبعت لـ/)).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(page.getByRole('button', { name: `اتبعت تذكير — ${name}` })).toBeDisabled();
  await expect(page.getByRole('button', { name: `اتبعت تذكير — ${name}` })).toHaveText('اتبعت تذكير');
});

test('drawer: count, a shortage needs a reason, hand over, the rest carries over; the close is final', async ({ page }) => {
  await page.goto('/dev/screens/drawer');
  const close = page.getByRole('region', { name: 'قفل الخزنة' });
  await expect(close.getByText('2,890', { exact: false })).toBeVisible();
  await close.getByLabel(/^المبلغ اللي اتعدّ/).fill('2880');
  await expect(close.getByRole('status').getByText(/عجز 10/)).toBeVisible();
  await close.getByRole('button', { name: 'قفل الخزنة' }).click();
  await expect(close.getByText('اكتب سبب الفرق', { exact: false })).toBeVisible();
  await close.getByLabel(/^سبب الفرق/).fill('فكة ناقصة');
  await close.getByLabel(/^اتسلّم لصاحب السنتر/).fill('3000');
  await close.getByRole('button', { name: 'قفل الخزنة' }).click();
  await expect(close.getByText('مينفعش تسلّم أكتر من اللي اتعدّ.')).toBeVisible();
  await close.getByLabel(/^اتسلّم لصاحب السنتر/).fill('2000');
  await expect(close.getByText('هيفضل في الدرج فكة: 880', { exact: false })).toBeVisible();
  await close.getByRole('button', { name: 'قفل الخزنة' }).click();
  const confirm = page.getByRole('dialog', { name: /^قفل خزنة/ });
  await expect(confirm.getByText('فكة ناقصة')).toBeVisible();
  await confirm.getByRole('button', { name: 'تأكيد القفل' }).click();
  await expect(page.getByText(/^اتقفلت الخزنة — قفل رقم 8/)).toBeVisible();
  // A new drawer opens with the change carried over, nothing else in it.
  await expect(page.getByRole('region', { name: 'حساب الخزنة' }).getByText('880', { exact: false }).first()).toBeVisible();
  await expect(page.getByText('مفيش حركة من آخر قفل')).toBeVisible();
  await page.getByRole('link', { name: 'تقرير القفل' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('تقرير قفل الخزنة رقم 8');
  await expect(page.getByText('فكة ناقصة')).toBeVisible();
});

test('drawer: if someone closed first, the stale screen is refused until refreshed', async ({ page }) => {
  await page.goto('/dev/screens/drawer?state=stale');
  const close = page.getByRole('region', { name: 'قفل الخزنة' });
  await close.getByLabel(/^المبلغ اللي اتعدّ/).fill('2890');
  await close.getByRole('button', { name: 'قفل الخزنة' }).click();
  await page.getByRole('dialog', { name: /^قفل خزنة/ }).getByRole('button', { name: 'تأكيد القفل' }).click();
  await expect(close.getByText('الخزنة اتغيرت')).toBeVisible();
  await expect(close.getByRole('button', { name: 'قفل الخزنة' })).toBeDisabled();
  await close.getByRole('button', { name: 'حدّث الأرقام' }).click();
  await close.getByLabel(/^المبلغ اللي اتعدّ/).fill('2890');
  await expect(close.getByRole('button', { name: 'قفل الخزنة' })).toBeEnabled();
});

test('drawer: the desk pays cash from the drawer (never more than is in it) and voids it before the close; after the close it can\'t void a receipt', async ({ page }) => {
  await page.goto('/dev/screens/drawer?as=staff');
  await expect(page.getByLabel('الفرع', { exact: true })).toHaveCount(0); // one branch only
  await expect(async () => {
    await page.getByRole('button', { name: 'مصروف من الخزنة' }).click();
    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 1000 });
  }).toPass();
  const form = page.getByRole('dialog', { name: 'مصروف من الخزنة' });
  await form.getByLabel(/^المبلغ/).fill('5000');
  await form.getByLabel(/^الوصف/).fill('كراسي');
  await form.getByRole('button', { name: 'حفظ المصروف' }).click();
  await expect(form.getByText(/الخزنة فيها 2,890/)).toBeVisible();
  await form.getByLabel(/^المبلغ/).fill('50');
  await form.getByRole('button', { name: 'حفظ المصروف' }).click();
  await expect(page.getByText('اتسجّل المصروف')).toBeVisible();
  const math = page.getByRole('region', { name: 'حساب الخزنة' });
  await expect(math.getByText('2,840', { exact: false })).toBeVisible();

  await page.getByRole('row', { name: /كراسي/ }).click();
  const detail = page.getByRole('dialog', { name: 'كراسي' });
  await detail.getByRole('button', { name: 'إلغاء المصروف' }).click();
  await detail.getByLabel(/^سبب الإلغاء/).fill('اتسجّل بالغلط');
  await detail.getByRole('button', { name: 'إلغاء المصروف' }).click();
  await expect(page.getByText('اتلغى المصروف')).toBeVisible();
  await expect(math.getByText('2,890', { exact: false }).first()).toBeVisible();

  const close = page.getByRole('region', { name: 'قفل الخزنة' });
  await close.getByLabel(/^المبلغ اللي اتعدّ/).fill('2890');
  await close.getByLabel(/^اتسلّم لصاحب السنتر/).fill('2000');
  await close.getByRole('button', { name: 'قفل الخزنة' }).click();
  await page.getByRole('dialog', { name: /^قفل خزنة/ }).getByRole('button', { name: 'تأكيد القفل' }).click();
  await page.getByRole('link', { name: 'تقرير القفل' }).click();
  await page.getByRole('link', { name: 'NSR-1049' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('NSR-1049');
  await expect(page.getByRole('button', { name: 'إلغاء الإيصال' })).toHaveCount(0);
});

test('expenses: the owner records a transfer (needs its number), filters void ones; the desk sees only its drawer rule', async ({ page }) => {
  await page.goto('/dev/screens/expenses');
  await expect(async () => {
    await page.getByRole('button', { name: 'مصروف جديد' }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 1000 });
  }).toPass();
  const form = page.getByRole('dialog', { name: 'مصروف جديد' });
  await form.getByLabel(/^البند/).selectOption({ label: 'دعاية' });
  await form.getByLabel(/^المبلغ/).fill('750');
  await form.getByLabel(/^الوصف/).fill('بانر على باب السنتر');
  await form.getByLabel('اتدفع كاش من خزنة الفرع النهارده').uncheck();
  await form.getByLabel(/^الطريقة/).selectOption({ label: 'إنستاباي' });
  await form.getByRole('button', { name: 'حفظ المصروف' }).click();
  await expect(form.getByText('اكتب رقم العملية.')).toBeVisible();
  await form.getByLabel(/^رقم العملية/).fill('IP-55120');
  await form.getByRole('button', { name: 'حفظ المصروف' }).click();
  await expect(page.getByRole('row', { name: /بانر على باب السنتر/ })).toBeVisible();
  await page.getByLabel('الحالة').selectOption({ label: 'ملغي' });
  await expect(page.getByRole('row')).toHaveCount(3); // header + the two void ones

  await page.goto('/dev/screens/expenses?as=staff');
  await expect(page.getByText('مصروفات الخزنة بس')).toBeVisible();
  await page.getByRole('row', { name: /أقلام سبورة/ }).click();
  const detail = page.getByRole('dialog', { name: 'أقلام سبورة وورق تصوير' });
  await expect(detail.getByRole('button', { name: 'إلغاء المصروف' })).toHaveCount(0);
  await expect(detail.getByText('السكرتارية بتلغي مصروفاتها', { exact: false })).toBeVisible();
});
