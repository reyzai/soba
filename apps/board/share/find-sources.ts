import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { text } from 'node:stream/consumers';

const SEPARATOR = '\0';

// The paths that git does not ignore. Git names none when it fails, and each path then counts.
export async function findSources(
  repoFolder: string,
  paths: readonly string[],
): Promise<readonly string[]> {
  const git = spawn('git', ['-C', repoFolder, 'check-ignore', '--stdin', '-z'], {
    stdio: ['pipe', 'pipe', 'ignore'],
  });

  git.stdin.end(paths.join(SEPARATOR));

  const [output] = await Promise.all([text(git.stdout), once(git, 'close')]);

  return [...new Set(paths).difference(new Set(output.split(SEPARATOR)))];
}
