import { test, expect } from '@playwright/test';
import { loginPage } from '../../../TOOLS/test-login.mjs';

test('登录页使用统一品牌文案和 Grok 图标', async ({ page }) => {
  await page.route('**/api/projects', route => route.fulfill({
    status: 401,
    json: { message: '请登录' },
  }));
  await page.goto('/');
  const brand = page.locator('.login header .brand');
  const brandIcon = brand.locator('svg.grok-icon');
  const loginIcon = page.locator('.login-form svg.grok-icon');
  await expect(page).toHaveTitle('Atoms lite · 创作空间');
  await expect(brand).toHaveText('Atoms lite');
  await expect(brand).toHaveCSS('font-size', '17px');
  await expect(brand).toHaveCSS('gap', '19px');
  await expect(brand).toHaveCSS('align-items', 'center');
  await expect(brand.locator('svg')).toHaveCount(1);
  await expect(brand.locator('img, [class*="badge"], [class*="logo"]')).toHaveCount(0);
  await expect(brandIcon).toBeVisible();
  await expect(brandIcon).toHaveAttribute('width', '28');
  await expect(brandIcon).toHaveAttribute('height', '28');
  await expect(loginIcon).toBeVisible();
  await expect(loginIcon).toHaveAttribute('width', '40');
  await expect(loginIcon).toHaveAttribute('height', '40');
  await expect(page.getByText('登录 Atoms lite，继续你的创作。')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '从一个想法开始' })).toBeVisible();

  await page.setViewportSize({ width: 320, height: 700 });
  const layout = await brand.evaluate(el => {
    const icon = el.querySelector('svg.grok-icon').getBoundingClientRect();
    const range = document.createRange();
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walker.nextNode() && !walker.currentNode.textContent.trim()) {}
    range.selectNodeContents(walker.currentNode);
    const rects = [...range.getClientRects()];
    return {
      lines: rects.length,
      overflow: el.scrollWidth <= el.clientWidth,
      aligned: rects.every(r => Math.abs((r.top + r.bottom - icon.top - icon.bottom) / 2) < 2),
    };
  });
  expect(layout).toEqual({ lines: 1, overflow: true, aligned: true });
});

test('点击和键盘都能点亮爱心，状态恢复且输入不变', async ({ page, baseURL }) => {
  await loginPage(page, baseURL);
  const brand = page.locator('.home header .brand');
  const brandIcon = brand.locator('svg.grok-icon');
  await expect(brand).toHaveText('Atoms lite');
  await expect(brandIcon).toBeVisible();
  const pet = page.getByRole('button', { name: '点亮爱心', exact: true });
  const icon = pet.locator('svg.grok-icon');
  const heart = pet.getByTestId('mascot-heart');
  const prompt = page.getByTestId('project-prompt');
  const text = '帮我做一个记事本';
  await expect(icon).toBeVisible();
  await expect(icon).toHaveAttribute('width', '60');
  await expect(icon).toHaveAttribute('height', '60');
  const happyThenCalm = async () => {
    await expect(pet).toHaveAttribute('data-happy', 'true');
    await expect(heart).toBeVisible();
    await expect(pet).toHaveAttribute('data-happy', 'false', { timeout: 5000 });
    await expect(heart).toHaveCount(0);
  };

  await prompt.fill(text);
  await pet.click();
  await happyThenCalm();
  await expect(prompt).toHaveValue(text);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await pet.press('Enter');
  await happyThenCalm();
  await expect(prompt).toHaveValue(text);
});
