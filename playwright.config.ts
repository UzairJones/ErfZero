import { defineConfig } from '@playwright/test';

// End-to-end tests drive the built Electron app (run `npm run e2e`, which builds first).
export default defineConfig({
  testDir: './e2e',
  timeout: 120_000,
  workers: 1,
  reporter: [['list']],
  use: { trace: 'retain-on-failure' },
});
