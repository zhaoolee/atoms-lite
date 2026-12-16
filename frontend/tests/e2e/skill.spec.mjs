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
  const command = dialog.getByLabel('连接命令', { exact: true });
  const separate = dialog.getByRole('checkbox', { name: '在终端单独输入令牌' });
  const expiry = dialog.getByText(/^有效至/);
  const regenerate = dialog.getByRole('button', { name: '重新生成令牌' });
  const revoke = dialog.getByRole('button', { name: '撤销令牌' });
  await expect(token).toHaveAttribute('type', 'password');
  async function top(locator) {
    const box = await locator.boundingBox();
    expect(box).not.toBeNull();
    return box.y;
  }
  async function expectIssuedOrder() {
    const commandY = await top(command);
    const separateY = await top(separate);
    const tokenY = await top(token);
    const expiryY = await top(expiry);
    const regenerateY = await top(regenerate);
    const revokeY = await top(revoke);
    expect(commandY).toBeLessThan(separateY);
    expect(separateY).toBeLessThan(tokenY);
    expect(tokenY).toBeLessThan(expiryY);
    expect(regenerateY).toBeGreaterThan(expiryY);
    expect(revokeY).toBeGreaterThan(expiryY);
  }
  await expectIssuedOrder();
  const copy = dialog.getByRole('button', { name: '复制连接命令', exact: true });
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  async function checkCommand({ manual = false } = {}) {
    const current = await token.inputValue();
    expect(current.length > 32).toBe(true);
    expect((await command.inputValue()).includes(current)).toBe(false);
    await copy.click();
    if (manual) {
      await expect(dialog.getByText('已选中，请手动复制。')).toBeVisible();
      await page.keyboard.press('ControlOrMeta+c');
    }
    const copied = await page.evaluate(async () => {
      const text = await navigator.clipboard.readText();
      await navigator.clipboard.writeText('');
      return text;
    });
    const expected = `export ATOMS_LITE_URL="${new URL(baseURL).origin}" ATOMS_LITE_TOKEN="${current}"`;
    expect(copied === expected).toBe(true);
    return current;
  }
  const first = await checkCommand();
  await separate.check();
  await expect(command).toHaveValue(/read -rs ATOMS_LITE_TOKEN/);
  expect((await command.inputValue()).includes(first)).toBe(false);
  await regenerate.click();
  await expect.poll(async () => (await token.inputValue()) !== first).toBe(true);
  await expect(separate).not.toBeChecked();
  const second = await checkCommand();
  const status = async value => (await page.request.get('/api/projects', {
    headers: { Authorization: 'Bearer ' + value },
  })).status();
  expect(await status(first)).toBe(401);
  expect(await status(second)).toBe(200);
  await page.evaluate(() => {
    navigator.clipboard.writeText = async () => {
      delete navigator.clipboard.writeText;
      throw new Error('clipboard unavailable');
    };
  });
  await checkCommand({ manual: true });
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 360, height: 680 });
  await page.getByRole('button', { name: '安装 Skill' }).click();
  await expect(command).toHaveValue(/read -rs ATOMS_LITE_TOKEN/);
  await expect(token).toHaveCount(0);
  expect(await top(command)).toBeLessThan(await top(revoke));
  await revoke.click();
  await expect(dialog.getByRole('button', { name: '生成令牌', exact: true })).toBeVisible();
  await expect(command).toHaveCount(0);
  expect(await status(second)).toBe(401);
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await dialog.getByLabel('关闭安装').click();
  await page.getByLabel('退出登录').click();
});
