import { execFileSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';
import { authenticator } from 'otplib';
import { translateError } from '@devora/shared';
import { ar } from '../src/i18n/ar';
import { format } from '../src/i18n';
import { FULLSTACK } from './env';

/**
 * The real product path, end to end: a platform admin opens a center, the owner signs in for the
 * first time (change password → turn on 2FA), manages branches and rooms through the BFF, and the
 * data survives a reload and a new sign-in. Everything here hits the real API and PostgreSQL.
 */
test.describe.configure({ mode: 'serial' });

const { auth: A, settings: S, common: C } = ar;
const err = (code: Parameters<typeof translateError>[0]) => translateError(code, 'ar');

const run = Date.now().toString(36);
const OWNER_PASSWORD = `OwnerPass${run}9`;
let owner: { email: string; temporaryPassword: string; totpSecret?: string };

async function call<T>(path: string, init: { method?: string; token?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${FULLSTACK.api}${path}`, {
    method: init.method ?? (init.body ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json', ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  if (!res.ok) throw new Error(`${path} → ${res.status} ${await res.text()}`);
  return (res.status === 204 ? null : await res.json()) as T;
}

/** Uses the real seed script, then completes the admin's own first login over the API. */
async function platformAdminToken(): Promise<string> {
  const email = `admin-${run}@devora.test`;
  const out = execFileSync('pnpm', ['--filter', '@devora/api', 'seed:admin', '--', '--email', email, '--name', 'Devora Admin'], {
    env: { ...process.env, DATABASE_URL: FULLSTACK.databaseUrl },
    encoding: 'utf8',
  });
  const temp = /One-time password: (\S+)/.exec(out)?.[1];
  if (!temp) throw new Error(`seed:admin printed no password:\n${out}`);
  const login = await call<{ accessToken: string }>('/auth/login', { body: { identifier: email, password: temp } });
  const token = login.accessToken;
  await call('/auth/change-password', { token, body: { currentPassword: temp, newPassword: `AdminPass${run}9` } });
  const setup = await call<{ secret: string }>('/auth/2fa/setup', { token, method: 'POST' });
  await call('/auth/2fa/enable', { token, body: { code: authenticator.generate(setup.secret) } });
  return token;
}

async function fillOtp(page: Page, code: string) {
  await page.getByLabel(format(A.otpDigit, { n: 1 })).fill(code); // paste-style: one box takes all six digits
}

test.beforeAll(async () => {
  const token = await platformAdminToken();
  const email = `owner-${run}@center.test`;
  const created = await call<{ temporaryPassword: string }>('/platform/centers', {
    token,
    body: { name: 'سنتر النور', slug: `noor-${run}`, ownerName: 'أحمد سمير', ownerEmail: email },
  });
  owner = { email, temporaryPassword: created.temporaryPassword };
});

test('first sign-in: password change and 2FA setup are enforced, then the app opens', async ({ page }) => {
  await page.goto('/settings');
  await expect(page).toHaveURL(/\/login$/);

  await page.getByLabel(A.identifier).fill(owner.email);
  await page.getByRole('textbox', { name: A.password, exact: true }).fill(owner.temporaryPassword);
  await page.getByRole('button', { name: A.signIn }).click();

  await expect(page.getByRole('heading', { name: A.changeTitle })).toBeVisible();
  await page.getByRole('textbox', { name: A.currentPassword, exact: true }).fill(owner.temporaryPassword);
  await page.getByRole('textbox', { name: A.newPassword, exact: true }).fill(OWNER_PASSWORD);
  await page.getByRole('textbox', { name: A.confirmPassword, exact: true }).fill(OWNER_PASSWORD);
  await page.getByRole('button', { name: A.changeSubmit }).click();

  await expect(page.getByRole('heading', { name: A.setupTitle })).toBeVisible();
  await expect(page.getByRole('img', { name: A.qrLabel })).toBeVisible();
  const secret = (await page.locator('code[dir="ltr"]').innerText()).replace(/\s+/g, '');
  owner.totpSecret = secret;
  await fillOtp(page, authenticator.generate(secret));
  await page.getByRole('button', { name: A.enable }).click();

  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole('heading', { name: S.title, level: 1 })).toBeVisible();
  // Tokens stay in httpOnly cookies: page scripts never see them.
  expect(await page.evaluate(() => document.cookie)).not.toMatch(/devora_(at|rt)=/);
});

test.describe('signed in', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(A.identifier).fill(owner.email);
    await page.getByRole('textbox', { name: A.password, exact: true }).fill(OWNER_PASSWORD);
    await page.getByRole('button', { name: A.signIn }).click();
    await expect(page.getByRole('heading', { name: A.otpTitle })).toBeVisible();
    await fillOtp(page, authenticator.generate(owner.totpSecret!));
    await page.getByRole('button', { name: A.verify }).click();
    await expect(page).toHaveURL(/\/settings$/);
  });

  test('branches and rooms: create, validate, edit, limit, deactivate — and it all persists', async ({ page }) => {
    const list = page.getByRole('navigation', { name: S.branchList });
    await expect(list.getByRole('button', { name: /الفرع الرئيسي/ })).toBeVisible();

    // New branch with a phone number.
    await page.getByRole('button', { name: S.newBranch }).click();
    let dialog = page.getByRole('dialog', { name: S.newBranch });
    await dialog.getByLabel(S.branchName).fill('فرع المعادي');
    await dialog.getByLabel(S.branchPhone).fill('0225250000');
    await dialog.getByRole('button', { name: C.save }).click();
    await expect(dialog).toBeHidden();
    const maadi = page.getByRole('region', { name: 'فرع المعادي' });
    await expect(maadi.getByText('0225250000')).toBeVisible();

    // Trial plan = 2 active branches: the third is blocked with an explanation.
    await expect(page.getByRole('button', { name: S.newBranch })).toBeDisabled();
    await expect(page.getByRole('status').filter({ hasText: S.limitTitle })).toBeVisible();

    // Rooms: the API's rules come back translated.
    await maadi.getByRole('button', { name: S.newRoom }).click();
    dialog = page.getByRole('dialog', { name: S.newRoom });
    await dialog.getByLabel(S.roomName).fill('قاعة 1');
    await dialog.getByLabel(S.capacity).fill('40');
    await dialog.getByRole('button', { name: C.save }).click();
    await expect(maadi.getByRole('cell', { name: 'قاعة 1', exact: true })).toBeVisible();

    await maadi.getByRole('button', { name: S.newRoom }).click();
    dialog = page.getByRole('dialog', { name: S.newRoom });
    await dialog.getByLabel(S.roomName).fill('  قاعة   1 ');
    await dialog.getByLabel(S.capacity).fill('20');
    await dialog.getByRole('button', { name: C.save }).click();
    await expect(dialog.getByText(err('NAME_TAKEN'))).toBeVisible();
    await dialog.getByRole('button', { name: C.cancel }).click();

    // Edit: clearing the phone really clears it.
    await maadi.getByRole('button', { name: C.edit, exact: true }).click();
    dialog = page.getByRole('dialog', { name: S.editBranch });
    await dialog.getByLabel(S.branchPhone).fill('');
    await dialog.getByRole('button', { name: C.save }).click();
    await expect(maadi.getByText(S.noPhone)).toBeVisible();

    // Persisted on the server, not just in the page.
    await page.reload();
    await list.getByRole('button', { name: /فرع المعادي/ }).click();
    await expect(maadi.getByRole('cell', { name: 'قاعة 1', exact: true })).toBeVisible();
    await expect(maadi.getByText(S.noPhone)).toBeVisible();

    // Deactivating frees a plan slot.
    await maadi.getByRole('button', { name: S.deactivate, exact: true }).click();
    await page.getByRole('dialog', { name: format(S.deactivateBranch, { name: 'فرع المعادي' }) }).getByRole('button', { name: S.deactivate, exact: true }).click();
    await expect(page.getByText(format(S.deactivated, { name: 'فرع المعادي' }))).toBeVisible();
    await expect(page.getByRole('button', { name: S.newBranch })).toBeEnabled();

    // The last active branch cannot be switched off (API rule, translated).
    await list.getByRole('button', { name: /الفرع الرئيسي/ }).click();
    const main = page.getByRole('region', { name: 'الفرع الرئيسي' });
    await main.getByRole('button', { name: S.deactivate, exact: true }).click();
    await page.getByRole('dialog', { name: format(S.deactivateBranch, { name: 'الفرع الرئيسي' }) }).getByRole('button', { name: S.deactivate, exact: true }).click();
    await expect(page.getByText(err('LAST_ACTIVE_BRANCH'))).toBeVisible();
  });

  test('general: renaming the center updates the shell; sign out ends the session', async ({ page }) => {
    await page.goto('/settings?tab=general');
    const name = page.getByLabel(S.centerName);
    await expect(name).toHaveValue('سنتر النور');
    await name.fill('سنتر النور التعليمي');
    await page.getByRole('region', { name: S.unsaved }).getByRole('button', { name: S.saveChanges }).click();
    await expect(page.getByText(S.saved)).toBeVisible();
    await page.reload();
    await expect(page.getByLabel(S.centerName)).toHaveValue('سنتر النور التعليمي');
    await expect(page.getByText('سنتر النور التعليمي').first()).toBeVisible();

    await page.getByRole('button', { name: A.signOut }).click();
    await expect(page).toHaveURL(/\/login/);
    await page.goto('/settings');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('the BFF refuses cross-site and non-allow-listed calls', async ({ page, request }) => {
    // Same browser session, but without the custom header → refused (CSRF).
    const noHeader = await page.evaluate(() => fetch('/api/v1/branches', { method: 'POST', body: '{"name":"x y"}' }).then((r) => r.status));
    expect(noHeader).toBe(403);
    // A foreign Origin is refused even with the header.
    const cookies = (await page.context().cookies()).map((c) => `${c.name}=${c.value}`).join('; ');
    const foreign = await request.post('/api/v1/branches', {
      headers: { Cookie: cookies, Origin: 'https://evil.example', 'X-Devora-Request': '1', 'Content-Type': 'application/json' },
      data: { name: 'فرع مزيف' },
    });
    expect(foreign.status()).toBe(403);
    // Platform routes are never reachable through the BFF.
    const platform = await page.evaluate(() => fetch('/api/v1/platform/centers', { method: 'POST', headers: { 'X-Devora-Request': '1' } }).then((r) => r.status));
    expect(platform).toBe(404);
  });
});
