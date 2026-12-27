# @soba/avatar-palette

> The avatar palettes, and the pick of one palette from an id.

It holds the colours of the drawn avatar and the rule that picks them from a seed. `@soba/ui` draws the avatar
with them.

## Usage

```ts
import { pickAvatarPalette } from '@soba/avatar-palette';

const [from, via, , to] = pickAvatarPalette(user.id);
```

| Export | What it gives you |
| --- | --- |
| `pickAvatarPalette` | The four colours of the seed's palette, darkest first |

- The hue is the first 4 bytes of the SHA-256 of the whole seed, as an unsigned big-endian
  integer, modulo 360.
- Each hue has a row of four colours in `src/palettes.gen.ts`: OKLCH hue −30°, 0°, +25° and +50°,
  L 0.78, 0.84, 0.88 and 0.92, C 0.13, with chroma lowered to fit sRGB.
- `codegen` writes the 360 rows with culori, from `scripts/generate-avatar-palettes.ts`. Change the
  script, never the table. The table is in git, so each browser reads the same colours.

## Commands

Run each one from the repo root.

| Command | What it does |
| --- | --- |
| `bun run --filter @soba/avatar-palette codegen` | Writes the table from the script |

## Caveats

> [!IMPORTANT]
> A change of the hash, the stops or the table changes every avatar.

| Package | Job | Gap | Mitigation |
| --- | --- | --- | --- |
| `@noble/hashes` | A synchronous SHA-256 for the render | Version 2 is ESM only. | Every consumer is ESM. SHA-256 output never changes, so a bump cannot change an avatar. |
| `culori` 4.0.2, exact, dev only | OKLCH to sRGB with the chroma lowered, at build time | A release can change the gamut search and so the table. It ships no types. | The exact pin and the diff of the table. `@types/culori` holds the types. |

## Links

- [`@soba/ui`](../ui) draws the avatar with these colours
