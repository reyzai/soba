import { readdir } from 'node:fs/promises';
import path from 'node:path';

import type { TextEdit } from '#server/text-edit.ts';

import { formatList } from '#src/format-list.ts';

// GitHub takes a description of 65,536 characters.
const MAX_MESSAGES = 200;

interface DescriptionOptions {
  readonly boardUrl: string;
  readonly root: string;
}

// The words come from the board, so no mention and no Markdown in them may work.
function toCode(words: string): string {
  return `\`${words.replaceAll(/[`\s\p{Cc}]+/gu, ' ').trim()}\``;
}

function listNames(names: readonly string[]): string {
  return formatList(names.map((name) => toCode(name)));
}

async function describeMessage(root: string, edits: readonly TextEdit[]): Promise<string> {
  const [folder = ''] = edits.map(({ file }) => path.posix.dirname(file));
  const [key = ''] = edits.map((edit) => edit.key);
  const changed = new Set(edits.map((edit) => path.posix.basename(edit.file)));
  const names = await readdir(path.join(root, folder));
  const kept = names.filter((name) => name.endsWith('.json') && !changed.has(name)).toSorted();
  const line = `- ${toCode(key)} in ${toCode(folder)}: new in ${listNames([...changed])}`;

  return kept.length === 0 ? `${line}.` : `${line}, the old text in ${listNames(kept)}.`;
}

// What the pull request says about its texts: who wrote them, and which languages keep the old text.
export async function describeTexts(
  edits: readonly TextEdit[],
  { boardUrl, root }: DescriptionOptions,
): Promise<string> {
  const people = new Map(
    edits.flatMap((edit) => edit.people.map(({ id, name }) => [id, name] as const)),
  );

  const messages = Map.groupBy(edits, ({ file, key }) =>
    JSON.stringify([path.posix.dirname(file), key]),
  );

  const lines = await Promise.all(
    [...messages.values()]
      .slice(0, MAX_MESSAGES)
      .map(async (group) => describeMessage(root, group)),
  );

  const restCount = messages.size - lines.length;

  return [
    `New texts from the [board](${boardUrl}), by ${listNames([...people.values()])}.`,
    '',
    ...lines,
    ...(restCount > 0 ? [`- ${restCount} more.`] : []),
    '',
  ].join('\n');
}
