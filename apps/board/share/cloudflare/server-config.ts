import { CONFIG_FILE } from '@soba/config';
import { applyEdits, findNodeAtLocation, modify, parseTree } from 'jsonc-parser';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import type { Step } from './step.ts';

const LINE_START = /\n\s*$/u;

// Puts the address of the server into the settings, and leaves the layout of the file as it is.
export function addServerAddress(settings: string, address: string): string {
  const root = parseTree(settings);
  const lastField = root?.children?.at(-1);

  if (root === undefined || lastField === undefined || findNodeAtLocation(root, ['server'])) {
    return applyEdits(settings, modify(settings, ['server', 'address'], address, {}));
  }

  const [separator = ' '] = LINE_START.exec(settings.slice(0, lastField.offset)) ?? [];
  const field = `,${separator}"server": { "address": ${JSON.stringify(address)} }`;

  return applyEdits(settings, [
    { content: field, length: 0, offset: lastField.offset + lastField.length },
  ]);
}

export async function findServerConfigStep(
  folder: string,
  address: string,
): Promise<Step | undefined> {
  const file = path.join(folder, CONFIG_FILE);
  const settings = await readFile(file, 'utf-8');

  if (addServerAddress(settings, address) === settings) {
    return undefined;
  }

  return {
    change: `The address of the server in ${CONFIG_FILE}. Commit it, so your team finds the server.`,
    run: async () => {
      await writeFile(file, addServerAddress(await readFile(file, 'utf-8'), address));
    },
  };
}
