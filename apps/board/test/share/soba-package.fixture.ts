import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

// The smallest Worker that has the class of the boards.
const WORKER = 'export class Board {}\nexport default { fetch: () => new Response() };\n';

/*
 * The package as a team installs it: the commands in one build, beside the client and the Worker. Both of these are
 * small ones, because their content says nothing about a deployment.
 */
export class SobaPackage {
  readonly #folder: string;

  private constructor(folder: string) {
    this.#folder = folder;
  }

  public static async build(boardFolder: string): Promise<SobaPackage> {
    const folder = await mkdtemp(path.join(tmpdir(), 'soba-package-'));
    const commands = path.join(folder, 'commands');

    const build = spawn('bun', ['run', 'build:commands', `--outdir=${commands}`], {
      cwd: boardFolder,
      stdio: 'ignore',
    });

    await Promise.all([
      once(build, 'close'),
      mkdir(path.join(folder, 'dist/client'), { recursive: true }),
      mkdir(path.join(folder, 'dist/worker'), { recursive: true }),
    ]);

    await Promise.all([
      cp(
        path.join(boardFolder, 'wrangler.example.jsonc'),
        path.join(folder, 'wrangler.example.jsonc'),
      ),
      cp(path.join(boardFolder, 'wrangler'), path.join(folder, 'wrangler'), { recursive: true }),
      writeFile(path.join(folder, 'package.json'), '{ "type": "module" }'),
      writeFile(path.join(folder, 'dist/client/index.html'), '<html></html>'),
      writeFile(path.join(folder, 'dist/worker/server.js'), WORKER),
      writeFile(
        path.join(folder, 'dist/worker/server.js.map'),
        JSON.stringify({ mappings: '', names: [], sources: [], version: 3 }),
      ),
    ]);

    return new SobaPackage(folder);
  }

  public get command(): string {
    return path.join(this.#folder, 'commands/soba.js');
  }

  // A newer release of Soba.
  public async changeClient(page: string): Promise<void> {
    await writeFile(path.join(this.#folder, 'dist/client/index.html'), page);
  }

  public async remove(): Promise<void> {
    await rm(this.#folder, { recursive: true });
  }
}
