import type { Notice } from '@soba/notices';

import { ACCEPTED_LICENSES, readAddedText } from '@soba/notices';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { z } from 'zod';

import { readOutput } from './read-output.ts';

const ABOUT_CONFIG = new URL('../about.toml', import.meta.url);

const CRATE = z.object({ name: z.string(), version: z.string() });
const CRATE_USER = z.object({ crate: CRATE });

const CRATE_LICENSE = z.object({
  id: z.string(),
  // Nothing, when the crate ships no text and cargo-about gives the standard one.
  source_path: z.string().nullable(),
  text: z.string(),
  used_by: z.array(CRATE_USER),
});

const CARGO_ABOUT = z.object({ licenses: z.array(CRATE_LICENSE) });

// The standard text of these licences holds a gap for the name of the owner.
const NAMES_OWNER: ReadonlySet<string> = new Set(['BSD-2-Clause', 'BSD-3-Clause', 'ISC', 'MIT']);

async function toNotices(license: z.infer<typeof CRATE_LICENSE>): Promise<readonly Notice[]> {
  const { id, source_path: file, text, used_by: users } = license;
  const isIncomplete = file === null && NAMES_OWNER.has(id);

  return Promise.all(
    users.map(async ({ crate: { name, version } }) => ({
      licenses: [id],
      name: `${name} ${version}`,
      source: `https://crates.io/crates/${name}/${version}`,
      text: isIncomplete ? await readAddedText(name, version) : text,
    })),
  );
}

// Reads the licence of each crate in the lock file that the app holds. cargo-about stops at a crate with no
// accepted licence.
export async function readCrateNotices(): Promise<readonly Notice[]> {
  const folder = await mkdtemp(path.join(tmpdir(), 'soba-crates-'));
  const config = path.join(folder, 'about.toml');
  const output = path.join(folder, 'crates.json');

  try {
    // A list of strings looks the same in JSON and in TOML.
    const accepted = `accepted = ${JSON.stringify(ACCEPTED_LICENSES)}\n`;

    await writeFile(config, `${accepted}${await readFile(ABOUT_CONFIG, 'utf-8')}`);

    // With the crates on this computer, cargo-about asks no other service about them.
    await readOutput('cargo', ['fetch', '--locked', '--manifest-path', 'src-tauri/Cargo.toml']);

    await readOutput('mise', [
      'exec',
      'github:EmbarkStudios/cargo-about',
      '--',
      'cargo-about',
      'generate',
      '--fail',
      '--frozen',
      '--format',
      'json',
      '--config',
      config,
      '--manifest-path',
      'src-tauri/Cargo.toml',
      '--output-file',
      output,
    ]);

    const { licenses } = CARGO_ABOUT.parse(JSON.parse(await readFile(output, 'utf-8')));

    const notices = await Promise.all(licenses.map(async (license) => toNotices(license)));

    return notices.flat();
  } finally {
    await rm(folder, { force: true, recursive: true });
  }
}
