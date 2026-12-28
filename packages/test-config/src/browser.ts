import type { ViteUserConfig } from 'vitest/config';
import type { BrowserInstanceOption } from 'vitest/node';

import tailwindcss from '@tailwindcss/vite';
import viteReact from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';

import { REPORTERS } from './hanging-test-reporter.ts';

const REDUCED_MOTION_GLOB = 'test/browser/**/*.reduced-motion.test.tsx';

/*
 * A `*.reduced-motion.test.tsx` file runs only in the second instance, whose context sets reduced
 * motion. An instance that matches no file does not fail the run.
 */
const CHROMIUM_INSTANCES: BrowserInstanceOption[] = [
  { browser: 'chromium', exclude: [REDUCED_MOTION_GLOB] },
  {
    browser: 'chromium',
    include: [REDUCED_MOTION_GLOB],
    name: 'chromium-reduced-motion',
    provider: playwright({ contextOptions: { reducedMotion: 'reduce' } }),
  },
];

// Chromium runs the real stylesheet, so a test reads what only CSS decides, such as a breakpoint.
export function createBrowserConfig(setupFiles: readonly string[]): ViteUserConfig {
  return {
    plugins: [tailwindcss(), viteReact()],

    test: {
      attachmentsDir: './reports/attachments',

      browser: {
        enabled: true,
        headless: true,
        instances: CHROMIUM_INSTANCES,
        provider: playwright(),
        screenshotDirectory: './reports/screenshots',
      },

      include: ['test/browser/**/*.test.{ts,tsx}'],
      name: 'browser',
      reporters: REPORTERS,
      setupFiles: [...setupFiles],
    },
  };
}
