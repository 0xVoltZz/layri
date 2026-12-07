import { test, expect, type Page, type Route } from 'playwright/test';

const tasksURL = /\/api\/tasks\/?(?:\?.*)?$/;
const resetURL = /\/api\/demo\/reset\/?$/;
const title = (page: Page) => page.getByLabel('عنوان المهمة', { exact: true });
const add = (page: Page) => page.getByRole('button', { name: 'أضف المهمة', exact: true });
const list = (page: Page) => page.getByRole('list', { name: 'قائمة المهام' });
const pause = () => {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => { release = resolve; });
  return { promise, release };
};

async function open(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'المهام', exact: true })).toBeVisible();
  await expect(list(page)).toBeVisible();
}

async function interceptWrites(page: Page, pattern: RegExp, method: string, handler: (route: Route) => Promise<void>) {
  await page.route(pattern, async (route) => {
    if (route.request().method() === method) await handler(route);
    else await route.continue();
  });
}

test('labels, validation, keyboard focus, and real add/toggle/reset', async ({ page }) => {
  await open(page);
  await title(page).fill('أ');
  await title(page).press('Enter');
  await expect(title(page)).toBeFocused();
  await expect(title(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(title(page)).toHaveAttribute('aria-describedby', /task-title-error/);
  await expect(page.getByRole('alert')).toContainText('من حرفين إلى 120');
  const text = `اختبار المسار ${Date.now()}`;
  await title(page).fill(text);
  await title(page).press('Tab');
  await expect(add(page)).toBeFocused();
  await expect(add(page)).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'أُضيفت المهمة.' })).toBeVisible();
  const item = page.getByRole('checkbox', { name: text, exact: true });
  await expect(item).not.toBeChecked();
  await item.focus();
  await item.press('Space');
  await expect(item).toBeEnabled();
  await expect(item).toBeChecked();
  await page.reload();
  await expect(item).toBeChecked();
  await page.getByRole('button', { name: 'ابدأ من جديد', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'أُعيدت البيانات' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: text, exact: true })).toHaveCount(0);
});

test('a committed add with a lost response refreshes without replay', async ({ page }) => {
  await open(page);
  let writes = 0;
  await interceptWrites(page, tasksURL, 'POST', async (route) => {
    writes++;
    expect((await route.fetch()).status()).toBe(201);
    await route.abort('failed');
  });
  const text = `رد مفقود ${Date.now()}`;
  await title(page).fill(text);
  await add(page).click();
  await expect(page.getByRole('alert')).toContainText('قد تكون المهمة حُفظت');
  await expect(title(page)).toHaveValue(text);
  await expect(add(page)).toBeDisabled();
  await page.getByRole('button', { name: 'تحديث القائمة قبل إعادة الإرسال' }).click();
  await expect(page.getByRole('checkbox', { name: text, exact: true })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'إرسال مجددًا بعد المراجعة' })).toBeEnabled();
  expect(writes).toBe(1);
});

test('an unreadable successful response is uncertain and preserves the draft', async ({ page }) => {
  await open(page);
  let writes = 0;
  await interceptWrites(page, tasksURL, 'POST', async (route) => {
    writes++;
    await route.fetch();
    await route.fulfill({ status: 201, contentType: 'text/html', body: '<html>interrupted</html>' });
  });
  await title(page).fill('رد غير قابل للقراءة');
  await add(page).click();
  await expect(page.getByRole('alert')).toContainText('قد تكون المهمة حُفظت');
  await expect(title(page)).toHaveValue('رد غير قابل للقراءة');
  await expect(add(page)).toBeDisabled();
  expect(writes).toBe(1);
});

test('API field errors are associated and recover when edited', async ({ page }) => {
  await open(page);
  await interceptWrites(page, tasksURL, 'POST', async (route) => {
    await route.fulfill({ status: 400, json: { error: { code: 'invalid', messageAr: 'تحقق من البيانات.', fields: { title: 'جرّب عنوانًا آخر.' } } } });
  });
  await title(page).fill('عنوان ترفضه الواجهة الخلفية');
  await add(page).click();
  await expect(page.getByRole('alert')).toHaveText('جرّب عنوانًا آخر.');
  await expect(title(page)).toBeFocused();
  await expect(title(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(title(page)).toHaveAttribute('aria-describedby', /task-title-error/);
  await title(page).fill('عنوان مصحح');
  await expect(title(page)).toHaveAttribute('aria-invalid', 'false');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('valid JSON with an invalid success shape cannot report a successful write', async ({ page }) => {
  await open(page);
  await interceptWrites(page, tasksURL, 'POST', async (route) => {
    await route.fetch();
    await route.fulfill({ status: 201, json: {} });
  });
  await title(page).fill('رد ناقص الحقول');
  await add(page).click();
  await expect(page.getByRole('alert')).toContainText('قد تكون المهمة حُفظت');
  await expect(title(page)).toHaveValue('رد ناقص الحقول');
  await expect(page.getByRole('status').filter({ hasText: 'أُضيفت المهمة.' })).toHaveCount(0);
});

test('repeat submit cannot duplicate a pending write or erase a newer draft', async ({ page }) => {
  await open(page);
  const held = pause();
  let writes = 0;
  await interceptWrites(page, tasksURL, 'POST', async (route) => {
    writes++;
    await held.promise;
    await route.continue();
  });
  await title(page).fill('المهمة الأولى');
  await page.locator('form').evaluate((form) => { form.requestSubmit(); form.requestSubmit(); });
  await expect(page.getByRole('button', { name: 'جارٍ الإضافة…' })).toBeDisabled();
  await expect(page.getByRole('status').filter({ hasText: 'جارٍ إضافة المهمة…' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'ابدأ من جديد', exact: true })).toBeDisabled();
  await title(page).fill('مسودة جديدة أثناء الحفظ');
  held.release();
  await expect(page.getByRole('checkbox', { name: 'المهمة الأولى', exact: true })).toBeVisible();
  await expect(add(page)).toBeEnabled();
  await expect(title(page)).toHaveValue('مسودة جديدة أثناء الحفظ');
  expect(writes).toBe(1);
});

test('checkbox errors are visible, per-item requests cannot race, and refresh only reads', async ({ page }) => {
  await open(page);
  const item = page.getByRole('checkbox').first();
  const held = pause();
  let writes = 0;
  await interceptWrites(page, /\/api\/tasks\/[^/?]+$/, 'PATCH', async (route) => {
    writes++;
    await held.promise;
    await route.fulfill({ status: 503, json: { error: { code: 'server', messageAr: 'تعذّر حفظ الحالة.' } } });
  });
  await item.check();
  await expect(item).toBeDisabled();
  await expect(page.getByRole('button', { name: 'ابدأ من جديد', exact: true })).toBeDisabled();
  held.release();
  await expect(page.getByRole('alert')).toContainText('لم نتمكن من تأكيد الحالة');
  await expect(item).toHaveAttribute('aria-describedby', /-error$/);
  await page.getByRole('button', { name: 'تحديث حالة المهمة' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(writes).toBe(1);
});

test('a confirmed add stays successful when the following read fails', async ({ page }) => {
  await open(page);
  let writes = 0;
  let failReads = true;
  await page.route(tasksURL, async (route) => {
    if (route.request().method() === 'POST') { writes++; await route.continue(); }
    else if (failReads) await route.fulfill({ status: 503, json: { error: { code: 'server', messageAr: 'تعذّر تحديث البيانات.' } } });
    else await route.continue();
  });
  const text = 'حفظ مؤكد وقراءة متعثرة';
  await title(page).fill(text);
  await add(page).click();
  await expect(page.getByRole('status').filter({ hasText: 'أُضيفت المهمة.' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: text, exact: true })).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('تعذّر تحديث القائمة');
  await expect(title(page)).toHaveValue('');
  failReads = false;
  await page.getByRole('button', { name: 'تحديث القائمة', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(writes).toBe(1);
});

test('lost reset response can be reconciled without a second reset', async ({ page }) => {
  await open(page);
  let resets = 0;
  await interceptWrites(page, resetURL, 'POST', async (route) => {
    resets++;
    expect((await route.fetch()).status()).toBe(200);
    await route.abort('failed');
  });
  await page.getByRole('button', { name: 'ابدأ من جديد', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('لم نتمكن من تأكيد إعادة الضبط');
  await expect(page.getByRole('button', { name: 'ابدأ من جديد', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'تحديث القائمة فقط' }).click();
  await expect(page.getByRole('button', { name: 'إعادة الضبط بعد المراجعة' })).toBeEnabled();
  expect(resets).toBe(1);
});

test('confirmed reset distinguishes a failed refresh', async ({ page }) => {
  await open(page);
  let resets = 0;
  let failReads = true;
  await interceptWrites(page, resetURL, 'POST', async (route) => { resets++; await route.continue(); });
  await page.route(tasksURL, async (route) => {
    if (failReads) await route.fulfill({ status: 503, json: { error: { messageAr: 'قراءة متعثرة.' } } });
    else await route.continue();
  });
  await page.getByRole('button', { name: 'ابدأ من جديد', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'أُعيدت البيانات' })).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: 'تمت إعادة الضبط، لكن تعذّر تحديث القائمة.' })).toBeVisible();
  failReads = false;
  await page.getByRole('button', { name: 'تحديث القائمة فقط' }).click();
  await expect(list(page)).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(resets).toBe(1);
});

for (const endpoint of ['/api/demo/me', '/api/tasks']) {
  test(`initial ${endpoint} failure has an Arabic recovery path`, async ({ page }) => {
    const pattern = `**${endpoint}`;
    await page.route(pattern, (route) => route.fulfill({ status: 503, json: { error: { code: 'server', messageAr: 'تعذّر تحميل البيانات.' } } }));
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'تعذّر تحميل الصفحة' })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveText('تعذّر تحميل البيانات.');
    await page.unroute(pattern);
    await page.getByRole('button', { name: 'إعادة تحميل البيانات' }).click();
    await expect(list(page)).toBeVisible();
  });
}

for (const width of [320, 390, 1440]) {
  test(`real built layout reflows at ${width}px with long and mixed text`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page);
    for (const text of ['W'.repeat(120), 'راجع طلب CRM — support@example.com — 123.50 ر.س']) {
      await title(page).fill(text);
      await add(page).click();
      await expect(page.getByRole('checkbox', { name: text, exact: true })).toBeVisible();
      await expect(add(page)).toBeEnabled();
    }
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const box = await add(page).boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(40);
    expect((await title(page).boundingBox())?.height).toBeGreaterThanOrEqual(40);
    await page.screenshot({ path: info.outputPath(`tasks-${width}.png`), fullPage: true });
    if (width === 320) {
      await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
  });
}

test.describe('touch', () => {
  test.use({ hasTouch: true, isMobile: true });
  test('phone controls remain usable by touch with reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    await title(page).tap();
    await title(page).fill('مهمة من الهاتف');
    await add(page).tap();
    const item = page.getByRole('checkbox', { name: 'مهمة من الهاتف', exact: true });
    await expect(item).toBeVisible();
    await item.tap();
    await expect(item).toBeEnabled();
    await expect(item).toBeChecked();
    await page.reload();
    await expect(item).toBeChecked();
  });
});
