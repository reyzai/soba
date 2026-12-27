import { z } from 'zod';

import { CANVAS_ACTIONS } from './canvas-action.ts';
import { MESSAGE_ADDRESS, TEXT_REPLACEMENT } from './message-texts.ts';

// The first message of a page. It carries the port for all the others.
export const PAGE_OPENED = 'page-opened';

const PAGE_MODE = z.enum(['comment', 'full-screen', 'hand', 'interact', 'text']);

// How the board shows the page.
export type PageMode = z.infer<typeof PAGE_MODE>;

const POINT = z.object({ x: z.number(), y: z.number() });

// The row of a list or a table that an element stands in. The next row takes the place of a deleted
// one, and only its text tells them apart. A text in another language says nothing.
const ROW = z.object({ lang: z.string(), text: z.string() });

export type Row = z.infer<typeof ROW>;

// An element of a page, and a point in it as parts of its width and its height.
export const ANCHOR = z.object({
  offset: POINT,
  // Only for a selector that counts.
  row: z.nullable(ROW),
  selector: z.string(),
  tag: z.string(),
});

export type Anchor = z.infer<typeof ANCHOR>;

const NAMED_ANCHOR = ANCHOR.extend({ name: z.string() });

export type NamedAnchor = z.infer<typeof NAMED_ANCHOR>;

const SEEN_POINT = z.object({ isSeen: z.boolean(), point: POINT });

const ANCHOR_POINT = z.object({
  // Nothing when the page has no such element. An element under a dialog is there and not seen.
  at: z.nullable(SEEN_POINT),
  name: z.string(),
});

export type AnchorPoint = z.infer<typeof ANCHOR_POINT>;

// A point of a page with the size of that page. A page in full screen has the size of the window.
const PAGE_POINT = z.object({
  page: z.object({ height: z.number(), width: z.number() }),
  point: POINT,
});

export type PagePoint = z.infer<typeof PAGE_POINT>;

// An event of rrweb. It comes from the page of another person, so the board passes it on unread, and
// the page of the viewer shows it in a frame that runs no script.
export const MIRROR_EVENT = z.object({
  data: z.unknown(),
  timestamp: z.number(),
  type: z.number(),
});

export type MirrorEvent = z.infer<typeof MIRROR_EVENT>;

export const PAGE_SIZE = z.object({ height: z.number().positive(), width: z.number().positive() });

// The type number of the rrweb event that comes before each whole page, with the size of the page.
const META = 4;

export const PAGE_START = z.object({
  data: PAGE_SIZE,
  type: z.literal(META),
});

const PAGE_HEIGHT = z.object({
  // How much higher the page must be to show everything with nothing to scroll.
  hiddenHeight: z.number().nonnegative(),
  page: PAGE_SIZE,
});

export type PageHeight = z.infer<typeof PAGE_HEIGHT>;

// A page can send any text, so these bound what the board reads of one.
const MAX_SEGMENTS = 100;
const MAX_SEGMENT_LENGTH = 10_000;

const FOUND_TEXT = MESSAGE_ADDRESS.extend({
  box: z.object({ height: z.number(), width: z.number(), x: z.number(), y: z.number() }),
  // The texts before, between and after the tags of the message, with the values of its variables.
  segments: z.array(z.string().max(MAX_SEGMENT_LENGTH)).max(MAX_SEGMENTS),
});

// A text of a message on a page, and where it stands.
export type FoundText = z.infer<typeof FOUND_TEXT>;

const MESSAGE_EDIT = MESSAGE_ADDRESS.extend({ texts: z.array(TEXT_REPLACEMENT) });

const IDS = z.array(z.string());
const MIRROR_EVENTS = z.array(MIRROR_EVENT);
const NAMED_ANCHORS = z.array(NAMED_ANCHOR);
const ANCHOR_POINTS = z.array(ANCHOR_POINT);
const MESSAGE_EDITS = z.array(MESSAGE_EDIT);

export const BOARD_MESSAGE = z.discriminatedUnion('type', [
  // The page tells where these are, now and each time one of them moves.
  z.object({ anchors: NAMED_ANCHORS, type: z.literal('anchors') }),
  // The new texts that the page shows. Each other text is the one of its message.
  z.object({ edits: MESSAGE_EDITS, type: z.literal('edits') }),
  // Asks for the anchor of a point.
  z.object({ point: POINT, type: z.literal('find-anchor') }),
  // Asks for the text at a point.
  z.object({ point: POINT, type: z.literal('find-text') }),
  // The people who see this page through its person. The page records itself while it has one.
  z.object({ followerIds: IDS, type: z.literal('followed') }),
  // What the followed person sees in this page.
  z.object({ events: MIRROR_EVENTS, type: z.literal('mirror') }),
  z.object({ type: z.literal('mirror-end') }),
  z.object({ hasComments: z.boolean(), mode: PAGE_MODE, type: z.literal('mode') }),
  // A turn of the wheel while the board covers the page.
  z.object({ by: POINT, point: POINT, type: z.literal('scroll') }),
  // Scrolls an anchor into view.
  z.object({ name: z.string(), type: z.literal('show-anchor') }),
]);

export type BoardMessage = z.infer<typeof BOARD_MESSAGE>;

export const PAGE_MESSAGE = z.discriminatedUnion('type', [
  z.object({ action: z.enum(CANVAS_ACTIONS), type: z.literal('action') }),
  // The answer to `find-anchor`, with its point.
  z.object({ anchor: z.nullable(ANCHOR), point: POINT, type: z.literal('anchor') }),
  z.object({ points: ANCHOR_POINTS, type: z.literal('anchor-points') }),
  // The person pressed, typed or scrolled in the page.
  z.object({ type: z.literal('input') }),
  z.object({
    // The error of the story. A story that shows its state has none.
    error: z.string().nullable(),
    // The page marked its messages during the presses, and a press can fail because of a mark.
    hasMarks: z.boolean().default(false),
    // Why a press of the story failed. The page then shows a state before the one of the story.
    pressError: z.string().nullable().default(null),
    type: z.literal('load-end'),
  }),
  z.object({ event: MIRROR_EVENT, type: z.literal('mirror') }),
  // The first one comes before `load-end`. A Storybook that was built before this message sends none.
  PAGE_HEIGHT.extend({ type: z.literal('page-height') }),
  // Where the person points in the page, in the pixels of the page. A pointer that left has no point.
  z.object({ at: z.nullable(PAGE_POINT), type: z.literal('pointer') }),
  // The answer to `find-text`. It comes again after `edits`, because a new text has another size.
  z.object({ text: z.nullable(FOUND_TEXT), type: z.literal('text') }),
  // A turn of the wheel at a point of the page.
  z.object({
    deltaY: z.number(),
    isPinch: z.boolean(),
    type: z.literal('zoom'),
    x: z.number(),
    y: z.number(),
  }),
  // The browser deleted the service worker of the page, so its mocked network is gone.
  z.object({ type: z.literal('worker-lost') }),
]);

export type PageMessage = z.infer<typeof PAGE_MESSAGE>;
