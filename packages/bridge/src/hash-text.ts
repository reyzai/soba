import { createHash } from 'node:crypto';

const HASH_LENGTH = 16;

export function hashText(text: string): string {
  return createHash('sha256').update(text).digest('base64url').slice(0, HASH_LENGTH);
}
