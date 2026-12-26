import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from '@playwright/test';
import { DEVICES, LOCALES, SCREENS, THEMES, setPrefs } from './helpers';

/**
 * Review screenshots: every wireframe × ar/en × light/dark × desktop/mobile, plus extra states
 * and 1.6× text on the parent app. Run with `pnpm --filter @devora/web screens`.
 */
const OUT = join(__dirname, '..', '..', '..', 'docs', 'wireframes', 'screenshots');
test.skip(!process.env.SCREENSHOTS, 'set SCREENSHOTS=1');
test.describe.configure({ mode: 'parallel' });

// Sub-screens reviewed in all 8 combos too: [file prefix, path].
const VARIANTS: [string, string][] = [...SCREENS.map((s): [string, string] => [s, s]), ['settings-team', 'settings?tab=team'], ['student-profile', 'students/s1'], ['student-new', 'students/new'], ['groups', 'groups'], ['group-schedule', 'groups/schedule'], ['group-new', 'groups/new'], ['group', 'groups/g1'], ['attendance-sheet', 'attendance/g4?date=2026-12-21&start=900'], ['attendance-take', 'attendance/g5?date=2026-12-21&start=1020'], ['collect-student', 'collect?student=s1'], ['receipts', 'receipts'], ['receipt', 'receipts/r-b1-1050'], ['overdue', 'overdue'], ['drawer', 'drawer'], ['drawer-closes', 'drawer/closes'], ['drawer-close', 'drawer/closes/dc-b1-5'], ['expenses', 'expenses']];

for (const [screen, path] of VARIANTS) {
  for (const locale of LOCALES) {
    for (const theme of THEMES) {
      for (const [device, viewport] of Object.entries(DEVICES)) {
        test(`${screen}-${locale}-${theme}-${device}`, async ({ page, context, baseURL }) => {
          mkdirSync(OUT, { recursive: true });
          await setPrefs(context, baseURL!, locale, theme);
          await page.setViewportSize(viewport);
          await page.goto(`/dev/screens/${path}`);
          await page.waitForLoadState('networkidle');
          await page.screenshot({ path: join(OUT, `${screen}-${locale}-${theme}-${device}.png`), fullPage: device === 'desktop' });
        });
      }
    }
  }
}

const EXTRA: [string, string][] = [
  ['today-empty', '/dev/screens/today?state=empty'],
  ['today-loading', '/dev/screens/today?state=loading'],
  ['students-empty', '/dev/screens/students?state=empty'],
  ['students-error', '/dev/screens/students?state=error'],
  ['attendance-offline', '/dev/screens/attendance/g5?date=2026-12-21&start=1020&offline=1'],
  ['attendance-day-past', '/dev/screens/attendance?date=2026-12-20&as=staff'],
  ['attendance-day-future', '/dev/screens/attendance?date=2026-12-22'],
  ['attendance-day-empty', '/dev/screens/attendance?state=empty'],
  ['attendance-day-loading', '/dev/screens/attendance?state=loading'],
  ['attendance-day-teacher', '/dev/screens/attendance?as=teacher'],
  ['attendance-locked', '/dev/screens/attendance/g3?date=2026-12-20&start=1080&as=staff'],
  ['attendance-owner-past', '/dev/screens/attendance/g3?date=2026-12-20&start=1080'],
  ['attendance-notfound', '/dev/screens/attendance/g9?date=2026-12-21&start=900'],
  ['collect-nothing-due', '/dev/screens/collect?state=empty'],
  ['collect-staff', '/dev/screens/collect?student=s1&as=staff'],
  ['receipts-empty', '/dev/screens/receipts?state=empty'],
  ['receipts-error', '/dev/screens/receipts?state=error'],
  ['receipts-staff', '/dev/screens/receipts?as=staff'],
  ['receipt-valid-staff', '/dev/screens/receipts/r-b1-1049?as=staff'],
  ['receipt-old-staff', '/dev/screens/receipts/r-b1-1045?as=staff'],
  ['receipts-month', '/dev/screens/receipts?from=2026-12-01&to=2026-12-21'],
  ['overdue-empty', '/dev/screens/overdue?state=empty'],
  ['overdue-loading', '/dev/screens/overdue?state=loading'],
  ['overdue-staff', '/dev/screens/overdue?as=staff'],
  ['drawer-empty', '/dev/screens/drawer?state=empty'],
  ['drawer-loading', '/dev/screens/drawer?state=loading'],
  ['drawer-error', '/dev/screens/drawer?state=error'],
  ['drawer-staff', '/dev/screens/drawer?as=staff'],
  ['drawer-b2', '/dev/screens/drawer?branch=b2'],
  ['drawer-close-reversal', '/dev/screens/drawer/closes/dc-b1-2'],
  ['drawer-close-first', '/dev/screens/drawer/closes/dc-b1-1'],
  ['drawer-close-notfound', '/dev/screens/drawer/closes/dc-b9-1'],
  ['drawer-closes-empty', '/dev/screens/drawer/closes?state=empty'],
  ['drawer-closes-staff', '/dev/screens/drawer/closes?as=staff'],
  ['expenses-empty', '/dev/screens/expenses?state=empty'],
  ['expenses-error', '/dev/screens/expenses?state=error'],
  ['expenses-staff', '/dev/screens/expenses?as=staff'],
  ['login-error', '/dev/screens/login?state=error'],
  ['settings-center', '/dev/screens/settings?tab=general'],
  ['settings-plan', '/dev/screens/settings?tab=plan'],
  ['settings-limit', '/dev/screens/settings?state=limit'],
  ['settings-single-empty', '/dev/screens/settings?state=empty'],
  ['settings-loading', '/dev/screens/settings?state=loading'],
  ['settings-team-solo', '/dev/screens/settings?tab=team&state=solo'],
  ['settings-plan-solo', '/dev/screens/settings?tab=plan&state=solo'],
  ['student-profile-inactive', '/dev/screens/students/s7'],
  ['student-profile-loading', '/dev/screens/students/s1?state=loading'],
  ['student-profile-notfound', '/dev/screens/students/s1?state=notfound'],
  ['groups-empty', '/dev/screens/groups?state=empty'],
  ['groups-loading', '/dev/screens/groups?state=loading'],
  ['group-edit', '/dev/screens/groups/g2/edit'],
  ['group-paused', '/dev/screens/groups/g9'],
  ['group-teacher', '/dev/screens/groups/g2?as=teacher'],
  ['group-notfound', '/dev/screens/groups/g1?state=notfound'],
];
for (const [name, url] of EXTRA) {
  test(`state ${name}`, async ({ page, context, baseURL }) => {
    mkdirSync(OUT, { recursive: true });
    await setPrefs(context, baseURL!, 'ar', 'light');
    await page.setViewportSize(DEVICES.desktop);
    await page.goto(url);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: join(OUT, `state-${name}.png`) });
  });
}

test('parent app at 1.6× text', async ({ page, context, baseURL }) => {
  mkdirSync(OUT, { recursive: true });
  await setPrefs(context, baseURL!, 'ar', 'light');
  await page.setViewportSize(DEVICES.mobile);
  await page.goto('/dev/screens/parent');
  // Stand-in for the OS text-scale test (the Flutter app is tested at 1.6× natively).
  await page.addStyleTag({ content: 'html { zoom: 1.6; }' });
  await page.screenshot({ path: join(OUT, 'state-parent-text-1.6x.png'), fullPage: true });
});

test('team: add-member dialog with validation', async ({ page, context, baseURL }) => {
  mkdirSync(OUT, { recursive: true });
  await setPrefs(context, baseURL!, 'ar', 'light');
  await page.setViewportSize(DEVICES.desktop);
  await page.goto('/dev/screens/settings?tab=team');
  await page.getByRole('button', { name: 'عضو جديد' }).click();
  const dialog = page.getByRole('dialog', { name: 'إضافة عضو للفريق' });
  await dialog.getByLabel('الاسم بالكامل').fill('رنا مصطفى');
  await dialog.getByLabel('البريد أو رقم الموبايل').fill('0100');
  await dialog.getByText('مدرس', { exact: true }).click();
  await dialog.getByText('فروع محددة').click();
  await page.getByRole('button', { name: 'عضو جديد' }).last().click();
  await page.waitForTimeout(300); // let colour transitions settle
  await page.screenshot({ path: join(OUT, 'state-settings-team-invite.png') });
});

test('team: one-time password dialog', async ({ page, context, baseURL }) => {
  mkdirSync(OUT, { recursive: true });
  await setPrefs(context, baseURL!, 'ar', 'light');
  await page.setViewportSize(DEVICES.mobile);
  await page.goto('/dev/screens/settings?tab=team');
  await page.getByRole('button', { name: 'كلمة مرور جديدة — هبة عادل' }).click();
  await page.getByRole('button', { name: 'إنشاء كلمة مرور' }).click();
  await page.getByRole('dialog', { name: 'كلمة المرور المؤقتة لـهبة عادل' }).waitFor();
  await page.screenshot({ path: join(OUT, 'state-settings-team-password-mobile.png') });
});

test('new student: validation, existing guardian, duplicate, saved', async ({ page, context, baseURL }) => {
  mkdirSync(OUT, { recursive: true });
  await setPrefs(context, baseURL!, 'ar', 'light');
  await page.setViewportSize(DEVICES.desktop);
  await page.goto('/dev/screens/students/new');
  await page.getByRole('button', { name: 'حفظ الطالب' }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(OUT, 'state-student-new-errors.png'), fullPage: true });

  // A parent already in the center: the form links them (sibling) instead of asking for a name.
  await page.goto('/dev/screens/students/s1');
  const phone = (await page.getByRole('listitem').filter({ hasText: 'الأب' }).first().locator('bdi').innerText()).trim();
  const name = (await page.getByRole('heading', { level: 1 }).innerText()).trim();
  await page.goto('/dev/screens/students/new');
  await page.getByLabel('اسم الطالب بالكامل').fill(name);
  await page.getByLabel('المرحلة').selectOption('SECONDARY_3');
  await page.getByLabel('موبايل ولي الأمر').fill(phone);
  await page.getByText('ولي أمر مسجّل').waitFor();
  await page.getByText('ولي الأمر وافق على تسجيل بيانات الطالب في السنتر').click();
  await page.screenshot({ path: join(OUT, 'state-student-new-existing-guardian.png'), fullPage: true });
  await page.getByRole('button', { name: 'حفظ الطالب' }).click();
  await page.getByRole('dialog', { name: 'الطالب ده متسجّل قبل كده؟' }).waitFor();
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(OUT, 'state-student-new-duplicate.png') });
  await page.getByRole('button', { name: 'لأ، ده طالب تاني' }).click();
  await page.getByText('ده كود الطالب', { exact: false }).waitFor();
  await page.screenshot({ path: join(OUT, 'state-student-new-saved.png') });
});

test('student profile: add guardian dialog (mobile)', async ({ page, context, baseURL }) => {
  mkdirSync(OUT, { recursive: true });
  await setPrefs(context, baseURL!, 'ar', 'light');
  await page.setViewportSize(DEVICES.mobile);
  await page.goto('/dev/screens/students/s1');
  await page.getByRole('button', { name: 'ولي أمر', exact: true }).click();
  await page.getByRole('dialog').waitFor();
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(OUT, 'state-student-add-guardian-mobile.png') });
});
