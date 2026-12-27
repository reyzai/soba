import type { JWTPayload } from 'jose';

import path from 'node:path';
import { parseArgs } from 'node:util';
import { z } from 'zod';

import { toBranchBoard } from '#server/branch-board.ts';
import { toLiveBoard } from '#server/live-board.ts';
import { BoardClient } from '#share/board-client.ts';
import { readConfigFile } from '#share/config-file.ts';
import { findGitCommit } from '#share/git-commit.ts';
import { publishStories } from '#share/publish-stories.ts';
import { waitForStop } from '#share/wait-for-stop.ts';
import { watchBuilds } from '#share/watch-builds.ts';

import type { LocalServer } from './local-server.ts';

import { listBuiltStorybooks } from './built-storybooks.ts';
import { startLocalServer } from './local-server.ts';
import { PEOPLE } from './people.ts';

const PACKAGE = path.resolve(import.meta.dirname, '..');
const SETTINGS_FILE = await readConfigFile();
const STORYBOOKS = listBuiltStorybooks(SETTINGS_FILE);
const [OWNER] = PEOPLE;

const OWNERS_BRANCH = 'feat/new-charts';

interface LocalBoard {
  readonly claims: JWTPayload;
  readonly commit?: string | undefined;
  readonly name: string;
  readonly title?: string;
}

// The board of a branch gets its version from CI, and the live board of a person from that person.
const BOARDS: readonly LocalBoard[] = [
  {
    claims: { common_name: 'ci' },
    commit: await findGitCommit(),
    name: toBranchBoard(SETTINGS_FILE.config.defaultBranch),
  },
  {
    claims: { custom: { name: OWNER.name }, email: OWNER.email, sub: OWNER.id },
    name: toLiveBoard(OWNER.id, OWNERS_BRANCH),
    title: OWNERS_BRANCH,
  },
];

async function publish(
  localServer: LocalServer,
  { claims, name, ...options }: LocalBoard,
): Promise<void> {
  const headers = new Headers({ 'cf-access-jwt-assertion': await localServer.signToken(claims) });
  const { address } = localServer;
  const boardClient = new BoardClient({ ...options, address, board: name, headers });

  try {
    const { id, uploadedCount } = await publishStories(boardClient, STORYBOOKS);

    process.stdout.write(`Published ${id} to ${name}. New files: ${uploadedCount}.\n`);
  } catch (error) {
    // A failed upload ends nothing. The next build tries again.
    process.stderr.write(`${String(error)}\n`);
  } finally {
    boardClient.close();
  }
}

const { values } = parseArgs({ options: { port: { default: '6020', type: 'string' } } });
const port = z.coerce.number().int().positive().parse(values.port);

const localServer = await startLocalServer({
  client: path.join(PACKAGE, 'dist/client'),
  port,
  store: path.join(PACKAGE, '.wrangler/state'),
});

for (const { id, name } of PEOPLE) {
  process.stdout.write(`${name}: http://${id}.localhost:${port}\n`);
}

const uploads = new WritableStream<Date>({
  write: async (): Promise<void> => {
    await Promise.all(BOARDS.map(async (board) => publish(localServer, board)));
  },
});

async function publishBuilds(): Promise<never> {
  await watchBuilds(STORYBOOKS).pipeTo(uploads);

  throw new Error('The watch of the builds ended.');
}

const signal = await Promise.race([publishBuilds(), waitForStop()]);

// Wrangler reports an error when the process that started it ends first.
await localServer.close();
process.kill(process.pid, signal);
