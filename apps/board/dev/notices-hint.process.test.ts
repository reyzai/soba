import { NOTICES_FILE } from '@soba/notices/notices-file';
import { createServer } from 'vite';
import { expect, onTestFinished, test } from 'vitest';

import { NOTICES_HINT } from './notices-hint.ts';

const OK = 200;

// The settings of the board link to this file.
test('tells where the licenses are while Vite serves the client', async () => {
  const server = await createServer({
    appType: 'mpa',
    configFile: false,
    plugins: [NOTICES_HINT],
    server: { host: '127.0.0.1', port: 0 },
  });

  onTestFinished(async () => {
    await server.close();
  });

  await server.listen();

  const [address = ''] = server.resolvedUrls?.local ?? [];
  const response = await fetch(new URL(NOTICES_FILE, address));

  expect(response.status).toBe(OK);
  expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8');
  expect(await response.text()).toContain('bun run build');
});
