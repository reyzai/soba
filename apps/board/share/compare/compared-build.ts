import { CODE_MAP, CODE_MAP_FILE } from '@soba/bridge/code-map';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { BuiltCode } from '#share/page-code.ts';
import { STORY_INDEX } from '#src/story-index.ts';

// A build of a Storybook, for the comparison of its states.
export interface ComparedBuild {
  // Null for a build without a map of its code. An older bridge writes none, and so does a builder without Vite.
  readonly code: BuiltCode | null;
  readonly folder: string;
  // The name of its folder.
  readonly name: string;
  // The story file of each state, by the ID of its story.
  readonly storyFiles: ReadonlyMap<string, string>;
}

async function readCode(folder: string): Promise<BuiltCode | null> {
  try {
    const map = await readFile(path.join(folder, CODE_MAP_FILE), 'utf-8');

    return new BuiltCode(CODE_MAP.parse(JSON.parse(map)));
  } catch {
    return null;
  }
}

export async function readComparedBuild(folder: string): Promise<ComparedBuild> {
  const [index, code] = await Promise.all([
    readFile(path.join(folder, 'index.json'), 'utf-8'),
    readCode(folder),
  ]);

  const { entries } = STORY_INDEX.parse(JSON.parse(index));

  return {
    code,
    folder,
    name: path.basename(folder),
    storyFiles: new Map(
      Object.values(entries).map(({ id, importPath = '' }) => [id, path.normalize(importPath)]),
    ),
  };
}
