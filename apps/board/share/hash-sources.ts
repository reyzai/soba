import { createHash } from 'node:crypto';
import { lstat, mkdtempDisposable } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { toProgramEnvironment } from './program-environment.ts';
import { runProgram } from './run-program.ts';

const SEPARATOR = '\0';

// The pattern of Git for each file of the repository.
const WHOLE_REPOSITORY = [':/'];

// A line of the index: the mode, the hash, the stage, and then the path.
const INDEX_LINE = /^\d+ (?<hash>[\da-f]+) \d\t(?<file>.+)$/su;

// The files of a commit, or of the folder as it is now.
type SourceHashes = ReadonlyMap<string, string>;

export interface SourceOptions {
  // The patterns start in this folder.
  readonly app: string;
  readonly sources?: readonly string[] | undefined;
}

async function isFile(file: string): Promise<boolean> {
  try {
    const stats = await lstat(file);

    return stats.isFile();
  } catch {
    return false;
  }
}

async function listFiles(
  { app, sources = WHOLE_REPOSITORY }: SourceOptions,
  options: readonly string[],
  env?: NodeJS.ProcessEnv,
): Promise<string[]> {
  // The paths start at the root of the repository, because `hash-object` reads them from there.
  const output = await runProgram(
    'git',
    ['ls-files', '-z', '--full-name', ...options, '--', ...sources],
    { cwd: app, ...(env !== undefined && { env }) },
  );

  return output.split(SEPARATOR).filter((line) => line !== '');
}

function readIndex(lines: readonly string[]): Map<string, string> {
  return new Map(
    lines.map((line) => {
      const { file = '', hash = '' } = INDEX_LINE.exec(line)?.groups ?? {};

      return [file, hash];
    }),
  );
}

function hashFiles(hashes: SourceHashes): string {
  return createHash('sha256')
    .update(JSON.stringify([...hashes].toSorted(([one], [other]) => (one < other ? -1 : 1))))
    .digest('hex');
}

/*
 * One hash of the paths and the contents of the files that Git does not ignore. It is the same before and
 * after a commit of them. Git keeps the hash of each file that nobody changed, so it reads only the others.
 */
export async function hashSources(options: SourceOptions): Promise<string> {
  const { app } = options;

  const [root, index, changed] = await Promise.all([
    runProgram('git', ['rev-parse', '--show-toplevel'], { cwd: app }),
    listFiles(options, ['--stage']),
    listFiles(options, ['--modified', '--others', '--exclude-standard']),
  ]);

  const hashes = readIndex(index);

  // A deleted file is a changed one too.
  const kept = await Promise.all(changed.map(async (file) => isFile(path.join(root, file))));
  const files = changed.filter((_file, place) => kept[place] === true);

  for (const file of changed) {
    hashes.delete(file);
  }

  if (files.length > 0) {
    const output = await runProgram('git', ['hash-object', '--stdin-paths'], {
      cwd: root,
      input: files.join('\n'),
    });

    for (const [place, hash] of output.split('\n').entries()) {
      hashes.set(files[place] ?? '', hash);
    }
  }

  return hashFiles(hashes);
}

// The hash that the sources had right after the commit. Git reads the commit into an index of its own, so the
// one of the person stays as it is.
export async function hashCommittedSources(
  options: SourceOptions,
  commit: string,
): Promise<string> {
  await using folder = await mkdtempDisposable(path.join(tmpdir(), 'soba-index-'));
  const env = { ...toProgramEnvironment(), GIT_INDEX_FILE: path.join(folder.path, 'index') };

  await runProgram('git', ['read-tree', commit], { cwd: options.app, env });

  return hashFiles(readIndex(await listFiles(options, ['--stage'], env)));
}
