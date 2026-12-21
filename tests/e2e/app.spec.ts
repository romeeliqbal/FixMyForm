import { test, expect } from '@playwright/test';

test.describe('FixMyForm Public Pages & Auth Flow', () => {
  test('landing page renders core value proposition and navigation', async ({ page }) => {
    await page.goto('/');
    await expect(
      page.getByRole('heading', { name: 'Complicated forms. Made simple.' })
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Get Started' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'See How It Works' })).toBeVisible();
  });

  test('navigates to login and signup pages cleanly', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/login/);
    await expect(
      page.getByRole('heading', { name: 'Sign in to your account' })
    ).toBeVisible();

    await page.getByRole('link', { name: 'Create one' }).click();
    await expect(page).toHaveURL(/\/signup/);
    await expect(
      page.getByRole('heading', { name: 'Create your account' })
    ).toBeVisible();
  });

  test('redirects unauthenticated user from /dashboard to /login', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login/);
  });
});
