import { config } from './config.ts';

export interface Language {
  // The code of the language, as a button shows it.
  readonly label: string;
  // The name of the language in that language.
  readonly name: string;
  readonly value: string;
}

export function toLanguage(locale: string): Language {
  const name = new Intl.DisplayNames(locale, { type: 'language' }).of(locale) ?? locale;

  // The name stands at the start of a menu item, and some languages write it small.
  return {
    label: locale.toUpperCase(),
    name: `${name.charAt(0).toLocaleUpperCase(locale)}${name.slice(1)}`,
    value: locale,
  };
}

// The languages of the pages.
export const LANGUAGES = config.locales.map((locale) => toLanguage(locale));
