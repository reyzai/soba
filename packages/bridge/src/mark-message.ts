import type { MessageAddress, TextReplacement } from './message-texts.ts';

import { replaceText } from './message-texts.ts';

// Two characters without a width. A joined emoji has one of them, and no text has two side by side.
const ZERO = '\u200C';
const ONE = '\u200D';
const MARK_LENGTH = 16;
const BINARY = 2;

const LAST_MARKS = /[\u200C\u200D]{2,}(?![\s\S]*[\u200C\u200D]{2})/u;

// A text on a page that comes from a message.
export interface ShownMessage extends MessageAddress {
  // The segment that this text shows.
  readonly index: number;
  // The texts before, between and after the tags of the message, as it wrote them.
  readonly segments: readonly string[];
}

export interface MessageEdit extends MessageAddress {
  readonly texts: readonly TextReplacement[];
}

interface MessagePart {
  readonly type: string;
  readonly value?: string;
}

type WriteParts<Inputs, Options> = (inputs?: Inputs, options?: Options) => readonly MessagePart[];

// A message that Paraglide compiled. One with a tag inside also gives its text in parts.
interface Message<Inputs, Options> {
  (inputs?: Inputs, options?: Options): string;
  readonly parts?: WriteParts<Inputs, Options>;
}

// A piece of a text. Nothing in `message` for the words that no message wrote.
export interface MarkedPiece {
  readonly message: ShownMessage | null;
  readonly text: string;
}

// A mark is the place of its message in this list, so it stays short.
const shownMessages: ShownMessage[] = [];
const marks = new Map<string, string>();

// The same text of the same message always gets the same mark. A story can then find an element by
// its message, and React sees no change.
function addMark(message: ShownMessage): string {
  const { catalog, index, key, segments } = message;
  const text = segments[index] ?? '';
  const name = JSON.stringify([catalog, key, index, segments]);
  let mark = marks.get(name);

  if (mark === undefined) {
    const place = shownMessages.push(message) - 1;
    const digits = place.toString(BINARY).padStart(MARK_LENGTH, '0');

    mark = digits.replaceAll('0', ZERO).replaceAll('1', ONE);
    marks.set(name, mark);
  }

  // Only a page that shows more than 65,536 texts gets a longer one.
  return mark.length === MARK_LENGTH ? text + mark : text;
}

// Gives each segment one text with a mark, also an empty one. A new text can then have words there.
function markParts(parts: readonly MessagePart[], address: MessageAddress): MessagePart[] {
  const tags = parts.filter(({ value }) => value === undefined);
  const segments = [''];

  for (const { value } of parts) {
    if (value === undefined) {
      segments.push('');
    } else {
      segments.push(`${segments.pop() ?? ''}${value}`);
    }
  }

  const marked: MessagePart[] = [];

  for (const index of segments.keys()) {
    marked.push(
      { type: 'text', value: addMark({ ...address, index, segments }) },
      ...tags.slice(index, index + 1),
    );
  }

  return marked;
}

// Puts a mark behind each text of a message. It names the message and shows nothing.
export function markMessage<Inputs, Options>(
  message: Message<Inputs, Options>,
  address: MessageAddress,
): Message<Inputs, Options> {
  const { parts } = message;

  function writeText(inputs?: Inputs, options?: Options): string {
    return addMark({ ...address, index: 0, segments: [message(inputs, options)] });
  }

  if (parts === undefined) {
    return writeText;
  }

  return Object.assign(writeText, {
    parts: (inputs?: Inputs, options?: Options): readonly MessagePart[] =>
      markParts(parts(inputs, options), address),
  });
}

// Whether the build of this page marks its messages, once one of them showed a text.
export function hasMarkedMessages(): boolean {
  return shownMessages.length > 0;
}

export function hasMarks(text: string): boolean {
  return LAST_MARKS.test(text);
}

function writeSegment(
  { catalog, index, key, segments }: ShownMessage,
  edits: readonly MessageEdit[],
): string {
  const edit = edits.find((other) => other.catalog === catalog && other.key === key);

  for (const replacement of edit?.texts ?? []) {
    const texts = replaceText(segments, replacement);

    if (texts !== undefined) {
      return texts[index] ?? '';
    }
  }

  return segments[index] ?? '';
}

function findMessage(mark: string): ShownMessage | undefined {
  const digits = mark.replaceAll(ZERO, '0').replaceAll(ONE, '1');

  return mark.length === MARK_LENGTH ? shownMessages[Number.parseInt(digits, BINARY)] : undefined;
}

// Splits a text at its messages, and gives each one its new text. No piece has a mark.
export function readMarks(marked: string, edits: readonly MessageEdit[]): MarkedPiece[] {
  const pieces: MarkedPiece[] = [];
  let rest = marked;

  // The mark of a message stands behind the marks of the messages inside it, so the last one goes first.
  for (let run = LAST_MARKS.exec(rest); run !== null; run = LAST_MARKS.exec(rest)) {
    const [characters] = run;
    const end = run.index + characters.length;

    // A text that the page cut has only a part of its mark, and that names no message.
    const markStart = end - (characters.length % MARK_LENGTH || MARK_LENGTH);
    const message = findMessage(rest.slice(markStart, end));
    const before = rest.slice(0, markStart);
    const text = message?.segments[message.index] ?? '';

    const words = { message: null, text: rest.slice(end) };

    if (message !== undefined && before.endsWith(text)) {
      const inner = readMarks(writeSegment(message, edits), edits);

      pieces.unshift({ message, text: inner.map((piece) => piece.text).join('') }, words);
      rest = before.slice(0, before.length - text.length);
    } else {
      pieces.unshift(words);
      rest = before;
    }
  }

  return [{ message: null, text: rest }, ...pieces].filter(
    ({ message, text }) => message !== null || text !== '',
  );
}
