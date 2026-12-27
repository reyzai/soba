import { fileURLToPath } from 'node:url';

import { readLicenseFiles } from './read-license-files.ts';

const ADDED_TEXTS = fileURLToPath(new URL('../license-texts/', import.meta.url));

// Some parts name a licence and ship no text of it. A person copies it from the repository of the part, once
// for each version.
export async function readAddedText(name: string, version: string): Promise<string> {
  const folder = `${name.replace('/', '+')}@${version}`;
  const text = await readLicenseFiles(ADDED_TEXTS + folder);

  if (text === undefined) {
    throw new Error(
      `${name} ${version} ships no licence text. Copy it from its repository into packages/notices/license-texts/${folder}/LICENSE.`,
    );
  }

  return text;
}
