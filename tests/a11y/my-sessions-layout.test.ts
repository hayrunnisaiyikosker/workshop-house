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
  test('Enrollment cards and action buttons are visible without clipping or wrapping at 1280px for Diana', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await loginAsDiana(page);
    await page.goto('/my-sessions');

    const cards = page.locator('.mysess-card');
    await expect(cards.first()).toBeVisible();

    const check = await page.evaluate(() => {
      const cardEls = Array.from(document.querySelectorAll('.mysess-card'));
      if (cardEls.length === 0) return { found: false, clipped: true, wrapped: true };
      let anyClipped = false;
      let anyWrapped = false;

      for (const card of cardEls) {
        const cardRect = card.getBoundingClientRect();
        const btns = Array.from(card.querySelectorAll<HTMLElement>('.mysess-action-btn'));
        for (const btn of btns) {
          const r = btn.getBoundingClientRect();
          if (r.right > cardRect.right + 1) anyClipped = true;
          if (r.height > 54) anyWrapped = true;
        }
      }

      return {
        found: true,
        clipped: anyClipped || document.documentElement.scrollWidth > window.innerWidth,
        wrapped: anyWrapped,
      };
    });

    expect(check.found).toBe(true);
    expect(check.clipped).toBe(false);
    expect(check.wrapped).toBe(false);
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
