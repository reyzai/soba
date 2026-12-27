import type { Catalog, Catalogs, MessageAddress, MessageText } from '@soba/bridge/message-texts';

import { hasSamePlaceholders, PLACEHOLDERS } from '@soba/bridge/message-texts';

import type {
  Editor,
  NewText,
  PullRequestReport,
  Refusal,
  TextDraft,
  TextEdit,
  TextPlace,
} from '#server/text-edit.ts';

import { EDITOR, EDITORS, MAX_EDITS, TEXT_EDIT, TEXT_PUBLICATION } from '#server/text-edit.ts';

export type TextEditError =
  'BOARD_FULL' | 'INVALID_TEXT' | 'LOCK_LOST' | 'UNKNOWN_BOARD' | 'UNKNOWN_EDIT' | 'UNKNOWN_TEXT';

export interface TextEditFailure {
  readonly error: TextEditError;
}

export type TextEditOutcome = TextEditFailure | { readonly edits: readonly TextEdit[] };

interface EditRow extends Record<string, SqlStorageValue> {
  readonly catalog: string;
  readonly conflict: string | null;
  readonly file: string;
  readonly id: number;
  readonly key: string;
  readonly locale: string;
  readonly new_text: string;
  readonly old_text: string;
  readonly path: string;
  readonly people: string;
  readonly placeholders: string;
  readonly published_at: string | null;
  readonly published_by: string | null;
  readonly pull_request: string | null;
  readonly refusal: string | null;
  readonly saved_at: string;
}

interface CheckedText extends NewText {
  readonly file: string;
  readonly original: MessageText;
}

interface PlaceEdits {
  readonly published: TextEdit | undefined;
  // The later text that nobody published yet.
  readonly saved: TextEdit | undefined;
}

/*
 * The new texts of one board. A place in a message file has at most two edits: the published one, and a
 * later one that nobody published yet.
 */
export class TextEditStore {
  readonly #sql: SqlStorage;

  public constructor(sql: SqlStorage) {
    this.#sql = sql;
  }

  public listEdits(): TextEdit[] {
    return [
      ...this.#sql.exec<EditRow>('SELECT * FROM text_edits ORDER BY published_at IS NULL, id'),
    ].map((row) => this.#toEdit(row));
  }

  // Keeps all texts of the draft, or none.
  public saveTexts(draft: TextDraft, person: Editor, catalogs: Catalogs): TextEditOutcome {
    const catalog = catalogs[draft.catalog];
    const checked: CheckedText[] = [];

    for (const text of draft.texts) {
      const file = catalog?.files[text.locale];
      const original = this.#findText(catalog, { ...text, key: draft.key });

      if (catalog === undefined || file === undefined || original === undefined) {
        return { error: 'UNKNOWN_TEXT' };
      }

      if (!hasSamePlaceholders(text.text, original, catalog.reserved)) {
        return { error: 'INVALID_TEXT' };
      }

      checked.push({ ...text, file, original });
    }

    if (this.#countEdits() + checked.length > MAX_EDITS) {
      return { error: 'BOARD_FULL' };
    }

    for (const text of checked) {
      this.#saveText({ catalog: draft.catalog, key: draft.key }, text, person);
    }

    return { edits: this.listEdits() };
  }

  // Passes over an edit that changed or went since the person saw it.
  public publishEdits(ids: readonly number[], person: Editor): TextEditOutcome {
    const chosenIds = new Set(ids);

    const chosen = this.listEdits().filter(
      ({ id, publication }) => publication === null && chosenIds.has(id),
    );

    for (const edit of chosen) {
      const { published: earlier } = this.#findEdits(edit);
      const pullRequest = earlier?.publication?.pullRequest ?? null;

      this.#deleteEdit(earlier?.id);

      // The original text again leaves nothing to publish, unless a pull request holds another one.
      if (edit.from === edit.to && pullRequest === null) {
        this.#deleteEdit(edit.id);
      } else {
        this.#sql.exec(
          `UPDATE text_edits
           SET published_at = ?, published_by = ?, people = ?, pull_request = ? WHERE id = ?`,
          new Date().toISOString(),
          JSON.stringify(person),
          JSON.stringify(this.#joinPeople(earlier?.people ?? [], edit.people)),
          pullRequest && JSON.stringify(pullRequest),
          edit.id,
        );
      }
    }

    return { edits: this.listEdits() };
  }

  public dropEdit(id: number): TextEditOutcome {
    const { rowsWritten } = this.#sql.exec('DELETE FROM text_edits WHERE id = ?', id);

    return rowsWritten === 0 ? { error: 'UNKNOWN_EDIT' } : { edits: this.listEdits() };
  }

  public takeReport({ texts, url }: PullRequestReport): TextEditOutcome {
    for (const { refusal, text, ...place } of texts) {
      const { published } = this.#findEdits(place);

      if (published !== undefined && refusal !== null) {
        this.#setRefusal(published, text, refusal);
      } else if (published?.from === published?.to && published?.to === text) {
        // The original text is back in the code, so nothing of this place waits any more.
        this.#deleteEdit(published.id);
      } else if (published !== undefined && url !== null) {
        this.#sql.exec(
          'UPDATE text_edits SET pull_request = ?, refusal = NULL WHERE id = ?',
          JSON.stringify({ text, url }),
          published.id,
        );
      }
    }

    return { edits: this.listEdits() };
  }

  /*
   * Compares each edit with the message files of a new version. An edit ends when the code has its text. When
   * the code has a text that nobody published here, the edit stays beside it until a person decides.
   */
  public settleEdits(catalogs: Catalogs): TextEditOutcome {
    this.#sql.exec('UPDATE text_edits SET refusal = NULL');

    const places = Map.groupBy(this.listEdits(), ({ catalog, key, locale, path }) =>
      JSON.stringify([catalog, key, locale, path]),
    );

    for (const edits of places.values()) {
      const publishedTexts = edits.flatMap(({ publication, to }) =>
        publication === null ? [] : [to, publication.pullRequest?.text ?? to],
      );

      for (const edit of edits) {
        this.#settleEdit(edit, catalogs[edit.catalog], publishedTexts);
      }
    }

    return { edits: this.listEdits() };
  }

  public deleteEdits(): void {
    this.#sql.exec('DELETE FROM text_edits');
  }

  #saveText(
    message: MessageAddress,
    { file, locale, original, path, text }: CheckedText,
    person: Editor,
  ): void {
    const { published, saved } = this.#findEdits({ ...message, locale, path });
    const latest = saved ?? published;

    if (latest?.conflict === null && text === latest.to) {
      return;
    }

    this.#deleteEdit(saved?.id);

    // The board shows this text already without an edit.
    if (text === (published?.conflict === null ? published.to : original.text)) {
      return;
    }

    this.#sql.exec(
      `INSERT INTO text_edits
       (catalog, key, locale, path, file, old_text, new_text, placeholders, people, saved_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      message.catalog,
      message.key,
      locale,
      JSON.stringify(path),
      file,
      original.text,
      text,
      JSON.stringify(original.placeholders),
      JSON.stringify(this.#joinPeople(saved?.people ?? [], [person])),
      new Date().toISOString(),
    );
  }

  #settleEdit(
    edit: TextEdit,
    catalog: Catalog | undefined,
    publishedTexts: readonly string[],
  ): void {
    const original = this.#findText(catalog, edit);

    if (catalog === undefined || original === undefined) {
      this.#setConflict(edit.id, { text: null });
    } else if (original.text === edit.from) {
      this.#setConflict(edit.id, null);
    } else if (original.text === edit.to) {
      this.#deleteEdit(edit.id);
    } else if (
      publishedTexts.includes(original.text) &&
      hasSamePlaceholders(edit.to, original, catalog.reserved)
    ) {
      // The code took an earlier text of this place, and this edit now replaces that one.
      this.#sql.exec(
        `UPDATE text_edits
         SET old_text = ?, placeholders = ?, pull_request = NULL, conflict = NULL WHERE id = ?`,
        original.text,
        JSON.stringify(original.placeholders),
        edit.id,
      );
    } else {
      this.#setConflict(edit.id, { text: original.text });
    }
  }

  #findText(
    catalog: Catalog | undefined,
    { key, locale, path }: Omit<TextPlace, 'catalog'>,
  ): MessageText | undefined {
    return catalog?.messages[key]?.texts[locale]?.find(
      (text) => JSON.stringify(text.path) === JSON.stringify(path),
    );
  }

  #findEdits({ catalog, key, locale, path }: TextPlace): PlaceEdits {
    const rows = this.#sql.exec<EditRow>(
      'SELECT * FROM text_edits WHERE catalog = ? AND key = ? AND locale = ? AND path = ?',
      catalog,
      key,
      locale,
      JSON.stringify(path),
    );

    const edits = [...rows].map((row) => this.#toEdit(row));

    return {
      published: edits.find(({ publication }) => publication !== null),
      saved: edits.find(({ publication }) => publication === null),
    };
  }

  #countEdits(): number {
    return this.#sql.exec<{ count: number }>('SELECT count(*) AS count FROM text_edits').one()
      .count;
  }

  #joinPeople(people: readonly Editor[], later: readonly Editor[]): Editor[] {
    const ids = new Set(later.map(({ id }) => id));

    return [...people.filter(({ id }) => !ids.has(id)), ...later];
  }

  // Somebody can publish a later text during the run, and the refusal says nothing about that one.
  #setRefusal({ id, to }: TextEdit, text: string, refusal: Refusal): void {
    if (to === text) {
      this.#sql.exec('UPDATE text_edits SET refusal = ? WHERE id = ?', refusal, id);
    }
  }

  #setConflict(id: number, conflict: TextEdit['conflict']): void {
    this.#sql.exec(
      'UPDATE text_edits SET conflict = ? WHERE id = ?',
      conflict && JSON.stringify(conflict),
      id,
    );
  }

  #deleteEdit(id: number | undefined): void {
    if (id !== undefined) {
      this.#sql.exec('DELETE FROM text_edits WHERE id = ?', id);
    }
  }

  #toEdit(row: EditRow): TextEdit {
    const { catalog, file, id, key, locale } = row;

    const publication =
      row.published_at === null || row.published_by === null
        ? null
        : {
            at: row.published_at,
            person: EDITOR.parse(JSON.parse(row.published_by)),
            pullRequest: TEXT_PUBLICATION.shape.pullRequest.parse(
              JSON.parse(row.pull_request ?? 'null'),
            ),
            refusal: TEXT_PUBLICATION.shape.refusal.parse(row.refusal),
          };

    return {
      catalog,
      conflict: TEXT_EDIT.shape.conflict.parse(JSON.parse(row.conflict ?? 'null')),
      file,
      from: row.old_text,
      id,
      key,
      locale,
      path: TEXT_EDIT.shape.path.parse(JSON.parse(row.path)),
      people: EDITORS.parse(JSON.parse(row.people)),
      placeholders: PLACEHOLDERS.parse(JSON.parse(row.placeholders)),
      publication,
      savedAt: row.saved_at,
      to: row.new_text,
    };
  }
}
