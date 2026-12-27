# @soba/shop

> A small online shop. It exists only to show Soba with a product.

It has six pages with 14 states, one flow, two languages, and a light and a dark look. Nothing here is sold, and
no page talks to a server.

- A story in `src/pages` shows one state of a page.
- `.storybook/flows.json` holds the flow.
- `messages` holds the texts as plain JSON, and `src/messages.ts` reads them. `.storybook/preview.tsx` marks each
  text, so a person can change it on the board.

`bun run example` from the root of the repo builds its Storybook, and `bun run start` shows it on a board.
