const LIST_FORMAT = new Intl.ListFormat('en');

// Joins the words as in a sentence: `Ada, Bora, and Cem`.
export function formatList(words: readonly string[]): string {
  return LIST_FORMAT.format(words);
}
