const { test, expect } = require('@playwright/test');
const envConfig = require('../../config/env.config');

test('dashboard opens already logged in', { tag: ['@smoke', '@regression', '@dashboard'] }, async ({ page }) => {
  // 1. Open the dashboard directly. NO login!
  await page.goto('/dashboard.html');

  // 2. We were NOT sent back to the login page
  await expect(page).toHaveURL('/dashboard.html');

  // 3. The right user is shown
  await expect(page.getByTestId('logged-in-user')).toHaveText(envConfig.username);
});