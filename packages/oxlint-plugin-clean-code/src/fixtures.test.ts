import { spawn } from 'node:child_process';
import path from 'node:path';
import { text } from 'node:stream/consumers';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

const reportLine =
  /^fixtures\/(?<file>[\w./-]+):(?<line>\d+):\d+: .+\[Warning\/clean-code\((?<rule>[a-z-]+)\)\]$/u;

// The fixture paths resolve from the package folder, whatever the working directory is.
const PACKAGE_ROOT = path.join(import.meta.dirname, '..');

// The `bin` entry of oxlint's `package.json`, resolved from this file rather than from `PATH`.
const OXLINT_BIN = fileURLToPath(new URL('bin/oxlint', import.meta.resolve('oxlint/package.json')));

// With `TERMINAL_EMULATOR` set, oxlint prints a `file://` URL in place of the relative path.
const fileUrl = /^file:\/\/\S+?(?=:\d+:\d+: )/u;

// Each run starts oxlint, which loads the plugin. On a busy CI runner that took longer than 5 s.
const OXLINT_TIMEOUT_MS = 30_000;

function relativizeFileUrl(line: string): string {
  return line.replace(fileUrl, (url) => path.relative(PACKAGE_ROOT, fileURLToPath(url)));
}

function parseFinding(line: string): string[] {
  const groups = reportLine.exec(relativizeFileUrl(line))?.groups;

  if (groups === undefined) {
    return [];
  }

  return [`${groups['file'] ?? ''}:${groups['line'] ?? ''} ${groups['rule'] ?? ''}`];
}

test(
  'the fixtures report exactly these findings',
  async () => {
    const oxlint = spawn(
      process.execPath,
      [OXLINT_BIN, '-c', 'fixtures/oxlint.json', '--format', 'unix', 'fixtures'],
      { cwd: PACKAGE_ROOT },
    );

    const report = await text(oxlint.stdout);
    const findings = report.split('\n').flatMap((line) => parseFinding(line));

    expect(findings.toSorted()).toEqual([
      'function-names.ts:1 no-trailing-preposition-in-function-names',
      'function-names.ts:11 no-trailing-preposition-in-function-names',
      'function-names.ts:15 no-trailing-preposition-in-function-names',
      'function-names.ts:5 no-trailing-preposition-in-function-names',
      'function-names.ts:59 no-trailing-preposition-in-function-names',
      'function-names.ts:63 no-trailing-preposition-in-function-names',
      'function-names.ts:65 no-trailing-preposition-in-function-names',
      'function-names.ts:7 no-trailing-preposition-in-function-names',
      'function-names.ts:77 no-trailing-preposition-in-function-names',
      'member-names.ts:10 no-trailing-preposition-in-function-names',
      'member-names.ts:2 no-trailing-preposition-in-function-names',
      'member-names.ts:28 no-trailing-preposition-in-function-names',
      'member-names.ts:3 no-trailing-preposition-in-function-names',
      'member-names.ts:32 no-trailing-preposition-in-function-names',
      'member-names.ts:36 no-trailing-preposition-in-function-names',
      'member-names.ts:39 no-trailing-preposition-in-function-names',
      'member-names.ts:45 no-trailing-preposition-in-function-names',
      'member-names.ts:50 no-trailing-preposition-in-function-names',
      'member-names.ts:53 no-trailing-preposition-in-function-names',
      'member-names.ts:65 no-trailing-preposition-in-function-names',
      'member-names.ts:66 no-trailing-preposition-in-function-names',
      'verb-first-members.ts:10 require-verb-first-function-names',
      'verb-first-members.ts:104 require-verb-first-function-names',
      'verb-first-members.ts:105 require-verb-first-function-names',
      'verb-first-members.ts:106 require-verb-first-function-names',
      'verb-first-members.ts:107 require-verb-first-function-names',
      'verb-first-members.ts:111 require-verb-first-function-names',
      'verb-first-members.ts:116 require-verb-first-function-names',
      'verb-first-members.ts:12 require-verb-first-function-names',
      'verb-first-members.ts:120 require-verb-first-function-names',
      'verb-first-members.ts:123 require-verb-first-function-names',
      'verb-first-members.ts:139 require-verb-first-function-names',
      'verb-first-members.ts:140 require-verb-first-function-names',
      'verb-first-members.ts:153 require-verb-first-function-names',
      'verb-first-members.ts:2 require-verb-first-function-names',
      'verb-first-members.ts:28 require-verb-first-function-names',
      'verb-first-members.ts:3 require-verb-first-function-names',
      'verb-first-members.ts:34 require-verb-first-function-names',
      'verb-first-members.ts:76 require-verb-first-function-names',
      'verb-first-members.ts:96 require-verb-first-function-names',
      'verb-first-names.ts:1 require-verb-first-function-names',
      'verb-first-names.ts:104 require-verb-first-function-names',
      'verb-first-names.ts:108 require-verb-first-function-names',
      'verb-first-names.ts:11 require-verb-first-function-names',
      'verb-first-names.ts:121 require-verb-first-function-names',
      'verb-first-names.ts:15 require-verb-first-function-names',
      'verb-first-names.ts:19 require-verb-first-function-names',
      'verb-first-names.ts:5 require-verb-first-function-names',
      'verb-first-names.ts:7 require-verb-first-function-names',
      'verb-first-names.ts:92 require-verb-first-function-names',
      'verb-first-names.ts:96 require-verb-first-function-names',
    ]);
  },
  OXLINT_TIMEOUT_MS,
);
