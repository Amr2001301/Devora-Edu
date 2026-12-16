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

test('attendance: all present, then keyboard shortcut marks an exception', async ({ page }) => {
  await page.goto('/dev/screens/attendance');
  await page.getByRole('button', { name: 'الكل حاضر' }).click();
  const tile = page.locator('li [tabindex="0"]').first();
  await tile.focus();
  // Arabic shortcut (غ = absent); Playwright has no key code for Arabic letters, so dispatch it.
  await tile.dispatchEvent('keydown', { key: 'غ', bubbles: true });
  await expect(tile).toHaveAttribute('aria-label', /غائب/);
  // Latin shortcut on the next student (L = late).
  const next = page.locator('li [tabindex="0"]').nth(1);
  await next.focus();
  await page.keyboard.press('l');
  await expect(next).toHaveAttribute('aria-label', /متأخر/);
  await page.getByRole('button', { name: 'حفظ الحضور' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'تم تسجيل الحضور' })).toBeVisible();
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
