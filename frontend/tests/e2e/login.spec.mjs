import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { loginPage } from '../../../TOOLS/test-login.mjs';

test('L01 首次访问显示登录，不提供注册或工作台内容', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByLabel('用户名', { exact: true })).toBeEditable();
  const password = page.getByLabel('密码', { exact: true });
  await expect(password).toBeEditable();
  await expect(password).toHaveAttribute('type', 'password');
  await expect(page.getByRole('button', { name: '登录', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: /注册/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /注册/ })).toHaveCount(0);
  await expect(page.getByTestId('project-prompt')).toHaveCount(0);
  await expect(page.getByTestId('project-link')).toHaveCount(0);
});

test('L02 错误输入不能登录，提示不泄露账号状态', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('用户名', { exact: true }).fill('unknown-' + randomUUID());
  await page.getByLabel('密码', { exact: true }).fill(randomUUID());
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('用户名或密码错误');
  await expect(page.getByTestId('project-prompt')).toHaveCount(0);
  await expect(page.getByLabel('密码', { exact: true })).toBeEditable();
});

test('L03 正确登录并刷新，L04 退出后刷新和后退均不能访问工作台', async ({ page, baseURL }) => {
  await loginPage(page, baseURL);
  await page.reload();
  await expect(page.getByTestId('project-prompt')).toBeEditable();
  // 在浏览器历史中留下一个确实登录过的页面。
  await page.goto('/?view=home');
  await page.getByRole('button', { name: '退出登录', exact: true }).click();
  const loggedOut = async () => {
    await expect(page.getByRole('button', { name: '登录', exact: true })).toBeVisible();
    await expect(page.getByTestId('project-prompt')).toHaveCount(0);
    await expect(page.getByTestId('project-link')).toHaveCount(0);
  };
  await loggedOut();
  await page.goBack();
  await loggedOut();
  await page.reload();
  await loggedOut();
});
