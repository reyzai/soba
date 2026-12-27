import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';

import type { Notice } from './notice.ts';

import { readAddedText } from './read-added-text.ts';
import { readLicenseFiles } from './read-license-files.ts';

const PACKAGE_FOLDER = /^.*\/node_modules\/(?:@[^/]+\/)?[^/]+(?=\/)/u;

const METAFILE = z.object({ inputs: z.record(z.string(), z.unknown()) });

const MANIFEST = z.object({ license: z.string(), name: z.string(), version: z.string() });

async function readPackageNotice(folder: string): Promise<Notice> {
  const content = await readFile(path.join(folder, 'package.json'), 'utf-8');
  const { data, error } = MANIFEST.safeParse(JSON.parse(content));

  if (data === undefined) {
    throw new Error(`The package in ${folder} names no licence.`, { cause: error });
  }

  const { license, name, version } = data;

  return {
    licenses: [license],
    name: `${name} ${version}`,
    source: `https://www.npmjs.com/package/${name}/v/${version}`,
    text: (await readLicenseFiles(folder)) ?? (await readAddedText(name, version)),
  };
}

interface BundleFolders {
  // The paths in the metafile start here.
  readonly folder: string;
  // Holds the code of Soba itself.
  readonly repository: string;
}

async function checkOwnFile(file: string, repository: string): Promise<void> {
  const isInside = file.startsWith(`${repository}${path.sep}`);

  try {
    await access(file);
  } catch (error) {
    throw new Error(`Nobody knows the licence of ${file}. It is in no package, and no file.`, {
      cause: error,
    });
  }

  if (!isInside) {
    throw new Error(`Nobody knows the licence of ${file}. It is in no package and not in Soba.`);
  }
}

/*
 * Reads the licence of each npm package with a file in a bundle. The bundle is a metafile, the list of its
 * inputs that esbuild, Bun and Wrangler write. It throws for an input that is neither of a package nor of Soba.
 */
export async function readBundleNotices(
  metafile: string,
  { folder, repository }: BundleFolders,
): Promise<readonly Notice[]> {
  const { inputs } = METAFILE.parse(JSON.parse(await readFile(metafile, 'utf-8')));
  const files = Object.keys(inputs).map((file) => path.resolve(folder, file));
  const ownFiles = files.filter((file) => !PACKAGE_FOLDER.test(file));

  await Promise.all(ownFiles.map(async (file) => checkOwnFile(file, path.resolve(repository))));

  const packages = new Set(files.flatMap((file) => PACKAGE_FOLDER.exec(file) ?? []));

  return Promise.all([...packages].map(async (root) => readPackageNotice(root)));
}
