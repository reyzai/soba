import type { Edit, Node } from 'jsonc-parser';

import { hasSamePlaceholders } from '@soba/bridge/message-texts';
import { applyEdits, findNodeAtLocation, parseTree } from 'jsonc-parser';
import { readFile, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';

import type { Refusal, TextEdit } from '#server/text-edit.ts';

// A new text for one place in a message file, and the text that the file has to have there.
export type FileChange = Pick<TextEdit, 'file' | 'from' | 'path' | 'placeholders' | 'to'>;

export type ChangeOutcome = Refusal | 'unchanged' | 'written';

// Why a text is not in the file, or nothing when the file has it.
export function toRefusal(outcome: ChangeOutcome): Refusal | null {
  return outcome === 'unchanged' || outcome === 'written' ? null : outcome;
}

interface MessageFiles {
  // The folders of the repository that hold message files, from its root.
  readonly folders: readonly string[];
  readonly root: string;
}

// The board can serve a path of anybody who publishes to it. So the repository names the folders, and a
// link in one of them leads nowhere.
async function findMessageFile(
  { folders, root }: MessageFiles,
  file: string,
): Promise<string | undefined> {
  if (!folders.includes(path.posix.dirname(file)) || path.posix.extname(file) !== '.json') {
    return undefined;
  }

  const expected = path.join(await realpath(root), file);
  const actual = await realpath(expected).catch(() => undefined);

  return actual === expected ? actual : undefined;
}

function checkChange(node: Node | undefined, change: FileChange): ChangeOutcome {
  const { from, to } = change;

  if (node?.type !== 'string') {
    return 'unknown-text';
  }

  if (node.value === to) {
    return 'unchanged';
  }

  if (node.value !== from) {
    return 'conflict';
  }

  // The app fills the variables in, so a text without one of them breaks a page.
  return [from, to].every((text) => hasSamePlaceholders(text, change, []))
    ? 'written'
    : 'other-variables';
}

async function writeFileTexts<Change extends FileChange>(
  file: string,
  changes: readonly Change[],
): Promise<(readonly [Change, ChangeOutcome])[]> {
  const content = await readFile(file, 'utf-8');
  const tree = parseTree(content);
  const edits: Edit[] = [];

  const outcomes = changes.map((change) => {
    const node = tree && findNodeAtLocation(tree, [...change.path]);
    const outcome = checkChange(node, change);

    if (node !== undefined && outcome === 'written') {
      edits.push({ content: JSON.stringify(change.to), length: node.length, offset: node.offset });
    }

    return [change, outcome] as const;
  });

  // A write without a change would start the next build of a share. The rest of the file keeps its bytes, so the
  // change shows the new texts alone.
  if (edits.length > 0) {
    await writeFile(file, applyEdits(content, edits));
  }

  return outcomes;
}

// Writes each new text over the one that it replaces, and says what happened to it.
export async function writeTexts<Change extends FileChange>(
  files: MessageFiles,
  changes: readonly Change[],
): Promise<ReadonlyMap<Change, ChangeOutcome>> {
  const groups = Map.groupBy(changes, ({ file }) => file);

  const outcomes = await Promise.all(
    [...groups].map(async ([name, group]) => {
      const file = await findMessageFile(files, name);

      return file === undefined
        ? group.map((change) => [change, 'unknown-file'] as const)
        : writeFileTexts(file, group);
    }),
  );

  return new Map(outcomes.flat());
}
