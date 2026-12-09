import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Resolves the path aliases declared in tsconfig.json, including the ones
  // added by `nest g library`. Requires Vite 8, which ships this option.
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['src/**/*.spec.ts'],
    sequence: { hooks: 'list', concurrent: false },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: [
        'src/config/**/*.ts',
        'src/modules/**/domain/**/*.ts',
        'src/modules/**/application/**/*.ts',
        'src/modules/**/infrastructure/**/*.ts',
        'src/shared/**/*.ts',
        'src/infra/prisma/**/*.ts',
      ],
      thresholds: {
        statements: 90,
        branches: 85,
        functions: 90,
        lines: 90,
      },
      exclude: [
        'src/main.ts',
        'src/app.module.ts',
        'src/**/*.module.ts',
        'src/**/*.dto.ts',
        'src/**/*.spec.ts',
        'src/generated/**',
        'test/**',
      ],
    },
  },
});
