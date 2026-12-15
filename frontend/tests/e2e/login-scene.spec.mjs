import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });

test('S01 移动视口登录场景：canvas 覆盖视口、深色切换、密码显隐与刷新保持', async ({ page }) => {
  await page.goto('/');

  const canvas = page.locator('canvas.scene');
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  expect(box.x).toBeLessThanOrEqual(1);
  expect(box.y).toBeLessThanOrEqual(1);
  expect(box.width).toBeGreaterThanOrEqual(389);
  expect(box.height).toBeGreaterThanOrEqual(843);

  const overflow = await page.evaluate(() => ({
    htmlScroll: document.documentElement.scrollWidth,
    htmlClient: document.documentElement.clientWidth,
    bodyScroll: document.body.scrollWidth,
  }));
  expect(overflow.htmlScroll).toBeLessThanOrEqual(overflow.htmlClient);
  expect(overflow.bodyScroll).toBeLessThanOrEqual(overflow.htmlClient);

  const html = page.locator('html');
  await page.getByRole('button', { name: '切换深色', exact: true }).click();
  await expect(html).toHaveAttribute('data-mode', 'dark');

  const snapshot = () => canvas.evaluate((element) => element.toDataURL());
  const unlit = await snapshot();
  await page.getByLabel('用户名', { exact: true }).fill('local-demo-user');
  expect((await snapshot()) === unlit).toBe(false);
  await page.getByLabel('用户名', { exact: true }).clear();
  expect((await snapshot()) === unlit).toBe(true);
  await page.getByLabel('用户名', { exact: true }).fill('local-demo-user');
  const password = page.getByLabel('密码', { exact: true });
  await password.fill('local-demo-password');
  await expect(canvas).toHaveCSS('filter', 'brightness(0.78)');
  await expect(password).toHaveAttribute('type', 'password');

  await page.getByRole('button', { name: '显示密码', exact: true }).click();
  await expect(password).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: '隐藏密码', exact: true }).click();
  await expect(password).toHaveAttribute('type', 'password');

  const loginButton = page.getByRole('button', { name: '登录', exact: true });
  await expect(loginButton).toBeVisible();
  const loginBox = await loginButton.boundingBox();
  expect(loginBox).not.toBeNull();
  expect(loginBox.x).toBeGreaterThanOrEqual(0);
  expect(loginBox.y).toBeGreaterThanOrEqual(0);
  expect(loginBox.x + loginBox.width).toBeLessThanOrEqual(390);
  expect(loginBox.y + loginBox.height).toBeLessThanOrEqual(844);

  await page.setViewportSize({ width: 320, height: 568 });
  await expect(loginButton).toBeInViewport({ ratio: 1 });
  const initialBox = await loginButton.boundingBox();
  await page.route('**/api/auth/login', (route) =>
    route.fulfill({ status: 401, json: { message: '用户名或密码错误' } }),
  );
  await loginButton.click();
  await expect(page.getByRole('alert')).toBeVisible();
  expect(await loginButton.boundingBox()).toEqual(initialBox);

  await page.reload();
  await expect(html).toHaveAttribute('data-mode', 'dark');
});

test('S02 桌面背景随时间变化，开启减少动态效果后静止', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const canvas = page.locator('canvas.scene');
  const changes = () => canvas.evaluate(async (element) => {
    const before = element.toDataURL();
    await new Promise((resolve) => setTimeout(resolve, 250));
    return element.toDataURL() !== before;
  });
  await expect.poll(changes).toBe(true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(changes).toBe(false);
});
