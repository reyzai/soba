import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';

import { writeTexts } from './message-files.ts';

const MESSAGES = '{ "seats": "{count} seats" }\n';

let root = '';

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'soba-messages-'));
  await writeFile(path.join(root, 'en.json'), MESSAGES);
});

afterEach(async () => {
  await rm(root, { recursive: true });
});

// The board refuses such a text too, but the command writes into the repository and trusts no board.
it('leaves a text out that lost a variable of the file', async () => {
  const change = {
    file: 'en.json',
    from: '{count} seats',
    path: ['seats'],
    placeholders: [{ isTag: false, text: '{count}' }],
    to: 'Many seats',
  };

  const outcomes = await writeTexts({ folders: ['.'], root }, [change]);

  expect([...outcomes.values()]).toStrictEqual(['other-variables']);
  expect(await readFile(path.join(root, 'en.json'), 'utf-8')).toBe(MESSAGES);
});
