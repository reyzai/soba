import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

import { readOutput } from './read-output.ts';

// `license.go` is code.
const LICENSE_FILE = /^(?:copying|licen[cs]e|notice|patents)(?:$|[.-](?!go$))/iu;
const DIVIDER_WIDTH = 80;

interface License {
  readonly text: string;
  readonly title: string;
}

interface Module {
  readonly name: string;
  readonly version: string;
}

// The version of Go is the pin in `mise.toml`. mise installs it when it is missing.
async function runGo(args: readonly string[]): Promise<string> {
  return readOutput('mise', ['exec', 'go', '--', 'go', ...args]);
}

// `go version -m` lists the modules of a program. A line with `=>` takes the place of the one above it.
async function listModules(program: string): Promise<readonly Module[]> {
  const modules: Module[] = [];
  const output = await runGo(['version', '-m', program]);

  for (const line of output.split('\n')) {
    const [kind = '', name = '', version = ''] = line.trim().split('\t');

    if (kind === '=>') {
      modules.pop();
    }

    if (['=>', 'dep', 'mod'].includes(kind)) {
      modules.push({ name, version });
    }
  }

  return modules;
}

async function readModuleLicense(cache: string, module: Module): Promise<License> {
  const title = `${module.name} ${module.version}`;

  // The cache writes a capital letter as `!` and the small one.
  const name = module.name.replaceAll(/[A-Z]/gu, (letter) => `!${letter.toLowerCase()}`);
  const folder = path.join(cache, `${name}@${module.version}`);
  const files = await readdir(folder, { recursive: true });
  const licenses = files.filter((file) => LICENSE_FILE.test(path.basename(file))).toSorted();

  if (licenses.length === 0) {
    throw new Error(`${title} has no licence.`);
  }

  const texts = await Promise.all(
    licenses.map(async (file) => readFile(path.join(folder, file), 'utf-8')),
  );

  return { text: [...new Set(texts.map((text) => text.trim()))].join('\n\n'), title };
}

// Reads the licence of a Go program and of each module inside it. Go downloads their sources and checks
// them against its checksum database.
export async function readGoLicenses(program: string): Promise<string> {
  const modules = await listModules(program);

  await runGo(['mod', 'download', ...modules.map(({ name, version }) => `${name}@${version}`)]);

  const [cache, goRoot] = await Promise.all([
    runGo(['env', 'GOMODCACHE']),
    runGo(['env', 'GOROOT']),
  ]);

  const goLicense = await readFile(path.join(goRoot, 'LICENSE'), 'utf-8');

  const licenses = [
    ...(await Promise.all(modules.map(async (module) => readModuleLicense(cache, module)))),
    { text: goLicense.trim(), title: 'The Go standard library' },
  ];

  return [...Map.groupBy(licenses, ({ text }) => text)]
    .map(([text, owners]) => `${owners.map(({ title }) => title).join('\n')}\n\n${text}\n`)
    .join(`\n${'-'.repeat(DIVIDER_WIDTH)}\n\n`);
}
