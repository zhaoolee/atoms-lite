import { test, expect } from '@playwright/test';
import { loginPage } from '../../../TOOLS/test-login.mjs';

test('首页切换 Skill 安装目标、下载、签发和撤销令牌', async ({ page, baseURL }) => {
  await loginPage(page, baseURL);
  await page.getByRole('button', { name: '安装 Skill' }).click();
  const dialog = page.getByRole('dialog', { name: '安装 Skill' });
  await expect(dialog.getByLabel('安装命令', { exact: true })).toHaveValue(/\.agents\/skills/);
  await dialog.getByRole('button', { name: 'Claude Code' }).click();
  await expect(dialog.getByLabel('安装命令', { exact: true })).toHaveValue(/\.claude\/skills/);
  const pending = page.waitForEvent('download');
  await dialog.getByText('下载 ZIP').click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe('atoms-lite.zip');
  expect(await download.failure()).toBeNull();
  await dialog.getByRole('button', { name: '生成令牌', exact: true }).click();
  const token = dialog.getByLabel('令牌', { exact: true });
  await expect(token).toHaveAttribute('type', 'password');
  expect((await token.inputValue()).length > 32).toBe(true);
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 360, height: 680 });
  await page.getByRole('button', { name: '安装 Skill' }).click();
  await expect(dialog.getByLabel('令牌', { exact: true })).toHaveCount(0);
  await dialog.getByRole('button', { name: '撤销令牌' }).click();
  await expect(dialog.getByRole('button', { name: '生成令牌', exact: true })).toBeVisible();
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await dialog.getByLabel('关闭安装').click();
  await page.getByLabel('退出登录').click();
});
