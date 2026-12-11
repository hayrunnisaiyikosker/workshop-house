import { test, expect, type Page } from '@playwright/test';

async function loginAsDiana(page: Page) {
  await page.goto('/auth/login');
  await page.fill('input[name="email"]', 'diana.learner@workshophouse.test');
  await page.fill('input[name="password"]', 'Password123!');
  await Promise.all([
    page.waitForURL((url) => url.pathname === '/home'),
    page.click('button[type="submit"]'),
  ]);
}

test.describe('My Sessions Layout (/my-sessions)', () => {
  test('Actions column is fully visible without clipping at 1280px for Diana', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await loginAsDiana(page);
    await page.goto('/my-sessions');

    const tableWrap = page.locator('.table-responsive');
    await expect(tableWrap).toBeVisible();

    const clipCheck = await page.evaluate(() => {
      const wrap = document.querySelector('.table-responsive');
      if (!wrap) return { found: false, clipped: true };
      const wrapRect = wrap.getBoundingClientRect();
      const actionCells = Array.from(
        wrap.querySelectorAll('thead th:last-child, tbody td:last-child')
      );
      const anyClipped = actionCells.some((cell) => {
        const rect = cell.getBoundingClientRect();
        return rect.right > wrapRect.right + 1;
      });
      return {
        found: true,
        scrollWidth: wrap.scrollWidth,
        clientWidth: wrap.clientWidth,
        clipped: anyClipped || wrap.scrollWidth > wrap.clientWidth + 1,
      };
    });

    expect(clipCheck.found).toBe(true);
    expect(clipCheck.clipped).toBe(false);
  });

  test('page body has no horizontal scroll at 320px for Diana', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await loginAsDiana(page);
    await page.goto('/my-sessions');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow).toBe(false);
  });
});
