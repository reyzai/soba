import { z } from 'zod';

import type { Refusal, ReportedText, TextEdit } from '#server/text-edit.ts';

import { toProjectBoard } from '#server/project-board.ts';
import { REFUSAL_TEXTS } from '#src/refusal-texts.ts';

import type { ChangeOutcome } from './message-files.ts';

import { openAccessSession } from './access.ts';
import { toBoardAddress } from './board-address.ts';
import { BoardClient } from './board-client.ts';
import { findBoardProject } from './board-project.ts';
import { describeTexts } from './describe-texts.ts';
import { writeTexts } from './message-files.ts';
import { hasProgram, runProgram } from './run-program.ts';
import { signIn } from './sign-in.ts';
import { waitForStop } from './wait-for-stop.ts';
import { withWorktree } from './worktree.ts';

const REMOTE = 'origin';

const PULL_REQUESTS = z.array(z.object({ isCrossRepository: z.boolean(), url: z.url() }));

export interface TextPullRequestOptions {
  readonly address: string;
  // The git branch that the pull request goes into.
  readonly base: string;
  // Its name inside the project.
  readonly board: string;
  // The git branch of the pull request. One pull request at a time is open.
  readonly branch: string;
  // Prepares a new checkout for the git hooks. Empty when they need no packages.
  readonly install: readonly string[];
  // What a person can try when the packages do not install.
  readonly installHint?: string | undefined;
  // The folders that may get new texts, from the root of the repository.
  readonly messageFolders: readonly string[];
  readonly project?: string | undefined;
  readonly title: string;
}

interface RemoteCommits {
  readonly base: string;
  // Nothing when the remote has no such branch.
  readonly branch: string | undefined;
}

interface Checkout {
  readonly commits: RemoteCommits;
  // Without the program of GitHub, a person opens the pull request.
  readonly hasGitHubCli: boolean;
  // The pull request of an earlier run that is still open.
  readonly openUrl: string | undefined;
  readonly root: string;
}

class TextPullRequest {
  readonly #options: TextPullRequestOptions;
  readonly #server: BoardClient;
  readonly #signal: AbortSignal;

  public constructor(options: TextPullRequestOptions, server: BoardClient, signal: AbortSignal) {
    this.#options = options;
    this.#server = server;
    this.#signal = signal;
  }

  public async publish(): Promise<void> {
    const hasGitHubCli = await hasProgram('gh');

    const [openUrl, edits] = await Promise.all([
      hasGitHubCli ? this.#findOpenUrl() : undefined,
      this.#server.listTexts(),
    ]);

    // A review can correct a text that the pull request holds, so that one stays as it is there.
    const waiting = edits.filter(
      ({ publication, to }) =>
        publication !== null &&
        !(publication.pullRequest?.url === openUrl && publication.pullRequest?.text === to),
    );

    if (waiting.length === 0) {
      this.#print('No published text waits for a pull request.');

      return;
    }

    const commits = await this.#fetchCommits();

    if (!hasGitHubCli) {
      await this.#checkEarlierBranch(commits);
    }

    const commit = (openUrl === undefined ? undefined : commits.branch) ?? commits.base;

    await withWorktree({ commit, signal: this.#signal }, async (root) => {
      await this.#publishTexts(waiting, { commits, hasGitHubCli, openUrl, root });
    });
  }

  async #publishTexts(edits: readonly TextEdit[], checkout: Checkout): Promise<void> {
    const { openUrl, root } = checkout;

    const outcomes = await writeTexts(
      { folders: this.#options.messageFolders, root },
      edits.map((edit) => this.#toFileChange(edit, openUrl)),
    );

    const written = [...outcomes].flatMap(([edit, outcome]) => (outcome === 'written' ? edit : []));
    const url = written.length === 0 ? openUrl : await this.#sendTexts(written, checkout);

    await this.#server.sendReport({ texts: this.#toReport(outcomes), url: url ?? null });

    for (const [{ catalog, key, locale }, outcome] of outcomes) {
      const refusal = this.#toRefusal(outcome);

      if (refusal !== null) {
        this.#print(`Left out ${catalog} ${key} (${locale}). ${REFUSAL_TEXTS[refusal]}`);
      }
    }

    this.#print(this.#describeResult(written.length, url));
  }

  #describeResult(count: number, url: string | undefined): string {
    const { base, branch } = this.#options;

    if (count === 0) {
      return 'No text is new for the code.';
    }

    return url === undefined
      ? `New texts on the branch ${branch}: ${count}. Open a pull request into ${base} for it.`
      : `New texts in the pull request: ${count}. ${url}`;
  }

  // The branch of an open pull request holds an earlier text of the board in place of the original one.
  #toFileChange(edit: TextEdit, openUrl: string | undefined): TextEdit {
    const pullRequest = edit.publication?.pullRequest;

    return pullRequest?.url === openUrl ? { ...edit, from: pullRequest?.text ?? edit.from } : edit;
  }

  #toReport(outcomes: ReadonlyMap<TextEdit, ChangeOutcome>): ReportedText[] {
    return [...outcomes].map(([{ catalog, key, locale, path, to }, outcome]) => ({
      catalog,
      key,
      locale,
      path,
      refusal: this.#toRefusal(outcome),
      text: to,
    }));
  }

  #toRefusal(outcome: ChangeOutcome): Refusal | null {
    return outcome === 'unchanged' || outcome === 'written' ? null : outcome;
  }

  // Commits and pushes the files with the git, the hooks and the name of the person.
  async #sendTexts(
    edits: readonly TextEdit[],
    { commits, hasGitHubCli, openUrl, root }: Checkout,
  ): Promise<string | undefined> {
    const { address, board, branch, title } = this.#options;
    const files = new Set(edits.map(({ file }) => file));
    const boardUrl = toBoardAddress(address, board);
    const description = await describeTexts(edits, { boardUrl, root });

    await this.#installPackages(root);
    await this.#run('git', ['add', '--', ...files], { cwd: root });
    await this.#run('git', ['commit', '--quiet', '--message', title], { cwd: root });

    // Takes over what a merged or closed pull request left. A push of another person in the meantime wins.
    const lease = `--force-with-lease=${this.#toBranchRef(branch)}:${commits.branch ?? ''}`;

    await this.#run(
      'git',
      ['push', '--quiet', lease, REMOTE, `HEAD:${this.#toBranchRef(branch)}`],
      {
        cwd: root,
      },
    );

    if (!hasGitHubCli) {
      return undefined;
    }

    if (openUrl === undefined) {
      return this.#openPullRequest(description);
    }

    await this.#run('gh', ['pr', 'comment', openUrl, '--body-file', '-'], { input: description });

    return openUrl;
  }

  async #installPackages(root: string): Promise<void> {
    const { install, installHint = '' } = this.#options;
    const [installer, ...args] = install;

    if (installer === undefined) {
      return;
    }

    this.#print('Installing the packages for the git hooks.');

    try {
      await this.#run(installer, args, { cwd: root });
    } catch (error) {
      throw new Error(
        `The packages did not install. No text was lost, and no pull request was opened or changed.\n${installHint}`,
        { cause: error },
      );
    }
  }

  async #openPullRequest(description: string): Promise<string> {
    const { base, branch, title } = this.#options;
    const names = ['--base', base, '--head', branch, '--title', title];

    return this.#run('gh', ['pr', 'create', ...names, '--body-file', '-'], { input: description });
  }

  async #findOpenUrl(): Promise<string | undefined> {
    const { base, branch } = this.#options;
    const fields = ['--json', 'isCrossRepository,url'];

    const answer = await this.#run('gh', [
      'pr',
      'list',
      '--base',
      base,
      '--head',
      branch,
      ...fields,
    ]);

    // A fork can have a branch of the same name.
    return PULL_REQUESTS.parse(JSON.parse(answer)).find((other) => !other.isCrossRepository)?.url;
  }

  async #fetchCommits(): Promise<RemoteCommits> {
    const { base, branch } = this.#options;
    const refs = [base, branch].map((name) => this.#toBranchRef(name));
    const answer = await this.#run('git', ['ls-remote', REMOTE, ...refs]);

    const commits = new Map(
      answer.split('\n').map((line) => {
        const [commit = '', ref = ''] = line.split('\t');

        return [ref, commit];
      }),
    );

    const baseCommit = commits.get(this.#toBranchRef(base));

    if (baseCommit === undefined) {
      throw new Error(`${REMOTE} has no branch ${base}.`);
    }

    await this.#run('git', ['fetch', '--quiet', '--no-tags', REMOTE, ...commits.keys()]);

    return { base: baseCommit, branch: commits.get(this.#toBranchRef(branch)) };
  }

  // Nothing here can tell whether the pull request of the branch is still open, so its commits stay.
  async #checkEarlierBranch({ base, branch }: RemoteCommits): Promise<void> {
    if (branch === undefined) {
      return;
    }

    const newCommits = await this.#run('git', ['rev-list', '--max-count=1', branch, `^${base}`]);

    if (newCommits !== '') {
      throw new Error(
        `${REMOTE} still has earlier texts on the branch ${this.#options.branch}. Merge it, or delete it, and run the command again.`,
      );
    }
  }

  #toBranchRef(branch: string): string {
    return `refs/heads/${branch}`;
  }

  // The words come from the board, so no control character in them may reach the terminal.
  #print(line: string): void {
    process.stderr.write(`${line.replaceAll(/\p{Cc}+/gu, ' ')}\n`);
  }

  async #run(
    program: string,
    args: readonly string[],
    { cwd = process.cwd(), input = '' }: { readonly cwd?: string; readonly input?: string } = {},
  ): Promise<string> {
    return runProgram(program, args, { cwd, input, signal: this.#signal });
  }
}

async function publishTexts(
  { project, ...options }: TextPullRequestOptions,
  signal: AbortSignal,
): Promise<void> {
  const { address } = options;

  await signIn(address);

  const { headers } = await openAccessSession(address);
  const boardProject = await findBoardProject({ address, headers }, project);
  const board = toProjectBoard(boardProject, options.board);
  const server = new BoardClient({ address, board, headers });

  try {
    await new TextPullRequest({ ...options, board }, server, signal).publish();
  } finally {
    server.close();
  }
}

// Takes the published texts of a board into one pull request: a new one, or the one that is still open.
export async function openTextPullRequest(options: TextPullRequestOptions): Promise<void> {
  const stop = new AbortController();
  const publication = publishTexts(options, stop.signal);
  const signal = await Promise.race([publication, waitForStop()]);

  if (signal === undefined) {
    return;
  }

  // The checkout goes first, and then this process ends as the signal asked.
  stop.abort();
  await Promise.allSettled([publication]);
  process.kill(process.pid, signal);
}
