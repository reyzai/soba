import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';

import type { Notice } from './index.ts';

import { formatNotices, readBundleNotices } from './index.ts';

let folder: string;

// Installs a package, and answers a file of it that a bundle holds.
async function addPackage(
  name: string,
  license?: string,
  files: Record<string, string> = {},
): Promise<string> {
  const root = path.join(folder, 'node_modules', name);
  const manifest = JSON.stringify({ license, name, version: '1.2.0' });

  await mkdir(path.join(root, 'dist'), { recursive: true });

  await Promise.all(
    Object.entries({ 'package.json': manifest, ...files }).map(async ([file, content]) =>
      writeFile(path.join(root, file), content),
    ),
  );

  return path.join(root, 'dist/index.js');
}

async function readNotices(...files: readonly string[]): Promise<readonly Notice[]> {
  const metafile = path.join(folder, 'metafile.json');
  const inputs = Object.fromEntries(files.map((file) => [path.relative(folder, file), {}]));

  await writeFile(metafile, JSON.stringify({ inputs }));

  return readBundleNotices(metafile, { folder, repository: path.join(folder, 'repo') });
}

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'soba-notices-'));
});

afterEach(async () => {
  await rm(folder, { force: true, recursive: true });
});

it('writes one text for the packages that share it, and leaves out the files of Soba', async () => {
  const files = await Promise.all([
    addPackage('@team/one', 'MIT', { LICENSE: 'Copyright Ada\n' }),
    addPackage('two', 'MIT', { 'license.md': 'Copyright Ada\n' }),
    addPackage('three', '(GPL-3.0-only OR Apache-2.0)', {
      'LICENSE.txt': 'Apache',
      NOTICE: 'Made by Bob',
    }),
  ]);

  const ownFile = path.join(folder, 'repo/app.tsx');

  await mkdir(path.dirname(ownFile));
  await writeFile(ownFile, '');

  const notices = formatNotices(await readNotices(...files, ownFile));

  expect(notices).toContain(
    [
      '@team/one 1.2.0 (MIT)',
      '  https://www.npmjs.com/package/@team/one/v/1.2.0',
      'two 1.2.0 (MIT)',
      '  https://www.npmjs.com/package/two/v/1.2.0',
      '',
      'Copyright Ada',
    ].join('\n'),
  );

  expect(notices).toContain('Apache\n\nMade by Bob');
  expect(notices).not.toContain('app.tsx');
});

it('stops at a licence that nobody accepted', async () => {
  const file = await addPackage('one', 'GPL-3.0-only', { LICENSE: 'GPL' });
  const notices = await readNotices(file);

  expect(() => formatNotices(notices)).toThrow('one 1.2.0 has no accepted licence: GPL-3.0-only.');
});

it('stops at a package that names no licence', async () => {
  const file = await addPackage('one', undefined, { LICENSE: 'Do what you want' });

  await expect(readNotices(file)).rejects.toThrow('names no licence');
});

it('stops at an input that is neither of a package nor of Soba', async () => {
  const foreignFile = path.join(folder, 'copied.js');

  await writeFile(foreignFile, '');

  await expect(readNotices(foreignFile)).rejects.toThrow('not in Soba');
  await expect(readNotices(path.join(folder, 'repo/helper.js'))).rejects.toThrow('no file');
});

it('stops at a package with a licence and no text of it', async () => {
  const file = await addPackage('one', 'MIT');

  await expect(readNotices(file)).rejects.toThrow('one 1.2.0 ships no licence text');
});
