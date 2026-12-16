import { test, expect } from '@playwright/test';

const icon = 'M2 12A10 10 0 1 1 12 22ZM9.7 11.9L18.5 5.5L12.1 14.3Z';
const items = Array.from({ length: 32 }, (_, i) => ({
  id: String(i + 1), name: i ? '项目名称'.repeat(16) : '专注时钟',
  current_no: i ? null : 2, updated_at: '2026-12-15', icon_path: i ? null : icon,
}));

test.beforeEach(async ({ page }) => {
  await page.route('/api/projects', route => route.fulfill({ json: { items, username: 'demo-account' } }));
  await page.goto('/');
});

test('账户固定在底部，桌面和手机设置可查看作者及开源地址', async ({ page }) => {
  for (const width of [1200, 360]) {
    await page.setViewportSize({ width, height: 700 });
    await expect(page.getByRole('heading', { name: /^(上午好|下午好|傍晚好|晚上好|深夜里)，你的创意从这里开始$/ })).toBeVisible();
    if (width === 360) await page.getByLabel('打开项目导航').click();
    const name = page.getByText('demo-account', { exact: true });
    await expect(name).toBeInViewport();
    await page.getByTestId('project-link').last().scrollIntoViewIfNeeded();
    await expect(name).toBeInViewport();
    expect((await name.boundingBox()).y).toBeGreaterThan(620);
    const source = page.getByRole('link', { name: /在 GitHub 上查看源码/ });
    await expect(source).toBeInViewport();
    await expect(source).toHaveAttribute('href', 'https://github.com/zhaoolee/atoms-lite');
    await expect(page.locator('.account-avatar')).toBeVisible();
    await page.getByRole('button', { name: '设置', exact: true }).click();
    const settings = page.getByRole('dialog', { name: '设置' });
    await expect(settings.getByText('zhaoolee', { exact: true })).toHaveAttribute('href', 'https://github.com/zhaoolee');
    const url = 'https://github.com/zhaoolee/atoms-lite';
    await expect(settings.getByText(url)).toHaveAttribute('href', url);
    expect(await settings.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    if (width === 360) await settings.getByLabel('关闭设置').click();
    else await page.keyboard.press('Escape');
    await expect(settings).toHaveCount(0);
    await expect(page.getByRole('button', { name: '设置', exact: true })).toBeFocused();
  }
});

test('问候语按本地时间定时更新并在页面重新可见时校准', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 0, 1, 11, 30) });
  await page.reload();
  const heading = page.getByRole('heading', { name: /你的创意从这里开始$/ });
  await expect(heading).toHaveAccessibleName('上午好，你的创意从这里开始');
  await page.clock.fastForward('30:01');
  await expect(heading).toHaveAccessibleName('下午好，你的创意从这里开始');
  for (const [hour, text] of [[17, '傍晚好'], [19, '晚上好'], [23, '深夜里'], [5, '上午好']]) {
    await page.clock.setFixedTime(new Date(2026, 0, 2, hour, 0));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(heading).toHaveAccessibleName(`${text}，你的创意从这里开始`);
  }
});

test('取消和删除失败保留项目，手机确认删除后只移除目标项目', async ({ page }) => {
  const prompt = page.getByTestId('project-prompt');
  await prompt.fill('保留未发送的内容');
  const remove = page.getByRole('button', { name: '删除项目 专注时钟' });
  const dialog = page.getByRole('dialog', { name: '删除「专注时钟」？' });
  const confirm = dialog.getByRole('button', { name: '删除项目' });
  let calls = 0;
  await page.route('/api/projects/1?*', route => {
    expect(route.request().method()).toBe('DELETE');
    expect(new URL(route.request().url()).searchParams.get('updated_at')).toBe(items[0].updated_at);
    calls++;
    return calls === 1 ? route.fulfill({ status: 409, json: { detail: '当前项目仍在生成' } })
      : route.fulfill({ status: 204 });
  });
  await page.getByTestId('project-link').first().hover();
  await remove.click();
  await expect(dialog).toContainText('无法恢复');
  await dialog.getByText('取消').click();
  expect(calls).toBe(0);
  await remove.click();
  await confirm.click();
  await expect(dialog.getByRole('alert')).toContainText('停止生成');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('project-link')).toHaveCount(items.length);
  await page.setViewportSize({ width: 360, height: 700 });
  await page.getByLabel('打开项目导航').click();
  await remove.click();
  await confirm.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('project-link')).toHaveCount(items.length - 1);
  await expect(page.getByTestId('project-link').first()).toHaveAttribute('href', '/projects/2');
  await page.getByLabel('关闭项目导航').click();
  await expect(prompt).toHaveValue('保留未发送的内容');
  expect(calls).toBe(2);
});

test('左栏独立滚动，保留项目图标、版本和入口，收起后不丢失输入', async ({ page }) => {
  const recent = page.getByRole('navigation', { name: '最近项目' });
  const links = recent.getByTestId('project-link');
  const prompt = page.getByTestId('project-prompt');
  await expect(links).toHaveCount(items.length);
  await expect(links.first()).toHaveAttribute('href', '/projects/1');
  await expect(links.first()).toContainText('V2');
  await expect(links.first().locator('path')).toHaveAttribute('d', icon);
  await expect(links.last().locator('svg.grok-icon')).toHaveCount(1);
  await prompt.fill('保留需求');
  await page.locator('.launch').evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
  const box = await prompt.boundingBox();
  const list = await recent.boundingBox();
  expect(list.x + list.width).toBeLessThan(box.x);
  await links.last().scrollIntoViewIfNeeded();
  await expect(links.last()).toBeInViewport();
  expect(await prompt.boundingBox()).toEqual(box);
  await page.getByLabel('收起项目导航').click();
  await expect(recent).toBeHidden();
  await page.getByLabel('打开项目导航').click();
  await expect(prompt).toHaveValue('保留需求');
  await page.getByRole('button', { name: '新建项目' }).click();
  await expect(prompt).toHaveValue('');
  await expect(prompt).toBeFocused();
});

test('手机抽屉支持退出、回到创作框以及直接进入项目', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 700 });
  const open = page.getByLabel('打开项目导航');
  const drawer = page.getByRole('dialog', { name: '项目导航' });
  await open.click();
  await expect(drawer).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await open.click();
  await drawer.getByRole('button', { name: '新建项目' }).click();
  await expect(page.getByTestId('project-prompt')).toBeFocused();
  await open.click();
  await page.route('/api/projects/1', route => route.fulfill({
    json: { ...items[0], current_no: null, messages: [], tasks: [], versions: [] },
  }));
  await drawer.getByTestId('project-link').first().click();
  await expect(page.getByTestId('chat-input')).toBeVisible();
  await expect(page).toHaveURL(/\/projects\/1$/);
});
