import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('Public Pages (/about and /community) Accessibility & Layout', () => {
  test('/about and /community have zero axe-core violations (unauthenticated)', async ({ page }) => {
    for (const route of ['/about', '/community']) {
      await page.goto(route);
      await expect(page.locator(`nav.main-nav a[href="${route}"]`)).toHaveAttribute('aria-current', 'page');
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);
    }
  });

  test('/about and /community have zero axe-core violations (authenticated)', async ({ page }) => {
    await page.goto('/auth/login');
    await page.fill('#email', 'charlie.learner@workshophouse.test');
    await page.fill('#password', 'Password123!');
    await Promise.all([
      page.waitForURL(/\/home$/),
      page.click('button[type="submit"]'),
    ]);

    for (const route of ['/about', '/community']) {
      await page.goto(route);
      await expect(page.locator(`nav.main-nav a[href="${route}"]`)).toHaveAttribute('aria-current', 'page');
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);
    }
  });

  test('Keyboard tab order reaches Community and About nav links', async ({ page }) => {
    await page.goto('/');

    const visitedHrefs: string[] = [];
    for (let i = 0; i < 10; i++) {
      await page.keyboard.press('Tab');
      const href = await page.evaluate(() => {
        const el = document.activeElement;
        return el && el.tagName === 'A' ? el.getAttribute('href') : null;
      });
      if (href) visitedHrefs.push(href);
    }

    expect(visitedHrefs).toContain('/community');
    expect(visitedHrefs).toContain('/about');
  });

  test('No horizontal overflow at 320px width on /, /about, and /community', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });

    for (const route of ['/', '/about', '/community']) {
      await page.goto(route);
      const overflow = await page.evaluate(() => {
        return document.documentElement.scrollWidth > document.documentElement.clientWidth;
      });
      expect(overflow).toBe(false);
    }
  });
});
