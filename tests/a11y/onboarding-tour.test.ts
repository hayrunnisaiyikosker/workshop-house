import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function loginAsLearner(page: Page) {
  await page.goto('/auth/login');
  await page.fill('input[name="email"]', 'charlie.learner@workshophouse.test');
  await page.fill('input[name="password"]', 'Password123!');
  await Promise.all([
    page.waitForURL((url) => url.pathname === '/home'),
    page.click('button[type="submit"]'),
  ]);
}

test.describe('Onboarding Tour', () => {
  test('prompt appears for fresh learner, Next/Back change step counter, Esc closes and returns focus, axe 0 violations', async ({ page }) => {
    await loginAsLearner(page);

    const prompt = page.locator('#tour-prompt');
    await expect(prompt).toBeVisible();
    await expect(prompt).toContainText('Take a 1-minute tour?');

    const startBtn = page.locator('#tour-prompt-start');
    await startBtn.click();

    const dialog = page.locator('#onboarding-tour-dialog');
    await expect(dialog).toHaveAttribute('open', '');

    const counter = page.locator('#tour-step-counter');
    await expect(counter).toHaveText('Step 1 of 5');

    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);

    await page.locator('#tour-next-btn').click();
    await expect(counter).toHaveText('Step 2 of 5');

    await page.locator('#tour-back-btn').click();
    await expect(counter).toHaveText('Step 1 of 5');

    await page.keyboard.press('Escape');
    await expect(dialog).not.toHaveAttribute('open', '');
    await expect(startBtn).toBeFocused();
  });

  test('dismissed state persists after reload and tour can be replayed from account menu', async ({ page }) => {
    await loginAsLearner(page);

    const prompt = page.locator('#tour-prompt');
    await expect(prompt).toBeVisible();

    await page.locator('#tour-prompt-dismiss').click();
    await expect(prompt).toBeHidden();

    await page.reload();
    await expect(prompt).toBeHidden();

    await page.locator('#account-menu-button').click();
    await page.locator('[data-start-tour]').click();

    const dialog = page.locator('#onboarding-tour-dialog');
    await expect(dialog).toHaveAttribute('open', '');
    await expect(page.locator('#tour-step-counter')).toHaveText('Step 1 of 5');
  });
});
