import { createBrowserConfig } from '@soba/test-config/browser';
import { defineConfig, mergeConfig } from 'vitest/config';

import { LOCAL_COMMENTS } from './test/browser/local-comments-server.ts';

// The setup of the browser imports the board, which reads the settings when it loads.
export default mergeConfig(
  createBrowserConfig(['./test/set-config.ts', './test/browser/setup.ts']),
  defineConfig({ plugins: [LOCAL_COMMENTS] }),
);
