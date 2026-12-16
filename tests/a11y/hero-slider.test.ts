import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('Homepage Stitch Hero & Responsive Header', () => {
  test('Hero renders with headline, primary CTA, and 3-slide carousel with controls', async ({ page }) => {
    await page.goto('/');

    const hero = page.locator('[data-hero-slider]');
    await expect(hero).toBeVisible();

    await expect(page.locator('.hero-copy h1')).toContainText('Learn a craft by doing, together.');
    await expect(page.locator('.hero-copy a.btn-primary')).toHaveAttribute('href', '/sessions');
    await expect(page.locator('.hero-copy a.btn-secondary')).toHaveAttribute('href', '/auth/login');

    await expect(page.locator('[data-slide]')).toHaveCount(3);
    await expect(page.locator('[data-slider-toggle]')).toHaveCount(1);
    await expect(page.locator('[data-slider-dot]')).toHaveCount(3);
    await expect(page.locator('[data-slider-prev]')).toHaveCount(1);
    await expect(page.locator('[data-slider-next]')).toHaveCount(1);
  });

  test('Header stays 64px tall across all responsive breakpoints (320px to 1440px)', async ({ page }) => {
    const widths = [320, 375, 600, 768, 900, 1024, 1280, 1440];
    await page.goto('/');

    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 });
      const box = await page.locator('.site-header').boundingBox();
      expect(box).not.toBeNull();
      expect(Math.round(box!.height)).toBe(64);
    }
  });

  test('Homepage has zero axe-core violations (unauthenticated, authenticated, and dark mode)', async ({ page }) => {
    await page.goto('/');
    const guestResults = await new AxeBuilder({ page }).analyze();
    expect(guestResults.violations).toEqual([]);

    // Toggle dark mode and verify zero violations
    await page.click('#theme-toggle');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    const darkResults = await new AxeBuilder({ page }).analyze();
    expect(darkResults.violations).toEqual([]);

    // Switch back to light mode and sign in
    await page.click('#theme-toggle');
    await page.goto('/auth/login');
    await page.fill('#email', 'charlie.learner@workshophouse.test');
    await page.fill('#password', 'Password123!');
    await Promise.all([
      page.waitForURL(/\/home$/),
      page.click('button[type="submit"]'),
    ]);

    await expect(page.locator('.hero-copy a.btn-primary')).toHaveAttribute('href', '/sessions');
    await expect(page.locator('.quick-strip')).toHaveCount(0);

    const authResults = await new AxeBuilder({ page }).analyze();
    expect(authResults.violations).toEqual([]);
  });
});
