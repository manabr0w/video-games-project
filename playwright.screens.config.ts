import { defineConfig } from '@playwright/test';
import base from './playwright.config';

/** Captures the screens S-01, S-02, S-12, S-09 and «Кінець гри» into docs/testing/screenshots. */
export default defineConfig({
  ...base,
  testDir: 'tests/screens',
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  projects: (base.projects ?? []).filter((p) => p.name !== 'docker-tc00'),
});
