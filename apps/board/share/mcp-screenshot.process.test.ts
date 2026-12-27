import type { Server } from 'node:http';

import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import path from 'node:path';
import { env } from 'node:process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { Agent } from '#test/share/agent.fixture.ts';
import { Workspace } from '#test/share/share-command.fixture.ts';

const EXAMPLE = path.resolve(import.meta.dirname, '../../../examples/shop');
const BUILD_TIMEOUT_MS = 180_000;

// Where a PNG file holds its width and its height.
const PNG_WIDTH_AT = 16;
const PNG_HEIGHT_AT = 20;

const CONFIG = {
  locales: ['en', 'de'],
  storybooks: [
    { buildTask: 'shop#storybook:build', folder: 'shop', prefix: 'shop' },
    { buildTask: 'broken#storybook:build', folder: 'broken', prefix: 'broken' },
  ],
  viewports: [
    { height: 844, label: 'Phone', value: 'phone', width: 390 },
    { height: 1600, label: 'Wide', value: 'wide', width: 2560 },
  ],
};

const LONGEST_ERROR = 2000;
const LONG_ERROR = 'The cart is broken. '.repeat(LONGEST_ERROR);
const BROKEN_STORY = { id: 'cart--broken', name: 'Broken', tags: [], title: 'Cart' };

// A page whose story fails, with the two messages of the bridge. Its picture never ends to load.
function writeBrokenPage(pictureAddress: string): string {
  return `<!doctype html>
<img src="${pictureAddress}" alt="">
<script>
  const { port1, port2 } = new MessageChannel();
  parent.postMessage('page-opened', location.origin.replace('pages.', ''), [port2]);
  port1.postMessage({ error: ${JSON.stringify(LONG_ERROR)}, type: 'load-end' });
</script>`;
}

const ANSWER = z.tuple([
  z.object({ text: z.string() }),
  z.object({ data: z.base64(), mimeType: z.literal('image/png') }),
]);

type Choices = Readonly<Record<string, string>>;

interface Answer {
  readonly errors: z.core.util.JSONType;
  readonly height: number;
  readonly picture: string;
  readonly width: number;
}

// It starts a browser and builds the example, so it runs only in CI.
describe.runIf(env['CI'] !== undefined)('A screenshot', () => {
  let agent: Agent;
  let silentServer: Server;
  let workspace: Workspace;

  async function takeScreenshot(stateId: string, choices: Choices = {}): Promise<Answer> {
    const { content } = await agent.callTool('take_screenshot', { stateId, ...choices });
    const [{ text }, { data }] = ANSWER.parse(content);
    const file = Buffer.from(data, 'base64');

    return {
      errors: z.json().parse(JSON.parse(text)),
      height: file.readUInt32BE(PNG_HEIGHT_AT),
      picture: data,
      width: file.readUInt32BE(PNG_WIDTH_AT),
    };
  }

  beforeAll(async () => {
    workspace = await Workspace.create('feat/pictures');

    // It takes each request and answers none.
    silentServer = createServer(() => undefined).listen(0);

    await once(silentServer, 'listening');

    const { port } = z.object({ port: z.number() }).parse(silentServer.address());

    await workspace.writeFiles({ 'soba.config.json': JSON.stringify(CONFIG) });

    await workspace.build('broken', {
      'iframe.html': writeBrokenPage(`http://localhost:${port}/`),
      'index.json': JSON.stringify({ entries: { [BROKEN_STORY.id]: BROKEN_STORY } }),
    });

    const storybook = spawn(
      path.join(EXAMPLE, 'node_modules/.bin/storybook'),
      ['build', '--disable-telemetry', '--output-dir', workspace.toPath('shop')],
      { cwd: EXAMPLE, stdio: 'inherit' },
    );

    await once(storybook, 'close');

    agent = await Agent.start(workspace, await workspace.startBoard());
  }, BUILD_TIMEOUT_MS);

  afterAll(async () => {
    await agent.stop();
    silentServer.closeAllConnections();
    silentServer.close();
    await workspace.remove();
  });

  it('has the first size of the settings, and no error for a story that works', async () => {
    const { errors, height, width } = await takeScreenshot('shop/shop-cart--with-items');

    expect(errors).toStrictEqual({ error: null, pressError: null });
    expect({ height, width }).toStrictEqual({ height: 844, width: 390 });
  });

  it('shows the theme and the language that the agent asks for', async () => {
    const pictures = await Promise.all([
      takeScreenshot('shop/shop-cart--with-items'),
      takeScreenshot('shop/shop-cart--with-items', { theme: 'dark' }),
      takeScreenshot('shop/shop-cart--with-items', { locale: 'de' }),
    ]);

    expect(new Set(pictures.map(({ picture }) => picture)).size).toBe(pictures.length);
  });

  it('is at most 1,600 pixels long', async () => {
    const { height, width } = await takeScreenshot('shop/shop-cart--with-items', {
      screenSize: 'wide',
    });

    expect({ height, width }).toStrictEqual({ height: 1000, width: 1600 });
  });

  it('comes with the start of the error of a story that fails, also while a part still loads', async () => {
    const { errors } = await takeScreenshot('broken/cart--broken');

    expect(errors).toStrictEqual({
      error: `${LONG_ERROR.slice(0, LONGEST_ERROR)}…`,
      pressError: null,
    });
  });
});
