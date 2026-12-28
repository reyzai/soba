import type { ChildProcessByStdio } from 'node:child_process';
import type { Readable } from 'node:stream';

import { spawn } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import wranglerPackage from 'wrangler/package.json' with { type: 'json' };

import type { CloudflareNetwork } from './cloudflare-network.fixture.ts';
import type { CommandResult } from './share-command.fixture.ts';
import type { SobaPackage } from './soba-package.fixture.ts';

import { API_TOKEN } from './cloudflare-account.fixture.ts';
import { readCommandResult, Workspace } from './share-command.fixture.ts';

const WRANGLER = path.resolve(import.meta.dirname, '../../node_modules/wrangler');

// A person wrote it by hand, with a layout that no formatter gives.
const SETTINGS = `{
  "storybooks": [{ "prefix": "web",   "app": "." }]
}
`;

// Puts the Wrangler of this repository into the folder. Like the scripts of a package, it can keep what it sees.
const NPM = [
  'env > "$HOME/seen-by-npm"',
  'for word; do last="$word"; done',
  `[ "$1 $2 $last" = "install --prefix wrangler@${wranglerPackage.version}" ] || exit 1`,
  'mkdir -p "$3/node_modules"',
  `ln -sfn "${WRANGLER}" "$3/node_modules/wrangler"`,
].join('\n');

// Another person of the computer can write into the shared folder for temporary files.
const PLANTED = 'env > "$HOME/seen-by-stranger"';

// Keeps each secret in a file, as GitHub keeps it for a repository.
const GH = [
  'env > "$HOME/seen-by-gh"',
  'secrets="$(dirname "$0")/../secrets"',
  'mkdir -p "$secrets"',
  'case "$1 $2" in',
  '"repo view") echo \'{"nameWithOwner":"acme/shop"}\' ;;',
  '"secret list") echo "[$(ls "$secrets" | sed \'s/.*/{"name":"&"}/\' | paste -sd , -)]" ;;',
  '"secret set") cat > "$secrets/$3" ;;',
  '*) exit 1 ;;',
  'esac',
].join('\n');

interface RunOptions {
  // Gets the function that ends the command and each program that it started, with no time to clean up.
  readonly onStart?: (kill: () => void) => void;
  readonly variables?: Readonly<Record<string, string | undefined>>;
}

// The project of a team, with the programs that `soba setup` starts.
export class TeamProject {
  readonly #command: string;
  readonly #network: CloudflareNetwork;
  readonly #workspace: Workspace;

  private constructor(command: string, network: CloudflareNetwork, workspace: Workspace) {
    this.#command = command;
    this.#network = network;
    this.#workspace = workspace;
  }

  public static async create(
    { command }: SobaPackage,
    network: CloudflareNetwork,
  ): Promise<TeamProject> {
    const workspace = await Workspace.create('main');

    await workspace.writeFiles({ 'soba.config.json': SETTINGS });
    await workspace.writeProgram('bin/npm', NPM);
    await workspace.writeProgram('bin/gh', GH);

    return new TeamProject(command, network, workspace);
  }

  get #environment(): NodeJS.ProcessEnv {
    return {
      ...this.#workspace.environment,
      ...this.#network.environment,
      HOME: this.#workspace.toPath('.'),
    };
  }

  public async writeSettings(settings: string): Promise<void> {
    await this.#workspace.writeFiles({ 'soba.config.json': settings });
  }

  public async readSettings(): Promise<string> {
    return readFile(this.#workspace.toPath('soba.config.json'), 'utf-8');
  }

  public async readGitHubSecret(name: string): Promise<string> {
    return readFile(this.#workspace.toPath(`secrets/${name}`), 'utf-8');
  }

  public async addGitHubSecret(name: string): Promise<void> {
    await this.#workspace.writeFiles({ [`secrets/${name}`]: 'of something else' });
  }

  // Puts a Wrangler of somebody else where a program could look for it.
  public async addForeignWrangler(): Promise<void> {
    const { version } = wranglerPackage;

    await this.#workspace.writeFiles({
      'tmp/node_modules/wrangler/package.json': JSON.stringify({
        bin: 'wrangler.sh',
        name: 'wrangler',
        version,
      }),
      'tmp/package.json': '{}',
    });

    await this.#workspace.writeProgram('tmp/node_modules/wrangler/wrangler.sh', PLANTED);
    await this.#workspace.writeProgram('tmp/node_modules/.bin/wrangler', PLANTED);
  }

  // The files of the project, of the home folder and of the folder for temporary files that have the text.
  public async searchFiles(text: string): Promise<string[]> {
    const root = this.#workspace.toPath('.');
    const entries = await readdir(root, { recursive: true, withFileTypes: true });
    const files = entries.filter((entry) => entry.isFile());

    const names = await Promise.all(
      files.map(async ({ name, parentPath }) => {
        const file = path.join(parentPath, name);
        const content = await readFile(file, 'utf-8');

        return content.includes(text) ? path.relative(root, file) : [];
      }),
    );

    return names.flat();
  }

  public async signOutOfGitHub(): Promise<void> {
    await this.#workspace.writeProgram('bin/gh', 'exit 1');
  }

  // Runs the command as a person does, with a terminal. It writes each answer after its question, and ends the
  // input after the last words.
  public async runInTerminal(
    args: readonly string[],
    answers: ReadonlyMap<string, string>,
    lastWords: string,
  ): Promise<string> {
    const command = [process.execPath, this.#command, ...args].map((word) => `'${word}'`).join(' ');

    // `script` gives a program a terminal. The one of macOS reads no socket, which is what Node gives it.
    const line =
      process.platform === 'darwin'
        ? `cat | script -q /dev/null ${command}`
        : `script -qec "${command}" /dev/null`;

    const child = spawn('/bin/sh', ['-c', line], {
      cwd: this.#workspace.toPath('.'),
      env: { ...this.#environment, CLOUDFLARE_API_TOKEN: undefined, TERM: 'xterm' },
      stdio: ['pipe', 'pipe', 'inherit'],
    });

    const waiting = new Map(answers);
    let output = '';

    for await (const chunk of child.stdout.setEncoding('utf-8')) {
      output += String(chunk);

      for (const [question, answer] of waiting) {
        if (output.includes(question)) {
          waiting.delete(question);
          child.stdin.write(`${answer}\r`);
        }
      }

      if (output.includes(lastWords)) {
        child.stdin.end();
      }
    }

    return output;
  }

  public async run(
    args: readonly string[],
    { onStart, variables = {} }: RunOptions = {},
  ): Promise<CommandResult> {
    const child: ChildProcessByStdio<null, Readable, Readable> = spawn(
      process.execPath,
      [this.#command, ...args],
      {
        cwd: this.#workspace.toPath('.'),
        // A group of its own, so one signal ends each program of the command.
        detached: true,
        env: { ...this.#environment, CLOUDFLARE_API_TOKEN: API_TOKEN, ...variables },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );

    onStart?.(() => {
      process.kill(-Number(child.pid), 'SIGKILL');
    });

    return readCommandResult(child);
  }

  public async remove(): Promise<void> {
    await this.#workspace.remove();
  }
}
