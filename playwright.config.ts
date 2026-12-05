import { defineConfig, devices } from '@playwright/test';

/**
 * Targets:
 *  - default: `npm run preview` (production build on http://localhost:4173, started automatically)
 *  - Docker:  BASE_URL=http://localhost:8080 npx playwright test   (after `docker compose up --build -d`)
 * TC-00 (tests/docker) only makes sense against the Docker container, so that project is
 * added when BASE_URL points to it.
 */
const baseURL = process.env.BASE_URL ?? 'http://localhost:4173';
const againstDocker = process.env.E2E_DOCKER === '1' || /:8080\b/.test(baseURL);

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    locale: 'uk-UA',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'desktop-chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'mobile-chromium',
      // Mouse-button / keyboard-during-drag scenarios have no touch equivalent.
      grepInvert: /@desktop/,
      use: {
        browserName: 'chromium',
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
        userAgent: devices['Pixel 7'].userAgent,
      },
    },
    ...(againstDocker
      ? [
          {
            name: 'docker-tc00',
            testDir: 'tests/docker',
            use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
          },
        ]
      : []),
  ],
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: 'npm run preview',
        url: 'http://localhost:4173',
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
});
