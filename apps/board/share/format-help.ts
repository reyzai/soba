import { SOBA_COMMAND } from '@soba/config';

import type { Command, CommandName } from './commands.ts';

import { COMMANDS } from './commands.ts';

const GAP = 3;

type Row = readonly [string, string];

const HELP_OPTION: Row = ['--help', 'Shows this help.'];

function formatRows(rows: readonly Row[]): string {
  const width = Math.max(...rows.map(([name]) => name.length)) + GAP;

  return rows.map(([name, text]) => `  ${name.padEnd(width)}${text}`).join('\n');
}

export function formatOverview(): string {
  const rows = Object.entries(COMMANDS).map(([name, { summary }]) => [name, summary] as const);

  return [
    'Soba shows every state of every page of a product on one shared board.',
    `${SOBA_COMMAND} <command> [options]`,
    formatRows(rows),
    `${SOBA_COMMAND} <command> --help shows the options of a command.`,
  ].join('\n\n');
}

export function formatCommandHelp(name: CommandName): string {
  const { notes = [], options, positionals, summary }: Command = COMMANDS[name];

  const rows = Object.entries(options).map(
    ([option, { description, value }]) =>
      [value === undefined ? `--${option}` : `--${option} ${value}`, description] as const,
  );

  const usage = [SOBA_COMMAND, name, rows.length === 0 ? '' : '[options]', positionals ?? ''];

  return [
    `${summary}.`,
    usage.filter((word) => word !== '').join(' '),
    formatRows([...rows, HELP_OPTION]),
    ...notes,
  ].join('\n\n');
}
