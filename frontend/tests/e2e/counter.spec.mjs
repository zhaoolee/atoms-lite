import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { loginPage } from '../../../TOOLS/test-login.mjs';

test('D01 登录后可以输入需求，空白和换行不会创建项目', async ({ page, baseURL }) => {
  const creations = [];
  page.on('request', request => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/projects') {
      creations.push(request.url());
    }
  });
  await loginPage(page, baseURL);
  const stack = page.getByLabel('项目技术栈');
  await expect(stack).toHaveValue('react');
  await stack.selectOption('static');
  await expect(stack).toHaveValue('static');
  const prompt = page.getByTestId('project-prompt');
  const submit = page.getByRole('button', { name: '创建并生成', exact: true });
  await expect(prompt).toBeEditable();
  await prompt.fill('    ');
  await expect(submit).toBeDisabled();
  await prompt.press('Enter');
  await prompt.fill('做一个计数器');
  await prompt.press('Shift+Enter');
  await prompt.pressSequentially('start at 0');
  await expect(prompt).toHaveValue('做一个计数器\nstart at 0');
  await expect(submit).toBeEnabled();
  expect(creations).toEqual([]);
});

test('D02–D04 生成计数器、修改功能、刷新并从列表重开 @generation', async ({ page, baseURL }) => {
  test.setTimeout(360_000);
  const title = '青松-' + randomUUID().slice(0, 8);
  const first = `做一个计数器网页，标题为「${title}」。用一个单独的数字显示当前值，初始为 0。提供「加一」和「重置」两个按钮，点击后分别增加 1 和归零。请用 npm 包 clsx 组合按钮样式，并把样式写在独立的 CSS 文件中。`;
  const next = '保留原来的标题、数字和两个按钮，新增「加五」按钮，每次点击增加 5，所有按钮共用同一个数字。重新加载页面从 0 开始。';
  const preview = page.frameLocator('iframe[data-testid="project-preview"]');
  const button = name => preview.getByRole('button', { name, exact: true });
  const value = n => expect(preview.getByText(String(n), { exact: true })).toBeVisible();
  const clickAndCheck = async (name, n) => {
    await button(name).click();
    await value(n);
  };
  const loaded = async version => {
    await expect(page.getByTestId('current-version')).toHaveText(version, { timeout: 140_000 });
    await expect(page.getByTestId('preview-version')).toHaveText(version);
    await expect(preview.getByText(title, { exact: true })).toBeVisible();
  };
  const checkReopened = async () => {
    await loaded('V2');
    for (const input of [first, next]) {
      const message = page.getByTestId('user-message').filter({ hasText: input });
      await expect(message).toHaveCount(1);
    }
    await value(0);
    await clickAndCheck('加五', 5);
  };

  await test.step('D02 输入本轮标题，操作生成的网页并检查文件差异', async () => {
    await loginPage(page, baseURL);
    await expect(page.getByLabel('项目技术栈')).toHaveValue('react');
    await page.getByTestId('project-prompt').fill(first);
    await page.getByRole('button', { name: '创建并生成', exact: true }).click();
    await expect(page.getByTestId('tool-step').first()).toBeVisible({ timeout: 90_000 });
    await loaded('V1');
    await expect(page.getByTestId('project-preview')).toHaveAttribute('sandbox', 'allow-scripts');
    await value(0);
    await clickAndCheck('加一', 1);
    await clickAndCheck('加一', 2);
    await clickAndCheck('重置', 0);
    await expect(button('加五')).toHaveCount(0);
    await page.getByRole('button', { name: '代码', exact: true }).click();
    const tree = page.getByRole('complementary', { name: '项目文件' });
    await expect(tree.getByRole('button', { name: 'index.html' })).toBeVisible();
    await expect(page.getByTestId('tool-step').filter({ hasText: 'Vite 构建成功' })).toBeVisible();
    for (const ext of [/^package\.json$/, /\.css$/, /\.[jt]sx$/]) {
      await tree.getByRole('button', { name: ext }).first().click();
      await expect(page.getByTestId('file-source')).toHaveText(/\S/);
    }
    await tree.getByRole('button', { name: 'package.json' }).click();
    const manifest = JSON.parse(await page.getByTestId('file-source').textContent());
    expect(manifest.dependencies).toMatchObject({
      react: expect.any(String), 'react-dom': expect.any(String), clsx: expect.any(String),
    });
    await page.getByTestId('show-diff').first().click();
    await expect(page.getByText('新增', { exact: true }).first()).toBeVisible();
    await expect(page.getByTestId('file-diff')).toHaveText(/\S/);
    await page.getByTestId('preview-tab').click();
  });

  const projectPath = new URL(page.url()).pathname;
  expect(projectPath).not.toBe('/');
  await test.step('D03 沿用项目，只增加一个按钮', async () => {
    await page.getByTestId('chat-input').fill(next);
    await page.getByRole('button', { name: '发送', exact: true }).click();
    await loaded('V2');
    expect(new URL(page.url()).pathname).toBe(projectPath);
    await value(0);
    await clickAndCheck('加五', 5);
    await clickAndCheck('加一', 6);
    await clickAndCheck('重置', 0);
  });

  await test.step('D04 刷新后和从项目列表重开后都能使用 V2', async () => {
    await page.reload();
    await checkReopened();
    await page.goto('/');
    const project = page.getByTestId('project-link').and(page.locator(`a[href="${projectPath}"]`));
    await expect(project).toHaveCount(1);
    await project.click();
    await checkReopened();
  });

  await test.step('恢复 V1，保留 V2 并可切回', async () => {
    const restore = async version => {
      await page.getByRole('button', { name: '历史版本' }).click();
      page.once('dialog', dialog => dialog.accept());
      await page.getByRole('button', { name: '恢复', exact: true }).click();
      await loaded(version);
    };
    await restore('V1');
    await expect(button('加五')).toHaveCount(0);
    await clickAndCheck('加一', 1);
    await restore('V2');
    await checkReopened();
    const pending = page.waitForEvent('download');
    await page.getByRole('link', { name: '下载源码和离线预览' }).click();
    const zip = await pending;
    expect(zip.suggestedFilename()).toMatch(/-v2\.zip$/);
    expect(await zip.failure()).toBeNull();
    await zip.delete();
  });
});
