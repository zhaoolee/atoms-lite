import { test, expect } from '@playwright/test';
import { loginPage } from '../../../TOOLS/test-login.mjs';

test('R01–R02 博客只读提问、局部改色、恢复和继续修改 @generation', async ({ page, baseURL }) => {
  test.setTimeout(480_000);
  await loginPage(page, baseURL);
  await page.getByLabel('项目技术栈').selectOption('static');
  const frame = page.frameLocator('iframe[data-testid="project-preview"]');
  const text = value => frame.getByText(value, { exact: true });
  const loaded = async (n, title) => {
    await expect(page.getByTestId('preview-version')).toHaveText('V' + n, { timeout: 150_000 });
    await expect(text(title)).toBeVisible();
  };
  const send = async prompt => {
    await page.getByTestId('chat-input').fill(prompt);
    await page.getByRole('button', { name: '发送', exact: true }).click();
  };
  const white = 'rgb(255, 255, 255)';
  const green = 'rgb(220, 252, 231)';
  const posts = [['第一场雪', '雪落在木屋的窗沿。'], ['林间散步', '脚下是松软的落叶。']];
  const readPosts = async color => {
    for (const [title, body] of posts) {
      await expect(frame.locator('body')).toHaveCSS('background-color', color);
      await text(title).click();
      await expect(text(body)).toBeVisible();
      await expect(frame.locator('body')).toHaveCSS('background-color', white);
      await text('返回首页').click();
      await expect(text(posts[0][0])).toBeVisible();
      await expect(text(posts[1][0])).toBeVisible();
    }
  };
  await page.getByTestId('project-prompt').fill(
    '做一个叫「山间笔记」的个人博客。用 body 背景色设置全页白底。首页只列出两篇文章标题「第一场雪」和「林间散步」。点击标题进入独立文章视图，正文分别为「雪落在木屋的窗沿。」和「脚下是松软的落叶。」。按「返回首页」回到列表。标题、正文和按钮文字各自独立显示，不加图标和标点。'
  );
  await page.getByRole('button', { name: '创建并生成' }).click();
  await loaded(1, '山间笔记');
  await readPosts(white);
  await page.getByLabel('对话模式').selectOption('ask');
  await send('首页列出了几篇文章？只回复阿拉伯数字。');
  await expect(page.locator('.answer p').last()).toHaveText('2', { timeout: 130_000 });
  await expect(page.getByTestId('show-diff')).toHaveCount(1);
  await page.getByLabel('对话模式').selectOption('edit');
  await send('只修改首页的 body 背景色为 #DCFCE7，保留标题、内容与交互，文章视图的 body 仍然保持白色。');
  await loaded(2, '山间笔记');
  await readPosts(green);
  await page.getByRole('button', { name: '历史版本' }).click();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: '恢复', exact: true }).click();
  await loaded(1, '山间笔记');
  await page.reload();
  await loaded(1, '山间笔记');
  await send('只将博客标题改为「山间来信」，保留其他内容和功能。');
  await loaded(3, '山间来信');
  await readPosts(white);
  await page.getByRole('button', { name: '历史版本' }).click();
  const history = page.getByRole('dialog');
  await expect(history.locator('.version').first()).toContainText('基于 V1');
  await expect(history.locator('.version')).toHaveCount(3);
});
