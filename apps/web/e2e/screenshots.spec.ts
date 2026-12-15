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

for (const screen of SCREENS) {
  for (const locale of LOCALES) {
    for (const theme of THEMES) {
      for (const [device, viewport] of Object.entries(DEVICES)) {
        test(`${screen}-${locale}-${theme}-${device}`, async ({ page, context, baseURL }) => {
          mkdirSync(OUT, { recursive: true });
          await setPrefs(context, baseURL!, locale, theme);
          await page.setViewportSize(viewport);
          await page.goto(`/dev/screens/${screen}`);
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
  ['attendance-offline', '/dev/screens/attendance?offline=1'],
  ['collect-nothing-due', '/dev/screens/collect?state=empty'],
  ['login-error', '/dev/screens/login?state=error'],
  ['settings-center', '/dev/screens/settings?tab=general'],
  ['settings-plan', '/dev/screens/settings?tab=plan'],
  ['settings-limit', '/dev/screens/settings?state=limit'],
  ['settings-single-empty', '/dev/screens/settings?state=empty'],
  ['settings-loading', '/dev/screens/settings?state=loading'],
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
