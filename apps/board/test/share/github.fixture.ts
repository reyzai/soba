import { readFile, writeFile } from 'node:fs/promises';
import { argv } from 'node:process';
import { text } from 'node:stream/consumers';
import { parseArgs } from 'node:util';
import { z } from 'zod';

const PULL_REQUEST = z.object({
  base: z.string(),
  body: z.string(),
  comments: z.array(z.string()),
  head: z.string(),
  isCrossRepository: z.boolean(),
  isOpen: z.boolean(),
  title: z.string(),
  url: z.string(),
});

const PULL_REQUESTS = z.array(PULL_REQUEST);

export type PullRequest = z.infer<typeof PULL_REQUEST>;

export async function readPullRequests(file: string): Promise<PullRequest[]> {
  return PULL_REQUESTS.parse(JSON.parse(await readFile(file, 'utf-8')));
}

export async function writePullRequests(
  file: string,
  pullRequests: readonly PullRequest[],
): Promise<void> {
  await writeFile(file, JSON.stringify(pullRequests));
}

// Stands in for `gh`. It keeps the pull requests of the repository in a file.
async function answerGitHub(file: string, args: readonly string[]): Promise<string> {
  const pullRequests = await readPullRequests(file);

  const { positionals, values } = parseArgs({
    allowPositionals: true,
    args: [...args],
    options: {
      base: { default: '', type: 'string' },
      'body-file': { type: 'string' },
      head: { default: '', type: 'string' },
      json: { type: 'string' },
      title: { default: '', type: 'string' },
    },
  });

  const { base, head, title } = values;
  const [, action, address] = positionals;

  if (action === 'list') {
    return JSON.stringify(
      pullRequests.filter((other) => other.isOpen && other.base === base && other.head === head),
    );
  }

  const body = await text(process.stdin);

  if (action === 'comment') {
    const commented = pullRequests.map((other) =>
      other.url === address ? { ...other, comments: [...other.comments, body] } : other,
    );

    await writePullRequests(file, commented);

    return '';
  }

  const url = `https://git.example.com/acme/web/pull/${pullRequests.length + 1}`;
  const state = { comments: [], isCrossRepository: false, isOpen: true };

  await writePullRequests(file, [...pullRequests, { ...state, base, body, head, title, url }]);

  return url;
}

if (import.meta.main) {
  const [file = '', ...args] = argv.slice(2);

  process.stdout.write(`${await answerGitHub(file, args)}\n`);
}
