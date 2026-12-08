import { test, expect, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';

declare const API: {
  get<T = unknown>(route: string, params?: Record<string, string | number>): Promise<T>;
  post<T = unknown>(route: string, data?: Record<string, unknown>): Promise<T>;
};

const adminUser = process.env.CQ_E2E_ADMIN_USER;
const adminPassword = process.env.CQ_E2E_ADMIN_PASSWORD;
const runCode = process.env.CQ_E2E_CODE_EXECUTION === '1';

test('admin → teacher → student → teacher review lifecycle', async ({ page }) => {
  test.skip(!adminUser || !adminPassword, 'Set CQ_E2E_ADMIN_USER and CQ_E2E_ADMIN_PASSWORD for an installed test instance.');

  const tag = randomUUID().replaceAll('-', '').slice(0, 8);
  const classroomName = `E2E Squad ${tag}`;
  const teacherUsername = `e2et_${tag}`;
  const studentUsername = `E2Es_${tag}`;
  const studentRegNo = `CQE2E${tag}`;
  const importedRegNo = `CQI${tag}`;
  const teacherTempPassword = `TempT-${tag}@1`;
  const studentTempPassword = `TempS-${tag}@1`;
  const teacherPassword = `Teacher-${tag}@2`;
  let studentPassword = `Student-${tag}@2`;
  const codingTitle = `Echo Mission ${tag}`;
  const fileTitle = `Portfolio Upload ${tag}`;
  const draftTitle = `Draft Mission ${tag}`;

  async function startLogin(): Promise<void> {
    await page.goto('index.html');
    await page.locator('#press').waitFor({ state: 'visible' });
    await page.locator('#press').click();
    await page.locator('#login-form').waitFor({ state: 'visible' });
  }

  async function chooseRole(role: 'admin' | 'teacher' | 'student'): Promise<void> {
    await page.locator('.role-chips button').filter({ hasText: role.toUpperCase() }).click();
  }

  async function signIn(username: string, password: string, role: 'admin' | 'teacher' | 'student'): Promise<void> {
    await startLogin();
    await chooseRole(role);
    await page.locator('#username').fill(username);
    await page.locator('#password').fill(password);
    await page.locator('#login-btn').click();
    await page.waitForURL(`**/${role}.html`);
    await expect(page.locator('.page-title')).toBeVisible();
  }

  async function changeFirstLoginPassword(current: string, next: string): Promise<void> {
    await expect(page.locator('#fm')).toBeVisible();
    await page.locator('#fm input[name="old_password"]').fill(current);
    await page.locator('#fm input[name="new_password"]').fill(next);
    await page.locator('#fm input[name="again"]').fill(next);
    await page.locator('#fm-btn').click();
    await expect(page.locator('.modal')).toHaveCount(0);
  }

  async function apiGet<T>(route: string, params?: Record<string, string | number>): Promise<T> {
    return page.evaluate(async ({ route, params }) => await API.get(route, params), { route, params });
  }

  async function apiPost<T>(route: string, data: Record<string, unknown>): Promise<T> {
    return page.evaluate(async ({ route, data }) => await API.post(route, data), { route, data });
  }

  async function signOut(): Promise<void> {
    await page.evaluate(async () => {
      try { await API.post('auth/logout'); } catch { /* session may already be gone */ }
    });
  }

  async function cleanup(): Promise<void> {
    try {
      await signOut();
      await signIn(adminUser!, adminPassword!, 'admin');
      const students = await apiGet<{ students: Array<{ id: number }> }>('admin/students', { q: studentUsername });
      for (const student of students.students) await apiPost('admin/user_delete', { id: student.id });
      const imported = await apiGet<{ students: Array<{ id: number }> }>('admin/students', { q: importedRegNo });
      for (const student of imported.students) await apiPost('admin/user_delete', { id: student.id });
      const teachers = await apiGet<{ teachers: Array<{ id: number }> }>('admin/teachers', { q: teacherUsername });
      for (const teacher of teachers.teachers) await apiPost('admin/user_delete', { id: teacher.id });
      const classrooms = await apiGet<{ classrooms: Array<{ id: number; name: string }> }>('common/classrooms');
      const fixtureClass = classrooms.classrooms.find((item) => item.name === classroomName);
      if (fixtureClass) await apiPost('admin/classroom_delete', { id: fixtureClass.id });
    } catch {
      // Keep the original assertion or application failure visible. The unique fixture names
      // make any leftover rows easy to identify and remove from the disposable test database.
    }
  }

  try {
    await test.step('Admin login rejects bad credentials and the wrong role', async () => {
      await startLogin();
      await chooseRole('admin');
      await page.locator('#username').fill(adminUser!);
      await page.locator('#password').fill('Definitely-wrong-password');
      await page.locator('#login-btn').click();
      await expect(page.locator('#login-err')).toContainText('Wrong username or password');

      await chooseRole('student');
      await page.locator('#password').fill(adminPassword!);
      await page.locator('#login-btn').click();
      await expect(page.locator('#login-err')).toContainText('Pick the ADMIN tab');

      await chooseRole('admin');
      await page.locator('#password').fill(adminPassword!);
      await page.locator('#login-btn').click();
      await page.waitForURL('**/admin.html');
      await expect(page.locator('.page-title')).toContainText('Admin Control Center');
    });

    await test.step('Admin creates an isolated classroom, teacher, and student', async () => {
      await page.locator('.sidebar .nav a[href="classrooms.html"]').click();
      await page.locator('#new-c').click();
      await page.locator('#fm input[name="name"]').fill(classroomName);
      await page.locator('#fm input[name="year_label"]').fill('E2E');
      await page.locator('#fm input[name="department"]').fill('Testing');
      await page.locator('#fm-btn').click();
      await expect(page.locator('.modal')).toHaveCount(0);
      await expect(page.locator('tbody tr').filter({ hasText: classroomName })).toBeVisible();
      await page.locator('.sidebar .nav a[href="teachers.html"]').click();
      await page.locator('#new-t').click();
      await page.locator('#fm input[name="name"]').fill(`E2E Teacher ${tag}`);
      await page.locator('#fm input[name="username"]').fill(teacherUsername);
      await page.locator('#fm input[name="email"]').fill(`${teacherUsername}@example.test`);
      await page.locator('#fm input[name="department"]').fill('Testing');
      await page.locator('#fm input[name="password"]').fill(teacherTempPassword);
      await page.locator('#fm .checks label').filter({ hasText: classroomName }).locator('input').check();
      await page.locator('#fm-btn').click();
      await expect(page.locator('.secret b').nth(0)).toHaveText(teacherUsername);
      await page.locator('.modal .x').click();
      await expect(page.locator('tbody tr').filter({ hasText: teacherUsername })).toBeVisible();

      await page.locator('.sidebar .nav a[href="students.html"]').click();
      await page.locator('#new-s').click();
      await page.locator('#fm input[name="name"]').fill(`E2E Student ${tag}`);
      await page.locator('#fm input[name="reg_no"]').fill(studentRegNo);
      await page.locator('#fm input[name="username"]').fill(studentUsername);
      await page.locator('#fm input[name="email"]').fill(`${studentUsername}@example.test`);
      await page.locator('#fm select[name="classroom_id"]').selectOption({ label: classroomName });
      await page.locator('#fm input[name="password"]').fill(studentTempPassword);
      await page.locator('#fm-btn').click();
      await expect(page.locator('.secret b').nth(0)).toHaveText(studentUsername);
      await page.locator('.modal .x').click();
      await expect(page.locator('#s-table tr').filter({ hasText: studentRegNo })).toBeVisible();

      await page.locator('#imp').click();
      await page.locator('#imp-t').fill(`Imported ${tag}, ${importedRegNo}, ${classroomName}`);
      await page.locator('#imp-go').click();
      await expect(page.locator('.modal')).toContainText('1 accounts created');
      const credentialsDownload = page.waitForEvent('download');
      await page.locator('#dl-c').click();
      expect((await credentialsDownload).suggestedFilename()).toBe('CodeQuest_new_students.csv');
      await page.locator('.modal .x').click();
      await expect(page.locator('#s-table tr').filter({ hasText: importedRegNo })).toBeVisible();

      await page.locator('#s-table tr').filter({ hasText: importedRegNo }).getByRole('button', { name: 'Disable' }).click();
      await expect(page.locator('#s-table tr').filter({ hasText: importedRegNo })).toContainText('disabled');
      await page.locator('#s-table tr').filter({ hasText: importedRegNo }).getByRole('button', { name: 'Enable' }).click();
      await expect(page.locator('#s-table tr').filter({ hasText: importedRegNo })).toContainText('active');
    });

    await test.step('Teacher completes first-login password change and publishes missions', async () => {
      await signOut();
      await signIn(teacherUsername, teacherTempPassword, 'teacher');
      await changeFirstLoginPassword(teacherTempPassword, teacherPassword);
      await expect(page.locator('.page-title')).toContainText('Teacher Workspace');

      await page.locator('.sidebar .nav a[href="assignments.html"]').click();
      await page.locator('#new-a').click();
      await page.locator('#af input[name="title"]').fill(codingTitle);
      await page.locator('#af select[name="language"]').selectOption('py');
      await page.locator('#af input[name="xp"]').fill('100');
      await page.locator('#af textarea[name="description"]').fill('Read one line and print it unchanged.');
      await page.locator('#af .t-in').nth(0).fill('hello');
      await page.locator('#af .t-out').nth(0).fill('hello');
      await page.locator('#add-t').click();
      await page.locator('#af .t-in').nth(1).fill('world');
      await page.locator('#af .t-out').nth(1).fill('world');
      await page.getByRole('button', { name: 'Publish mission' }).click();
      await expect(page.locator('tbody tr').filter({ hasText: codingTitle })).toBeVisible();

      await page.locator('#new-a').click();
      await page.locator('#af input[name="title"]').fill(fileTitle);
      await page.locator('#af select[name="type"]').selectOption('file');
      await page.locator('#af input[name="xp"]').fill('100');
      await page.locator('#af input[name="max_marks"]').fill('50');
      await page.locator('#af textarea[name="description"]').fill('Upload a small text file for teacher review.');
      await page.getByRole('button', { name: 'Publish mission' }).click();
      await expect(page.locator('tbody tr').filter({ hasText: fileTitle })).toBeVisible();

      await page.locator('#new-a').click();
      await page.locator('#af input[name="title"]').fill(draftTitle);
      await page.locator('#af select[name="language"]').selectOption('py');
      await page.locator('#af .t-in').nth(0).fill('draft');
      await page.locator('#af .t-out').nth(0).fill('draft');
      await page.locator('#af select[name="status"]').selectOption('draft');
      await page.getByRole('button', { name: 'Publish mission' }).click();
      await expect(page.locator('tbody tr').filter({ hasText: draftTitle })).toContainText('draft');
    });

    await test.step('Student changes the temporary password, claims the chest once, and opens missions', async () => {
      await signOut();
      await signIn(studentUsername, studentTempPassword, 'student');
      await changeFirstLoginPassword(studentTempPassword, studentPassword);
      await expect(page.locator('.page-title')).toContainText('Lobby');
      await expect(page.locator('#content')).toContainText(codingTitle);
      await expect(page.locator('#content')).toContainText(fileTitle);

      await page.locator('#chest').click();
      await expect(page.locator('#chest')).toContainText('CHEST OPENED');
      const afterChest = await apiGet<{ user: { xp: number } }>('auth/me');
      expect(afterChest.user.xp).toBe(50);
      const duplicateChestStatus = await page.evaluate(async () => {
        try { await API.post('student/chest'); return 200; }
        catch (error) { return (error as { status?: number }).status ?? 500; }
      });
      expect(duplicateChestStatus).toBe(400);

      await page.locator('.sidebar .nav a[href="assignments.html"]').click();
      await expect(page.locator('.task').filter({ hasText: codingTitle })).toBeVisible();
      await expect(page.locator('.task').filter({ hasText: fileTitle })).toBeVisible();
      await expect(page.locator('.task').filter({ hasText: draftTitle })).toHaveCount(0);

      const coding = await apiGet<{ id: number; samples: unknown[] }>('student/assignment', {
        id: (await apiGet<{ assignments: Array<{ id: number; title: string }> }>('student/assignments')).assignments.find((a) => a.title === codingTitle)!.id,
      });
      expect(coding.samples).toHaveLength(1);
      const codingDetail = await apiGet<Record<string, unknown>>('student/assignment', { id: coding.id });
      expect(JSON.stringify(codingDetail)).not.toContain('world');

      await page.locator('.task').filter({ hasText: codingTitle }).getByRole('link', { name: 'Enter Arena' }).click();
      await expect(page.locator('#ar-sub')).toBeVisible();
      await expect(page.locator('#ar-guard')).toContainText('Test mode');
      await page.locator('#ar-ed .fallback-editor, #ar-ed .monaco-editor').first().waitFor({ state: 'visible', timeout: 20_000 });
      if (runCode) {
        await setEditorCode(page, 'print("wrong")\n');
        await page.locator('#ar-sub').click();
        await expect(page.locator('#ar-out')).toContainText('0/2 tests passed', { timeout: 90_000 });
        await setEditorCode(page, 'print(input())\n');
        await page.locator('#ar-sub').click();
        await expect(page.locator('#ar-out')).toContainText('ALL TESTS PASSED (2/2)', { timeout: 90_000 });
        const xpAfterMission = (await apiGet<{ user: { xp: number } }>('auth/me')).user.xp;
        await page.locator('#ar-sub').click();
        await expect(page.locator('#ar-out')).toContainText('Already solved earlier', { timeout: 90_000 });
        expect((await apiGet<{ user: { xp: number } }>('auth/me')).user.xp).toBe(xpAfterMission);
      }

      await page.locator('.sidebar .nav a[href="interview.html"]').click();
      await expect(page.locator('#content')).toContainText('Crack it in Python.');
      await expect(page.locator('.task[data-search]')).toHaveCount(25);

      if (runCode) {
        await page.locator('[data-open]').first().click();
        await expect(page.locator('#content')).toContainText('Squares with Comprehension');
        await page.locator('#ar-ed .fallback-editor, #ar-ed .monaco-editor').first().waitFor({ state: 'visible', timeout: 20_000 });
        await setEditorCode(page, 'print(input())\n');
        await page.locator('#ar-sub').click();
        await expect(page.locator('#ar-out')).toContainText('1/2 tests passed', { timeout: 90_000 });
        await setEditorCode(page, 'n = int(input().strip())\nprint(*[i * i for i in range(1, n + 1)])\n');
        await page.locator('#ar-sub').click();
        await expect(page.locator('#ar-out')).toContainText('ALL TESTS PASSED (2/2)', { timeout: 90_000 });
        await expect(page.locator('#ar-out')).toContainText('+50 XP earned');
        const xpAfterInterview = (await apiGet<{ user: { xp: number } }>('auth/me')).user.xp;
        await page.locator('#ar-sub').click();
        await expect(page.locator('#ar-out')).toContainText('Already solved earlier', { timeout: 90_000 });
        expect((await apiGet<{ user: { xp: number } }>('auth/me')).user.xp).toBe(xpAfterInterview);
        await page.locator('#ar-back').click();
        await expect(page.locator('#content')).toContainText('Crack it in Python.');
      }

      await page.locator('[data-lang="cpp"]').click();
      await expect(page.locator('#content')).toContainText('Crack it in C++.');

      await page.locator('.sidebar .nav a[href="leaderboard.html"]').click();
      await expect(page.locator('#content')).toContainText('Your rank:');
      await page.locator('.sidebar .nav a[href="profile.html"]').click();
      await expect(page.locator('#content')).toContainText('First Commit');

      const forbiddenStatus = await page.evaluate(async () => {
        try { await API.get('admin/stats'); return 200; }
        catch (error) { return (error as { status?: number }).status ?? 500; }
      });
      expect(forbiddenStatus).toBe(403);
      await page.goto('admin.html');
      await page.waitForURL('**/student.html');
    });

    await test.step('Student uploads a file mission and raises a teacher integrity alert', async () => {
      await page.locator('.sidebar .nav a[href="assignments.html"]').click();
      const fileRow = page.locator('.task').filter({ hasText: fileTitle });
      await fileRow.locator('input[type="file"]').setInputFiles({
        name: 'not-allowed.exe', mimeType: 'application/octet-stream', buffer: Buffer.from('blocked'),
      });
      await expect(page.locator('.toast').last()).toContainText('This file type is not allowed');
      await fileRow.locator('input[type="file"]').setInputFiles({
        name: 'portfolio.txt', mimeType: 'text/plain', buffer: Buffer.from('CodeQuest E2E upload'),
      });
      await expect(page.locator('.task').filter({ hasText: fileTitle })).toContainText('Waiting for review');

      await page.locator('.sidebar .nav a[href="interview.html"]').click();
      await page.locator('[data-open]').first().click();
      await expect(page.locator('#ar-guard')).toContainText('Test mode');
      const arena = page.locator('#ar-ed');
      for (let warning = 1; warning <= 3; warning += 1) {
        await arena.click({ button: 'right' });
        await expect(page.locator('#ar-guard')).toContainText(`Warning ${warning}/6`);
        if (warning < 3) await page.waitForTimeout(1_300);
      }
      await expect(page.locator('#ar-guard')).toContainText('teacher has been alerted');
    });

    await test.step('Teacher receives the alert, reviews the upload, and exports a report', async () => {
      await signOut();
      await signIn(teacherUsername, teacherPassword, 'teacher');
      await expect(page.locator('.alert-chip')).toBeVisible();
      await expect(page.locator('.alert-card')).toContainText(`E2E Student ${tag}`);
      await page.locator('.alert-card').getByRole('button', { name: 'Seen' }).first().click();
      await expect(page.locator('.alert-chip')).toHaveCount(0);

      await page.locator('.sidebar .nav a[href="submissions.html"]').click();
      const submission = page.locator('tbody tr').filter({ hasText: fileTitle });
      await expect(submission).toContainText('Pending');
      await submission.getByRole('button', { name: 'Evaluate' }).click();
      await page.locator('#ef input[name="marks"]').fill('51');
      await page.locator('#ef textarea[name="feedback"]').fill('Strong work.');
      await page.locator('#ef button').click();
      await expect(page.locator('#ef-err')).toContainText('Marks must be between 0 and 50');
      await page.locator('#ef input[name="marks"]').fill('25');
      await page.locator('#ef button').click();
      await expect(page.locator('.modal')).toHaveCount(0);
      await expect(page.locator('.toast').last()).toContainText('student got +50 XP');
      await expect(page.locator('tbody tr').filter({ hasText: fileTitle })).toContainText('25/50');

      await page.locator('tbody tr').filter({ hasText: fileTitle }).getByRole('button', { name: 'View' }).click();
      await page.locator('#ef input[name="marks"]').fill('30');
      await page.locator('#ef textarea[name="feedback"]').fill('Excellent work.');
      await page.locator('#ef button').click();
      await expect(page.locator('.modal')).toHaveCount(0);
      await expect(page.locator('.toast').last()).toContainText('student got +10 XP');
      await expect(page.locator('tbody tr').filter({ hasText: fileTitle })).toContainText('30/50');

      await page.locator('.sidebar .nav a[href="reports.html"]').click();
      await expect(page.locator('#content')).toContainText('Weekly activity');
      const downloadWait = page.waitForEvent('download');
      await page.locator('a[href*="common/report_csv"]').click();
      const report = await downloadWait;
      expect(report.suggestedFilename()).toMatch(/^CodeQuest_Report_.*\.csv$/);
    });

    await test.step('Student sees review feedback and earned XP', async () => {
      await signOut();
      await signIn(studentUsername, studentPassword, 'student');
      await page.locator('.sidebar .nav a[href="assignments.html"]').click();
      const completed = page.locator('.task').filter({ hasText: fileTitle });
      await expect(completed).toContainText('COMPLETED');
      await expect(completed).toContainText('30/50 marks');
      await completed.getByRole('button', { name: 'View feedback' }).click();
      await expect(page.locator('.modal')).toContainText('Excellent work.');
      await page.locator('.modal').getByRole('button', { name: 'Got it' }).click();
      const profile = await apiGet<{ user: { xp: number } }>('student/profile');
      expect(profile.user.xp).toBe(runCode ? 260 : 110);

      await page.locator('.player').click();
      await expect(page.locator('#av-grid')).toBeVisible();
      await page.locator('.av-grid button').nth(2).click();
      await expect.poll(async () => (await apiGet<{ user: { avatar: number } }>('auth/me')).user.avatar).toBe(2);
      await page.locator('.modal').getByRole('button', { name: /Password/ }).click();
      const changedPassword = `Changed-${tag}@3`;
      await page.locator('#fm input[name="old_password"]').fill(studentPassword);
      await page.locator('#fm input[name="new_password"]').fill(changedPassword);
      await page.locator('#fm input[name="again"]').fill(changedPassword);
      await page.locator('#fm-btn').click();
      await expect(page.locator('.modal')).toHaveCount(0);
      await expect(page.locator('.toast').last()).toContainText('Password updated');
      studentPassword = changedPassword;
      await signOut();
      await signIn(studentUsername, studentPassword, 'student');
      await expect.poll(async () => (await apiGet<{ user: { avatar: number } }>('auth/me')).user.avatar).toBe(2);
    });
  } finally {
    await cleanup();
  }
});

async function setEditorCode(page: Page, code: string): Promise<void> {
  const fallback = page.locator('#ar-ed .fallback-editor');
  if (await fallback.count()) {
    await fallback.fill(code);
    return;
  }
  await page.waitForFunction(() => Boolean((window as any).monaco?.editor?.getEditors().length));
  await page.evaluate((value) => (window as any).monaco.editor.getEditors()[0].setValue(value), code);
}
