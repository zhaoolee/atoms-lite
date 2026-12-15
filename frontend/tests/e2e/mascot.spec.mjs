import { test, expect } from '@playwright/test';
import { loginPage } from '../../../TOOLS/test-login.mjs';

test('点击和键盘都能摸摸小螃蟹，状态恢复且输入不变', async ({ page, baseURL }) => {
  await loginPage(page, baseURL);
  const pet = page.getByRole('button', { name: '摸摸小螃蟹', exact: true });
  const crab = pet.locator('img[alt="Clawd"]');
  const heart = pet.getByTestId('mascot-heart');
  const prompt = page.getByTestId('project-prompt');
  const text = '帮我做一个记事本';
  await expect(crab).toBeVisible();
  const happyThenCalm = async () => {
    await expect(pet).toHaveAttribute('data-happy', 'true');
    await expect(heart).toBeVisible();
    await expect(pet).toHaveAttribute('data-happy', 'false', { timeout: 5000 });
    await expect(heart).toHaveCount(0);
  };

  await prompt.fill(text);
  await pet.click();
  await happyThenCalm();
  await expect(prompt).toHaveValue(text);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await pet.press('Enter');
  await happyThenCalm();
  await expect(prompt).toHaveValue(text);
});
