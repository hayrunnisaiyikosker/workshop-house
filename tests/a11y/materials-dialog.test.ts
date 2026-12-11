import { test, expect, type Page } from '@playwright/test';

async function loginAsLearner(page: Page) {
  await page.goto('/auth/login');
  await page.fill('input[name="email"]', 'fiona.learner@workshophouse.test');
  await page.fill('input[name="password"]', 'Password123!');
  await Promise.all([
    page.waitForURL((url) => url.pathname === '/home'),
    page.click('button[type="submit"]'),
  ]);
}

async function goToMySessions(page: Page) {
  await page.goto('/my-sessions');
}

test.describe('Materials Confirm Dialog', () => {
  test('normal click opens the materials dialog', async ({ page }) => {
    await loginAsLearner(page);
    await goToMySessions(page);

    const sessionLink = page.locator('a[data-materials-trigger]').first();
    await expect(sessionLink).toBeVisible();

    const href = await sessionLink.getAttribute('href');
    await sessionLink.click();

    const dialog = page.locator('#materials-confirm-dialog');
    await expect(dialog).toHaveAttribute('open', '');

    const openLink = page.locator('#materials-confirm-open');
    await expect(openLink).toHaveAttribute('href', href!);
  });

  test('Esc closes the dialog and returns focus to the trigger', async ({ page }) => {
    await loginAsLearner(page);
    await goToMySessions(page);

    const sessionLink = page.locator('a[data-materials-trigger]').first();
    await sessionLink.click();

    const dialog = page.locator('#materials-confirm-dialog');
    await expect(dialog).toHaveAttribute('open', '');

    await page.keyboard.press('Escape');
    await expect(dialog).not.toHaveAttribute('open', '');
    await expect(sessionLink).toBeFocused();
  });

  test('ctrl+click does NOT open the dialog', async ({ page }) => {
    await loginAsLearner(page);
    await goToMySessions(page);

    const sessionLink = page.locator('a[data-materials-trigger]').first();
    const dialog = page.locator('#materials-confirm-dialog');

    // Ctrl+click opens a new tab, so catch it and close it.
    const popupPromise = page.context().waitForEvent('page');
    await sessionLink.click({ modifiers: ['Control'] });
    const popup = await popupPromise;
    await popup.close();

    await expect(dialog).not.toHaveAttribute('open', '');
  });
});