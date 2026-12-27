import { spawn } from 'node:child_process';
import { once } from 'node:events';
import path from 'node:path';
import { z } from 'zod';

const PACKAGE = path.resolve(import.meta.dirname, '..');

// The arguments of a `message` event. Wrangler sends its messages as texts.
const MESSAGE_EVENT = z.tuple([z.string()], z.unknown());
const READY = z.object({ event: z.literal('DEV_SERVER_READY'), port: z.number() });

interface LocalWorkerOptions {
  readonly client: string;
  // The folder that keeps the boards and the files between two starts.
  readonly store: string;
  readonly vars: Readonly<Record<string, string>>;
}

export interface LocalWorker {
  readonly address: string;
  readonly close: () => Promise<void>;
}

// The real Worker in the local runtime. It starts again after a change of its code or of the client.
export async function startLocalWorker({
  client,
  store,
  vars,
}: LocalWorkerOptions): Promise<LocalWorker> {
  const wrangler = spawn(
    path.join(PACKAGE, 'node_modules/.bin/wrangler'),
    [
      'dev',
      '--ip=127.0.0.1',
      '--port=0',
      `--assets=${client}`,
      `--persist-to=${store}`,
      ...Object.entries(vars).flatMap(([name, value]) => ['--var', `${name}:${value}`]),
      '--show-interactive-dev-session=false',
    ],
    { cwd: PACKAGE, stdio: ['ignore', 'inherit', 'inherit', 'ipc'] },
  );

  // Wrangler does not stop by itself when this process ends, for example at a port that is taken.
  process.once('exit', () => {
    wrangler.kill();
  });

  const closed = once(wrangler, 'close');

  async function rejectWhenClosed(): Promise<never> {
    await closed;

    throw new Error('The Worker did not start.');
  }

  const started: unknown = await Promise.race([once(wrangler, 'message'), rejectWhenClosed()]);
  const [message] = MESSAGE_EVENT.parse(started);
  const { port } = READY.parse(JSON.parse(message));

  return {
    address: `http://127.0.0.1:${port}`,
    close: async () => {
      wrangler.kill();
      await closed;
    },
  };
}
