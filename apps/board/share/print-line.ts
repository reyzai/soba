// The words can come from the board, so none of them may steer the terminal or turn the order of a line around.
export function printLine(line: string): void {
  process.stderr.write(`${line.replaceAll(/[\p{Bidi_Control}\p{Cc}]+/gu, ' ')}\n`);
}
