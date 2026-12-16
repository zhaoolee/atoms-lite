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

test('S03 用户名控制日月光晕、密码控制木屋窗灯：独立、失焦、显隐与清空、日夜均可用', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');

  const html = page.locator('html');
  if ((await html.getAttribute('data-mode')) === 'dark') {
    await page.getByRole('button', { name: '切换浅色', exact: true }).click();
    await expect(html).toHaveAttribute('data-mode', 'light');
  }
  const canvas = page.locator('canvas.scene');
  await expect(canvas).toBeVisible();

  const metrics = await canvas.evaluate((element) => {
    const pad = 12;
    const w = element.width;
    const sunX = Math.round((w + pad * 2) * 0.785) - pad;
    const cabinX = Math.round(w * 0.165);
    return {
      cabin: { x: cabinX - 42, y: 225, width: 84, height: 85 },
      halo: { x: sunX - 90, y: 15, width: 180, height: 130 },
      sunCore: { x: sunX - 14, y: 67, width: 28, height: 28 },
    };
  });
  const digest = (region) =>
    canvas.evaluate((element, region) => {
      const data = element
        .getContext('2d')
        .getImageData(region.x, region.y, region.width, region.height).data;
      let hash = 2166136261;
      for (let i = 0; i < data.length; i++) {
        hash ^= data[i];
        hash = Math.imul(hash, 16777619);
      }
      return (hash >>> 0).toString(16);
    }, region);

  const username = page.getByLabel('用户名', { exact: true });
  const password = page.getByLabel('密码', { exact: true });

  const dayCabinBase = await digest(metrics.cabin);
  const dayHaloBase = await digest(metrics.halo);
  const dayCoreBase = await digest(metrics.sunCore);

  await username.fill('fictional-wanderer');
  await expect.poll(() => digest(metrics.halo)).not.toBe(dayHaloBase);
  const dayHaloLit = await digest(metrics.halo);
  expect(await digest(metrics.cabin)).toBe(dayCabinBase);
  expect(await digest(metrics.sunCore)).toBe(dayCoreBase);

  await username.evaluate((element) => element.blur());
  expect(await digest(metrics.halo)).toBe(dayHaloLit);

  await password.fill('fictional-passphrase');
  await expect.poll(() => digest(metrics.cabin)).not.toBe(dayCabinBase);
  const dayCabinLit = await digest(metrics.cabin);
  expect(await digest(metrics.halo)).toBe(dayHaloLit);

  await password.evaluate((element) => element.blur());
  expect(await digest(metrics.cabin)).toBe(dayCabinLit);

  await page.getByRole('button', { name: '显示密码', exact: true }).click();
  await expect(password).toHaveAttribute('type', 'text');
  expect(await digest(metrics.cabin)).toBe(dayCabinLit);
  await page.getByRole('button', { name: '隐藏密码', exact: true }).click();
  await expect(password).toHaveAttribute('type', 'password');
  expect(await digest(metrics.cabin)).toBe(dayCabinLit);

  await password.fill('');
  await expect.poll(() => digest(metrics.cabin)).toBe(dayCabinBase);
  expect(await digest(metrics.halo)).toBe(dayHaloLit);

  await username.fill('   ');
  await expect.poll(() => digest(metrics.halo)).toBe(dayHaloBase);
  expect(await digest(metrics.cabin)).toBe(dayCabinBase);

  await username.fill('fictional-wanderer');
  await password.fill('fictional-passphrase');
  await expect.poll(() => digest(metrics.halo)).not.toBe(dayHaloBase);
  await expect.poll(() => digest(metrics.cabin)).not.toBe(dayCabinBase);

  await page.getByRole('button', { name: '切换深色', exact: true }).click();
  await expect(html).toHaveAttribute('data-mode', 'dark');
  const nightCabinLit = await digest(metrics.cabin);
  const nightHaloLit = await digest(metrics.halo);

  await username.fill('');
  await expect.poll(() => digest(metrics.halo)).not.toBe(nightHaloLit);
  const nightHaloBase = await digest(metrics.halo);
  expect(await digest(metrics.cabin)).toBe(nightCabinLit);

  await username.fill('fictional-night-user');
  await expect.poll(() => digest(metrics.halo)).not.toBe(nightHaloBase);
  const nightHaloLit2 = await digest(metrics.halo);
  await username.evaluate((element) => element.blur());
  expect(await digest(metrics.halo)).toBe(nightHaloLit2);

  await password.fill('');
  await expect.poll(() => digest(metrics.cabin)).not.toBe(nightCabinLit);
  const nightCabinBase = await digest(metrics.cabin);

  await password.fill('fictional-night-pass');
  await expect.poll(() => digest(metrics.cabin)).not.toBe(nightCabinBase);
  const nightCabinLit2 = await digest(metrics.cabin);
  await password.evaluate((element) => element.blur());
  expect(await digest(metrics.cabin)).toBe(nightCabinLit2);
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

test('S04 日月沿弧线依次出入山脊，中途反向不会跳到另一端', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 820 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.install({ time: new Date('2026-12-10T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-12-10T00:00:02Z'));
  await page.goto('/');
  const toggle = page.getByTitle('切换主题');
  const sample = async ms => {
    await page.clock.runFor(ms);
    return page.locator('canvas.scene').evaluate(canvas => {
      // Measure the visible disc, ignoring sky, cloud and mountain pixels.
      const { width } = canvas;
      const pixels = canvas.getContext('2d').getImageData(0, 0, width, 180).data;
      let sun = 0, moon = 0, x = 0, y = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] === 255 && pixels[i + 1] === 254 && pixels[i + 2] === 250) sun++;
        else if (pixels[i] === 242 && pixels[i + 1] === 244 && pixels[i + 2] === 255) moon++;
        else continue;
        x += (i / 4) % width;
        y += Math.floor(i / 4 / width);
      }
      return { sun, moon, x: x / (sun + moon || 1), y: y / (sun + moon || 1) };
    });
  };
  const day = await sample(1300);
  expect(day.sun).toBeGreaterThan(1000);
  await toggle.dispatchEvent('click');
  const setting = await sample(400);
  expect(setting.x).toBeGreaterThan(day.x + 8);
  expect(setting.y).toBeGreaterThan(day.y + 8);
  const twilight = await sample(550);
  expect(twilight.sun + twilight.moon).toBeLessThan(10);
  const rising = await sample(550);
  expect(rising.moon).toBeGreaterThan(1000);
  const night = await sample(450);
  expect(rising.x).toBeLessThan(night.x - 8);
  expect(rising.y).toBeGreaterThan(night.y + 8);
  await toggle.dispatchEvent('click');
  const reversing = await sample(380);
  expect(reversing.moon).toBeGreaterThan(1000);
  await toggle.dispatchEvent('click');
  expect((await sample(110)).y).toBeLessThan(reversing.y);
  await toggle.dispatchEvent('click');
  expect((await sample(2000)).sun).toBeGreaterThan(1000);
});
