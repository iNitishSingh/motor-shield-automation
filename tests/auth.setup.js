const{test:setup,expect}=require('@playwright/test');
const envConfig=require('../config/env.config');    
const {LoginPage}=require('../pages/LoginPage');

const authFile = '.auth/agent.json';

setup('login as agent and save session', async ({ page }) => {
  // TODO 1: create LoginPage, goto, login with envConfig.username / password
  const login = new LoginPage(page);
  await login.goto();
  await login.login(envConfig.username, envConfig.password);

  // TODO 2: wait until really logged in (otherwise we might save BEFORE the token exists!)
  await expect(page).toHaveURL('/dashboard.html');
  await expect(page.getByTestId('logged-in-user')).toHaveText(envConfig.username);

  // TODO 3: save the session
  //         hint: await page.context().storageState({ path: authFile });
    await page.context().storageState({ path: authFile });
});