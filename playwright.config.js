// =====================================================================
// PLAYWRIGHT CONFIG: settings for HOW our tests run.
// Playwright reads this file automatically (the name must be exactly playwright.config.js).
// =====================================================================

// defineConfig -> wraps our settings so VS Code can suggest options and catch typos
// devices      -> ready-made browser/phone settings ('Desktop Chrome', 'iPhone 13', ...)
const { defineConfig, devices } = require('@playwright/test');

// Our own environment file: gives baseURL, username, password for TEST_ENV (local / qa)
const envConfig = require('./config/env.config.js');

module.exports = defineConfig({
  // ---------------- General settings ----------------

  // Folder where Playwright looks for test files
  testDir: './tests',

  // Run tests at the same time (in parallel) -> much faster
  fullyParallel: true,

  // If a test fails: retry 2 times on CI (GitHub Actions), 0 times on my laptop.
  // process.env.CI is set automatically by CI servers. "A ? B : C" = if A then B else C.
  retries: process.env.CI ? 2 : 0,

  // Max time for ONE test (30 seconds). If it takes longer, the test fails.
  timeout: 30 * 1000,

  // Max time for ONE expect() assertion to become true (default is 5 seconds)
  expect: { timeout: 5 * 1000 },

  // Reports: how results are shown after the run
  reporter: [
    ['list'],                                                   // prints each test in the terminal
    ['html', { open: 'never' }],                                // HTML report in playwright-report/ (open with: npx playwright show-report)
    ['json', { outputFile: 'reports/test-results.json' }],      // machine-readable results (for dashboards / CI tools)
  ],

  // ---------------- Settings every test gets ----------------
  use: {
    // Start of every URL. Tests write page.goto('/login.html') instead of the full address.
    // Comes from .env -> TEST_ENV, so switching to QA needs no code change.
    baseURL: envConfig.baseURL,

    // Record a trace (step-by-step recording: clicks, screenshots, network) when a test is retried.
    // Open a trace with: npx playwright show-trace <path-to-trace.zip>
    trace: 'on-first-retry',

    // Take a screenshot only when a test fails (shows what the page looked like)
    screenshot: 'only-on-failure',

    // Keep a video only when a test fails
    video: 'retain-on-failure',
  },

  // ---------------- Start the application automatically ----------------
  webServer: {
    // Command that starts the app (the same one you would type by hand)
    command: 'node mock-app/server.js',

    // Playwright waits until this URL returns 200 before running any test
    url: 'http://localhost:3000/api/health',

    // On my laptop: if the app is already running, reuse it (no "port in use" error).
    // On CI: always start a fresh app.
    reuseExistingServer: !process.env.CI,

    // Give the app up to 60 seconds to start
    timeout: 60 * 1000,
  },

  // ---------------- Projects = groups of tests ----------------
  // Run one group with: npx playwright test --project=api
  projects: [
    {
      // Runs only files ending in .setup.js (e.g. login.setup.js).
      // Logs in ONCE and saves the session, so UI tests start already logged in. (MS-102)
      name: 'setup',
      testMatch: /.*\.setup\.js/,
    },
    {
      // API tests: no browser opens -> very fast
      name: 'api',
      testDir: './tests/api',
    },
    {
      // UI tests in Chrome
      name: 'ui-chromium',
      testDir: './tests/ui',
      dependencies: ['setup'],               // run 'setup' (login) first; if it fails, UI tests are skipped
      use: { ...devices['Desktop Chrome'], storageState: '.auth/agent.json' }, // "..." copies all Desktop Chrome settings in here
    },
  ],
});
