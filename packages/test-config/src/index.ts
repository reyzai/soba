import type { ViteUserConfig } from 'vitest/config';

import { REPORTERS } from './hanging-test-reporter.ts';

export { REPORTERS } from './hanging-test-reporter.ts';

// A machine with other work takes long to start a real process.
const PROCESS_TIMEOUT_MS = 60_000;

// Each process file starts real processes and asserts real times, so the files run one at a time.
export function createProcessConfig(include: readonly string[]): ViteUserConfig {
  return {
    test: {
      fileParallelism: false,
      include: [...include],
      name: 'process',
      reporters: REPORTERS,
      testTimeout: PROCESS_TIMEOUT_MS,
    },
  };
}
