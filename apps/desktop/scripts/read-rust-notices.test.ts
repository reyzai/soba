import { formatNotices } from '@soba/notices';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';

import { readRustNotices } from './read-rust-notices.ts';

const DOCUMENTS = 'share/doc/rust';
const LIBRARIES = 'lib/rustlib/aarch64-apple-darwin/lib';

// The shape of the file that rustc 1.99.1 ships.
const COPYRIGHT = `<!DOCTYPE html>
<html>
<head><title>Copyright notices for The Rust Standard Library</title></head>
<body>
<h2 id="in-tree-files">In-tree files</h2>
<div>
    <p><b>File/Directory:</b> <code>.</code></p>
    <p><b>License:</b> Apache-2.0 OR MIT</p>
    <p><b>Copyright:</b> The Rust Project Developers</p>
</div>
<h2 id="out-of-tree-dependencies">Out-of-tree dependencies</h2>
    <h3>📦 cfg-if-1.0.4</h3>
    <p><b>Authors:</b> Ada &#60;ada@example.com&#62;</p>
    <p><b>License:</b> MIT/Apache-2.0</p>
    <details><summary><code>LICENSE-APACHE</code></summary><pre>Apache of cfg-if</pre></details>
    <details><summary><code>LICENSE-MIT</code></summary><pre>Copyright &#34;Ada&#34;</pre></details>
    <h3>📦 only-for-windows-0.6.1</h3>
    <p><b>License:</b> GPL-3.0-only</p>
</body>
</html>`;

let sysroot: string;

async function writeToolchainFile(file: string, content: string): Promise<void> {
  await writeFile(path.join(sysroot, file), content);
}

beforeEach(async () => {
  sysroot = await mkdtemp(path.join(tmpdir(), 'soba-rust-'));

  await Promise.all(
    [`${DOCUMENTS}/licenses`, LIBRARIES].map(async (folder) =>
      mkdir(path.join(sysroot, folder), { recursive: true }),
    ),
  );

  await Promise.all([
    writeToolchainFile(`${DOCUMENTS}/licenses/Apache-2.0.txt`, 'The text of Apache'),
    writeToolchainFile(`${DOCUMENTS}/licenses/MIT.txt`, 'The text of MIT'),
    writeToolchainFile(`${LIBRARIES}/libcfg_if-2f0c.rlib`, ''),
    writeToolchainFile(`${LIBRARIES}/libstd-91ab.rlib`, ''),
  ]);
});

afterEach(async () => {
  await rm(sysroot, { force: true, recursive: true });
});

it('writes the notice of the standard library, and of each crate that it holds on macOS', async () => {
  await writeToolchainFile(`${DOCUMENTS}/COPYRIGHT-library.html`, COPYRIGHT);

  const notices = formatNotices(await readRustNotices(sysroot, '1.99.1'));

  expect(notices).toContain('The Rust standard library 1.99.1 (Apache-2.0 OR MIT)');
  expect(notices).toContain('Copyright: The Rust Project Developers');
  expect(notices).toContain('The text of Apache\n\nThe text of MIT');

  expect(notices).toContain(
    [
      'cfg-if 1.0.4 (MIT OR Apache-2.0)',
      '  https://crates.io/crates/cfg-if/1.0.4',
      '',
      'Apache of cfg-if',
      '',
      'Copyright "Ada"',
    ].join('\n'),
  );

  expect(notices).not.toContain('only-for-windows');
});

it('stops when the toolchain has no notices', async () => {
  await expect(readRustNotices(sysroot, '1.99.1')).rejects.toThrow('COPYRIGHT-library.html');
});

it('stops when the notices name no crate of the standard library', async () => {
  const [introduction = ''] = COPYRIGHT.split('<h3>');

  await writeToolchainFile(`${DOCUMENTS}/COPYRIGHT-library.html`, introduction);

  await expect(readRustNotices(sysroot, '1.99.1')).rejects.toThrow('names no crate');
});
