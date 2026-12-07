import { test, expect, type Page, type Route } from 'playwright/test';

const tasksURL = /\/api\/tasks\/?(?:\?.*)?$/;
const taskURL = /\/api\/tasks\/[^/?]+$/;
const resetURL = /\/api\/demo\/reset\/?$/;
const title = (page: Page) => page.getByLabel('عنوان المهمة', { exact: true });
const add = (page: Page) => page.getByRole('button', { name: 'أضف المهمة', exact: true });
const pause = () => {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => { release = resolve; });
  return { promise, release };
};

async function open(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('list', { name: 'قائمة المهام' })).toBeVisible();
}

async function intercept(page: Page, pattern: RegExp, method: string, handler: (route: Route) => Promise<void>) {
  await page.route(pattern, async (route) => {
    if (route.request().method() === method) await handler(route);
    else await route.continue();
  });
}

for (const edited of [false, true]) {
  test(`late validation preserves the current focus and ${edited ? 'new draft' : 'unchanged draft'}`, async ({ page }) => {
    await open(page);
    const held = pause();
    await intercept(page, tasksURL, 'POST', async (route) => {
      await held.promise;
      await route.fulfill({ status: 400, json: { error: { code: 'invalid', messageAr: 'تحقق من البيانات.', fields: { title: 'العنوان المرسل غير مقبول.' } } } });
    });
    await title(page).fill('عنوان الطلب السابق');
    await add(page).click();
    await expect(page.getByRole('button', { name: 'جارٍ الإضافة…' })).toBeDisabled();
    if (edited) await title(page).fill('مسودة أحدث لم تُرسل');
    const item = page.getByRole('checkbox').first();
    await item.focus();
    held.release();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(item).toBeFocused();
    await expect(title(page)).toHaveValue(edited ? 'مسودة أحدث لم تُرسل' : 'عنوان الطلب السابق');
    await expect(title(page)).toHaveAttribute('aria-invalid', String(!edited));
    if (edited) {
      await expect(title(page)).not.toHaveAttribute('aria-describedby', /task-title-error/);
      await expect(page.getByRole('alert')).toContainText('المسودة الحالية لم تُرسل بعد');
    }
  });
}

test('add, checkbox and reset retain keyboard focus while excluding repeated writes', async ({ page }) => {
  await open(page);
  for (const action of ['add', 'toggle', 'reset'] as const) {
    const held = pause();
    let writes = 0;
    const pattern = action === 'add' ? tasksURL : action === 'toggle' ? taskURL : resetURL;
    await intercept(page, pattern, action === 'toggle' ? 'PATCH' : 'POST', async (route) => {
      writes++;
      await held.promise;
      await route.continue();
    });
    if (action === 'add') await title(page).fill('مهمة تحفظ موضع التركيز');
    const control = action === 'add' ? page.locator('button[type="submit"]')
      : action === 'toggle' ? page.getByRole('checkbox', { name: 'مهمة تحفظ موضع التركيز' })
      : page.getByRole('button', { name: /ابدأ من جديد|جارٍ البدء من جديد/ });
    await control.focus();
    await page.keyboard.press(action === 'toggle' ? 'Space' : 'Enter');
    await expect(control).toBeDisabled();
    await expect(control).toBeFocused();
    await page.keyboard.press(action === 'toggle' ? 'Space' : 'Enter');
    held.release();
    await expect(control).toBeEnabled();
    await expect(control).toBeFocused();
    expect(writes).toBe(1);
    if (action === 'toggle') await expect(control).toBeChecked();
    await page.unroute(pattern);
  }
});

test('a successful acknowledgement cannot hide a conflicting final server read', async ({ page }) => {
  await open(page);
  const item = page.getByRole('checkbox').first();
  const name = await item.getAttribute('id');
  const rows = await (await page.request.get('/api/tasks')).json();
  const initial = rows.find((row: { id: string }) => `task-${row.id}` === name);
  expect(initial.done).toBe(false);
  const held = pause();
  await intercept(page, taskURL, 'PATCH', async (route) => {
    await held.promise;
    await route.fulfill({ status: 200, json: { ...initial, done: true } });
  });
  await item.check();
  await expect(item).toBeDisabled();
  await expect(item).toBeChecked();
  held.release();
  await expect(item).toBeEnabled();
  await expect(item).not.toBeChecked();
  await page.reload();
  await expect(item).not.toBeChecked();
});

for (const width of [320, 390, 1440]) {
  test(`the uncertain-add recovery fits at ${width}px with 200% text`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page);
    await intercept(page, tasksURL, 'POST', async (route) => {
      await route.fetch();
      await route.abort('failed');
    });
    await title(page).fill('مهمة يحتاج إرسالها إلى مراجعة');
    await add(page).click();
    await page.getByRole('button', { name: 'تحديث القائمة قبل إعادة الإرسال' }).click();
    const retry = page.getByRole('button', { name: 'إرسال مجددًا بعد المراجعة' });
    await expect(retry).toBeEnabled();
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    for (const control of [title(page), retry]) {
      const box = await control.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      expect(box!.width).toBeGreaterThanOrEqual(128);
    }
    await page.screenshot({ path: info.outputPath(`recovery-${width}-text200.png`), fullPage: true });
  });
}

test('the title placeholder and input boundary have sufficient rendered contrast', async ({ page }) => {
  await open(page);
  const ratios = await title(page).evaluate((field) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const context = canvas.getContext('2d')!;
    const color = (foreground: string, background = '#ffffff') => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = background;
      context.fillRect(0, 0, 1, 1);
      context.fillStyle = foreground;
      context.fillRect(0, 0, 1, 1);
      return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const luminance = (rgb: number[]) => rgb.map((channel) => channel / 255)
      .map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)
      .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index]!, 0);
    const contrast = (first: number[], second: number[]) => {
      const values = [luminance(first), luminance(second)].sort((a, b) => a - b);
      return (values[1]! + 0.05) / (values[0]! + 0.05);
    };
    const style = getComputedStyle(field);
    const ground = getComputedStyle(document.body).backgroundColor;
    return {
      placeholder: contrast(color(getComputedStyle(field, '::placeholder').color, style.backgroundColor), color(style.backgroundColor)),
      boundary: contrast(color(style.borderColor, ground), color(ground)),
    };
  });
  expect(ratios.placeholder).toBeGreaterThanOrEqual(4.5);
  expect(ratios.boundary).toBeGreaterThanOrEqual(3);
});
