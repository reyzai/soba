// Builds the two packages of Soba as tarballs in `dist/`, and prints the integrity hash of each. It
// publishes nothing.
import { CONFIG_FILE } from '@soba/config';
import { formatNotices, readBundleNotices, readNotices } from '@soba/notices';
import { NOTICES_FILE } from '@soba/notices/notices-file';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { access, cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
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
// It finds its own files beside it, so the build of the commands leaves it out.
const BROWSER_DRIVER = 'playwright-core';
const BRIDGE_NAME = '@reyzai/soba-bridge';
const INDENT = 2;
const WORKER_EXAMPLE = 'wrangler.example.jsonc';
// The lockfile with which `soba deploy` installs Wrangler.
const WRANGLER_LOCKFILE = 'wrangler';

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

const PEER_OPTIONS = z.record(z.string(), z.object({ optional: z.boolean() }));

const BRIDGE_MANIFEST = z.object({
  dependencies: DEPENDENCIES,
  description: z.string(),
  exports: z.record(z.string(), z.string()),
  peerDependencies: DEPENDENCIES,
  peerDependenciesMeta: PEER_OPTIONS,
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

const REPOSITORY = 'https://github.com/reyzai/soba';

const SHARED_FIELDS = {
  author: 'Reyz (https://reyz.ai)',
  bugs: `${REPOSITORY}/issues`,
  engines: { node: engines.node },
  homepage: `${REPOSITORY}#readme`,
  keywords: ['storybook', 'canvas', 'design-review', 'collaboration'],
  license: 'MIT',
  type: 'module',
  version,
};

type Fields = Readonly<Record<string, string>>;
type PeerOptions = z.infer<typeof PEER_OPTIONS>;

// The fields of a `package.json` that the two packages do not share.
interface Manifest {
  readonly bin?: Fields;
  readonly dependencies?: Fields;
  readonly description: string;
  // Where its sources are in the repository.
  readonly directory: string;
  readonly exports?: Readonly<Record<string, { readonly default: string; readonly types: string }>>;
  readonly name: string;
  readonly peerDependencies?: Fields;
  readonly peerDependenciesMeta?: PeerOptions;
}

async function writePackage(folder: string, { directory, ...manifest }: Manifest): Promise<void> {
  // Npm takes a package only from the repository in this address.
  const repository = { type: 'git', url: `git+${REPOSITORY}.git`, directory };

  await writeFile(
    path.join(folder, 'package.json'),
    `${JSON.stringify({ ...manifest, ...SHARED_FIELDS, repository }, null, INDENT)}\n`,
  );

  await cp(path.join(ROOT, 'LICENSE'), path.join(folder, 'LICENSE'));
}

// Wrangler writes the folder of the build into the source map. It says nothing to another computer.
async function removeSourceRoot(sourceMap: string): Promise<void> {
  const map = z.looseObject({}).parse(JSON.parse(await readFile(sourceMap, 'utf-8')));

  await writeFile(sourceMap, JSON.stringify({ ...map, sourceRoot: undefined }));
}

async function buildSoba(): Promise<void> {
  const { dependencies } = await readManifest(BOARD, BOARD_MANIFEST);
  const client = path.join(SOBA, 'dist/client');
  const notices = path.join(SOBA, NOTICES_FILE);

  await run(ROOT, 'bun', 'run', 'build');

  await run(
    BOARD,
    'bun',
    'run',
    'build:commands',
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
    removeSourceRoot(path.join(SOBA, 'dist/worker/server.js.map')),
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
    cp(path.join(BOARD, WORKER_EXAMPLE), path.join(SOBA, WORKER_EXAMPLE)),
    cp(path.join(BOARD, WRANGLER_LOCKFILE), path.join(SOBA, WRANGLER_LOCKFILE), {
      recursive: true,
    }),
    cp(path.join(ROOT, 'skills'), path.join(SOBA, 'skills'), { recursive: true }),
  ]);

  const folders = { folder: BOARD, repository: ROOT };

  const parts = await Promise.all([
    readBundleNotices(path.join(BOARD, 'dist/client-metafile.json'), folders),
    readBundleNotices(COMMANDS_METAFILE, folders),
    readBundleNotices(WORKER_METAFILE, folders),
    readNotices(path.join(ROOT, 'packages/ui/third-party-notices.json')),
    // Bun and Wrangler put helper code of their bundlers into each bundle, and their metafiles do not list it.
    readNotices(path.join(ROOT, 'packages/notices/bundler-notices.json')),
  ]);

  await writeFile(notices, formatNotices(parts.flat()));
  // The build of the client wrote its own notices there. A deployment holds all parts, so it gets this list.
  await cp(notices, path.join(client, NOTICES_FILE));

  await writePackage(SOBA, {
    bin: { soba: './commands/soba.js' },
    dependencies: {
      // The commands put the addon into each Storybook that they build.
      [BRIDGE_NAME]: version,
      [BROWSER_DRIVER]: z.string().parse(dependencies[BROWSER_DRIVER]),
    },
    description: 'One shared board that shows every state of every page of a product, live.',
    directory: 'apps/board',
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
  const { dependencies, description, exports, peerDependencies, peerDependenciesMeta } =
    await readManifest(BRIDGE, BRIDGE_MANIFEST);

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
    '--root=./src',
    '--target=node',
    '--packages=external',
    '--splitting',
    '--dts',
    `--outdir=${path.join(SOBA_BRIDGE, 'dist')}`,
  );

  // An address of the package that leads to no file would only show in the project of a team.
  await Promise.all(
    entries.map(async ({ output }) => access(path.join(SOBA_BRIDGE, `${output}.js`))),
  );

  const readme = await readFile(path.join(BRIDGE, 'README.md'), 'utf-8');

  await writeFile(
    path.join(SOBA_BRIDGE, 'README.md'),
    readme.replaceAll('@soba/bridge', BRIDGE_NAME),
  );

  await writePackage(SOBA_BRIDGE, {
    dependencies: addCatalogVersions(dependencies),
    description,
    directory: 'packages/bridge',
    exports: Object.fromEntries(
      entries.map(({ name, output }) => [
        name,
        { types: `${output}.d.ts`, default: `${output}.js` },
      ]),
    ),
    name: BRIDGE_NAME,
    peerDependencies,
    peerDependenciesMeta,
  });
}

// A path of this computer in a release tells the name of its person.
async function refuseLocalPaths(folder: string): Promise<void> {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });

  await Promise.all(
    entries
      .filter((entry) => entry.isFile())
      .map(async ({ name, parentPath }) => {
        const file = path.join(parentPath, name);
        const content = await readFile(file, 'utf-8');

        if (content.includes(ROOT)) {
          throw new Error(`${file} holds the folder of this repository.`);
        }
      }),
  );
}

async function writeTarball(folder: string): Promise<void> {
  const file = `${folder}-${version}.tgz`;

  await refuseLocalPaths(folder);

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
