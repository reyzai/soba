import type { Dirent } from 'node:fs';

import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

// `license.go` and `license.js` are code.
const LICENSE_FILE =
  /^(?:copying|licen[cs]e|notice|patents)(?:$|[.-](?!(?:go|[cm]?[jt]s|json|map)$))/iu;

async function listFiles(folder: string): Promise<readonly Dirent[]> {
  try {
    return await readdir(folder, { recursive: true, withFileTypes: true });
  } catch {
    return [];
  }
}

// Answers the licence and notice files of a package as one text, or nothing when it has none.
export async function readLicenseFiles(folder: string): Promise<string | undefined> {
  const entries = await listFiles(folder);

  const files = entries
    .flatMap((entry) =>
      entry.isFile() && LICENSE_FILE.test(entry.name)
        ? path.join(entry.parentPath, entry.name)
        : [],
    )
    .toSorted();

  const texts = await Promise.all(files.map(async (file) => readFile(file, 'utf-8')));

  return texts.length === 0
    ? undefined
    : [...new Set(texts.map((text) => text.trim()))].join('\n\n');
}
