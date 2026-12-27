import { defineConfig } from 'vitest/config';

// The rule tester of Oxlint reads the memory of its parser, and refuses to do that in Bun.
export default defineConfig({
  test: { include: ['src/**/*.test.ts'], setupFiles: ['./test/setup.ts'] },
});
