import { createBrowserConfig } from '@soba/test-config/browser';
import { defineConfig } from 'vitest/config';

// The setup of the browser imports the board, which reads the settings when it loads.
export default defineConfig(
  createBrowserConfig(['./test/set-config.ts', './test/browser/setup.ts']),
);
