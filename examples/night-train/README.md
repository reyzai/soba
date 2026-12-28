# @soba/night-train

> Dormer, a booking app for sleeper trains. It exists only to show Soba with a product.

It has nine pages with 26 states, three flows and three languages. The light look is the morning of the arrival, and
the dark look is the night of the journey. The trains, the people and the prices are invented. Nothing here is sold,
and no page talks to a server.

- A story in `src/pages` shows one state of a page.
- `src/landscapes` holds the views from the train as SVG. `landscapes.css` holds their colors, for the day and the
  night.
- `.storybook/flows.json` holds the flows.
- `messages` holds the texts as plain JSON, and `src/messages.ts` reads them. `.storybook/preview.tsx` marks each
  text, so a person can change it on the board.

`bun run example` from the root of the repo builds its Storybook, and `bun run start` shows it on a board.

The typeface is [Familjen Grotesk](https://github.com/Familjen/Familjen-Grotesk), under the SIL Open Font License. It
comes from the package `@fontsource-variable/familjen-grotesk`.
