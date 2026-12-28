import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';

import { runProgram } from '#share/run-program.ts';

let client: string;

beforeAll(async () => {
  client = await mkdtemp(path.join(tmpdir(), 'soba-built-client-'));

  await runProgram('bun', ['run', 'build', '--outDir', client], {
    cwd: path.join(import.meta.dirname, '..'),
  });
});

afterAll(async () => {
  await rm(client, { force: true, recursive: true });
});

// The settings of each board link to this file.
test('brings the licenses of its parts and of the copied components', async () => {
  const notices = await readFile(path.join(client, 'THIRD-PARTY-NOTICES.txt'), 'utf-8');

  expect(notices).toMatch(/^@xyflow\/react [\d.]+ \(MIT\)$/mu);
  expect(notices).toMatch(/^shadcn\/ui \(MIT\)$/mu);
});
