import { test, expect } from '@playwright/test';

test('320px 技术栈下拉不收缩，箭头可点击并支持键盘切换', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('/api/projects', route => route.fulfill({
    json: { items: [], username: 'demo-account', model: 'grok-4-fast-reasoning-with-a-very-long-model-name' },
  }));
  await page.goto('/');

  const select = page.getByLabel('项目技术栈');
  const chevron = page.locator('.select-chevron');
  await expect(select).toHaveValue('react');

  await page.setViewportSize({ width: 1280, height: 800 });
  const desktopWidth = (await select.boundingBox()).width;
  await page.setViewportSize({ width: 320, height: 700 });
  expect((await select.boundingBox()).width).toBeCloseTo(desktopWidth, 0);

  const geom = await page.evaluate(() => {
    const s = document.querySelector('.project-stack').getBoundingClientRect();
    const c = document.querySelector('.select-chevron').getBoundingClientRect();
    const foot = document.querySelector('.composer-foot');
    return { gapRight: s.right - c.right, centerDelta: Math.abs((c.top + c.bottom - s.top - s.bottom) / 2), overflow: foot.scrollWidth - foot.clientWidth };
  });
  expect(geom.gapRight).toBeGreaterThanOrEqual(6);
  expect(geom.centerDelta).toBeLessThan(1);
  expect(geom.overflow).toBeLessThanOrEqual(0);

  const icon = await chevron.boundingBox();
  await page.mouse.click(icon.x + icon.width / 2, icon.y + icon.height / 2);
  await page.keyboard.press('Escape');
  await expect(select).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(select).toHaveValue('static');
});
