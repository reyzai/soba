// A badge on an icon has room for one digit.
const MAX_SHOWN_COUNT = 9;

export function toShownCount(count: number): string {
  return count > MAX_SHOWN_COUNT ? `${MAX_SHOWN_COUNT}+` : String(count);
}
