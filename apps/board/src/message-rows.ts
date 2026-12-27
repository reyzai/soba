import type { FoundText } from '@soba/bridge';
import type { Catalog, MessageText, Placeholder } from '@soba/bridge/message-texts';

import { hasSamePlaceholders, readValues, splitText } from '@soba/bridge/message-texts';

import type { TextEdit } from '#server/text-edit.ts';

import type { TextChange } from './page-edits.ts';

import { config } from './config.ts';
import { toPlaceName } from './page-edits.ts';

// One text of a message: one form in one language.
export interface MessageRow {
  // The text of the board now, without what this person did not save.
  readonly current: string;
  // The last new text of the board for this place.
  readonly edit: TextEdit | undefined;
  // The page shows this form of the message where the person pressed.
  readonly isShown: boolean;
  readonly name: string;
  readonly original: MessageText;
  readonly place: Omit<TextChange, 'to'>;
}

interface MessageRowsOptions {
  readonly catalog: Catalog;
  readonly edits: readonly TextEdit[];
  readonly found: FoundText;
  // The language of the page.
  readonly locale: string;
}

// The text that the person pressed comes first, then its other forms, then the other languages.
export function toMessageRows(options: MessageRowsOptions): readonly MessageRow[] {
  const { catalog, edits, found, locale: pageLocale } = options;
  const { segments, ...address } = found;
  const texts = catalog.messages[found.key]?.texts ?? {};
  const locales = [pageLocale, ...config.locales];
  const latest = new Map(edits.map((edit) => [toPlaceName(edit), edit]));

  return [...new Set(locales)].flatMap((locale) => {
    const forms = texts[locale] ?? [];
    const pressed = forms.find((text) => readValues(segments, text) !== undefined);

    return forms
      .toSorted((one, other) => Number(other === pressed) - Number(one === pressed))
      .map((original) => {
        const { path, placeholders, text } = original;

        const place = {
          catalog: address.catalog,
          from: text,
          key: address.key,
          locale,
          path,
          placeholders,
        };

        const name = toPlaceName(place);
        const edit = latest.get(name);

        return {
          current: edit?.to ?? text,
          edit,
          isShown: locale === pageLocale && original === pressed,
          name,
          original,
          place,
        };
      });
  });
}

// The variables that the text lost, by their names in the message.
export function listMissingVariables(text: string, placeholders: readonly Placeholder[]): string[] {
  const kept = splitText(text, placeholders).flatMap(({ placeholder }) => placeholder?.text ?? []);

  return placeholders.flatMap(({ text: name }) => {
    const index = kept.indexOf(name);

    if (index === -1) {
      return [name];
    }

    kept.splice(index, 1);

    return [];
  });
}

// Why the server would not take the text.
export function findTextProblem(
  text: string,
  { original }: Pick<MessageRow, 'original'>,
  reserved: readonly string[],
): string | null {
  if (text.trim() === '') {
    return 'Write a text.';
  }

  if (hasSamePlaceholders(text, original, reserved)) {
    return null;
  }

  return reserved.length === 0
    ? 'Keep each variable once.'
    : `Keep each variable once, and write no ${reserved.join(' ')} yourself.`;
}

const LOCALE_NAMES = new Intl.DisplayNames('en', { type: 'language' });

export function toLocaleName(locale: string): string {
  return LOCALE_NAMES.of(locale) ?? locale;
}
