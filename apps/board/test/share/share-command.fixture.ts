import type { ChildProcess, ChildProcessByStdio } from 'node:child_process';
import type { Readable, Writable } from 'node:stream';

import { spawn } from 'node:child_process';
import { once } from 'node:events';
import {
  chmod,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rename,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { env } from 'node:process';
import { createInterface } from 'node:readline';
import { text } from 'node:stream/consumers';
import { fileURLToPath } from 'node:url';

import { CACHE_FOLDER, SHARE_FOLDER } from '#share/cache-folder.ts';

import { SERVICE_TOKEN } from './access-edge.fixture.ts';

const BOARD_FOLDER = path.resolve(import.meta.dirname, '../..');
const VITE = path.join(BOARD_FOLDER, 'node_modules/vite/bin/vite.js');
const SOBA = path.resolve(import.meta.dirname, '../../share/soba.ts');
const PUBLISH_COMMAND = path.resolve(import.meta.dirname, '../../share/publish.ts');
const DELETE_COMMAND = path.resolve(import.meta.dirname, '../../share/delete.ts');
const LINK_COMMAND = path.resolve(import.meta.dirname, '../../share/link.ts');
const SHARE_COMMAND = fileURLToPath(import.meta.resolve('./share-branch.fixture.ts'));
const START_COMMAND = fileURLToPath(import.meta.resolve('./start-board.fixture.ts'));
const PAGES_BUILD = fileURLToPath(import.meta.resolve('./build-pages.fixture.ts'));
const TEXTS_COMMAND = fileURLToPath(import.meta.resolve('./text-pull-request.fixture.ts'));
const EXECUTABLE = 0o755;

// The system gives a free port.
const ANY_PORT = 0;

/*
 * Stands in for Storybook. A word in the page changes the build:
 * - `broken`: it fails. With `rewritten`, it first writes a source again, with the same content.
 * - `elsewhere`: it ends well, and writes nothing into the folder of the variable.
 * - `endless`: it ends only when somebody stops it, and another program than the first one runs then.
 * - `moving`: somebody saves the page in the middle.
 * - `slow`: it ends when the file `finish` is there.
 * - `variables`: its page says which options Node gets, and whether it sees a key of Soba.
 * - `telemetry`: its page says what the build got as `STORYBOOK_DISABLE_TELEMETRY`.
 */
const STORYBOOK = [
  '[ "$*" = "build" ] || exit 1',
  'if grep -q rewritten page.js; then cp page.js bin/page.js; cat bin/page.js > page.js; fi',
  '! grep -q broken page.js || exit 1',
  "if grep -q endless page.js; then sh -c 'echo $$ > ../../build.pid; tail -f /dev/null'; fi",
  '! grep -q elsewhere page.js || exit 0',
  'cp page.js "$SBCONFIG_OUTPUT_DIR/"',
  'if grep -q telemetry page.js; then printf "disabled: $STORYBOOK_DISABLE_TELEMETRY" > "$SBCONFIG_OUTPUT_DIR/page.js"; fi',
  'if grep -q variables page.js; then printf "options: $NODE_OPTIONS, key: $CF_ACCESS_CLIENT_SECRET." > "$SBCONFIG_OUTPUT_DIR/page.js"; fi',
  'if grep -q slow page.js; then until [ -f ../../finish ]; do sleep 0.05; done; fi',
  'if grep -q moving page.js; then printf "web, moved" > page.js; fi',
  String.raw`echo "{\"entries\":{}}" > "$SBCONFIG_OUTPUT_DIR/index.json"`,
  '[ ! -f index.json ] || cp index.json "$SBCONFIG_OUTPUT_DIR/"',
  '[ ! -f read-messages.ts ] || node read-messages.ts > "$SBCONFIG_OUTPUT_DIR/texts.json"',
  'echo "<html></html>" > "$SBCONFIG_OUTPUT_DIR/iframe.html"',
].join('\n');

const IGNORED_FILES = 'bin\nbuild.pid\nfinish\niframe.html\nmain.js\nnode_modules\nreports\ntmp\n';

export interface CommandResult {
  readonly code: number | null;
  // What the command printed, on both streams.
  readonly output: string;
}

interface LinkOptions {
  readonly args?: readonly string[];
  readonly variables?: Readonly<Record<string, string>>;
}

interface TextsCommand {
  readonly address: string;
  readonly board: string;
  // The program and its arguments that install the packages.
  readonly install: readonly string[];
}

export interface WatchingCommand {
  // Ends the command with no time to clean up.
  readonly crash: () => Promise<void>;
  readonly readLine: () => Promise<string>;
  readonly readLines: (words: string) => Promise<string>;
  // Sends the signal of `kill`, and waits for the end.
  readonly stop: () => Promise<void>;
}

// Waits for the end of a command.
export async function readCommandResult(
  child: ChildProcessByStdio<Writable | null, Readable, Readable>,
): Promise<CommandResult> {
  const [stdout, stderr] = await Promise.all([
    text(child.stdout),
    text(child.stderr),
    once(child, 'close'),
  ]);

  return { code: child.exitCode, output: `${stdout}${stderr}` };
}

// A git repo with the builds of two Storybooks, and with a `cloudflared` of the person's computer.
export class Workspace {
  readonly #processes: ChildProcess[] = [];
  readonly #root: string;

  private constructor(root: string) {
    this.#root = root;
  }

  public static async create(branch: string): Promise<Workspace> {
    const root = await mkdtemp(path.join(tmpdir(), 'soba-share-'));
    const workspace = new Workspace(root);

    await mkdir(path.join(root, 'tmp'));
    await workspace.signOut();
    await workspace.runGit('init', '--initial-branch', branch);

    return workspace;
  }

  // The programs of the workspace stand before those of this computer.
  public get environment(): Record<'HOME' | 'PATH' | 'SOBA_APP_SOCKET' | 'TMPDIR', string> {
    return {
      HOME: path.join(this.#root, 'tmp/home'),
      PATH: [path.join(this.#root, 'bin'), env['PATH']].join(':'),
      SOBA_APP_SOCKET: this.appSocket,
      TMPDIR: path.join(this.#root, 'tmp'),
    };
  }

  // The socket of the Mac app of the tests, so no test reaches the one of the person.
  public get appSocket(): string {
    return path.join(this.#root, 'tmp/app.sock');
  }

  // Answers what git prints.
  public async runGit(...args: readonly string[]): Promise<string> {
    const git = spawn('git', args, { cwd: this.#root, stdio: ['ignore', 'pipe', 'ignore'] });
    const [output] = await Promise.all([text(git.stdout), once(git, 'close')]);

    return output;
  }

  // Checks out a commit in place of the branch. The commit is empty, because git removes each file of a
  // commit on the way to an orphan branch.
  public async leaveBranch(): Promise<void> {
    await this.#createCommit();
    await this.runGit('switch', '--detach');
  }

  public async saveCommit(): Promise<void> {
    await this.runGit('add', '.');
    await this.#createCommit();
  }

  // Builds aside and renames, so a complete folder appears at once.
  public async build(name: string, files: Readonly<Record<string, string>>): Promise<void> {
    const folder = path.join(this.#root, name);
    const next = `${folder}-next`;
    const entries = Object.entries({ 'iframe.html': '<html></html>', ...files });

    await Promise.all(
      entries.map(async ([file, content]) => {
        await mkdir(path.dirname(path.join(next, file)), { recursive: true });
        await writeFile(path.join(next, file), content);
      }),
    );

    await rm(folder, { force: true, recursive: true });
    await rename(next, folder);
  }

  // Writes into the folder of the last build, as a build in place does, one file after the other.
  public async writeInPlace(name: string, file: string, content: string): Promise<void> {
    await writeFile(path.join(this.#root, name, file), content);
  }

  public async writeFiles(files: Readonly<Record<string, string>>): Promise<void> {
    await Promise.all(
      Object.entries(files).map(async ([file, content]) => {
        await mkdir(path.dirname(path.join(this.#root, file)), { recursive: true });
        await writeFile(path.join(this.#root, file), content);
      }),
    );
  }

  // A shell script that stands in for a program of the person's computer.
  public async writeProgram(file: string, script: string): Promise<void> {
    await this.writeFiles({ [file]: `#!/bin/sh\n${script}\n` });
    await chmod(this.toPath(file), EXECUTABLE);
  }

  public toPath(file: string): string {
    return path.join(this.#root, file);
  }

  public async signIn(address: string, token: string): Promise<void> {
    await this.#writeCloudflared(
      `[ "$*" = "access token -app=${address}" ] && echo "${token}" || exit 1`,
    );
  }

  // Like the real one, the login prints the token.
  public async signInOnLogin(address: string, token: string): Promise<void> {
    await this.#writeCloudflared(
      [
        'case "$*" in',
        `"access login --quiet ${address}") touch "$0.token"; echo "${token}" ;;`,
        `"access token -app=${address}") [ -f "$0.token" ] && echo "${token}" || exit 1 ;;`,
        '*) exit 1 ;;',
        'esac',
      ].join('\n'),
    );
  }

  // The person switches the branch while the command asks for the token after a build. The first
  // question for the token comes before it.
  public async switchDuringSignIn(address: string, token: string, branch: string): Promise<void> {
    await this.#writeCloudflared(
      [
        'echo call >> "$0.calls"',
        `[ $(wc -l < "$0.calls") -ne 2 ] || git switch --quiet --orphan ${branch}`,
        `[ "$*" = "access token -app=${address}" ] && echo "${token}" || exit 1`,
      ].join('\n'),
    );
  }

  public async signOut(): Promise<void> {
    await this.#writeCloudflared(
      'echo "Unable to find token for provided application." >&2; exit 1',
    );
  }

  public async run(
    args: readonly string[],
    variables: Readonly<Record<string, string>> = {},
  ): Promise<CommandResult> {
    return this.#runCommand([PUBLISH_COMMAND, ...args], variables);
  }

  // Runs a command with its name, as `npx -y @reyzai/soba@latest` does.
  public async runSoba(
    args: readonly string[],
    variables: Readonly<Record<string, string>> = {},
  ): Promise<CommandResult> {
    return this.#runCommand([SOBA, ...args], variables);
  }

  // Opens the pull request for the published texts of a board.
  public async runTexts(
    { address, board, install }: TextsCommand,
    variables: Readonly<Record<string, string>> = {},
  ): Promise<CommandResult> {
    return this.#runCommand([TEXTS_COMMAND, address, board, ...install], variables);
  }

  // The variables for a computer that has `cloudflared` and git, and no other program.
  public async leaveOnlyGit(): Promise<Readonly<Record<string, string>>> {
    const git = await this.runGit('--exec-path');

    await mkdir(this.toPath('bin/only'));
    await symlink(path.join(git.trim(), 'git'), this.toPath('bin/only/git'));
    await symlink(this.toPath('bin/cloudflared'), this.toPath('bin/only/cloudflared'));

    return { PATH: this.toPath('bin/only') };
  }

  public startTexts({ address, board, install }: TextsCommand): WatchingCommand {
    return this.#watchLines([TEXTS_COMMAND, address, board, ...install]);
  }

  // Answers the question of the command with a line. An empty one is no answer.
  public async runLink(
    answer: string,
    { args = [], variables = {} }: LinkOptions = {},
  ): Promise<CommandResult> {
    return this.#runCommand([LINK_COMMAND, ...args], variables, answer);
  }

  // Deletes a board, as CI does at the end of a branch.
  public async runDelete(
    args: readonly string[],
    variables: Readonly<Record<string, string>> = {},
  ): Promise<CommandResult> {
    return this.#runCommand([DELETE_COMMAND, ...args], variables);
  }

  async #runCommand(
    args: readonly string[],
    variables: Readonly<Record<string, string>> = {},
    input = '',
  ): Promise<CommandResult> {
    return readCommandResult(this.#spawn(args, variables, input));
  }

  public watch(args: readonly string[]): WatchingCommand {
    return this.#watchLines([PUBLISH_COMMAND, '--watch', ...args]);
  }

  // Adds an app whose Storybook is a copy of its one source file.
  public async addApp(name: string, page: string): Promise<void> {
    const folder = path.join(this.#root, 'apps', name);

    await mkdir(folder, { recursive: true });
    await this.savePage(name, page);
    await this.writeFiles({ '.gitignore': IGNORED_FILES });
    await this.writeProgram('node_modules/.bin/storybook', STORYBOOK);
  }

  public async savePage(name: string, page: string): Promise<void> {
    await writeFile(path.join(this.#root, 'apps', name, 'page.js'), page);
  }

  public toAppFolder(name: string): string {
    return path.join(this.#root, 'apps', name);
  }

  // Starts the board of an app with real pages, which `build-pages.fixture.ts` builds.
  public async startPages(name: string): Promise<WatchingCommand> {
    await this.#savePages(name);

    return this.#watchLines([START_COMMAND]);
  }

  // Shares the branch of such an app.
  public async startSharingPages(address: string, name: string): Promise<WatchingCommand> {
    await this.#savePages(name);

    return this.#watchLines([SHARE_COMMAND, address]);
  }

  async #savePages(name: string): Promise<void> {
    const storybooks = [
      { app: `apps/${name}`, build: [process.execPath, PAGES_BUILD], prefix: name },
    ];

    await this.writeFiles({
      '.gitignore': IGNORED_FILES,
      'soba.config.json': JSON.stringify({ storybooks }),
    });

    await this.saveCommit();
  }

  // The process of the last build.
  public async readBuildPid(): Promise<number> {
    return Number(await readFile(path.join(this.#root, 'build.pid'), 'utf-8'));
  }

  // The folders that the board of this computer keeps for an app. A shared board has a cache of its own.
  public async listKeptBuilds(name: string, cache = CACHE_FOLDER): Promise<string[]> {
    return readdir(this.toPath(path.join(cache, name)));
  }

  // The checkouts of other commits.
  public async listCheckouts(): Promise<string[]> {
    return readdir(this.toPath('tmp/home/.soba/checkouts'));
  }

  // Where the command works while it runs.
  public async listUnfinishedBuilds(app: string): Promise<string[]> {
    const names = await readdir(this.toPath(path.join(SHARE_FOLDER, app)));

    return names.filter((name) => name.startsWith('unfinished-'));
  }

  // A build reads the whole repository, or the sources.
  public async startSharing(
    address: string,
    apps: readonly string[],
    sources?: readonly string[],
  ): Promise<WatchingCommand> {
    await this.#writeConfig(apps, sources);

    return this.#watchLines([SHARE_COMMAND, address]);
  }

  // The shell has the service token of CI.
  public async startSharingAsCi(
    address: string,
    apps: readonly string[],
  ): Promise<WatchingCommand> {
    await this.#writeConfig(apps);

    return this.#watchLines([SHARE_COMMAND, address], SERVICE_TOKEN);
  }

  // Shares the app `web`, whose messages the team may change on the board.
  public async startSharingMessages(
    address: string,
    options: readonly string[] = [],
  ): Promise<WatchingCommand> {
    const storybooks = [{ app: 'apps/web', prefix: 'web' }];
    const texts = { messageFolders: ['apps/web/messages'] };

    await this.writeFiles({ 'soba.config.json': JSON.stringify({ storybooks, texts }) });

    return this.#watchLines([SHARE_COMMAND, address, ...options]);
  }

  // The board of this computer.
  public async startBoard(
    apps: readonly string[],
    variables: Readonly<Record<string, string>> = {},
  ): Promise<WatchingCommand> {
    await this.#writeConfig(apps);

    return this.#watchLines([START_COMMAND], variables);
  }

  async #writeConfig(apps: readonly string[], sources?: readonly string[]): Promise<void> {
    const storybooks = apps.map((app) => ({ app: `apps/${app}`, prefix: app, sources }));

    await this.writeFiles({ 'soba.config.json': JSON.stringify({ storybooks }) });
  }

  async #createCommit(): Promise<void> {
    const author = ['-c', 'user.name=Alice', '-c', 'user.email=alice@example.com'];

    await this.runGit(...author, 'commit', '--no-gpg-sign', '--allow-empty', '--message', 'Start');
  }

  #watchLines(
    args: readonly string[],
    variables: Readonly<Record<string, string>> = {},
  ): WatchingCommand {
    const child = this.#spawn(args, variables);
    const lines = createInterface({ input: child.stderr });
    const iterator = lines[Symbol.asyncIterator]();

    async function readLine(): Promise<string> {
      const line = await iterator.next();

      return line.done === true ? 'The command ended.' : line.value;
    }

    // Answers the lines up to the first one with the text.
    async function readLines(words: string): Promise<string> {
      const line = await readLine();

      if (line.includes(words) || line === 'The command ended.') {
        return line;
      }

      return `${line}\n${await readLines(words)}`;
    }

    async function stop(): Promise<void> {
      child.kill();
      await once(child, 'close');
    }

    async function crash(): Promise<void> {
      child.kill('SIGKILL');
      await once(child, 'close');
    }

    return { crash, readLine, readLines, stop };
  }

  // Runs the board from its sources with the settings of the workspace, and answers its port. Vite takes the
  // next one when another program holds the port.
  public async startDevServer(port = ANY_PORT): Promise<number> {
    // Vite refuses a second server of one source folder, and two workspaces share this one.
    const args = [VITE, BOARD_FOLDER, '--bypass-lock', '--port', String(port)];
    const child = this.#spawn(args, { NO_COLOR: '1' });

    for await (const line of createInterface({ input: child.stdout })) {
      const boardPort = /localhost:(?<port>\d+)/u.exec(line)?.groups?.['port'];

      if (boardPort !== undefined) {
        return Number(boardPort);
      }
    }

    throw new Error('The board did not start.');
  }

  public async remove(): Promise<void> {
    await Promise.all(
      this.#processes
        .filter(({ exitCode, signalCode }) => exitCode === null && signalCode === null)
        .map(async (child) => {
          child.kill();
          await once(child, 'close');
        }),
    );

    await rm(this.#root, { force: true, recursive: true });
  }

  #spawn(
    args: readonly string[],
    variables: Readonly<Record<string, string>> = {},
    input = '',
  ): ChildProcessByStdio<Writable, Readable, Readable> {
    const child = spawn(process.execPath, args, {
      cwd: this.#root,
      env: { ...this.environment, ...variables },
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    child.stdin.end(input);
    this.#processes.push(child);

    return child;
  }

  async #writeCloudflared(script: string): Promise<void> {
    await this.writeProgram('bin/cloudflared', script);
  }
}
