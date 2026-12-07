import { test, expect, type Page } from 'playwright/test';

const title = (page: Page) => page.getByLabel('عنوان المهمة', { exact: true });
const add = (page: Page) => page.getByRole('button', { name: 'أضف المهمة', exact: true });
const reset = (page: Page) => page.getByRole('button', { name: 'ابدأ من جديد', exact: true });

async function open(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('list', { name: 'قائمة المهام' })).toBeVisible();
}

test('a draft edited away and back survives the earlier successful add', async ({ page }) => {
  await open(page);
  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route(/\/api\/tasks\/?$/, async (route) => {
    if (route.request().method() === 'POST') await held;
    await route.continue();
  });
  const original = 'مسودة عادت إلى عنوانها السابق';
  await title(page).fill(original);
  await add(page).click();
  await expect(page.getByRole('button', { name: 'جارٍ الإضافة…' })).toBeDisabled();
  await title(page).fill('صياغة أخرى للمسودة');
  await title(page).fill(original);
  release();
  await expect(page.getByRole('status').filter({ hasText: 'أُضيفت المهمة.' })).toBeVisible();
  await expect(title(page)).toHaveValue(original);
  await expect(page.getByRole('checkbox', { name: original, exact: true })).toHaveCount(1);
});

for (const action of ['add', 'toggle', 'reset'] as const) {
  test(`offline ${action} fails, releases other actions and never executes on reconnect`, async ({ page, context }) => {
    await open(page);
    const before = await (await page.request.get('/api/tasks')).json();
    let writes = 0;
    page.on('request', (request) => {
      if (['POST', 'PATCH'].includes(request.method()) && new URL(request.url()).pathname.startsWith('/api/')) writes++;
    });
    await context.setOffline(true);
    expect(await page.evaluate(() => navigator.onLine)).toBe(false);
    if (action === 'add') {
      await title(page).fill('مهمة لم أعد إرسالها بعد الاتصال');
      await add(page).click();
    } else if (action === 'toggle') {
      await page.getByRole('checkbox').first().click();
    } else {
      await reset(page).click();
    }
    await expect(page.getByRole('alert').filter({ hasText: 'لم نتمكن من تأكيد' })).toBeVisible();
    await expect(page.getByRole('checkbox').first()).toBeEnabled();
    if (action === 'add') await expect(reset(page)).toBeEnabled();
    else await expect(add(page)).toBeEnabled();
    expect(writes).toBe(1);
    await context.setOffline(false);
    // Allow the online event and any queued mutation to run before inspecting the server.
    await page.waitForTimeout(300);
    expect(writes).toBe(1);
    const after = await (await page.request.get('/api/tasks')).json();
    expect(after).toEqual(before);
    if (action === 'add') await expect(title(page)).toHaveValue('مهمة لم أعد إرسالها بعد الاتصال');
  });
}

test('offline reconciliation finishes with an error and can be retried explicitly', async ({ page, context }) => {
  await open(page);
  let writes = 0;
  page.on('request', (request) => { if (request.method() === 'POST') writes++; });
  await context.setOffline(true);
  await title(page).fill('مسودة تنتظر التحقق');
  await add(page).click();
  const review = page.getByRole('button', { name: 'تحديث القائمة قبل إعادة الإرسال', exact: true });
  await expect(review).toBeEnabled();
  await review.click();
  await expect(page.getByRole('alert').filter({ hasText: 'تعذّر تحديث القائمة' })).toBeVisible();
  await expect(review).toBeEnabled();
  await expect(reset(page)).toBeEnabled();
  await context.setOffline(false);
  await review.click();
  await expect(page.getByRole('button', { name: 'إرسال مجددًا بعد المراجعة' })).toBeEnabled();
  expect(writes).toBe(1);
  await expect(page.getByRole('checkbox', { name: 'مسودة تنتظر التحقق', exact: true })).toHaveCount(0);
});
