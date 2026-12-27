// Puts the sign-in tool where Tauri takes it into the app, and its notices beside it. The argument is the target
// triple of the build. Without it, the tool is for this Mac.
import { access, copyFile, writeFile } from 'node:fs/promises';
import { arch, argv } from 'node:process';
import { fileURLToPath } from 'node:url';

import { readGoNotices } from './read-go-notices.ts';
import { readOutput } from './read-output.ts';

const BINARIES = fileURLToPath(new URL('../src-tauri/binaries/', import.meta.url));

const TARGETS = [
  { architecture: 'arm64', triple: 'aarch64-apple-darwin' },
  { architecture: 'x64', triple: 'x86_64-apple-darwin' },
] as const;

const wanted = argv.at(2);

const target = TARGETS.find(({ architecture, triple }) =>
  wanted === undefined ? architecture === arch : triple === wanted,
);

if (target === undefined) {
  throw new Error(
    `cloudflared has no release for ${wanted ?? arch}. Build each architecture alone.`,
  );
}

const { architecture, triple } = target;

// The pin in `mise.toml` is the one place of the version.
const version = await readOutput('mise', ['current', 'cloudflared']);
const release = `${BINARIES}${version}-${architecture}`;
const program = `${release}/cloudflared`;
const notices = `${release}/notices.json`;

try {
  await access(notices);
} catch {
  // `install-into` stops when the release has another SHA-256 than `mise.lock`. But it takes a lock that
  // has none, also with `--locked`, and this check refuses such a lock.
  await readOutput('mise', ['lock', '--check', 'cloudflared']);

  await readOutput('env', [
    `MISE_ARCH=${architecture}`,
    'mise',
    'install-into',
    '--yes',
    '--locked',
    `cloudflared@${version}`,
    release,
  ]);

  await writeFile(notices, JSON.stringify(await readGoNotices(program)));
}

await copyFile(program, `${BINARIES}cloudflared-${triple}`);
await copyFile(notices, `${BINARIES}cloudflared-notices.json`);
