import type { Rect } from '@xyflow/react';

import { z } from 'zod';

import { readJson } from './read-json.ts';
import { SIDE_BY_SIDE, SIZE_NAME, VIEW } from './view.ts';

const AREA = z.object({
  height: z.number().positive(),
  width: z.number().positive(),
  x: z.number(),
  y: z.number(),
}) satisfies z.ZodType<Rect>;

// The part of a flow. A page that somebody opened before the board had flows cannot read it, so it reads
// no place at all. It would else show this part of the flow on the canvas of a screen.
const FLOW_AREA = z.object({ flow: AREA }).transform(({ flow }) => flow);

// What a person sees now.
const PARTICIPANT_PLACE = z
  .object({
    // The part of the canvas in their window.
    area: AREA.or(FLOW_AREA),
    // The name of the open flow. The screen is then the one of the picked card, or of the first one. A page
    // that somebody opened before the board had flows sends none.
    flow: z.string().nullable().default(null),
    // Set while they see one state side by side.
    sideBySide: SIDE_BY_SIDE.nullable(),
    // The card that fills their window. A page that somebody opened earlier reads the place too, so the card
    // keeps this name between the pages.
    fullScreenCard: z.string().nullable(),
    // The participant whom they follow. Their own view then says nothing new.
    leaderId: z.string().nullable(),
    // The card nearest to the middle of the window and its place on their canvas, while the cards have their
    // full height.
    middleCard: z
      .object({ name: z.string(), x: z.number(), y: z.number() })
      .nullable()
      .default(null),
    mode: z.enum(['comment', 'hand', 'interact', 'text']),
    screen: z.string(),
    state: z.string().nullable(),
    view: VIEW,
  })
  .transform(({ fullScreenCard, ...place }) => ({ ...place, fullViewCard: fullScreenCard }));

export type ParticipantPlace = z.infer<typeof PARTICIPANT_PLACE>;

// The place as the others get it.
export type SentPlace = z.input<typeof PARTICIPANT_PLACE>;

const CURSOR_PLACE = z.object({
  canvas: z.string(),
  // The page under the pointer. Its points are pixels of the page. All other points are on the canvas.
  page: z
    .object({ card: z.string(), height: z.number().positive(), width: z.number().positive() })
    .nullable(),
  viewport: SIZE_NAME,
});

export type CursorPlace = z.infer<typeof CURSOR_PLACE>;

export function readParticipantPlace(text: string | null): ParticipantPlace | null {
  return text === null ? null : readJson(PARTICIPANT_PLACE, text);
}

export function readCursorPlace(text: string): CursorPlace | null {
  return readJson(CURSOR_PLACE, text);
}
