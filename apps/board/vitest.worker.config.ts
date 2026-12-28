import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { REPORTERS } from '@soba/test-config';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    cloudflareTest({
      // The tests need no build of the client, so a page of their own stands in for it.
      miniflare: { assets: { binding: 'CLIENT', directory: './test/client' } },
      wrangler: { configPath: './wrangler.jsonc' },
    }),
  ],
  test: {
    include: ['test/worker/**/*.test.ts'],
    name: 'worker',
    reporters: REPORTERS,
    setupFiles: ['./test/worker/setup.ts'],
  },
});
