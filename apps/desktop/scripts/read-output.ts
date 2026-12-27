import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { text } from 'node:stream/consumers';
import { fileURLToPath } from 'node:url';

const PACKAGE = fileURLToPath(new URL('../', import.meta.url));

// Runs a program in the folder of this package, where mise finds the pin of the sign-in tool.
export async function readOutput(command: string, args: readonly string[]): Promise<string> {
  const child = spawn(command, args, { cwd: PACKAGE, stdio: ['ignore', 'pipe', 'inherit'] });
  const [output] = await Promise.all([text(child.stdout), once(child, 'close')]);

  if (child.exitCode === 0) {
    return output.trim();
  }

  throw new Error(`${command} ${args.join(' ')} failed.`);
}
