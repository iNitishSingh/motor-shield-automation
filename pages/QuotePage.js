const { expect } = require('@playwright/test');

// Page Object for the "Generate Quote" page (/quote.html?customerId=...)
class QuotePage {
  constructor(page) {
    this.page = page;

    // Common
    this.customerId = page.getByTestId('quote-customer-id');
    this.productSelect = page.getByLabel('Product');
    this.calculateButton = page.getByRole('button', { name: 'Calculate Premium' });
    this.spinner = page.getByText('Calculating premium...');
    this.premiumTable = page.getByTestId('premium-table');
    this.proceedButton = page.getByRole('button', { name: 'Proceed to Application' });
    this.errorMessage = page.getByRole('alert');

    // Motor fields (visible only when Motor product is selected)
    this.idvInput = page.getByLabel('Insured Declared Value (IDV)');
    this.vehicleAgeInput = page.getByLabel('Vehicle Age (years)');
    this.ncbSelect = page.getByLabel('No Claim Bonus (NCB)');
    this.zeroDepCheckbox = page.getByLabel('Add Zero Depreciation');
  }

  // One cell of the premium table, e.g. 'totalPremium', 'odPremium', 'gst'
  premiumCell(field) {
    return this.premiumTable.locator(`[data-field="${field}"]`);
  }

  async selectMotor() {
    await this.productSelect.selectOption('MOT-PVT');
  }

  // motor = { idv: 500000, vehicleAge: 2, ncb: 20, zeroDep: true }
  async fillMotorDetails(motor) {
    await this.idvInput.fill(String(motor.idv));
    await this.vehicleAgeInput.fill(String(motor.vehicleAge));
    await this.ncbSelect.selectOption(String(motor.ncb));
    if (motor.zeroDep) {
      await this.zeroDepCheckbox.check();
    } else {
      await this.zeroDepCheckbox.uncheck();
    }
  }

  async calculate() {
    await this.calculateButton.click();
  }

  // Does all steps for a Motor quote and waits until the table is shown
  async createMotorQuote(motor) {
    await this.selectMotor();
    await this.fillMotorDetails(motor);
    await this.calculate();
    await expect(this.premiumTable).toBeVisible();
  }

  // Reads a premium cell as a number: '18,143.68' -> 18143.68
  async getPremium(field) {
    const text = await this.premiumCell(field).textContent();
    return Number(text.replace(/,/g, ''));
  }
}

module.exports = { QuotePage };
