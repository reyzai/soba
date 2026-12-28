import { MESSAGE_ADDRESS, PLACEHOLDERS } from '@soba/bridge/message-texts';
import { z } from 'zod';

const MAX_ID_LENGTH = 64;
const MAX_LOCALE_LENGTH = 64;
const MAX_NAME_LENGTH = 256;
const MAX_TEXT_LENGTH = 4000;
const MAX_URL_LENGTH = 2048;

// A path in a message file has a key and a form.
const MAX_PATH_DEPTH = 16;

// Each locale and each form of one message.
const MAX_SAVED_TEXTS = 100;

// The edits of one board. A page reads all of them in one message, so this bounds that message too.
export const MAX_EDITS = 1000;

// The Worker holds a request about the texts in memory. All forms of a long message in three languages fit in.
export const MAX_TEXT_BODY_BYTES = 1_048_576;

const PATH_PART = z.union([z.number(), z.string().max(MAX_NAME_LENGTH)]);

// One place in a message file.
const TEXT_PLACE = MESSAGE_ADDRESS.extend({
  locale: z.string().max(MAX_LOCALE_LENGTH),
  // The way to the text in its message file.
  path: z.array(PATH_PART).max(MAX_PATH_DEPTH),
});

export type TextPlace = z.infer<typeof TEXT_PLACE>;

const NEW_TEXT = TEXT_PLACE.pick({ locale: true, path: true }).extend({
  text: z.string().max(MAX_TEXT_LENGTH).regex(/\S/u),
});

export type NewText = z.infer<typeof NEW_TEXT>;

export const TEXT_DRAFT = MESSAGE_ADDRESS.extend({
  lockId: z.string().max(MAX_ID_LENGTH),
  texts: z.array(NEW_TEXT).min(1).max(MAX_SAVED_TEXTS),
});

export type TextDraft = z.infer<typeof TEXT_DRAFT>;

// The new texts that a person publishes.
export const PUBLISH_REQUEST = z.object({ ids: z.array(z.number()).min(1).max(MAX_EDITS) });

// A page shows the address as a link, so it can be no script.
const PULL_REQUEST_URL = z.url({ protocol: /^https$/u }).max(MAX_URL_LENGTH);

// Why a command kept a text out of the message files. Only a running share refuses new markup, because no review
// comes after it.
const REFUSAL = z.enum([
  'conflict',
  'new-markup',
  'other-variables',
  'unknown-file',
  'unknown-text',
]);

export type Refusal = z.infer<typeof REFUSAL>;

const REPORTED_TEXT = TEXT_PLACE.extend({
  // Nothing for a text that is now in the message file.
  refusal: REFUSAL.nullable(),
  text: NEW_TEXT.shape.text,
});

export type ReportedText = z.infer<typeof REPORTED_TEXT>;

// What the command that opens the pull request did with the published texts.
export const PULL_REQUEST_REPORT = z.object({
  texts: z.array(REPORTED_TEXT).min(1).max(MAX_EDITS),
  // Nothing while no pull request is open.
  url: PULL_REQUEST_URL.nullable(),
});

export type PullRequestReport = z.infer<typeof PULL_REQUEST_REPORT>;

// What a running share did with the saved texts of its board.
export const SHARE_REPORT = PULL_REQUEST_REPORT.pick({ texts: true });

export type ShareReport = z.infer<typeof SHARE_REPORT>;

// The person as they were when they saved.
export const EDITOR = z.object({
  id: z.string(),
  name: z.string(),
  photo: z.string().optional(),
});

export type Editor = z.infer<typeof EDITOR>;

export const EDITORS = z.array(EDITOR);

export const TEXT_PUBLICATION = z.object({
  at: z.iso.datetime(),
  person: EDITOR,
  // The pull request that holds a text for this place, and that text. It can be an earlier one.
  pullRequest: z.object({ text: z.string(), url: PULL_REQUEST_URL }).nullable(),
  // From the last run of the command. A new version of the board clears it.
  refusal: REFUSAL.nullable(),
});

// A new text for one place in a message file, and the text that it replaces.
export const TEXT_EDIT = TEXT_PLACE.extend({
  // Why the running share left the saved text out of the code. A new version of the board clears it.
  codeRefusal: REFUSAL.nullable().default(null),
  // What the running share wrote into the message file for this place. It can be an earlier text. A server from
  // before knows no such share.
  codeText: z.string().nullable().default(null),
  // What the code has now, when that is neither the old nor the new text. A text that is gone is null.
  conflict: z.object({ text: z.string().nullable() }).nullable(),
  file: z.string(),
  from: z.string(),
  // A later text for the same place has another one.
  id: z.number(),
  // Everybody who changed this text since the version of the board, from first to last.
  people: EDITORS,
  // Those of the text that it replaces. A page needs them to fill in the values of the variables.
  placeholders: PLACEHOLDERS,
  // Nothing before somebody publishes the text. After that it waits for its way into the repository.
  publication: TEXT_PUBLICATION.nullable(),
  savedAt: z.iso.datetime(),
  to: z.string(),
});

export type TextEdit = z.infer<typeof TEXT_EDIT>;

// One person at a time edits a message, in all its languages.
export const TEXT_LOCK = z.object({
  // A new one after each take-over, so a late text of the person before stays out.
  id: z.string(),
  message: MESSAGE_ADDRESS,
  participantId: z.string(),
});

export type TextLock = z.infer<typeof TEXT_LOCK>;
