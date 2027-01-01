import type { CodeMap } from '@soba/bridge/code-map';

import { CODE_MAP, CODE_MAP_FILE } from '@soba/bridge/code-map';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { CodeGraph, toPartKey } from '#share/code-graph.ts';
import { STORY_INDEX } from '#src/story-index.ts';

interface BuiltCode {
  // The statements of the modules that name a class, by the class.
  readonly classParts: ReadonlyMap<string, readonly string[]>;
  readonly graph: CodeGraph;
  readonly map: CodeMap;
}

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

export function toBuiltCode(map: CodeMap, storyFiles: ReadonlySet<string>): BuiltCode {
  const classParts = new Map<string, string[]>();

  for (const [file, { classes, parts }] of Object.entries(map.modules)) {
    for (const name of classes) {
      const keys = classParts.get(name) ?? [];

      keys.push(...parts.map(({ label }) => toPartKey(file, label)));
      classParts.set(name, keys);
    }
  }

  return { classParts, graph: new CodeGraph(map, storyFiles), map };
}

async function readCode(
  folder: string,
  storyFiles: ReadonlySet<string>,
): Promise<BuiltCode | null> {
  try {
    const map = await readFile(path.join(folder, CODE_MAP_FILE), 'utf-8');

    return toBuiltCode(CODE_MAP.parse(JSON.parse(map)), storyFiles);
  } catch {
    return null;
  }
}

export async function readComparedBuild(folder: string): Promise<ComparedBuild> {
  const index = await readFile(path.join(folder, 'index.json'), 'utf-8');
  const { entries } = STORY_INDEX.parse(JSON.parse(index));

  const storyFiles = new Map(
    Object.values(entries).map(({ id, importPath = '' }) => [id, path.normalize(importPath)]),
  );

  return {
    code: await readCode(folder, new Set(storyFiles.values())),
    folder,
    name: path.basename(folder),
    storyFiles,
  };
}
