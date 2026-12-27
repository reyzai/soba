import { sha256 } from '@noble/hashes/sha2.js';
import { utf8ToBytes } from '@noble/hashes/utils.js';

import { PALETTES_BY_HUE } from './palettes.gen.ts';

/*
 * The hue reads the first 4 bytes of the SHA-256 of the whole seed. A UUIDv7 starts with the
 * sign-up time, so its first characters are alike for people who sign up on one day.
 */
export function pickAvatarPalette(seed: string): string[] {
  const digest = sha256(utf8ToBytes(seed));
  const hue = new DataView(digest.buffer, digest.byteOffset).getUint32(0) % PALETTES_BY_HUE.length;

  return [...(PALETTES_BY_HUE[hue] ?? [])];
}
