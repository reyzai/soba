// Prints why a step failed, and never its stack.
export function printFailure({ cause, message }: Error): void {
  const reason = cause instanceof Error ? ` (${cause.message})` : '';

  process.stderr.write(`${message}${reason}\n`);
}

export async function runAndPrintFailure(task: () => Promise<void>): Promise<boolean> {
  try {
    await task();

    return true;
  } catch (error) {
    printFailure(error instanceof Error ? error : new Error(String(error)));

    return false;
  }
}
