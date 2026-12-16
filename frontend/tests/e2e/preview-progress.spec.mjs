import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';

// Hold each step until its UI is observable, including long waits for the model.
async function openGeneratingProject(page, current = null) {
  const id = randomUUID();
  const path = '/projects/' + id;
  const task = {
    id: randomUUID(), mode: 'edit', state: 'running',
    steps: ['已接收需求', '准备空白项目', '请求模型生成项目文件'],
  };
  const project = {
    id, name: '专注时钟', current_no: current, tasks: [task], versions: [],
    messages: [{
      seq: 1, task_id: task.id, role: 'user', body: '生成时钟',
      created_at: new Date(Date.now() - 65000).toISOString(),
    }],
  };
  await page.route('/api/projects', route => route.fulfill({ json: { items: [] } }));
  await page.route('/api' + path, route => route.fulfill({ json: project }));
  await page.route('/api' + path + '/versions/1', route => route.fulfill({
    json: { number: 1, html: '<button onclick="this.textContent=1">0</button>' },
  }));
  await page.route('/api' + path + '/tasks/' + task.id + '/stop', route => {
    task.state = 'stopped';
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto(path);
  return { task, project, progress: page.getByTestId('preview-progress') };
}

test('首版预览同步任务步骤，等待时计时，刷新后延续，成功后展示页面', async ({ page }) => {
  const { task, project, progress } = await openGeneratingProject(page);
  const status = progress.getByRole('status');
  const timer = progress.getByRole('timer');
  await expect(status).toHaveText('正在生成项目文件');
  const generatingIcon = progress.locator('svg.grok-icon');
  const senderBrand = page.locator('.sender .brand');
  const avatarIcon = senderBrand.locator('svg.grok-icon');
  await expect(generatingIcon).toBeVisible();
  await expect(generatingIcon).toHaveAttribute('width', '60');
  await expect(generatingIcon).toHaveAttribute('height', '60');
  await expect(senderBrand).toHaveText('Atoms lite');
  await expect(avatarIcon).toBeVisible();
  await expect(avatarIcon).toHaveAttribute('width', '28');
  await expect(avatarIcon).toHaveAttribute('height', '28');
  await expect(timer).toHaveText(/已用时 01:\d\d/);
  const initialTime = await timer.textContent();
  await expect(timer).not.toHaveText(initialTime);
  await page.reload();
  await expect(timer).toHaveText(/已用时 01:\d\d/);
  task.steps.push('返回的文件格式有误，重新生成一次');
  await expect(status).toContainText('重新生成');
  task.state = 'checking';
  task.steps.push('安装 npm 依赖并用 Vite 构建模块');
  await expect(status).toContainText('构建项目');
  task.steps.push('Vite 构建成功 · 在浏览器中检查首页');
  await expect(status).toContainText('正在检查首页');
  task.state = 'succeeded';
  project.current_no = 1;
  await expect(page.getByTestId('project-preview')).toBeVisible();
  await expect(progress).toHaveCount(0);
});

test('修改过程中可操作原预览，停止后保留页面状态，只读提问不显示生成动画', async ({ page }) => {
  const { task, progress } = await openGeneratingProject(page, 1);
  task.progress = { phase: 'receiving', paths: ['src/App.jsx'], characters: 160, lines: 1, tail: ['const x'] };
  const button = page.frameLocator('iframe').getByRole('button');
  await expect(progress).toContainText('src/App.jsx');
  await expect(progress.getByTestId('live-code')).toHaveCount(0);
  await button.click();
  await expect(button).toHaveText('1');
  await page.getByRole('button', { name: '停止' }).click();
  await expect(progress).toHaveCount(0);
  await expect(button).toHaveText('1');
  task.mode = 'ask';
  task.state = 'running';
  await page.reload();
  await expect(page.getByRole('button', { name: '停止' })).toBeVisible();
  await expect(progress).toHaveCount(0);
});

test('分析与代码流可见，片段仅作文本展示，重试时清空旧文件', async ({ page }) => {
  const { task, progress } = await openGeneratingProject(page);
  task.progress = { phase: 'analyzing', chunks: 120, characters: 0 };
  await expect(progress).toContainText('120 个响应片段');
  task.progress.chunks = 250;
  await expect(progress).toContainText('250 个响应片段');
  task.progress = {
    phase: 'receiving', paths: ['index.html', 'src/App.jsx'], characters: 2380,
    lines: 61, tail: ['<img src=x onerror=alert(1)>', 'export default function App()'],
  };
  const code = progress.getByTestId('live-code');
  await expect(code).toContainText('src/App.jsx');
  await expect(code).toContainText('<img src=x');
  await expect(code.locator('img')).toHaveCount(0);
  await expect(progress).toContainText('2,380 字符');
  await expect(page.getByTestId('output-files')).toContainText('index.html');
  await page.reload();
  await expect(code).toContainText('function App');
  task.progress = { phase: 'waiting', characters: 0 };
  task.steps.push('返回的文件格式有误，重新生成一次');
  await expect(progress.getByRole('status')).toContainText('重新生成');
  await expect(code).toHaveCount(0);
  await expect(page.getByTestId('output-files')).not.toContainText('index.html');
});

test('窄屏减少动效时仍可读进度，失败后退出等待', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { task, progress } = await openGeneratingProject(page);
  await page.getByRole('button', { name: '预览', exact: true }).click();
  await expect(progress.getByRole('timer')).toBeVisible();
  await expect(progress.locator('.pixel-wave')).toHaveCSS('animation-name', 'none');
  task.progress = {
    phase: 'receiving', paths: ['src/' + 'a'.repeat(140) + '.css'], characters: 4028,
    lines: 300, tail: ['b'.repeat(640)], idle_seconds: 8,
  };
  await expect(progress.getByTestId('live-code')).toBeVisible();
  await expect(progress).toContainText('8 秒前更新');
  expect(await progress.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  task.state = 'failed';
  await expect(page.getByText('暂无可用预览')).toBeVisible();
  const emptyIcon = page.locator('.empty svg.grok-icon');
  await expect(emptyIcon).toBeVisible();
  await expect(emptyIcon).toHaveAttribute('width', '60');
  await expect(emptyIcon).toHaveAttribute('height', '60');
  await expect(progress).toHaveCount(0);
});
