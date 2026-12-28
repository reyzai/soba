import { createHash } from 'node:crypto';

import { readOutput } from './run-program.ts';

const PROTOCOLS = new Set(['git:', 'git+ssh:', 'http:', 'https:', 'ssh:']);

// The short form of SSH, such as `git@example.com:team/shop.git`.
const SHORT_ADDRESS = /^(?:[^/@]+@)?(?<host>[^/:]+):(?<path>[^/].*|\/[^/].*)$/u;

const REMOTE = /^(?<name>\S+)\t(?<url>.+?) \(fetch\)/u;

/*
 * The same repository gives the same text over HTTPS and over SSH, with a user or without one. So the port
 * is left out. The letters are small, because the common Git hosts do not tell them apart.
 */
function toRepositoryAddress(host: string, path: string): string {
  const parts = path.split('/').filter((part) => part !== '');

  return `${host}/${parts.join('/')}`.toLowerCase().replace(/\.git$/u, '');
}

// A folder of this computer says nothing to another computer.
function findRepositoryAddress(url: string): string | null {
  if (URL.canParse(url)) {
    const { hostname, pathname, protocol } = new URL(url);

    if (PROTOCOLS.has(protocol)) {
      return toRepositoryAddress(hostname, pathname);
    }
  }

  const { host, path } = SHORT_ADDRESS.exec(url)?.groups ?? {};

  return host === undefined || path === undefined ? null : toRepositoryAddress(host, path);
}

// The one that the repository was cloned from stands first.
async function listRemoteAddresses(): Promise<readonly string[]> {
  const output = await readOutput('git', ['remote', '--verbose']);

  const remotes = output.split('\n').flatMap((line) => {
    const { name, url = '' } = REMOTE.exec(line)?.groups ?? {};
    const address = findRepositoryAddress(url);

    return address === null ? [] : [{ address, isOrigin: name === 'origin' }];
  });

  const { origin = [], others = [] } = Object.groupBy(remotes, ({ isOrigin }) =>
    isOrigin ? 'origin' : 'others',
  );

  return [...origin, ...others].map(({ address }) => address);
}

// The commits without a parent, from old to new.
async function listFirstCommits(): Promise<readonly string[]> {
  const isShallow = await readOutput('git', ['rev-parse', '--is-shallow-repository']);

  // Such a clone takes any commit for its first one.
  if (isShallow !== 'false') {
    return [];
  }

  const commits = await readOutput('git', ['rev-list', '--max-parents=0', 'HEAD']);

  return commits
    .split('\n')
    .filter((commit) => commit !== '')
    .toReversed();
}

export interface Repository {
  // The server gets this alone, so no address reaches it.
  readonly hash: string;
  // For the person who runs the command.
  readonly name: string;
}

function toRepository(name: string): Repository {
  return { hash: createHash('sha256').update(name).digest('hex'), name };
}

// The address can hold a password, so no error repeats it.
export function parseRepository(url: string): Repository {
  const address = findRepositoryAddress(url);

  if (address === null) {
    throw new Error(
      'Give the address as Git has it, such as https://example.com/team/shop.git or git@example.com:team/shop.git.',
    );
  }

  return toRepository(address);
}

/*
 * What tells this repository from another one: the addresses of its remotes, or its first commits when it has
 * none.
 */
export async function listRepositories(): Promise<readonly Repository[]> {
  const addresses = await listRemoteAddresses();
  const names = addresses.length > 0 ? addresses : await listFirstCommits();

  return names.map((name) => toRepository(name));
}
