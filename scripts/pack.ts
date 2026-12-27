// Builds the two packages of Soba as tarballs in `dist/`, and prints the integrity hash of each. It
// publishes nothing.
import { CONFIG_FILE } from '@soba/config';
import { formatNotices, readBundleNotices, readNotices } from '@soba/notices';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';

const ROOT = path.join(import.meta.dirname, '..');
const BOARD = path.join(ROOT, 'apps/board');
const BRIDGE = path.join(ROOT, 'packages/bridge');
const OUTPUT = path.join(ROOT, 'dist');

// Each folder holds the content of one tarball.
const SOBA = path.join(OUTPUT, 'soba');
const SOBA_BRIDGE = path.join(OUTPUT, 'soba-bridge');

const COMMANDS_METAFILE = path.join(OUTPUT, 'commands-metafile.json');
const WORKER_METAFILE = path.join(OUTPUT, 'worker-metafile.json');
// It finds its own files beside it, so it cannot be a part of a bundle.
const BROWSER_DRIVER = 'playwright-core';
const BRIDGE_NAME = '@reyzai/soba-bridge';
const INDENT = 2;
const NOTICES_FILE = 'THIRD-PARTY-NOTICES.txt';

const DEPENDENCIES = z.record(z.string(), z.string());
const ENGINES = z.object({ node: z.string() });
const WORKSPACES = z.object({ catalog: DEPENDENCIES });

// Both packages have the version of the repository.
const ROOT_MANIFEST = z.object({
  engines: ENGINES,
  version: z.string(),
  workspaces: WORKSPACES,
});

const BOARD_MANIFEST = z.object({ dependencies: DEPENDENCIES });

const BRIDGE_MANIFEST = z.object({
  dependencies: DEPENDENCIES,
  description: z.string(),
  exports: z.record(z.string(), z.string()),
  peerDependencies: DEPENDENCIES,
});

async function readManifest<Schema extends z.ZodType>(
  folder: string,
  schema: Schema,
): Promise<z.infer<Schema>> {
  const content = await readFile(path.join(folder, 'package.json'), 'utf-8');

  return schema.parse(JSON.parse(content));
}

async function run(cwd: string, program: string, ...args: readonly string[]): Promise<void> {
  const child = spawn(program, args, { cwd, stdio: 'inherit' });

  await once(child, 'close');

  if (child.exitCode !== 0) {
    throw new Error(`${program} ${args.slice(0, 2).join(' ')} failed.`);
  }
}

const { engines, version, workspaces } = await readManifest(ROOT, ROOT_MANIFEST);

const SHARED_FIELDS = {
  engines: { node: engines.node },
  license: 'MIT',
  repository: 'github:reyzai/soba',
  type: 'module',
  version,
};

type Fields = Readonly<Record<string, string>>;

// The fields of a `package.json` that the two packages do not share.
interface Manifest {
  readonly bin?: Fields;
  readonly dependencies?: Fields;
  readonly description: string;
  readonly exports?: Readonly<Record<string, { readonly default: string; readonly types: string }>>;
  readonly name: string;
  readonly peerDependencies?: Fields;
}

async function writePackage(folder: string, manifest: Manifest): Promise<void> {
  await writeFile(
    path.join(folder, 'package.json'),
    `${JSON.stringify({ ...manifest, ...SHARED_FIELDS }, null, INDENT)}\n`,
  );

  await cp(path.join(ROOT, 'LICENSE'), path.join(folder, 'LICENSE'));
}

async function buildSoba(): Promise<void> {
  const { dependencies } = await readManifest(BOARD, BOARD_MANIFEST);
  const client = path.join(SOBA, 'dist/client');
  const notices = path.join(SOBA, NOTICES_FILE);

  await run(ROOT, 'bun', 'run', 'build');

  await run(
    BOARD,
    'bun',
    'build',
    'share/soba.ts',
    '--target=node',
    `--external=${BROWSER_DRIVER}`,
    '--splitting',
    `--outdir=${path.join(SOBA, 'commands')}`,
    `--metafile=${COMMANDS_METAFILE}`,
  );

  // Wrangler builds the Worker as it does for a deployment, and uploads nothing. The folder holds the Worker
  // alone, because a deployment without a build takes each file beside it as a part of it.
  await run(
    BOARD,
    'bunx',
    'wrangler',
    'deploy',
    '--dry-run',
    `--outdir=${path.join(SOBA, 'dist/worker')}`,
    `--metafile=${WORKER_METAFILE}`,
  );

  await Promise.all([
    rm(path.join(SOBA, 'dist/worker/README.md')),
    cp(path.join(BOARD, 'dist/client'), client, {
      // The settings are of the team in this repository.
      filter: (file) => path.basename(file) !== CONFIG_FILE,
      recursive: true,
    }),
    cp(
      path.join(ROOT, 'packages/config/config.schema.json'),
      path.join(SOBA, 'config.schema.json'),
    ),
    cp(path.join(BOARD, 'PACKAGE.md'), path.join(SOBA, 'README.md')),
    cp(path.join(ROOT, 'skills'), path.join(SOBA, 'skills'), { recursive: true }),
  ]);

  const parts = await Promise.all([
    readBundleNotices(path.join(BOARD, 'dist/client-metafile.json'), BOARD),
    readBundleNotices(COMMANDS_METAFILE, BOARD),
    readBundleNotices(WORKER_METAFILE, BOARD),
    readNotices(path.join(ROOT, 'packages/ui/third-party-notices.json')),
  ]);

  await writeFile(notices, formatNotices(parts.flat()));
  // A browser gets the code of the client too, so the notices go with it.
  await cp(notices, path.join(client, NOTICES_FILE));

  await writePackage(SOBA, {
    bin: { soba: './commands/soba.js' },
    dependencies: { [BROWSER_DRIVER]: z.string().parse(dependencies[BROWSER_DRIVER]) },
    description: 'One shared board that shows every state of every page of a product, live.',
    name: '@reyzai/soba',
  });
}

// Only Bun reads the catalog of this repository.
function addCatalogVersions(dependencies: Fields): Fields {
  const { catalog } = workspaces;

  return Object.fromEntries(
    Object.entries(dependencies).map(([name, range]) => [
      name,
      range === 'catalog:' ? z.string().parse(catalog[name]) : range,
    ]),
  );
}

async function buildBridge(): Promise<void> {
  const { dependencies, description, exports, peerDependencies } = await readManifest(
    BRIDGE,
    BRIDGE_MANIFEST,
  );

  const entries = Object.entries(exports).map(([name, file]) => ({
    file,
    name,
    output: file.replace('./src/', './dist/').replace('.ts', ''),
  }));

  // The entries share their marks, so each one takes them from one chunk.
  await run(
    BRIDGE,
    'bun',
    'build',
    ...entries.map(({ file }) => file),
    '--target=node',
    '--packages=external',
    '--splitting',
    '--dts',
    `--outdir=${path.join(SOBA_BRIDGE, 'dist')}`,
  );

  const readme = await readFile(path.join(BRIDGE, 'README.md'), 'utf-8');

  await writeFile(
    path.join(SOBA_BRIDGE, 'README.md'),
    readme.replaceAll('@soba/bridge', BRIDGE_NAME),
  );

  await writePackage(SOBA_BRIDGE, {
    dependencies: addCatalogVersions(dependencies),
    description,
    exports: Object.fromEntries(
      entries.map(({ name, output }) => [
        name,
        { types: `${output}.d.ts`, default: `${output}.js` },
      ]),
    ),
    name: BRIDGE_NAME,
    peerDependencies,
  });
}

async function writeTarball(folder: string): Promise<void> {
  const file = `${folder}-${version}.tgz`;

  await run(folder, 'bun', 'pm', 'pack', '--quiet', `--filename=${file}`);

  const hash = createHash('sha512')
    .update(await readFile(file))
    .digest('base64');

  process.stdout.write(`sha512-${hash}\n`);
}

await rm(OUTPUT, { force: true, recursive: true });
await mkdir(OUTPUT);

await Promise.all([buildSoba(), buildBridge()]);
await writeTarball(SOBA);
await writeTarball(SOBA_BRIDGE);
