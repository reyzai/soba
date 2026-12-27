import { hasProgram, readOutput } from './run-program.ts';

// The root of the repository that the command runs in.
export async function findGitRepository(): Promise<string> {
  if (!(await hasProgram('git'))) {
    throw new Error('Soba finds your changes with Git. Install Git, and try again.');
  }

  const repository = await readOutput('git', ['rev-parse', '--show-toplevel']);

  if (repository === '') {
    throw new Error(
      'Soba finds your changes with Git, and this folder is in no repository. Run `git init` in the folder of your project, and try again.',
    );
  }

  return repository;
}
