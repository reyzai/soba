import type { Notice } from '@soba/notices';

import { readLicenseFiles } from '@soba/notices';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { z } from 'zod';

import { readOutput } from './read-output.ts';

// Go checks its content against the checksum database, as for each other module here.
const CLASSIFIER = 'github.com/google/licenseclassifier/v2/tools/identify_license@v2.0.0';

const CLASSIFICATION = z.object({ Name: z.string() });

const CLASSIFIED_TEXT = z.object({
  Classifications: z.array(CLASSIFICATION),
  Filepath: z.string(),
});

const CLASSIFIED_TEXTS = z.array(CLASSIFIED_TEXT);

type Part = Omit<Notice, 'licenses'>;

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

async function readModule(cache: string, { name, version }: Module): Promise<Part> {
  // The cache writes a capital letter as `!` and the small one.
  const folder = name.replaceAll(/[A-Z]/gu, (letter) => `!${letter.toLowerCase()}`);
  const text = await readLicenseFiles(path.join(cache, `${folder}@${version}`));

  if (text === undefined) {
    throw new Error(`${name} ${version} has no licence.`);
  }

  return { name: `${name} ${version}`, source: `https://pkg.go.dev/${name}@${version}`, text };
}

// A Go module names its licence nowhere, so a program finds the name of each text.
async function addLicenseNames(parts: readonly Part[]): Promise<readonly Notice[]> {
  const folder = await mkdtemp(path.join(tmpdir(), 'soba-licenses-'));
  const texts = path.join(folder, 'texts');
  const output = path.join(folder, 'names.json');

  try {
    await mkdir(texts);

    await Promise.all(
      parts.map(async ({ text }, index) => writeFile(path.join(texts, String(index)), text)),
    );

    await runGo(['run', CLASSIFIER, '-json', output, texts]);

    const classified = CLASSIFIED_TEXTS.parse(JSON.parse(await readFile(output, 'utf-8')));

    const names = new Map(
      classified.map(({ Classifications: found, Filepath: file }) => [
        path.basename(file),
        new Set(found.map(({ Name: name }) => name)),
      ]),
    );

    return parts.map((part, index) => {
      const licenses = names.get(String(index)) ?? new Set();

      // It finds the line with the owner too.
      licenses.delete('Copyright');

      return { ...part, licenses: [...licenses].toSorted() };
    });
  } finally {
    await rm(folder, { force: true, recursive: true });
  }
}

// Reads the licence of a Go program and of each module inside it. Go downloads their sources and checks
// them against its checksum database.
export async function readGoNotices(program: string): Promise<readonly Notice[]> {
  const modules = await listModules(program);

  await runGo(['mod', 'download', ...modules.map(({ name, version }) => `${name}@${version}`)]);

  const [cache, goRoot, goVersion] = await Promise.all([
    runGo(['env', 'GOMODCACHE']),
    runGo(['env', 'GOROOT']),
    runGo(['env', 'GOVERSION']),
  ]);

  const goLicense = await readFile(path.join(goRoot, 'LICENSE'), 'utf-8');

  return addLicenseNames([
    ...(await Promise.all(modules.map(async (module) => readModule(cache, module)))),
    { name: `The Go standard library ${goVersion}`, source: 'https://go.dev/dl/', text: goLicense },
  ]);
}
