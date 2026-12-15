import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { expect } from '@playwright/test';

// 仅本地回环站点可使用工作区凭证。远程验收单独提供测试账号。
export function credentials(baseURL) {
  const { hostname, protocol } = new URL(baseURL);
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(hostname);
  if (!local && protocol !== 'https:') throw new Error('远程测试地址必须使用 HTTPS');
  let username = process.env.ATOMS_TEST_USERNAME;
  let password = process.env.ATOMS_TEST_PASSWORD;
  if (local && username === undefined && password === undefined) {
    const config = parseEnv(readFileSync(new URL('../.env', import.meta.url), 'utf8'));
    username = config.ATOMS_LOGIN_USERNAME;
    password = config.ATOMS_LOGIN_PASSWORD;
  }
  if (!username?.trim() || !password?.trim()) {
    throw new Error('请配置完整的测试账号。远程环境只读取 ATOMS_TEST_USERNAME 与 ATOMS_TEST_PASSWORD。');
  }
  return { username, password };
}

export async function loginApi(request, baseURL) {
  const res = await request.post('/api/auth/login', {
    data: credentials(baseURL), maxRedirects: 0,
  });
  expect(res.status()).toBe(200);
}

export async function loginPage(page, baseURL) {
  await page.goto('/');
  const submit = page.getByRole('button', { name: '登录', exact: true });
  await expect(submit).toBeVisible();
  expect(new URL(page.url()).origin).toBe(new URL(baseURL).origin);
  const { username, password } = credentials(baseURL);
  await page.getByLabel('用户名', { exact: true }).fill(username);
  const field = page.getByLabel('密码', { exact: true });
  await expect(field).toHaveAttribute('type', 'password');
  try {
    await field.fill(password);
  } catch {
    throw new Error('无法填写密码输入框');
  }
  await submit.click();
  await expect(page.getByTestId('project-prompt')).toBeEditable();
}
