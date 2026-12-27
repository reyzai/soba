import type { ChildProcessByStdio } from 'node:child_process';
import type { Readable, Writable } from 'node:stream';

import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { env } from 'node:process';
import { text } from 'node:stream/consumers';

interface RunOptions {
  readonly cwd: string;
  // Beside the variables of this command. Nothing in place of a value takes the variable away.
  readonly env?: NodeJS.ProcessEnv;
  // What the program reads on its standard input.
  readonly input?: string;
  readonly signal?: AbortSignal;
}

async function waitForOutput(
  child: ChildProcessByStdio<Writable | null, Readable, null>,
): Promise<string> {
  const [output] = await Promise.all([text(child.stdout), once(child, 'close')]);

  return output.trim();
}

// Answers nothing when the program fails. What it prints about the failure can hold a secret.
export async function readOutput(program: string, args: readonly string[]): Promise<string> {
  const child = spawn(program, args, { stdio: ['ignore', 'pipe', 'ignore'] });
  const output = await waitForOutput(child);

  return child.exitCode === 0 ? output : '';
}

export async function hasProgram(program: string): Promise<boolean> {
  try {
    await readOutput(program, ['--version']);

    return true;
  } catch {
    return false;
  }
}

// Answers what the program prints. A program that fails ends the caller, and its own words say why.
export async function runProgram(
  program: string,
  args: readonly string[],
  { cwd, env: variables, input = '', signal }: RunOptions,
): Promise<string> {
  const child = spawn(program, args, {
    cwd,
    env: { ...env, ...variables },
    ...(signal && { signal }),
    stdio: ['pipe', 'pipe', 'inherit'],
  });

  const command = [program, ...args.slice(0, 2)].join(' ');

  // A program can end before it reads its input.
  child.stdin.on('error', () => undefined).end(input);

  try {
    const output = await waitForOutput(child);

    if (child.exitCode === 0) {
      return output;
    }

    process.stderr.write(`${output}\n`);
  } catch (error) {
    throw new Error(`${command} did not run.`, { cause: error });
  }

  throw new Error(`${command} failed.`);
}
