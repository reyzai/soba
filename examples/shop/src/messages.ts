import de from '#messages/de.json';
import en from '#messages/en.json';

const MESSAGES = { de, en };
const VARIABLE = /\{(?<name>\w+)\}/gu;

export type Locale = keyof typeof MESSAGES;
export type MessageKey = keyof typeof en;

let locale: Locale = 'en';

export function getLocale(): Locale {
  return locale;
}

export function setLocale(next: Locale): void {
  locale = next;
}

type TextWriter = (text: string, key: MessageKey) => string;

let writeText: TextWriter | null = null;

// The Storybook tells the board here which message each text shows. The shop itself never calls it.
export function onTranslate(write: TextWriter): void {
  writeText = write;
}

export function translate(
  key: MessageKey,
  values: Readonly<Record<string, number | string>> = {},
): string {
  const text = MESSAGES[locale][key].replaceAll(VARIABLE, (variable, name: string) =>
    String(values[name] ?? variable),
  );

  return writeText?.(text, key) ?? text;
}
