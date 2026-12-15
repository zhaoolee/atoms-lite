import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { loginApi } from '../../../TOOLS/test-login.mjs';

const projects = '/api/projects';

async function create(client, data) {
  const response = await client.post(projects, { data, maxRedirects: 0 });
  expect(response.status()).toBe(202);
  const { project_id, task_id } = await response.json();
  expect(project_id).toEqual(expect.stringMatching(/\S/));
  expect(task_id).toEqual(expect.stringMatching(/\S/));
  return { project_id, task_id };
}

test.beforeEach(async ({ request, baseURL }) => {
  await loginApi(request, baseURL);
});

test('R16 空白请求被拒绝，未知项目不返回其他项目内容', async ({ request }) => {
  const listIds = async () => {
    const response = await request.get(projects);
    expect(response.status()).toBe(200);
    const { items } = await response.json();
    return items.map(item => item.id).sort();
  };
  const before = await listIds();
  const invalid = await request.post(projects, {
    data: { request_id: randomUUID(), prompt: ' \n\t ' },
  });
  expect(invalid.status()).toBe(422);
  expect(await listIds()).toEqual(before);
  const missing = await request.get(projects + '/' + randomUUID(), { maxRedirects: 0 });
  expect(missing.status()).toBe(404);
});

test('R15 同一创建请求只受理一次，重放时参数变化返回冲突 @generation', async ({ request }) => {
  const before = await request.get(projects);
  expect(before.status()).toBe(200);
  const existing = (await before.json()).items.map(item => item.id);
  const data = { stack: 'static', request_id: randomUUID(), prompt: '制作一个只有“雪松”标题的页面' };
  const [original, duplicate] = await Promise.all([create(request, data), create(request, data)]);
  expect(duplicate).toEqual(original);
  expect(await create(request, data)).toEqual(original);
  const changed = await request.post(projects, { data: { ...data, prompt: '改成海棠' } });
  expect(changed.status()).toBe(409);
  const otherStack = await request.post(projects, { data: { ...data, stack: 'react' } });
  expect(otherStack.status()).toBe(409);
  const list = await request.get(projects);
  expect(list.status()).toBe(200);
  const { items } = await list.json();
  expect(items.map(item => item.id).sort()).toEqual([...existing, original.project_id].sort());
  const detail = await request.get(projects + '/' + original.project_id);
  expect(detail.status()).toBe(200);
  const { messages } = await detail.json();
  const inputs = messages.filter(m => m.role === 'user');
  expect(inputs).toHaveLength(1);
  expect(inputs[0]).toMatchObject({ body: data.prompt, task_id: original.task_id });
});

test('D06 未登录的浏览器无法访问已登录用户的项目 @generation',
  async ({ request, playwright, baseURL }) => {
    const marker = '登录后可见-' + randomUUID();
    const { project_id } = await create(request, {
      request_id: randomUUID(), prompt: '生成一个页面，标题为' + marker,
    });
    const path = projects + '/' + project_id;
    const guest = await playwright.request.newContext({ baseURL });
    try {
      const list = await guest.get(projects, { maxRedirects: 0 });
      expect(list.status()).toBe(401);
      const denied = await guest.get(path, { maxRedirects: 0 });
      expect(denied.status()).toBe(401);
      expect(await denied.text()).not.toContain(marker);
      const original = await request.get(path);
      expect(original.status()).toBe(200);
      expect((await original.json()).messages).toEqual(
        expect.arrayContaining([expect.objectContaining({ role: 'user', body: '生成一个页面，标题为' + marker })]),
      );
    } finally {
      await guest.dispose();
    }
  });
