import type { Notice } from '@soba/notices';

import { readAddedText } from '@soba/notices';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const LIBRARY = /^lib(?<name>\w+)-[\da-f]+\.rlib$/u;
const CRATE_NAME = /^\W*(?<name>[\w-]+?)-(?<version>\d[^<]*)<\/h3>/u;
const LICENSE = /<b>License:<\/b> (?<license>[^<]+)</gu;
const LICENSE_NAME = /[\w.-]+/gu;
const OPERATORS: ReadonlySet<string> = new Set(['AND', 'OR', 'WITH']);
const TEXT = /<pre>(?<text>.*?)<\/pre>/gsu;

function decodeSigns(html: string): string {
  return html.replaceAll(/&#(?<code>\d+);/gu, (_match, code: string) =>
    String.fromCodePoint(Number(code)),
  );
}

function toText(html: string): string {
  return decodeSigns(html.replaceAll(/<[^>]+>/gu, '').replaceAll(/^\s+/gmu, ''));
}

// An older crate writes a slash in place of `OR`.
function listLicenses(html: string): string[] {
  const licenses = [...html.matchAll(LICENSE)].map(({ groups }) =>
    (groups?.['license'] ?? '').replaceAll('/', ' OR '),
  );

  return [...new Set(licenses)];
}

// The crates that the compiled library holds, as Rust writes their names in code.
async function listLibraries(sysroot: string): Promise<ReadonlySet<string>> {
  const files = await readdir(path.join(sysroot, 'lib/rustlib'), { recursive: true });

  return new Set(
    files.flatMap((file) => LIBRARY.exec(path.basename(file))?.groups?.['name'] ?? []),
  );
}

async function readCrate(html: string, libraries: ReadonlySet<string>): Promise<readonly Notice[]> {
  const { name = '', version = '' } = CRATE_NAME.exec(html)?.groups ?? {};

  if (!libraries.has(name.replaceAll('-', '_'))) {
    return [];
  }

  const texts = [...html.matchAll(TEXT)].map(({ groups }) => decodeSigns(groups?.['text'] ?? ''));

  return [
    {
      licenses: listLicenses(html),
      name: `${name} ${version}`,
      source: `https://crates.io/crates/${name}/${version}`,
      text: texts.length === 0 ? await readAddedText(name, version) : texts.join('\n\n'),
    },
  ];
}

/*
 * Reads the licences of the Rust standard library, which the app holds and no lock file names. rustc ships them
 * as a page. The page also lists crates that only other systems or the tests of the library use.
 */
export async function readRustNotices(
  sysroot: string,
  version: string,
): Promise<readonly Notice[]> {
  const documents = path.join(sysroot, 'share/doc/rust');

  const [page, libraries] = await Promise.all([
    readFile(path.join(documents, 'COPYRIGHT-library.html'), 'utf-8'),
    listLibraries(sysroot),
  ]);

  const [introduction = '', ...sections] = page.split('<h3>');
  const crates = await Promise.all(sections.map(async (html) => readCrate(html, libraries)));

  if (crates.flat().length === 0) {
    throw new Error('The page of the Rust standard library names no crate of it.');
  }

  const licenses = listLicenses(introduction);
  const names = new Set(licenses.join(' ').match(LICENSE_NAME)).difference(OPERATORS);

  const texts = await Promise.all(
    [...names].map(async (name) => readFile(path.join(documents, `licenses/${name}.txt`), 'utf-8')),
  );

  return [
    {
      licenses,
      name: `The Rust standard library ${version}`,
      source: 'https://github.com/rust-lang/rust',
      text: [toText(introduction), ...texts].map((text) => text.trim()).join('\n\n'),
    },
    ...crates.flat(),
  ];
}
