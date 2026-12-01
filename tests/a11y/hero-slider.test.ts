import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('Homepage Full-Screen Hero & Photo Slider', () => {
  test('Hero renders with solid card, scroll-down link, and carousel markup', async ({ page }) => {
    await page.goto('/');

    const hero = page.locator('[data-hero-slider]');
    await expect(hero).toBeVisible();
    await expect(hero).toHaveAttribute('role', 'region');
    await expect(hero).toHaveAttribute('aria-roledescription', 'carousel');

    await expect(page.locator('.hero-card h1')).toContainText('Learn a craft by doing, together.');
    await expect(page.locator('.hero-card a.btn-primary')).toHaveAttribute('href', '/sessions');
    await expect(page.locator('.hero-card a.btn-secondary')).toHaveAttribute('href', '/auth/login');

    const scrollLink = page.locator('.hero-landing__scroll');
    await expect(scrollLink).toHaveAttribute('href', '#upcoming-workshops');
    await expect(page.locator('#upcoming-workshops')).toBeVisible();

    const slides = page.locator('[data-slide]');
    await expect(slides).toHaveCount(3);
    await expect(slides.nth(0)).toHaveClass(/is-active/);
  });

  test('Pause button stops advancing and toggles label and aria-live', async ({ page }) => {
    await page.goto('/');

    const track = page.locator('[data-slider-track]');
    const toggleBtn = page.locator('[data-slider-toggle]');

    await expect(toggleBtn).toHaveAttribute('aria-label', 'Pause slideshow');
    await expect(toggleBtn).toHaveAttribute('aria-pressed', 'false');
    await expect(track).toHaveAttribute('aria-live', 'off');

    await toggleBtn.click();

    await expect(toggleBtn).toHaveAttribute('aria-label', 'Play slideshow');
    await expect(toggleBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(track).toHaveAttribute('aria-live', 'polite');

    await toggleBtn.click();

    await expect(toggleBtn).toHaveAttribute('aria-label', 'Pause slideshow');
    await expect(toggleBtn).toHaveAttribute('aria-pressed', 'false');
    await expect(track).toHaveAttribute('aria-live', 'off');
  });

  test('Next, Prev, and dot buttons change the active slide', async ({ page }) => {
    await page.goto('/');

    const slides = page.locator('[data-slide]');
    const dots = page.locator('[data-slider-dot]');

    await expect(slides.nth(0)).toHaveClass(/is-active/);
    await expect(dots.nth(0)).toHaveAttribute('aria-current', 'true');

    await page.locator('[data-slider-next]').click();
    await expect(slides.nth(1)).toHaveClass(/is-active/);
    await expect(dots.nth(1)).toHaveAttribute('aria-current', 'true');

    await page.locator('[data-slider-prev]').click();
    await expect(slides.nth(0)).toHaveClass(/is-active/);
    await expect(dots.nth(0)).toHaveAttribute('aria-current', 'true');

    await dots.nth(2).click();
    await expect(slides.nth(2)).toHaveClass(/is-active/);
    await expect(dots.nth(2)).toHaveAttribute('aria-current', 'true');
  });

  test('Keyboard ArrowLeft and ArrowRight move slides when focus is on controls', async ({ page }) => {
    await page.goto('/');

    const nextBtn = page.locator('[data-slider-next]');
    const slides = page.locator('[data-slide]');

    await nextBtn.focus();
    await page.keyboard.press('ArrowRight');
    await expect(slides.nth(1)).toHaveClass(/is-active/);

    await page.keyboard.press('ArrowLeft');
    await expect(slides.nth(0)).toHaveClass(/is-active/);
  });

  test('With reducedMotion: reduce, slider starts paused and does not auto-advance', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');

    const toggleBtn = page.locator('[data-slider-toggle]');
    const track = page.locator('[data-slider-track]');
    const slides = page.locator('[data-slide]');

    await expect(toggleBtn).toHaveAttribute('aria-label', 'Play slideshow');
    await expect(toggleBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(track).toHaveAttribute('aria-live', 'polite');

    // Clicking play should still not start autoplay under reduced motion
    await toggleBtn.click();
    await expect(toggleBtn).toHaveAttribute('aria-label', 'Play slideshow');
    await expect(slides.nth(0)).toHaveClass(/is-active/);
  });

  test('Homepage has zero axe-core violations (unauthenticated and authenticated)', async ({ page }) => {
    await page.goto('/');
    const guestResults = await new AxeBuilder({ page }).analyze();
    expect(guestResults.violations).toEqual([]);

    await page.goto('/auth/login');
    await page.fill('#email', 'charlie.learner@workshophouse.test');
    await page.fill('#password', 'Password123!');
    await Promise.all([
      page.waitForURL(/\/$/),
      page.click('button[type="submit"]'),
    ]);

    await expect(page.locator('.hero-card a.btn-primary')).toHaveAttribute('href', '/my-sessions');
    await expect(page.locator('.hero-card a.btn-primary')).toContainText('Continue');

    const authResults = await new AxeBuilder({ page }).analyze();
    expect(authResults.violations).toEqual([]);
  });
});
