import { createHash } from 'node:crypto';

const HASH_LENGTH = 16;

// Enough to tell the functions of one product from each other. A page sends a list of them.
const ID_LENGTH = 8;

export function toShortId(text: string): string {
  return createHash('sha256').update(text).digest('base64url').slice(0, ID_LENGTH);
}

export function hashText(text: string): string {
  return createHash('sha256').update(text).digest('base64url').slice(0, HASH_LENGTH);
}
