import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { expect, it } from 'vitest';

import { Workspace } from '#test/share/share-command.fixture.ts';

import { watchSources } from './watch-sources.ts';

const REST_MS = 100;
const LONG_AFTER_REST_MS = 1000;

it('tells the change of a source, and no change of a file that git ignores', async () => {
  const workspace = await Workspace.create('feat/new-charts');
  const folder = workspace.toAppFolder('web');

  await workspace.addApp('web', 'first');
  const changes = watchSources({ repository: workspace.toPath('.'), restMs: REST_MS }).getReader();

  // The first item comes with the start. The system can still report the files from before it, so the
  // next item takes those in.
  await changes.read();
  await workspace.savePage('web', 'second');
  await changes.read();

  const change = changes.read();

  // The folder is new too.
  await mkdir(path.join(folder, 'reports'));
  await writeFile(path.join(folder, 'reports', 'coverage.json'), '{}');

  const first = await Promise.race([change, setTimeout(LONG_AFTER_REST_MS, 'nothing')]);

  await workspace.savePage('web', 'third');

  const { done } = await change;

  await changes.cancel();
  await workspace.remove();

  expect(first).toBe('nothing');
  expect(done).toBe(false);
});
