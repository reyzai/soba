import type { Refusal } from '#server/text-edit.ts';

// Why a command kept a new text out of the code, for the board and for the terminal.
export const REFUSAL_TEXTS: Readonly<Record<Refusal, string>> = {
  conflict: 'The file has another text now.',
  'new-markup': 'It has markup that the file does not have.',
  'other-variables': 'The file has other variables now.',
  'unknown-file': 'The file is no message file of this repository.',
  'unknown-text': 'The file has no such text any more.',
};
