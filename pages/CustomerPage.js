const { expect } = require('@playwright/test');

// Page Object for the "Create Customer" page (/customer.html)
class CustomerPage {
  constructor(page) {
    this.page = page;

    // Form fields (found by their visible label text)
    this.firstNameInput = page.getByLabel('First Name');
    this.lastNameInput = page.getByLabel('Last Name');
    this.dobInput = page.getByLabel('Date of Birth');
    this.emailInput = page.getByLabel('Email');
    this.mobileInput = page.getByLabel('Mobile Number');
    this.cityInput = page.getByLabel('City');

    // Buttons
    this.createButton = page.getByRole('button', { name: 'Create Customer' });
    this.getQuoteButton = page.getByRole('button', { name: 'Get Quote' });

    // Shown after the customer is saved
    this.customerId = page.getByTestId('customer-id');
    this.errorMessage = page.getByRole('alert');
  }

  async goto() {
    await this.page.goto('/customer.html');
  }

  // customer = { firstName, lastName, dob: 'YYYY-MM-DD', email, mobile, city }
  // Returns the new Customer ID, e.g. 'CUS1001'
  async createCustomer(customer) {
    await this.firstNameInput.fill(customer.firstName);
    await this.lastNameInput.fill(customer.lastName);
    await this.dobInput.fill(customer.dob);
    await this.emailInput.fill(customer.email);
    await this.mobileInput.fill(customer.mobile);
    await this.cityInput.fill(customer.city);
    await this.createButton.click();

    // The app "saves" for about 1 second; wait until the ID appears
    await expect(this.customerId).toHaveText(/^CUS\d+$/);
    return await this.customerId.textContent();
  }

  async goToQuote() {
    await this.getQuoteButton.click();
  }
}

module.exports = { CustomerPage };
