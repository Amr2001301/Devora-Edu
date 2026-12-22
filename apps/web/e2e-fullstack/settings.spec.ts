import { execFileSync } from 'node:child_process';
import { expect, test, type Browser, type Page } from '@playwright/test';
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

const { auth: A, settings: S, common: C, team: T, roles: R } = ar;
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

async function signInFresh(browser: Browser, identifier: string, password: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/login');
  await page.getByLabel(A.identifier).fill(identifier);
  await page.getByRole('textbox', { name: A.password, exact: true }).fill(password);
  await page.getByRole('button', { name: A.signIn }).click();
  return { page, close: () => context.close() };
}

async function expectFirstSignIn(browser: Browser, identifier: string, password: string) {
  const { page, close } = await signInFresh(browser, identifier, password);
  await expect(page.getByRole('heading', { name: A.changeTitle })).toBeVisible();
  await close();
}

async function expectSignInRefused(browser: Browser, identifier: string, password: string) {
  const { page, close } = await signInFresh(browser, identifier, password);
  await expect(page.getByText(err('INVALID_CREDENTIALS'))).toBeVisible();
  await close();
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

  test('students: register, sibling by guardian phone, twin warning, profile edits — all on the real API', async ({ page }) => {
    const ST = ar.students, SD = ar.student;
    await page.getByRole('link', { name: ar.nav.students }).first().click();
    await expect(page).toHaveURL(/\/students$/);
    await expect(page.getByText(ST.emptyTitle)).toBeVisible();

    // First student with a new guardian.
    await page.goto('/students/new');
    await page.getByLabel('اسم الطالب بالكامل').fill('يوسف محمود عبد العزيز');
    await page.getByLabel('المرحلة').selectOption('SECONDARY_3');
    await page.getByLabel('موبايل ولي الأمر').fill('01011112222');
    await page.getByLabel('اسم ولي الأمر').fill('محمود عبد العزيز');
    await page.getByText('ولي الأمر وافق على تسجيل بيانات الطالب في السنتر').click();
    await page.getByRole('button', { name: 'حفظ الطالب' }).click();
    const saved = page.getByRole('status').filter({ hasText: format(SD.savedTitle, { name: 'يوسف محمود عبد العزيز' }) });
    await expect(saved.locator('bdi')).toHaveText('1001');

    // Sibling: the same guardian number is found on the server and linked, not duplicated.
    await page.getByRole('button', { name: SD.another }).click();
    await page.getByLabel('اسم الطالب بالكامل').fill('سلمى محمود عبد العزيز');
    await page.getByLabel('المرحلة').selectOption('PREP_2');
    await page.getByLabel('موبايل ولي الأمر').fill('01011112222');
    await expect(page.getByRole('status').filter({ hasText: 'ولي أمر مسجّل' })).toContainText('يوسف محمود عبد العزيز');
    await page.getByText('ولي الأمر وافق على تسجيل بيانات الطالب في السنتر').click();
    await page.getByRole('button', { name: 'حفظ الطالب' }).click();
    await expect(page.getByRole('status').filter({ hasText: format(SD.savedTitle, { name: 'سلمى محمود عبد العزيز' }) }).locator('bdi')).toHaveText('1002');

    // Twin (same name + same guardian phone): the API warns before saving.
    await page.getByRole('button', { name: SD.another }).click();
    await page.getByLabel('اسم الطالب بالكامل').fill('يوسف  محمود عبد العزيز');
    await page.getByLabel('المرحلة').selectOption('SECONDARY_3');
    await page.getByLabel('موبايل ولي الأمر').fill('01011112222');
    await page.getByText('ولي الأمر وافق على تسجيل بيانات الطالب في السنتر').click();
    await page.getByRole('button', { name: 'حفظ الطالب' }).click();
    const dup = page.getByRole('dialog', { name: SD.dupTitle });
    await expect(dup.getByText('يوسف محمود عبد العزيز')).toBeVisible();
    await dup.getByRole('link', { name: 'افتح ملفه' }).click();
    await expect(page).toHaveURL(/\/students\/[0-9a-f-]{36}$/);

    // Profile: siblings, add + edit + remove a guardian, edit details, drop out and back.
    await expect(page.getByRole('heading', { level: 1, name: 'يوسف محمود عبد العزيز' })).toBeVisible();
    await expect(page.getByRole('link', { name: /سلمى محمود عبد العزيز/ })).toBeVisible();
    await page.getByRole('button', { name: 'ولي أمر', exact: true }).click();
    const add = page.getByRole('dialog', { name: 'إضافة ولي أمر لـيوسف محمود عبد العزيز' });
    await add.getByLabel('موبايل ولي الأمر').fill('01233334444');
    await add.getByLabel('اسم ولي الأمر').fill('هدى السيد');
    await add.getByRole('button', { name: C.save }).click();
    await expect(page.getByText(format(SD.guardianAdded, { name: 'هدى السيد' }))).toBeVisible();

    await page.getByRole('button', { name: format(SD.editGuardian, { name: 'هدى السيد' }) }).click();
    const editG = page.getByRole('dialog', { name: format(SD.editGuardianTitle, { name: 'هدى السيد' }) });
    await editG.getByLabel('اسم ولي الأمر').fill('هدى السيد أحمد');
    await editG.getByRole('button', { name: C.save }).click();
    await expect(page.getByText(format(SD.guardianSaved, { name: 'هدى السيد أحمد' }))).toBeVisible();

    await page.getByRole('button', { name: format(SD.setPrimary, { name: 'هدى السيد أحمد' }) }).click();
    await expect(page.getByRole('listitem').filter({ hasText: 'هدى السيد أحمد' })).toContainText('التواصل الأساسي');
    await page.getByRole('button', { name: 'شيل هدى السيد أحمد من أولياء الأمور' }).click();
    await page.getByRole('dialog', { name: 'شيل هدى السيد أحمد؟' }).getByRole('button', { name: 'شيله' }).click();
    await expect(page.getByText(format(SD.guardianRemoved, { name: 'هدى السيد أحمد' }))).toBeVisible();
    await expect(page.getByRole('listitem').filter({ hasText: 'محمود عبد العزيز' }).filter({ hasText: 'التواصل الأساسي' })).toBeVisible();

    await page.getByRole('button', { name: 'تعديل البيانات' }).click();
    const edit = page.getByRole('dialog', { name: 'تعديل بيانات يوسف محمود عبد العزيز' });
    await edit.getByLabel('المدرسة').fill('مدرسة الأورمان');
    await edit.getByRole('button', { name: C.save }).click();
    await expect(page.getByText('اتحفظت التعديلات')).toBeVisible();

    await page.getByRole('button', { name: 'إيقاف الطالب' }).click();
    await page.getByRole('dialog', { name: 'إيقاف يوسف محمود عبد العزيز؟' }).getByRole('button', { name: 'إيقاف الطالب' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'الطالب ده منقطع' })).toBeVisible();

    // Persisted: reload the profile, then the list counts and the forgiving search.
    await page.reload();
    await expect(page.getByText('مدرسة الأورمان')).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'الطالب ده منقطع' })).toBeVisible();
    await page.getByRole('button', { name: 'إعادة تفعيل' }).click();
    await expect(page.getByText('رجع يوسف محمود عبد العزيز منتظم')).toBeVisible();

    await page.goto('/students');
    const table = page.getByRole('table', { name: ST.title });
    await expect(table.getByRole('row')).toHaveCount(3);
    await page.getByRole('searchbox', { name: 'ابحث بالاسم أو الكود أو الموبايل' }).fill('سلمي');
    await expect(table.getByRole('row')).toHaveCount(2);
    await expect(table.getByRole('row').nth(1)).toContainText('سلمى محمود عبد العزيز');

    // Unknown ids show "not found" (no data from another center can appear here).
    await page.goto('/students/00000000-0000-4000-8000-000000000000');
    await expect(page.getByText(SD.notFoundTitle)).toBeVisible();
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

  test('team: add a member, change roles, pause and reactivate, reset the password', async ({ page, browser }) => {
    await page.goto('/settings?tab=team');
    const table = page.getByRole('table', { name: T.caption });
    const self = table.getByRole('row', { name: /أحمد سمير/ });
    await expect(self.getByText(T.you)).toBeVisible();
    await expect(self.getByRole('button')).toHaveCount(0);

    // Add a secretary: the API returns a one-time password, shown once.
    const email = `staff-${run}@center.test`;
    await page.getByRole('button', { name: T.invite }).click();
    let dialog = page.getByRole('dialog', { name: T.inviteTitle });
    await dialog.getByLabel(T.name).fill('منى خالد');
    await dialog.getByLabel(T.contact).fill(email);
    await dialog.getByText(R.STAFF, { exact: true }).click();
    await dialog.getByRole('button', { name: T.invite }).click();
    let pw = page.getByRole('dialog', { name: format(T.passwordTitle, { name: 'منى خالد' }) });
    await expect(pw.getByText(email)).toBeVisible();
    const first = (await pw.locator('code').innerText()).trim();
    expect(first.length).toBeGreaterThanOrEqual(10);
    await pw.getByRole('button', { name: T.done }).click();
    const row = table.getByRole('row', { name: /منى خالد/ });
    await expect(row.getByText(R.STAFF)).toBeVisible();

    // The password really works: first sign-in asks for a new password.
    await expectFirstSignIn(browser, email, first);

    // Roles: add accountant — persisted on the server.
    await page.getByRole('button', { name: format(T.actionsFor, { action: T.edit, name: 'منى خالد' }) }).click();
    dialog = page.getByRole('dialog', { name: format(T.editTitle, { name: 'منى خالد' }) });
    await dialog.getByText(R.ACCOUNTANT, { exact: true }).click();
    await dialog.getByRole('button', { name: C.save }).click();
    await expect(page.getByText(format(T.saved, { name: 'منى خالد' }))).toBeVisible();
    await page.reload();
    await expect(row.getByText(R.ACCOUNTANT)).toBeVisible();

    // Pause, then reactivate.
    await page.getByRole('button', { name: format(T.actionsFor, { action: T.deactivate, name: 'منى خالد' }) }).click();
    await page.getByRole('dialog', { name: format(T.deactivateTitle, { name: 'منى خالد' }) }).getByRole('button', { name: T.deactivate, exact: true }).click();
    await expect(page.getByText(format(T.deactivated, { name: 'منى خالد' }))).toBeVisible();
    await expect(row.getByText(T.inactive).first()).toBeVisible();
    await page.getByRole('button', { name: format(T.actionsFor, { action: T.activate, name: 'منى خالد' }) }).click();
    await expect(page.getByText(format(T.activated, { name: 'منى خالد' }))).toBeVisible();
    await expect(row.getByText(T.active)).toBeVisible();

    // Reset: a new one-time password replaces the old one.
    await page.getByRole('button', { name: format(T.actionsFor, { action: T.resetPassword, name: 'منى خالد' }) }).click();
    await page.getByRole('dialog', { name: format(T.resetTitle, { name: 'منى خالد' }) }).getByRole('button', { name: T.resetConfirm }).click();
    pw = page.getByRole('dialog', { name: format(T.passwordTitle, { name: 'منى خالد' }) });
    const second = (await pw.locator('code').innerText()).trim();
    expect(second).not.toBe(first);
    await pw.getByRole('button', { name: T.done }).click();
    await expectFirstSignIn(browser, email, second);
    await expectSignInRefused(browser, email, first);
  });

  test('groups: create with a live clash check, enroll from both sides, pause — and a teacher sees it read-only', async ({ page, browser }) => {
    const G = ar.group, GS = ar.groups, SD = ar.student;
    /** Same-origin call through the BFF, as the signed-in owner. */
    const bff = <T,>(path: string, method = 'GET', body?: unknown) => page.evaluate(async ({ path, method, body }) => {
      const res = await fetch(`/api/v1/${path}`, { method, headers: { 'Content-Type': 'application/json', 'X-Devora-Request': '1' }, body: body ? JSON.stringify(body) : undefined });
      return { status: res.status, data: await res.json().catch(() => null) };
    }, { path, method, body }) as Promise<{ status: number; data: T }>;

    const branches = await bff<{ id: string; name: string }[]>('branches');
    const main = branches.data.find((b) => b.name === 'الفرع الرئيسي')!;
    expect((await bff('rooms', 'POST', { branchId: main.id, name: 'قاعة المجموعات', capacity: 20 })).status).toBe(201);
    const teacherEmail = `teacher-${run}@center.test`;
    const teacher = await bff<{ temporaryPassword: string }>('members', 'POST', { name: 'سامح جرجس', email: teacherEmail, roles: ['TEACHER'], allBranches: true });
    expect(teacher.status).toBe(201);

    await page.getByRole('link', { name: ar.nav.groups }).first().click();
    await expect(page).toHaveURL(/\/groups$/);
    await expect(page.getByText(GS.emptyTitle)).toBeVisible();

    // First group.
    await page.getByRole('link', { name: GS.new }).first().click();
    await expect(page).toHaveURL(/\/groups\/new$/);
    await page.getByLabel(/^المادة/).fill('فيزياء');
    await page.getByLabel(/^المرحلة/).selectOption('SECONDARY_3');
    await page.getByLabel(/^المدرس/).selectOption({ label: 'سامح جرجس' });
    await page.getByLabel(/^اليوم/).selectOption({ label: 'السبت' });
    await page.getByRole('textbox', { name: 'من', exact: true }).fill('16:00');
    await page.getByLabel(/^لحد/).fill('17:30');
    await page.getByLabel(/^القاعة/).selectOption({ label: 'قاعة المجموعات (20)' });
    await page.getByLabel(/^اسم المجموعة/).fill('فيزياء 3ث — السبت 4م');
    await page.getByLabel(/^أقصى عدد طلاب/).fill('2');
    await page.getByRole('button', { name: G.save }).click();
    await expect(page).toHaveURL(/\/groups\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('heading', { level: 1, name: 'فيزياء 3ث — السبت 4م' })).toBeVisible();
    const firstUrl = page.url();

    // Second group: same room and time is caught while typing, a free time saves.
    await page.goto('/groups/new');
    await page.getByLabel(/^المادة/).fill('كيمياء');
    await page.getByLabel(/^المرحلة/).selectOption('PREP_2');
    await page.getByLabel(/^المدرس/).selectOption({ label: 'سامح جرجس' });
    await page.getByLabel(/^اليوم/).selectOption({ label: 'السبت' });
    await page.getByRole('textbox', { name: 'من', exact: true }).fill('17:00');
    await page.getByLabel(/^لحد/).fill('18:00');
    await page.getByLabel(/^القاعة/).selectOption({ label: 'قاعة المجموعات (20)' });
    await expect(page.getByText(/قاعة المجموعات محجوزة لـ"فيزياء 3ث — السبت 4م"/)).toBeVisible();
    await page.getByRole('textbox', { name: 'من', exact: true }).fill('18:00');
    await page.getByLabel(/^لحد/).fill('19:00');
    await expect(page.getByText(/^القاعة والمدرس فاضيين ·/)).toBeVisible();
    await page.getByLabel(/^اسم المجموعة/).fill('كيمياء 2ع — السبت 6م');
    await page.getByLabel(/^أقصى عدد طلاب/).fill('10');
    await page.getByRole('button', { name: G.save }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'كيمياء 2ع — السبت 6م' })).toBeVisible();
    const secondUrl = page.url();

    // Enroll from the group page.
    await page.goto(firstUrl);
    await page.getByRole('button', { name: G.addStudent }).click();
    const add = page.getByRole('dialog', { name: format(G.addStudentTitle, { name: 'فيزياء 3ث — السبت 4م' }) });
    await add.getByRole('searchbox').fill('سلمي');
    await add.getByRole('button', { name: `${G.add} سلمى محمود عبد العزيز` }).click();
    await expect(page.getByText(format(G.enrolled, { name: 'سلمى محمود عبد العزيز' }))).toBeVisible();

    // The student's profile lists it; join the other group from there and leave the first.
    await page.getByRole('link', { name: 'سلمى محمود عبد العزيز' }).click();
    await expect(page).toHaveURL(/\/students\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('link', { name: 'فيزياء 3ث — السبت 4م', exact: true })).toBeVisible();
    await page.getByRole('button', { name: SD.joinGroup }).click();
    const join = page.getByRole('dialog', { name: format(SD.joinTitle, { name: 'سلمى محمود عبد العزيز' }) });
    await join.getByRole('button', { name: `${SD.join} كيمياء 2ع — السبت 6م` }).click();
    await expect(page.getByText(format(SD.joinedGroup, { name: 'كيمياء 2ع — السبت 6م' }))).toBeVisible();
    await page.getByRole('button', { name: format(SD.leaveGroup, { name: 'فيزياء 3ث — السبت 4م' }) }).click();
    await page.getByRole('dialog', { name: format(SD.leaveTitle, { name: 'فيزياء 3ث — السبت 4م' }) }).getByRole('button', { name: G.removeConfirm }).click();
    await expect(page.getByText(format(SD.leftGroup, { name: 'فيزياء 3ث — السبت 4م' }))).toBeVisible();
    await page.reload();
    await expect(page.getByRole('link', { name: 'كيمياء 2ع — السبت 6م', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'فيزياء 3ث — السبت 4م', exact: true })).toHaveCount(0);

    // Pause the second group: it moves to the paused tab.
    await page.goto(secondUrl);
    await page.getByRole('button', { name: G.deactivate }).click();
    await page.getByRole('dialog', { name: format(G.deactivateTitle, { name: 'كيمياء 2ع — السبت 6م' }) }).getByRole('button', { name: G.deactivate }).click();
    await expect(page.getByText(format(G.deactivated, { name: 'كيمياء 2ع — السبت 6م' }))).toBeVisible();
    await page.goto('/groups');
    await page.getByRole('tab', { name: new RegExp(GS.tabInactive) }).click();
    await expect(page.getByRole('link', { name: /كيمياء 2ع — السبت 6م/ })).toBeVisible();

    // The weekly schedule shows the active group.
    await page.goto('/groups/schedule');
    await expect(page.getByRole('heading', { level: 1, name: ar.schedule.title })).toBeVisible();
    await expect(page.getByRole('link', { name: /فيزياء 3ث — السبت 4م/ }).first()).toBeAttached();

    // The teacher: first sign-in, then their groups read-only (no create, no edit, no add).
    const ctx = await browser.newContext();
    const tp = await ctx.newPage();
    await tp.goto('/login?next=/groups');
    await tp.getByLabel(A.identifier).fill(teacherEmail);
    await tp.getByRole('textbox', { name: A.password, exact: true }).fill(teacher.data.temporaryPassword);
    await tp.getByRole('button', { name: A.signIn }).click();
    const teacherPassword = `TeacherPass${run}9`;
    await tp.getByRole('textbox', { name: A.currentPassword, exact: true }).fill(teacher.data.temporaryPassword);
    await tp.getByRole('textbox', { name: A.newPassword, exact: true }).fill(teacherPassword);
    await tp.getByRole('textbox', { name: A.confirmPassword, exact: true }).fill(teacherPassword);
    await tp.getByRole('button', { name: A.changeSubmit }).click();
    await expect(tp).toHaveURL(/\/groups$/);
    await expect(tp.getByRole('link', { name: GS.new })).toHaveCount(0);
    await tp.getByRole('link', { name: /فيزياء 3ث — السبت 4م/ }).click();
    await expect(tp.getByText(G.teacherView)).toBeVisible();
    await expect(tp.getByRole('button', { name: G.addStudent })).toHaveCount(0);
    await expect(tp.getByRole('link', { name: G.edit })).toHaveCount(0);
    // Writes are refused by the API itself, not only hidden.
    const refused = await tp.evaluate(async (url) => (await fetch(`/api/v1/groups/${url.split('/').pop()}/deactivate`, { method: 'POST', headers: { 'X-Devora-Request': '1' } })).status, firstUrl);
    expect(refused).toBe(403);
    await ctx.close();
  });

  test('attendance: today\'s session, all present + an absence with its alert, a guest by code, the student month and the alert delay', async ({ page }) => {
    const AT = ar.attendance;
    const bff = <T,>(path: string, method = 'GET', body?: unknown) => page.evaluate(async ({ path, method, body }) => {
      const res = await fetch(`/api/v1/${path}`, { method, headers: { 'Content-Type': 'application/json', 'X-Devora-Request': '1' }, body: body ? JSON.stringify(body) : undefined });
      return { status: res.status, data: await res.json().catch(() => null) };
    }, { path, method, body }) as Promise<{ status: number; data: T }>;

    // A group that meets today (center time), with two students; a third one comes as a guest.
    const branches = await bff<{ id: string; name: string }[]>('branches');
    const main = branches.data.find((b) => b.name === 'الفرع الرئيسي')!;
    const rooms = await bff<{ id: string; name: string; branchId: string; active: boolean }[]>('rooms');
    const room = rooms.data.find((r) => r.name === 'قاعة المجموعات' && r.branchId === main.id)!;
    const members = await bff<{ id: string; roles: string[]; active: boolean }[]>('members');
    const teacher = members.data.find((m) => m.active && m.roles.includes('TEACHER'))!;
    const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'Africa/Cairo' }).format(new Date()));
    const groupName = 'رياضيات 3ث — مجموعة الصبح';
    const group = await bff<{ id: string }>('groups', 'POST', {
      name: groupName, subject: 'رياضيات', grade: 'SECONDARY_3', capacity: 10, branchId: main.id, teacherId: teacher.id,
      slots: [{ weekday, startMin: 8 * 60, endMin: 9 * 60, roomId: room.id }],
    });
    expect(group.status).toBe(201);
    const student = async (name: string, phone: string) => {
      const r = await bff<{ id: string; code: number }>('students', 'POST', {
        name, grade: 'SECONDARY_3', branchId: main.id, consent: true, guardians: [{ name: `ولي أمر ${name}`, phone, relation: 'MOTHER' }],
      });
      expect(r.status).toBe(201);
      return r.data;
    };
    const absentee = await student('كريم حسن الشاذلي', '01020003001');
    const present = await student('نور حسن الشاذلي', '01020003002');
    const guest = await student('مازن طارق فؤاد', '01020003003');
    for (const s of [absentee, present]) expect((await bff(`groups/${group.data.id}/students`, 'POST', { studentId: s.id })).status).toBe(201);

    // The day: the group is listed; open its sheet.
    await page.getByRole('link', { name: ar.nav.attendance }).first().click();
    await expect(page).toHaveURL(/\/attendance$/);
    const card = page.getByRole('article', { name: groupName });
    await card.getByRole('link', { name: AT.take }).click();
    await expect(page).toHaveURL(new RegExp(`/attendance/${group.data.id}\\?date=\\d{4}-\\d{2}-\\d{2}&start=480`));
    await expect(page.getByRole('heading', { level: 1, name: groupName })).toBeVisible();

    // All present, one exception by keyboard, save.
    await page.getByRole('button', { name: AT.markAllPresent }).click();
    const rows = page.getByRole('list', { name: AT.roster }).locator('[tabindex="0"]');
    const absentRow = rows.filter({ hasText: 'كريم حسن الشاذلي' });
    await absentRow.focus();
    await page.keyboard.press('a');
    await expect(absentRow).toHaveAttribute('aria-label', /غائب/);
    await page.getByRole('complementary').getByRole('button', { name: format(AT.saveCount, { count: '2' }) }).click();
    await expect(page.getByRole('status').filter({ hasText: AT.saved })).toBeVisible();
    await expect(absentRow).toContainText('الإشعار هيتبعت');

    // A guest by code: refused at first (not in the group), then marked as a guest.
    const code = page.getByLabel(AT.byCode);
    await code.fill(String(guest.code));
    await code.press('Enter');
    await expect(page.getByText(format(AT.notInGroupNamed, { name: 'مازن طارق فؤاد' }))).toBeVisible();
    await page.getByRole('button', { name: AT.addAsGuest }).click();
    await expect(page.getByText(format(AT.addedGuest, { name: 'مازن طارق فؤاد' }))).toBeVisible();

    // It all persisted.
    await page.reload();
    await expect(rows).toHaveCount(3);
    await expect(rows.filter({ hasText: 'كريم حسن الشاذلي' })).toHaveAttribute('aria-label', /غائب/);
    await expect(rows.filter({ hasText: 'كريم حسن الشاذلي' })).toContainText('الإشعار هيتبعت');
    await expect(rows.filter({ hasText: 'نور حسن الشاذلي' })).toHaveAttribute('aria-label', /حاضر/);
    await expect(rows.filter({ hasText: 'مازن طارق فؤاد' })).toContainText(AT.guest);

    // Correcting the absence before the alert goes out cancels it.
    await rows.filter({ hasText: 'كريم حسن الشاذلي' }).focus();
    await page.keyboard.press('l');
    await page.getByRole('complementary').getByRole('button', { name: format(AT.saveCount, { count: '1' }) }).click();
    await expect(rows.filter({ hasText: 'كريم حسن الشاذلي' })).toContainText(AT.noticeCancelled);

    // The day card now shows the counts.
    await page.getByRole('link', { name: ar.nav.attendance }).first().click();
    await expect(page.getByRole('article', { name: groupName })).toContainText(format(AT.attendedOf, { present: '3', total: '3' }));

    // The student's month.
    await page.goto(`/students/${absentee.id}`);
    const month = page.getByRole('region', { name: ar.nav.attendance });
    await expect(month).toContainText(format(AT.monthLine, { count: '1' }));
    await expect(month.getByRole('link', { name: groupName })).toBeVisible();

    // The owner sets the absence alert delay; it persists.
    await page.goto('/settings?tab=general');
    const delay = page.getByLabel(ar.settings.absenceDelay);
    await expect(delay).toHaveValue('15');
    await delay.fill('30');
    await page.getByRole('button', { name: S.saveChanges }).click();
    await expect(page.getByRole('status').filter({ hasText: S.saved })).toBeVisible();
    await page.reload();
    await expect(page.getByLabel(ar.settings.absenceDelay)).toHaveValue('30');
  });

  test('fees: price a group, enroll, collect (cash, then a wallet by code), print, void, export — all on the real API', async ({ page }) => {
    const FN = ar.finance, G = ar.group;
    const bff = <T,>(path: string, method = 'GET', body?: unknown) => page.evaluate(async ({ path, method, body }) => {
      const res = await fetch(`/api/v1/${path}`, { method, headers: { 'Content-Type': 'application/json', 'X-Devora-Request': '1' }, body: body ? JSON.stringify(body) : undefined });
      return { status: res.status, data: await res.json().catch(() => null) };
    }, { path, method, body }) as Promise<{ status: number; data: T }>;

    // A group to price, and a student to enroll once it has a price.
    const branches = await bff<{ id: string; name: string }[]>('branches');
    const main = branches.data.find((b) => b.name === 'الفرع الرئيسي')!;
    const rooms = await bff<{ id: string; name: string; branchId: string }[]>('rooms');
    const room = rooms.data.find((r) => r.name === 'قاعة المجموعات' && r.branchId === main.id)!;
    const members = await bff<{ id: string; roles: string[]; active: boolean }[]>('members');
    const teacher = members.data.find((m) => m.active && m.roles.includes('TEACHER'))!;
    const groupName = 'عربي 3ث — مجموعة الأحد';
    const group = await bff<{ id: string }>('groups', 'POST', {
      name: groupName, subject: 'عربي', grade: 'SECONDARY_3', capacity: 10, branchId: main.id, teacherId: teacher.id,
      slots: [{ weekday: 0, startMin: 20 * 60, endMin: 21 * 60, roomId: room.id }],
    });
    expect(group.status).toBe(201);
    const student = await bff<{ id: string; code: number }>('students', 'POST', {
      name: 'هنا وليد السيد', grade: 'SECONDARY_3', branchId: main.id, consent: true, guardians: [{ name: 'وليد السيد', phone: '01020004001', relation: 'FATHER' }],
    });
    expect(student.status).toBe(201);

    // The price is set in the real group form and shows on the group page.
    await page.goto(`/groups/${group.data.id}/edit`);
    await page.getByRole('radio', { name: new RegExp(`^${FN.feeMONTHLY}`) }).check();
    await page.getByRole('button', { name: G.saveChanges }).click();
    await expect(page.getByText(FN.feeRequired)).toBeVisible();
    await page.getByLabel(new RegExp(`^${FN.feeAmountMONTHLY}`)).fill('300');
    await page.getByRole('button', { name: G.saveChanges }).click();
    await expect(page).toHaveURL(new RegExp(`/groups/${group.data.id}$`));
    await expect(page.getByRole('heading', { level: 1, name: groupName })).toBeVisible();
    await expect(page.getByText(/300\s*ج\.م/).first()).toBeVisible();

    // Enrolling owes this month; the profile shows it and leads to collecting.
    expect((await bff(`groups/${group.data.id}/students`, 'POST', { studentId: student.data.id })).status).toBe(201);
    await page.goto(`/students/${student.data.id}`);
    const fees = page.getByRole('region', { name: FN.profileTitle });
    await expect(fees).toContainText(/300\s*ج\.م/);
    await fees.getByRole('link', { name: ar.money.collect }).click();
    await expect(page).toHaveURL(new RegExp(`/collect\\?student=${student.data.id}$`));
    await expect(page.getByRole('heading', { name: 'هنا وليد السيد' })).toBeVisible();

    // A partial cash payment, confirmed, then its receipt.
    const amount = page.getByLabel(FN.payAmount);
    await expect(amount).toHaveValue('300');
    await amount.fill('100');
    await page.getByRole('button', { name: /^تحصيل / }).last().click();
    await page.getByRole('dialog').getByRole('button', { name: C.confirm }).click();
    await expect(page.getByRole('heading', { name: /^اتحصّل 100/ })).toBeVisible();
    await expect(amount).toHaveValue('200');

    // The rest by wallet, finding the student by code + Enter.
    await page.getByRole('button', { name: FN.next }).click();
    const search = page.getByRole('searchbox', { name: FN.findStudent });
    await search.fill(String(student.data.code));
    await search.press('Enter');
    await expect(page.getByRole('heading', { name: 'هنا وليد السيد' })).toBeVisible();
    await page.getByRole('radio', { name: FN.methodWALLET }).check({ force: true });
    await page.getByLabel(new RegExp(`^${FN.reference}`)).fill('VF-55102');
    await page.getByRole('button', { name: /^تحصيل / }).last().click();
    await page.getByRole('dialog').getByRole('button', { name: C.confirm }).click();
    await expect(page.getByRole('heading', { name: /^اتحصّل 200/ })).toBeVisible();
    await page.getByRole('link', { name: FN.print }).click();
    await expect(page).toHaveURL(/\/receipts\/[0-9a-f-]{36}\?print=1$/);
    await expect(page.getByText('VF-55102')).toBeVisible();

    // Today's receipts: both, 300 collected, 100 cash, 200 digital.
    await page.goto('/receipts');
    await expect(page.getByRole('row').filter({ hasText: 'هنا وليد السيد' })).toHaveCount(2);
    await expect(page.locator('dl').getByText(/300\s*ج\.م/).first()).toBeVisible();

    // Void the cash one (the owner may), with a reason; it stays listed, marked, and is no longer counted.
    await page.getByRole('row').filter({ hasText: 'هنا وليد السيد' }).filter({ hasText: 'كاش' }).getByRole('link').first().click();
    await page.getByRole('button', { name: FN.voidCta }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel(new RegExp(`^${ar.money.voidReason}`)).fill('اتسجّل بالغلط');
    await dialog.getByRole('button', { name: FN.voidCta }).click();
    await expect(page.getByText(FN.voidedBanner)).toBeVisible();
    await page.reload();
    await expect(page.getByText(FN.voidedBanner)).toBeVisible();
    await expect(page.getByText('اتسجّل بالغلط', { exact: false })).toBeVisible();

    // The student owes the 100 again.
    const dues = await bff<{ totals: { due: number } }>(`finance/students/${student.data.id}/dues`);
    expect(dues.data.totals.due).toBe(10000);

    // Export goes through the API (which audits it) and downloads a file with both receipts.
    await page.goto('/receipts');
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: C.export }).click();
    const file = await (await download).path();
    const csv = (await import('node:fs')).readFileSync(file!, 'utf8');
    expect(csv.split('\n').filter((l) => l.includes('هنا وليد السيد'))).toHaveLength(2);
    expect(csv).toContain('VF-55102');

    // Nothing is overdue yet (this month is due today).
    await page.getByRole('link', { name: ar.nav.overdue }).first().click();
    await expect(page).toHaveURL(/\/overdue$/);
    await expect(page.getByText(FN.emptyOverdue)).toBeVisible();
  });

  test('the BFF refuses cross-site and non-allow-listed calls', async ({ page, request }) => {
    // Same browser session, but without the custom header → refused (CSRF).
    const noHeader = await page.evaluate(() => fetch('/api/v1/branches', { method: 'POST', body: '{"name":"x y"}' }).then((r) => r.status));
    expect(noHeader).toBe(403);
    const deleteNoHeader = await page.evaluate(() =>
      fetch('/api/v1/students/00000000-0000-4000-8000-000000000000/guardians/00000000-0000-4000-8000-000000000001', { method: 'DELETE' }).then((r) => r.status));
    expect(deleteNoHeader).toBe(403);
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
