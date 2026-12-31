import { CODE_MAP_FILE } from '@soba/bridge/code-map';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import pMap from 'p-map';

const FILES_AT_ONCE = 32;

// A built Storybook, and the first part of its path on the board.
export interface Storybook {
  readonly folder: string;
  readonly prefix: string;
}

export interface StoryFile {
  readonly modifiedAt: number;
  readonly path: string;
  readonly size: number;
  readonly source: string;
}

// The page that shows one story. Every built Storybook has it.
function toStoryPage({ folder }: Storybook): string {
  return path.join(folder, 'iframe.html');
}

async function listFiles(storybook: Storybook): Promise<StoryFile[]> {
  const { folder, prefix } = storybook;

  try {
    await stat(toStoryPage(storybook));
  } catch {
    throw new Error(`${folder} holds no built Storybook. Build it first.`);
  }

  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  const files = entries.filter((entry) => entry.isFile());

  return pMap(
    files,
    async ({ name, parentPath }) => {
      const source = path.join(parentPath, name);
      const { mtimeMs, size } = await stat(source);
      const segments = path.relative(folder, source).split(path.sep);

      return { modifiedAt: mtimeMs, path: [prefix, ...segments].join('/'), size, source };
    },
    { concurrency: FILES_AT_ONCE },
  );
}

// Only the board of this computer reads the map of the code, and a server has no use for the code of a product.
function isPublished({ path: name }: StoryFile): boolean {
  return !name.endsWith(`/${CODE_MAP_FILE}`);
}

export async function listStoryFiles(storybooks: readonly Storybook[]): Promise<StoryFile[]> {
  const files = await Promise.all(storybooks.map(async (storybook) => listFiles(storybook)));

  return files
    .flat()
    .filter((file) => isPublished(file))
    .toSorted((one, other) => (one.path < other.path ? -1 : 1));
}

// Answers nothing while a build takes a folder away.
export async function findStoryFiles(
  storybooks: readonly Storybook[],
): Promise<StoryFile[] | null> {
  try {
    return await listStoryFiles(storybooks);
  } catch {
    return null;
  }
}
