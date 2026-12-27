import { MIRROR_EVENT } from '@soba/bridge';
import { z } from 'zod';

import { SIZE_NAME } from './view.ts';

// The server closes the connection of a board that sends a larger frame.
const MAX_FRAME_BYTES = 4_194_304;

const MIRROR_FRAME = z.object({
  // The names of the canvas and the card whose page the event belongs to.
  canvas: z.string(),
  card: z.string(),
  event: MIRROR_EVENT,
  viewport: SIZE_NAME,
});

// One event of a page for the followers of its person. The server relays it unread.
export type MirrorFrame = z.infer<typeof MIRROR_FRAME>;

export type MirroredPage = Omit<MirrorFrame, 'event'>;

export function toMirrorKey({ canvas, card, viewport }: MirroredPage): string {
  return JSON.stringify([canvas, card, viewport]);
}

// Undefined for a page that is too large to send.
export function writeMirrorFrame(frame: MirrorFrame): Uint8Array<ArrayBuffer> | undefined {
  const bytes = new TextEncoder().encode(JSON.stringify(frame));

  return bytes.byteLength > MAX_FRAME_BYTES ? undefined : bytes;
}

// Another person's board wrote the bytes, so a frame that breaks the schema goes nowhere.
export function readMirrorFrame(bytes: ArrayBuffer): MirrorFrame | undefined {
  try {
    return MIRROR_FRAME.parse(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return undefined;
  }
}
