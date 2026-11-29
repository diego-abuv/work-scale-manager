import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    globalSetup: './test/setup/global-setup.ts',
    setupFiles: ['./test/setup/setup-env.ts'],
    fileParallelism: false,
    sequence: { hooks: 'list', concurrent: false },
  },
});
