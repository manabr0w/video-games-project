import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: [
        'src/core/**/*.ts',
        'src/services/SaveService.ts',
        'src/services/Economy.ts',
        'src/services/SaveFile.ts',
        'src/services/I18n.ts',
        'src/services/Records.ts',
      ],
      exclude: ['src/core/types.ts'],
      reporter: ['text', 'html', 'json-summary'],
      thresholds: {
        'src/core/**/*.ts': { statements: 80, branches: 80, functions: 80, lines: 80 },
      },
    },
  },
});
