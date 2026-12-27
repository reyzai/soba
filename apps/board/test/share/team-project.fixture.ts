import type { ChildProcessByStdio } from 'node:child_process';
import type { Readable } from 'node:stream';

import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import wranglerPackage from 'wrangler/package.json' with { type: 'json' };

import type { CloudflareNetwork } from './cloudflare-network.fixture.ts';
import type { CommandResult } from './share-command.fixture.ts';
import type { SobaPackage } from './soba-package.fixture.ts';

import { API_TOKEN } from './cloudflare-account.fixture.ts';
import { readCommandResult, Workspace } from './share-command.fixture.ts';

const WRANGLER = path.resolve(import.meta.dirname, '../../node_modules/wrangler/bin/wrangler.js');

// A person wrote it by hand, with a layout that no formatter gives.
const SETTINGS = `{
  "storybooks": [{ "prefix": "web",   "app": "." }]
}
`;

// Hands the arguments behind the exact version to the Wrangler of this repository.
const NPX = [
  `[ "$1 $2" = "--yes wrangler@${wranglerPackage.version}" ] || exit 1`,
  'shift 2',
  `exec "${process.execPath}" "${WRANGLER}" "$@"`,
].join('\n');

// Keeps each secret in a file, as GitHub keeps it for a repository.
const GH = [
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
    await workspace.writeProgram('bin/npx', NPX);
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
