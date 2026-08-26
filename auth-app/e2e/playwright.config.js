// @ts-check
const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  timeout: 30_000,
  fullyParallel: false, // both tests share one users.json — keep them sequential
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],

  // Playwright starts these for us and waits until they respond, then tears
  // them down after the run — no need to manually start servers first.
  webServer: [
    {
      command: 'npm start',
      cwd: '../server',
      url: 'http://localhost:4000/api/health',
      timeout: 15_000,
      reuseExistingServer: !process.env.CI,
      env: {
        USERS_DB_FILE: require('path').join(__dirname, 'e2e-users.json'),
        JWT_SECRET: 'e2e-test-secret',
        CLIENT_ORIGIN: 'http://localhost:5173',
      },
    },
    {
      command: 'npx serve -l 5173 .',
      cwd: '../client',
      url: 'http://localhost:5173',
      timeout: 15_000,
      reuseExistingServer: !process.env.CI,
    },
  ],
});
