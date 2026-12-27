import { z } from 'zod';

const MAX_CATALOG_LENGTH = 512;
const MAX_KEY_LENGTH = 256;

// The build of a Storybook writes its catalogs into this file.
export const TEXTS_FILE = 'texts.json';

// The place of a message in `texts.json`: the catalog that holds it, and its key there.
export const MESSAGE_ADDRESS = z.object({
  catalog: z.string().max(MAX_CATALOG_LENGTH),
  key: z.string().max(MAX_KEY_LENGTH),
});

export type MessageAddress = z.infer<typeof MESSAGE_ADDRESS>;

// A page or a request gives the name of a message, and it can be one that each object has, such as
// `constructor`. Without its prototype, a record has only its own.
export function dropPrototype<Entries extends object>(entries: Entries): Entries {
  const own = { ...entries };

  Object.setPrototypeOf(own, null);

  return own;
}

const PLACEHOLDER = z.object({
  // A tag stands around a part of the text, so it keeps its order beside the other tags.
  isTag: z.boolean(),
  text: z.string().min(1),
});

export type Placeholder = z.infer<typeof PLACEHOLDER>;

export const PLACEHOLDERS = z.array(PLACEHOLDER);
const JSON_PATH = z.array(z.union([z.number(), z.string()]));

const MESSAGE_TEXT = z.object({
  // Which form of the message it is, such as `one`. A message with one text for all has none.
  form: z.string().nullable(),
  // The way to the text in its JSON file.
  path: JSON_PATH,
  // In the order of the text. One that stands twice in it is here twice.
  placeholders: PLACEHOLDERS,
  text: z.string(),
});

export type MessageText = z.infer<typeof MESSAGE_TEXT>;

const MESSAGE = z.object({
  // How many places in the code show the message, when the build knows it.
  places: z.number().optional(),
  // The texts for each locale.
  texts: z.record(z.string(), z.array(MESSAGE_TEXT)).transform(dropPrototype),
});

export type Message = z.infer<typeof MESSAGE>;

const CATALOG = z.object({
  // The file of each locale, from the root of the repository.
  files: z.record(z.string(), z.string()),
  messages: z.record(z.string(), MESSAGE).transform(dropPrototype),
  // The characters that build a placeholder. No person writes them.
  reserved: z.array(z.string()),
});

export type Catalog = z.infer<typeof CATALOG>;

// A new text for one form of a message, and the text that it replaces.
export const TEXT_REPLACEMENT = z.object({
  from: z.string(),
  placeholders: PLACEHOLDERS,
  to: z.string(),
});

export type TextReplacement = z.infer<typeof TEXT_REPLACEMENT>;

// The content of `texts.json`: the messages of a built Storybook by the name of their catalog.
export const CATALOGS = z.record(z.string(), CATALOG).transform(dropPrototype);

export type Catalogs = z.infer<typeof CATALOGS>;

export interface TextPart {
  // Nothing for the words that a person writes.
  readonly placeholder: Placeholder | null;
  readonly text: string;
}

function toPattern(text: string): string {
  return text.replaceAll(/[$()*+.?[\\\]^{|}]/gu, String.raw`\$&`);
}

export function splitText(text: string, placeholders: readonly Placeholder[]): TextPart[] {
  const known = new Map(placeholders.map((placeholder) => [placeholder.text, placeholder]));
  const names = [...known.keys()].map((name) => toPattern(name));
  // A pattern with a group keeps what it splits at.
  const parts = names.length === 0 ? [text] : text.split(new RegExp(`(${names.join('|')})`, 'u'));

  return parts.flatMap((part) =>
    part === '' ? [] : [{ placeholder: known.get(part) ?? null, text: part }],
  );
}

function toList(placeholders: readonly Placeholder[]): string {
  return JSON.stringify(placeholders.map(({ text }) => text));
}

function toSortedList(placeholders: readonly Placeholder[]): string {
  return toList(placeholders.toSorted((first, second) => first.text.localeCompare(second.text)));
}

// Whether a new text holds each placeholder of the original one, and no other one.
export function hasSamePlaceholders(
  text: string,
  { placeholders }: Pick<MessageText, 'placeholders'>,
  reserved: readonly string[],
): boolean {
  const parts = splitText(text, placeholders);
  const kept = parts.flatMap(({ placeholder }) => placeholder ?? []);
  const words = parts.flatMap((part) => (part.placeholder === null ? part.text : [])).join(' ');

  return (
    toSortedList(kept) === toSortedList(placeholders) &&
    toList(kept.filter(({ isTag }) => isTag)) ===
      toList(placeholders.filter(({ isTag }) => isTag)) &&
    !reserved.some((sign) => words.includes(sign))
  );
}

// A page shows each tag as an element. So the text of a message has a segment before, between and after its
// tags, and most messages have one segment.
function splitSegments({
  placeholders,
  text,
}: Pick<MessageText, 'placeholders' | 'text'>): TextPart[][] {
  const segments: TextPart[][] = [[]];

  for (const part of splitText(text, placeholders)) {
    if (part.placeholder?.isTag === true) {
      segments.push([]);
    } else {
      segments.at(-1)?.push(part);
    }
  }

  return segments;
}

// The values of the variables in one segment, in its order. The first value is as short as it can be. This
// runs in one pass, because a page can send any text.
function readSegment(shown: string, parts: readonly TextPart[]): string[] | undefined {
  // The words before, between and after the variables.
  const words = [''];

  for (const { placeholder, text } of parts) {
    words.push(placeholder === null ? `${words.pop() ?? ''}${text}` : '');
  }

  const [start = '', ...others] = words;
  const end = others.pop();

  if (end === undefined) {
    return shown === start ? [] : undefined;
  }

  const last = shown.length - end.length;
  const values: string[] = [];
  let position = start.length;

  if (position > last || !shown.startsWith(start) || !shown.endsWith(end)) {
    return undefined;
  }

  for (const word of others) {
    const wordStart = shown.indexOf(word, position);

    if (wordStart === -1 || wordStart + word.length > last) {
      return undefined;
    }

    values.push(shown.slice(position, wordStart));
    position = wordStart + word.length;
  }

  return [...values, shown.slice(position, last)];
}

// The value of each variable in the segments that a page shows. Nothing when it shows another text.
export function readValues(
  shown: readonly string[],
  text: Pick<MessageText, 'placeholders' | 'text'>,
): ReadonlyMap<string, string> | undefined {
  const segments = splitSegments(text);
  const values = new Map<string, string>();

  if (segments.length !== shown.length) {
    return undefined;
  }

  for (const [index, segment] of segments.entries()) {
    const found = readSegment(shown[index] ?? '', segment);

    if (found === undefined) {
      return undefined;
    }

    const variables = segment.filter(({ placeholder }) => placeholder !== null);

    for (const [place, variable] of variables.entries()) {
      values.set(variable.text, found[place] ?? '');
    }
  }

  return values;
}

// The segments of the new text with the values of the shown one. Nothing when the page shows another text.
export function replaceText(
  shown: readonly string[],
  { from, placeholders, to }: TextReplacement,
): string[] | undefined {
  const values = readValues(shown, { placeholders, text: from });

  return (
    values &&
    splitSegments({ placeholders, text: to }).map((segment) =>
      segment.map(({ text }) => values.get(text) ?? text).join(''),
    )
  );
}
