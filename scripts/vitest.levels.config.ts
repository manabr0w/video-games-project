import { defineConfig } from 'vitest/config';

/** Config for `npm run levels:check` (scripts/levels-check.bot.ts); not part of `npm test`. */
export default defineConfig({
  test: {
    include: ['scripts/**/*.bot.ts'],
    environment: 'node',
    testTimeout: 120_000,
  },
});
