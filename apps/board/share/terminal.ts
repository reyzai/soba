import { stderr, stdin } from 'node:process';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';

// Whether a person can read a question and answer it.
export function hasPerson(): boolean {
  return stdin.isTTY && stderr.isTTY;
}

async function readAnswer(question: string, output: NodeJS.WritableStream): Promise<string> {
  const terminal = createInterface({ input: stdin, output, terminal: true });

  // Ctrl+C reaches the interface in place of this process, and would only close it.
  terminal.on('SIGINT', () => {
    terminal.close();
    stderr.write('\n');
    process.kill(process.pid, 'SIGINT');
  });

  try {
    const answer = await terminal.question(question);

    return answer.trim();
  } finally {
    terminal.close();
  }
}

export async function askPerson(question: string): Promise<string> {
  return readAnswer(question, stderr);
}

// Shows nothing of what the person writes or pastes.
export async function askSecret(question: string): Promise<string> {
  const silence = new Writable({
    write: (_chunk, _encoding, done): void => {
      done();
    },
  });

  // The terminal shows what a person pastes until the reading starts, so the question comes after that.
  const reading = readAnswer('', silence);

  stderr.write(question);

  const answer = await reading;

  stderr.write('\n');

  return answer;
}
