// Writes the notices of each part that the Mac app ships. `vite build` lists the files of the window first,
// and `fetch-cloudflared.ts` reads the notices of the sign-in tool.
import { formatNotices, readBundleNotices, readNotices } from '@soba/notices';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { readCrateNotices } from './read-crate-notices.ts';
import { readOutput } from './read-output.ts';
import { readRustNotices } from './read-rust-notices.ts';

const PACKAGE = fileURLToPath(new URL('../', import.meta.url));
const REPOSITORY = fileURLToPath(new URL('../../../', import.meta.url));
const BINARIES = `${PACKAGE}src-tauri/binaries/`;

// The toolchain that compiles the app.
const [sysroot, rustc] = await Promise.all([
  readOutput('rustc', ['--print', 'sysroot']),
  readOutput('rustc', ['--version']),
]);

const [, rustVersion = ''] = rustc.split(' ');

const notices = await Promise.all([
  readBundleNotices(`${PACKAGE}src-tauri/gen/window-metafile.json`, {
    folder: PACKAGE,
    repository: REPOSITORY,
  }),
  readCrateNotices(),
  readRustNotices(sysroot, rustVersion),
  readNotices(`${BINARIES}cloudflared-notices.json`),
]);

await writeFile(`${BINARIES}THIRD-PARTY-NOTICES.txt`, formatNotices(notices.flat()));
