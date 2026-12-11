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

test.describe('Sessions List (/sessions) Accessibility & Views', () => {
  test('Cards and List views have zero axe-core violations as guest', async ({ page }) => {
    await page.goto('/sessions');
    const cardsResults = await new AxeBuilder({ page }).analyze();
    expect(cardsResults.violations).toEqual([]);

    await page.goto('/sessions?view=list');
    const listResults = await new AxeBuilder({ page }).analyze();
    expect(listResults.violations).toEqual([]);
  });

  test('Cards and List views have zero axe-core violations as learner', async ({ page }) => {
    await loginAsLearner(page);

    await page.goto('/sessions');
    const cardsResults = await new AxeBuilder({ page }).analyze();
    expect(cardsResults.violations).toEqual([]);

    await page.goto('/sessions?view=list');
    const listResults = await new AxeBuilder({ page }).analyze();
    expect(listResults.violations).toEqual([]);
  });

  test('filtering by keyword preserves ?q= when switching between Cards and List views', async ({ page }) => {
    await page.goto('/sessions');
    await page.fill('#f-q', 'Pottery');
    await Promise.all([
      page.waitForURL(/\/sessions\?.*q=Pottery/),
      page.click('.filter-form button[type="submit"]'),
    ]);

    await page.locator('.view-switch a', { hasText: 'List' }).click();
    await page.waitForURL(/\/sessions\?.*view=list/);
    expect(page.url()).toContain('q=Pottery');

    await page.locator('.view-switch a', { hasText: 'Cards' }).click();
    await page.waitForURL(/\/sessions/);
    expect(page.url()).toContain('q=Pottery');
  });

  test('no horizontal overflow at 320px width', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/sessions');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow).toBe(false);
  });

  test('Tab order reaches the filter form and Apply filters button', async ({ page }) => {
    await page.goto('/sessions');

    let reachedKeyword = false;
    let reachedApply = false;

    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab');
      const activeId = await page.evaluate(() => ({
        id: document.activeElement?.id || '',
        text: document.activeElement?.textContent?.trim() || '',
        inFilterForm: Boolean(document.activeElement?.closest('.filter-form')),
      }));

      if (activeId.id === 'f-q') reachedKeyword = true;
      if (activeId.inFilterForm && activeId.text === 'Apply filters') {
        reachedApply = true;
        break;
      }
    }

    expect(reachedKeyword).toBe(true);
    expect(reachedApply).toBe(true);
  });
});
