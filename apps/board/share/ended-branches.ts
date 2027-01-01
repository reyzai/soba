import { SOBA_COMMAND } from '@soba/config';
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';

import type { PublishedBoard } from '#server/published-board.ts';

import { isOwnLiveBoard } from '#server/live-board.ts';

import { openAccessSession } from './access.ts';
import { BoardClient } from './board-client.ts';
import { readBoardList } from './live-boards.ts';
import { toProgramEnvironment } from './program-environment.ts';
import { runProgram } from './run-program.ts';

const REMOTE_LIMIT_MS = 10_000;
const BRANCH_REF = /^(?:branch )?refs\/heads\/(?<branch>.+)$/gmu;

const SHARED_BOARD = z.object({ address: z.string(), branch: z.string(), name: z.string() });

// A live board that somebody published from this clone.
type SharedBoard = z.infer<typeof SHARED_BOARD>;

interface StoredBoard extends SharedBoard {
  readonly file: string;
}

// All worktrees of a clone share this folder of Git, as they share the branches.
async function findFolder(): Promise<string> {
  const args = ['rev-parse', '--path-format=absolute', '--git-common-dir'];

  return path.join(await runProgram('git', args, { cwd: process.cwd() }), 'soba/shared-boards');
}

// Notes the board, because its name does not tell the branch, and the server does not know which clone has it.
export async function saveSharedBoard(board: SharedBoard): Promise<void> {
  const folder = await findFolder();
  const name = createHash('sha256').update(`${board.address} ${board.name}`).digest('hex');

  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, `${name}.json`), JSON.stringify(board));
}

async function readSharedBoard(file: string): Promise<readonly StoredBoard[]> {
  try {
    return [{ ...SHARED_BOARD.parse(JSON.parse(await readFile(file, 'utf-8'))), file }];
  } catch {
    // Another command removed it, or wrote only a part of it.
    return [];
  }
}

async function listSharedBoards(): Promise<readonly StoredBoard[]> {
  const folder = await findFolder();
  const files = await readdir(folder).catch(() => []);

  const boards = await Promise.all(
    files.map(async (file) => readSharedBoard(path.join(folder, file))),
  );

  return boards.flat();
}

function readBranches(output: string): readonly string[] {
  return [...output.matchAll(BRANCH_REF)].flatMap(({ groups }) => groups?.['branch'] ?? []);
}

/*
 * The branches that are in work here: one that a worktree has checked out, and one that nobody pushed yet. A pushed one
 * can stay here long after its merge, so a remote says whether it ended. The upstream of a new branch can be the default
 * branch, so only an upstream of the same name tells of a push.
 */
async function listBranchesInWork(): Promise<ReadonlySet<string>> {
  const [refs, worktrees] = await Promise.all([
    runProgram(
      'git',
      ['for-each-ref', '--format=%(refname:lstrip=2)%09%(upstream:lstrip=3)', 'refs/heads'],
      { cwd: process.cwd() },
    ),
    runProgram('git', ['worktree', 'list', '--porcelain'], { cwd: process.cwd() }),
  ]);

  const unpushed = refs.split('\n').flatMap((line) => {
    const [branch = '', upstream] = line.split('\t');

    return branch === upstream ? [] : [branch];
  });

  return new Set([...unpushed, ...readBranches(worktrees)]);
}

// Asks each remote itself, because the clone can know a branch that is gone there. It throws when one gives no answer.
async function listRemoteBranches(branches: readonly string[]): Promise<ReadonlySet<string>> {
  const remotes = await runProgram('git', ['remote'], { cwd: process.cwd() });
  const refs = branches.map((branch) => `refs/heads/${branch}`);

  const outputs = await Promise.all(
    remotes
      .split('\n')
      .filter((remote) => remote !== '')
      .map(async (remote) =>
        runProgram('git', ['ls-remote', remote, ...refs], {
          cwd: process.cwd(),
          env: {
            ...toProgramEnvironment(),
            // Nobody waits for this answer, so a question for a password would only be in the way.
            GIT_TERMINAL_PROMPT: '0',
            SSH_ASKPASS: '/usr/bin/false',
            SSH_ASKPASS_REQUIRE: 'force',
          },
          isQuiet: true,
          signal: AbortSignal.timeout(REMOTE_LIMIT_MS),
        }),
      ),
  );

  return new Set(
    outputs.flatMap((output) => readBranches(output.replaceAll(/^[\da-f]+\t/gmu, ''))),
  );
}

async function listEndedBoards(boards: readonly StoredBoard[]): Promise<readonly StoredBoard[]> {
  const inWork = await listBranchesInWork();
  const gone = boards.filter(({ branch }) => !inWork.has(branch));

  if (gone.length === 0) {
    return [];
  }

  const remote = await listRemoteBranches(gone.map(({ branch }) => branch));

  return gone.filter(({ branch }) => !remote.has(branch));
}

async function deleteEndedBoard(
  { address, branch, file, name }: StoredBoard,
  { board, headers }: { readonly board: PublishedBoard | undefined; readonly headers: Headers },
): Promise<void> {
  if (board?.isInUse === true) {
    return;
  }

  if (board !== undefined) {
    const client = new BoardClient({ address, board: name, headers });
    // The list knows no count of a board that nobody commented on yet.
    const { threads } = await client.listThreads({ after: 0, status: 'open' });

    if (threads.length > 0) {
      process.stderr.write(
        `The branch ${branch} is gone, and its board has open comments. To delete it: ${SOBA_COMMAND} delete --branch ${branch}\n`,
      );

      return;
    }

    await client.deleteBoard();
    process.stderr.write(`Deleted your board of ${branch}, because the branch is gone.\n`);
  }

  await rm(file, { force: true });
}

async function deleteBoardsOnServer(
  address: string,
  boards: readonly StoredBoard[],
): Promise<void> {
  const { headers, personId } = await openAccessSession(address);

  // Another person can be signed in now than the one who shared.
  const own = boards.filter(({ name }) => personId !== undefined && isOwnLiveBoard(personId, name));

  if (own.length === 0) {
    return;
  }

  const list = await readBoardList({ address, headers });

  await Promise.all(
    own.map(async (board) => deleteEndedBoard(board, { board: list.get(board.name), headers })),
  );
}

/*
 * Deletes the boards that this clone published for a branch that is merged or deleted. One with an open
 * comment stays, because nobody gets the comment back. So does one that somebody looks at. It never asks for a sign-in,
 * and never fails: without an answer from Git or a server, the boards wait for the next start.
 */
export async function deleteEndedBoards(): Promise<void> {
  try {
    const ended = await listEndedBoards(await listSharedBoards());
    const byAddress = Map.groupBy(ended, ({ address }) => address);

    await Promise.allSettled(
      [...byAddress].map(async ([address, boards]) => deleteBoardsOnServer(address, boards)),
    );
  } catch {
    // The boards wait for the next start.
  }
}
