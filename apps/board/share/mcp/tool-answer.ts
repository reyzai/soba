import type { CallToolResult } from '@modelcontextprotocol/server';

// An answer has at most 25,000 characters. The rest is room for the fields around the list.
const MAX_LIST_LENGTH = 24_000;

// The first items that fit into one answer. The first one is always there.
export function takeFirstItems<Item>(items: readonly Item[], maxCount: number): readonly Item[] {
  let length = 0;

  const end = items.findIndex((item, index) => {
    length += JSON.stringify(item).length + 1;

    return index === maxCount || (index > 0 && length > MAX_LIST_LENGTH);
  });

  return end === -1 ? items : items.slice(0, end);
}

export function toAnswer(text: string): CallToolResult {
  return { content: [{ text, type: 'text' }] };
}
