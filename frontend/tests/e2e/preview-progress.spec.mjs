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
  // Let the compact progress row settle above the iframe and check that its clock stays live.
  const timer = progress.getByRole('timer');
  const firstTick = await timer.textContent();
  await expect(timer).not.toHaveText(firstTick);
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
    phase: 'receiving', paths: ['index.html', 'src/App.jsx'], characters: 2380, idle_seconds: 0,
    lines: 61, tail: ['<img src=x onerror=alert(1)>', 'export default function App()'],
  };
  const code = progress.getByTestId('live-code');
  await expect(code).toContainText('src/App.jsx');
  await expect(code).toContainText('<img src=x');
  await expect(code.locator('img')).toHaveCount(0);
  await expect(progress).toContainText('2,380 字符');
  await expect(progress).toContainText('刚刚更新');
  task.progress.idle_seconds = 17;
  await expect(progress).toContainText('17 秒前更新');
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

test('画中画不可用时给出提示，构建和停止不受影响', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(document, 'pictureInPictureEnabled', { value: false }));
  const { progress } = await openGeneratingProject(page);
  await page.getByLabel('开启画中画').click();
  await expect(page.getByRole('alert')).toContainText('未开放');
  await expect(progress).toBeVisible();
  await page.getByRole('button', { name: '停止' }).click();
  await expect(progress).toHaveCount(0);
});

test('原生画中画在后台更新视频画面，结束后释放视频轨道', async ({ page, context }) => {
  test.skip(!process.env.ATOMS_TEST_PIP, 'Requires headed Chromium with a display');
  const { task, project } = await openGeneratingProject(page);
  await page.getByLabel('开启画中画').click();
  await expect(page.getByLabel('关闭画中画')).toBeVisible();
  const video = page.locator('video');
  const track = await video.evaluateHandle(v => v.srcObject.getVideoTracks()[0]);
  expect(await video.evaluate(v => document.pictureInPictureElement === v &&
    v.videoWidth === 720 && v.srcObject.getAudioTracks().length === 0)).toBe(true);
  // Read decoded pixels, excluding the clock and activity meter.
  const sample = (y = 156) => video.evaluate((v, y) => {
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 74;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(v, 0, -y);
    return ctx.getImageData(0, 0, 720, 74).data.reduce((a, b) => a + b, 0);
  }, y);
  const waiting = await sample(253);
  task.progress = { phase: 'receiving', characters: 420, chunks: 5, idle_seconds: 1 };
  await expect(page.getByTestId('preview-progress')).toContainText('420 字符');
  await expect.poll(() => sample(253)).not.toBe(waiting);
  const first = await sample();
  const stats = await sample(253);
  // Playwright keeps document.visibilityState visible. Check the native tab focus instead.
  const session = await context.newCDPSession(page);
  await session.send('Emulation.setFocusEmulationEnabled', { enabled: false });
  const other = await context.newPage();
  await other.bringToFront();
  await expect.poll(() => page.evaluate(() => document.hasFocus())).toBe(false);
  expect(await other.evaluate(() => document.hasFocus())).toBe(true);
  task.progress.idle_seconds = 19;
  await expect.poll(() => sample(253)).not.toBe(stats);
  const idle = await sample(253);
  task.progress.characters = 12345;
  await expect.poll(() => sample(253)).not.toBe(idle);
  task.state = 'checking';
  task.steps.push('安装 npm 依赖并用 Vite 构建模块');
  await expect.poll(sample).not.toBe(first);
  const checking = await sample();
  task.state = 'succeeded';
  project.current_no = 1;
  await expect.poll(sample).not.toBe(checking);
  expect(await page.evaluate(() => !document.hasFocus() && !!document.pictureInPictureElement)).toBe(true);
  await page.bringToFront();
  await page.getByLabel('关闭画中画').click();
  await expect.poll(() => track.evaluate(t => t.readyState)).toBe('ended');
  await expect(page.getByLabel('开启画中画', { exact: true })).toBeVisible();
  await expect(page.getByTestId('project-preview')).toBeVisible();
});

test('工作台独立手动开关画中画，关闭小窗不停止生成或自动重开', async ({ page }) => {
  test.skip(!process.env.ATOMS_TEST_PIP, 'Requires headed Chromium with a display');
  const calls = [];
  page.on('request', request => {
    if (request.url().includes('/api/skill') || request.url().endsWith('/stop')) calls.push(request.url());
  });
  const { progress, task } = await openGeneratingProject(page);
  const open = page.getByRole('button', { name: '开启画中画' });
  const close = page.getByRole('button', { name: '关闭画中画' });
  const video = page.locator('video');
  const expectClosed = async () => {
    await expect(open).toBeEnabled();
    await expect(open).toHaveAttribute('aria-pressed', 'false');
    expect(await video.evaluate(v => !document.pictureInPictureElement && !v.srcObject)).toBe(true);
  };
  await expectClosed();
  await open.click();
  await expect(close).toHaveAttribute('aria-pressed', 'true');
  await close.click();
  await expectClosed();
  task.steps.push('安装 npm 依赖并用 Vite 构建模块');
  task.state = 'checking';
  await expect(progress).toContainText('构建项目');
  await expectClosed();
  await open.click();
  await expect(close).toBeEnabled();
  // Closing the native window bypasses the page button.
  await page.evaluate(() => document.exitPictureInPicture());
  await expectClosed();
  await expect(progress).toBeVisible();
  expect(calls).toEqual([]);
});
