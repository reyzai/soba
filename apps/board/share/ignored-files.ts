import { runProgram } from './run-program.ts';

const SEPARATOR = '\0';

// The files of a repository that Git ignores, and its own ones.
export class IgnoredFiles {
  // A folder ends with a slash.
  #names: ReadonlySet<string> = new Set();
  readonly #repository: string;

  public constructor(repository: string) {
    this.#repository = repository;
  }

  // Takes in the folders that are new since the last call.
  public async read(): Promise<void> {
    const output = await runProgram(
      'git',
      ['ls-files', '-z', '--others', '--ignored', '--exclude-standard', '--directory'],
      { cwd: this.#repository },
    );

    this.#names = new Set(['.git/', ...output.split(SEPARATOR)]);
  }

  public has(file: string): boolean {
    const names = file.split('/');
    const folders = names.map((_name, place) => `${names.slice(0, place + 1).join('/')}/`);

    return [file, ...folders].some((name) => this.#names.has(name));
  }
}
