// The controls, the signs that nobody sees, and the ones that turn the direction of a text.
const UNSEEN_SIGN = /[\p{C}\p{Zl}\p{Zp}]/gu;

export function toShownText(text: string): string {
  return text.normalize('NFC').replaceAll(/\s+/gu, ' ').replaceAll(UNSEEN_SIGN, '').trim();
}
