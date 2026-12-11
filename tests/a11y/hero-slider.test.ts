import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('Homepage Full-Screen Hero', () => {
  test('Hero renders with solid card, scroll-down link, and a single image', async ({ page }) => {
    await page.goto('/');

    const hero = page.locator('[data-hero-slider]');
    await expect(hero).toBeVisible();

    await expect(page.locator('.hero-card h1')).toContainText('Learn a craft by doing, together.');
    await expect(page.locator('.hero-card a.btn-primary')).toHaveAttribute('href', '/sessions');
    await expect(page.locator('.hero-card a.btn-secondary')).toHaveAttribute('href', '/auth/login');

    const scrollLink = page.locator('.hero-landing__scroll');
    await expect(scrollLink).toHaveAttribute('href', '#upcoming-workshops');
    await expect(page.locator('#upcoming-workshops')).toBeVisible();

    await expect(page.locator('[data-slide]')).toHaveCount(1);
  });

  test('No slider controls are rendered', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('[data-slider-toggle]')).toHaveCount(0);
    await expect(page.locator('[data-slider-dot]')).toHaveCount(0);
    await expect(page.locator('[data-slider-next]')).toHaveCount(0);
    await expect(page.locator('[data-slider-prev]')).toHaveCount(0);
  });

  test('Homepage has zero axe-core violations (unauthenticated and authenticated)', async ({ page }) => {
    await page.goto('/');
    const guestResults = await new AxeBuilder({ page }).analyze();
    expect(guestResults.violations).toEqual([]);

    await page.goto('/auth/login');
    await page.fill('#email', 'charlie.learner@workshophouse.test');
    await page.fill('#password', 'Password123!');
    await Promise.all([
      page.waitForURL(/\/home$/),
      page.click('button[type="submit"]'),
    ]);

    await expect(page.locator('.hero-card a.btn-primary')).toHaveAttribute('href', '/my-sessions');
    await expect(page.locator('.hero-card a.btn-primary')).toContainText('Continue');

    const authResults = await new AxeBuilder({ page }).analyze();
    expect(authResults.violations).toEqual([]);
  });
});