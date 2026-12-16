import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { credentials, loginApi } from '../../../TOOLS/test-login.mjs';

const list = '/api/projects';
const login = '/api/auth/login';
const noRedirect = { maxRedirects: 0 };

test('L02 错误密码和未知用户得到同一拒绝信息，不能读取项目', async ({ request, baseURL }) => {
  const { username } = credentials(baseURL);
  for (const user of [username, 'unknown-' + randomUUID()]) {
    const response = await request.post(login, {
      ...noRedirect, data: { username: user, password: randomUUID() },
    });
    expect(response.status()).toBe(401);
    const body = await response.json();
    expect(body.message === '用户名或密码错误').toBe(true);
    expect((await request.get(list, noRedirect)).status()).toBe(401);
  }
});

test('L03 会话可读取项目，L04 退出使原会话在服务端失效',
  async ({ request, baseURL, playwright }) => {
    await loginApi(request, baseURL);
    const projects = await request.get(list, noRedirect);
    expect(projects.status()).toBe(200);
    expect((await projects.json()).username === credentials(baseURL).username).toBe(true);
    const state = await request.storageState();
    const session = state.cookies.find(cookie => cookie.name === 'atoms_session');
    expect(Boolean(session?.value && session.httpOnly)).toBe(true);
    if (new URL(baseURL).protocol === 'https:') expect(session.secure).toBe(true);
    // 只在内存中保留同一测试会话，验证退出后旧会话也失效。
    const previous = await playwright.request.newContext({ baseURL, storageState: state });
    try {
      expect((await previous.get(list, noRedirect)).status()).toBe(200);
      const logout = await request.post('/api/auth/logout', noRedirect);
      expect(logout.status()).toBe(204);
      for (const context of [request, previous]) {
        expect((await context.get(list, noRedirect)).status()).toBe(401);
      }
    } finally {
      await previous.dispose();
    }
  });

test('L05 未登录不得读取项目、订阅事件、预览或启动生成', async ({ request }) => {
  const project = list + '/' + randomUUID();
  expect((await request.delete(project, noRedirect)).status()).toBe(401);
  for (const path of [list, project, project + '/events', project + '/files', project + '/versions/1/export', project + '/tasks/' + randomUUID() + '/diff']) {
    const response = await request.get(path, { ...noRedirect, timeout: 5000 });
    expect(response.status(), path).toBe(401);
  }
  for (const path of [list, project + '/tasks', project + '/versions/' + randomUUID() + '/preview']) {
    const response = await request.post(path, {
      ...noRedirect, data: { request_id: randomUUID(), prompt: '未登录测试请求' },
    });
    expect(response.status(), path).toBe(401);
  }
});
