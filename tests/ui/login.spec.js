const { test, expect } = require('@playwright/test');
const { LoginPage } = require('../../pages/LoginPage');
const envConfig = require('../../config/env.config');
test.use({ storageState: { cookies: [], origins: [] } });

test.describe('Login Page Tests', () => {

    test('Login with valid credentials', { tag: ['@smoke', '@regression', '@login'] }, async ({ page }) => {
        const login = new LoginPage(page);
        await login.goto();
        await login.login(envConfig.username, envConfig.password);
        await expect(page).toHaveURL('/dashboard.html');
        await expect(page.getByTestId('logged-in-user')).toHaveText(envConfig.username);
    });

    test('Login with wrong password', { tag: ['@regression', '@login'] }, async ({ page }) => {
        const login = new LoginPage(page);
        await login.goto();
        await login.login(envConfig.username, 'WrongPass@1');
        await expect(login.errorMessage).toHaveText('Username or password is incorrect');
    });

    test('Login with empty credentials', { tag: ['@regression', '@login'] }, async ({ page }) => {
        const login = new LoginPage(page);
        await login.goto();
        await login.login('', '');
        await expect(login.errorMessage).toHaveText('Username or password is incorrect');
    });
});
