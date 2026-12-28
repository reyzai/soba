import type { Catalogs } from '@soba/bridge/message-texts';

import { hasSamePlaceholders, splitText } from '@soba/bridge/message-texts';

import type { Refusal, ReportedText, TextEdit } from '#server/text-edit.ts';

import { toPlaceName } from '#src/page-edits.ts';
import { REFUSAL_TEXTS } from '#src/refusal-texts.ts';

import type { ChangeOutcome } from './message-files.ts';
import type { StorybookBuilds } from './storybook-builds.ts';

import { readBuiltCatalogs } from './built-catalogs.ts';
import { readConfigFile } from './config-file.ts';
import { readGitBranch } from './git-branch.ts';
import { toRefusal, writeTexts } from './message-files.ts';
import { printLine } from './print-line.ts';
import { runAndPrintFailure } from './run-command.ts';
import { TextSocket } from './text-socket.ts';

// The start of a tag, a comment or an instruction.
const MARKUP = /<[!/?a-z]/iu;

interface SavedTextsOptions {
  readonly address: string;
  readonly builds: StorybookBuilds;
  readonly firstRetryMs: number;
  // The root of the git repository.
  readonly repository: string;
}

export interface SharedBoard {
  // The git branch that the board shows.
  readonly branch: string;
  readonly name: string;
}

// The person who changed the text last.
function toAuthor(people: TextEdit['people']): string {
  return people.at(-1)?.name ?? '';
}

/*
 * Compares a text with the Storybooks that this computer built. The board and its server are not trusted here:
 * nobody reviews a text before the app of this person shows it.
 */
function findRefusal(edit: TextEdit, catalogs: Catalogs): Refusal | null {
  const { file, key, locale, path, to } = edit;
  const catalog = catalogs[edit.catalog];

  const original = catalog?.messages[key]?.texts[locale]?.find(
    (text) => JSON.stringify(text.path) === JSON.stringify(path),
  );

  if (catalog === undefined || catalog.files[locale] !== file) {
    return 'unknown-file';
  }

  if (original === undefined) {
    return 'unknown-text';
  }

  if (!hasSamePlaceholders(to, original, catalog.reserved)) {
    return 'other-variables';
  }

  // The tags of the original text are placeholders, and those stay the same.
  const hasNewMarkup = splitText(to, original.placeholders).some(
    ({ placeholder, text }) => placeholder === null && MARKUP.test(text),
  );

  return hasNewMarkup ? 'new-markup' : null;
}

/*
 * Writes each saved text of a live board into the message files of its git branch, while the person shares it. The
 * change of the file then starts the next publish. It commits nothing.
 */
export class SavedTexts {
  readonly #builds: StorybookBuilds;
  readonly #repository: string;
  readonly #socket: TextSocket;
  // The refusals that the person read. Each version of the board brings them again.
  readonly #toldRefusals = new Set<string>();
  // What this command wrote, by its place, until the board tells it too. The board can send a later text first.
  readonly #written = new Map<string, string>();
  #board: SharedBoard | undefined;
  #edits: readonly TextEdit[] = [];
  #lastWrite: Promise<unknown> = Promise.resolve();

  public constructor({ address, builds, firstRetryMs, repository }: SavedTextsOptions) {
    this.#builds = builds;
    this.#repository = repository;

    this.#socket = new TextSocket({
      address,
      firstRetryMs,
      onEdits: (edits): void => {
        this.#edits = edits;
        this.writeAgain();
      },
    });
  }

  // The board has a version now, so its texts can come.
  public follow(board: SharedBoard): void {
    if (this.#board?.name !== board.name) {
      this.#edits = [];
      this.#written.clear();
    }

    this.#board = board;
    this.#socket.open(board.name);
    this.writeAgain();
  }

  // The files changed, or the branch came back.
  public writeAgain(): void {
    if (this.#board !== undefined) {
      this.#lastWrite = this.#addWrite(this.#lastWrite, this.#edits, this.#board);
    }
  }

  public close(): void {
    this.#board = undefined;
    this.#socket.close();
  }

  // Two writes at once would each miss the text of the other.
  async #addWrite(
    previous: Promise<unknown>,
    edits: readonly TextEdit[],
    board: SharedBoard,
  ): Promise<void> {
    await previous;
    await runAndPrintFailure(async () => this.#write(edits, board));
  }

  async #write(edits: readonly TextEdit[], { branch, name }: SharedBoard): Promise<void> {
    this.#dropKnown(edits);

    for (const edit of edits) {
      if (edit.conflict !== null) {
        this.#printRefusal(edit, edit.conflict.text === null ? 'unknown-text' : 'conflict');
      }
    }

    const waiting = edits.filter(
      ({ codeRefusal, conflict }) => codeRefusal === null && conflict === null,
    );

    if (waiting.length === 0) {
      return;
    }

    const [{ config }, catalogs] = await Promise.all([
      readConfigFile(),
      readBuiltCatalogs(this.#builds.storybooks),
    ]);

    const refusals = new Map(waiting.map((edit) => [edit, findRefusal(edit, catalogs)]));

    // The board belongs to its branch, and the person can switch to another one at any moment.
    if (this.#board?.name !== name || (await readGitBranch()) !== branch) {
      return;
    }

    const changes = waiting
      .filter((edit) => refusals.get(edit) === null)
      .map((edit) => this.#toChange(edit));

    const outcomes = await writeTexts(
      { folders: config.texts?.messageFolders ?? [], root: this.#repository },
      changes,
    );

    this.#report([
      ...[...refusals].flatMap(([edit, refusal]) =>
        refusal === null ? [] : [[edit, refusal] as const],
      ),
      ...outcomes,
    ]);
  }

  // The file can have an earlier text of this board in place of the original one.
  #toChange(edit: TextEdit): TextEdit {
    return { ...edit, from: this.#written.get(toPlaceName(edit)) ?? edit.codeText ?? edit.from };
  }

  #dropKnown(edits: readonly TextEdit[]): void {
    const codeTexts = new Map(edits.map((edit) => [toPlaceName(edit), edit.codeText]));

    for (const [place, text] of this.#written) {
      if (!codeTexts.has(place) || codeTexts.get(place) === text) {
        this.#written.delete(place);
      }
    }
  }

  #report(outcomes: readonly (readonly [TextEdit, ChangeOutcome])[]): void {
    const texts: ReportedText[] = [];

    for (const [edit, outcome] of outcomes) {
      const { catalog, codeText, key, locale, path, to } = edit;
      const refusal = toRefusal(outcome);

      if (refusal === null) {
        this.#written.set(toPlaceName(edit), to);
      } else {
        this.#written.delete(toPlaceName(edit));
        this.#printRefusal(edit, refusal);
      }

      if (outcome === 'written') {
        printLine(`New text of ${toAuthor(edit.people)} in ${edit.file}, ${key}: ${to}`);
      }

      if (refusal !== null || codeText !== to) {
        texts.push({ catalog, key, locale, path, refusal, text: to });
      }
    }

    if (texts.length > 0) {
      this.#socket.report({ texts });
    }
  }

  #printRefusal({ file, id, key, people, savedAt, to }: TextEdit, refusal: Refusal): void {
    const name = `${id} ${savedAt} ${refusal}`;

    if (!this.#toldRefusals.has(name)) {
      this.#toldRefusals.add(name);
      printLine(`Left out the new text of ${toAuthor(people)} for ${file}, ${key}: ${to}`);
      printLine(REFUSAL_TEXTS[refusal]);
    }
  }
}
