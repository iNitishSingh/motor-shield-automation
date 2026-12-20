const { test, expect } = require('@playwright/test');
const { CustomerPage } = require('../../pages/CustomerPage');
const { QuotePage } = require('../../pages/QuotePage');
const { expectedMotorPremium } = require('../../utils/motorPremium');

const customer = {
  firstName: 'Rahul', lastName: 'Sharma', dob: '1990-05-10',
  email: 'rahul.sharma@test.com', mobile: '9876543210', city: 'Pune',
};

test.describe('Motor quote', () => {

  // Runs BEFORE EACH test: create a customer and open the Quote page
  test.beforeEach(async ({ page }) => {
    const customerPage = new CustomerPage(page);
    await customerPage.goto();
    await customerPage.createCustomer(customer);
    await customerPage.goToQuote();
  });

  test('BRD example premium matches oracle', { tag: ['@smoke', '@regression', '@quote'] }, async ({ page }) => {
    const quotePage = new QuotePage(page);
    const motor = { idv: 500000, vehicleAge: 2, ncb: 20, zeroDep: true };
    const expected = expectedMotorPremium(motor);

    await quotePage.createMotorQuote(motor);

    // 1. The exact BRD number, as the user sees it on screen
    await expect(quotePage.premiumCell('totalPremium')).toHaveText('18,143.68');

    // 2. Every premium field equals the oracle (soft = check ALL, report ALL failures)
    for (const [field, value] of Object.entries(expected)) {
      expect.soft(await quotePage.getPremium(field), field).toBe(value);
    }
  });

  test('zero-dep not allowed for 6-year-old car', { tag: ['@regression', '@quote'] }, async ({ page }) => {
    const quotePage = new QuotePage(page);
    await quotePage.selectMotor();
    await quotePage.fillMotorDetails({ idv: 500000, vehicleAge: 6, ncb: 20, zeroDep: true });
    await quotePage.calculate();

    await expect(quotePage.errorMessage).toHaveText('Zero depreciation is allowed only for vehicles up to 5 years old');
    await expect(quotePage.premiumTable).toBeHidden();
  });

});
