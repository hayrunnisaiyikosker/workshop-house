import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('Homepage Stitch Hero, Footer, About & Community', () => {
  test('Hero renders with headline, primary CTA, overhanging caption, and 3-slide carousel', async ({ page }) => {
    await page.goto('/');

    const hero = page.locator('[data-hero-slider]');
    await expect(hero).toBeVisible();

    await expect(page.locator('.hero-copy h1')).toContainText('Learn a craft by doing, together.');
    await expect(page.locator('.hero-copy a.btn-primary')).toHaveAttribute('href', '/sessions');
    await expect(page.locator('.hero-copy a.btn-secondary')).toHaveAttribute('href', '/auth/login');
    await expect(page.locator('.hero__scroll')).toHaveAttribute('href', '#workshops');

    await expect(page.locator('[data-slide]')).toHaveCount(3);
    await expect(page.locator('[data-slider-caption]')).toBeVisible();
    await expect(page.locator('[data-slider-toggle]')).toHaveCount(1);
    await expect(page.locator('[data-slider-dot]')).toHaveCount(3);
    await expect(page.locator('[data-slider-prev]')).toHaveCount(1);
    await expect(page.locator('[data-slider-next]')).toHaveCount(1);
  });

  test('Hero fits the first viewport without next section peeking across key viewports', async ({ page }) => {
    const viewports = [
      { width: 1920, height: 920 },
      { width: 1440, height: 800 },
      { width: 1366, height: 768 },
      { width: 1280, height: 720 },
      { width: 390, height: 844 },
    ];

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      await page.goto('/');
      const workshopsBox = await page.locator('#workshops').boundingBox();
      expect(workshopsBox).not.toBeNull();
      expect(workshopsBox!.y).toBeGreaterThanOrEqual(vp.height - 2);
    }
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

  test('Footer uses the --footer-bg token in light and dark modes', async ({ page }) => {
    await page.goto('/');
    const lightBg = await page.locator('.site-footer').evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(lightBg).toBe('rgb(63, 46, 30)');

    await page.click('#theme-toggle');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    const darkBg = await page.locator('.site-footer').evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(darkBg).toBe('rgb(20, 14, 11)');
  });

  test('Home, About, and Community load with no failed image requests and render trainer cards', async ({ page }) => {
    const failedImages: string[] = [];
    page.on('response', (res) => {
      if (res.request().resourceType() === 'image' && res.status() >= 400) {
        failedImages.push(`${res.status()} ${res.url()}`);
      }
    });

    for (const route of ['/', '/about', '/community']) {
      await page.goto(route);
      await page.waitForLoadState('networkidle');
    }

    await expect(page.locator('.trainer-card')).toHaveCount(2);
    expect(failedImages).toEqual([]);
  });

  test('Home, About, and Community have zero axe-core violations in light and dark modes and work authenticated', async ({ page }) => {
    for (const route of ['/', '/about', '/community']) {
      await page.goto(route);
      const lightResults = await new AxeBuilder({ page }).analyze();
      expect(lightResults.violations).toEqual([]);

      await page.click('#theme-toggle');
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      const darkResults = await new AxeBuilder({ page }).analyze();
      expect(darkResults.violations).toEqual([]);

      // Reset to light mode for next route
      await page.click('#theme-toggle');
    }

    await page.goto('/auth/login');
    await page.fill('#email', 'charlie.learner@workshophouse.test');
    await page.fill('#password', 'Password123!');
    await Promise.all([
      page.waitForURL(/\/home$/),
      page.click('button[type="submit"]'),
    ]);

    for (const route of ['/home', '/about', '/community']) {
      await page.goto(route);
      const authResults = await new AxeBuilder({ page }).analyze();
      expect(authResults.violations).toEqual([]);
    }
  });
});
