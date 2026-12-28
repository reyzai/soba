# Rules for agents in this repository

Soba is a macOS app and a server for teams. It shows every state of every page of a product on one board, live, from
the Storybooks of the product. `apps/board/README.md` holds what it does, and `apps/board/GLOSSARY.md` its terms.

## Commands

| Job | Command |
| --- | --- |
| Install the packages, and the git hooks | `bun install` |
| Check everything except Rust | `bun run verify` |
| Check without the tests | `bun run verify:static` |
| Check quickly: format, lint, types | `bun run verify:quick` |
| Check the Mac app's Rust code | `bun run verify:rust` |
| Fix lint and format | `bun run fix` |
| Start the board with the example shop | `bun run start` |
| Work on the code of the board, with a fast reload | `bun run dev` |
| Build the two packages of a release into `dist/` | `bun run pack` |
| Open the pull request of a release. Only a person does it: [`docs/release.md`](docs/release.md) | `bun run release` |
| Apply the settings of the repository on GitHub, also only a person | `bun run settings` |
| Start the board as a team has it, on the real Worker | `bun run start:worker` |
| Start the Mac app | `bun run --filter @soba/desktop start` |

A commit runs `verify:quick`, and a push runs `verify:static`. So do not run them yourself before. No hook runs a test:
CI runs them all for each pull request. While you work, run only the tests of what you change: `bun test <file>` in the
folder of the package.

`.github/workflows/ci.yml` runs `verify` and `test:browser` on each pull request and on `main`. It runs `verify:rust` and
builds the Mac app when a file of the app changed. The job `changes` lists those files, so add a new input there.
`release-build.yml` builds a whole release without a secret when a pull request changes a part of the release.

The title of a pull request becomes a line of the changelog and sets the next version, so write it as a Conventional
Commit for a reader of the changelog. Do not edit `CHANGELOG.md` or a `version` by hand.

## Where things go

| Folder | What it holds |
| --- | --- |
| `apps/board/src` | The board in the browser engine of the app: React, React Flow, Tailwind |
| `apps/board/server` | The Cloudflare Worker, with one Durable Object for each board |
| `apps/board/share` | The commands of a person and of CI |
| `apps/board/dev` | The server on one computer, with people to sign in as |
| `apps/desktop` | The Mac app. `src` is its start page, and `src-tauri` is Rust |
| `docs` | How a person makes a release, and the settings on GitHub |
| `examples/shop` | A product with six pages, for the tests, the board on your computer and the pictures |
| `skills/soba` | The skill that teaches an agent to use Soba. `.claude-plugin`, `plugin.json` and `mcp.json` make the repo a plugin |
| `packages/bridge` | The messages between the board and a page in its frame. It is a Storybook addon |
| `packages/config` | The schema of `soba.config.json` |
| `packages/notices` | The licences of the code of others in a release. The build stops at an unknown one |
| `packages/ui`, `packages/theme` | The components, and the look that the board and the start page share |

- A package never imports an app. The linter checks it.
- A file that names a team, a host, a product or a Storybook is `soba.config.json`, a test or the example. The
  exceptions name the maker of Soba, or where its releases are: `LICENSE`, `apps/desktop/src-tauri/Credits.html`,
  `apps/desktop/src-tauri/tauri.release.conf.json`, `apps/desktop/src-tauri/src/agent_plugin.rs`, `scripts/pack.ts` and
  `docs/release.md`.
- Everything that somebody can choose goes into `soba.config.json`, with a default in `packages/config`.

## Use what exists

Look in this order: a Bun built-in or a `node:` module, then a maintained package with a license that allows a public
repo, then our own code. Pin the exact version. A component comes from shadcn/ui, Base UI or the free part of ReUI. Add
its notice to `packages/ui/third-party-notices.json`. [`packages/notices`](packages/notices) finds the notice of every
other part.

## Code

- Every lint rule is an error. Do not turn off a rule to make code pass.
- A function starts with a verb. A name uses the word of the glossary, or the term that the industry uses most.
- A comment says only what the code cannot show.
- The icons are SF Symbols, which macOS draws while the app runs. Apple allows them only on its own platforms, so no file
  of the repo holds one. A new symbol of the board goes into `apps/desktop/src-tauri/src/symbols.rs`.
- A page in a frame is untrusted. The board checks each message from it, and it alone talks to the server.

## Tests

- Test behaviour through a public entry: a component on a page, a request to the Worker, a command. If a refactoring
  breaks a test, the test is wrong.
- Use real files, real processes and the real Worker. Answer the network with MSW. Module mocks are forbidden.
- A test lives beside the thing that it tests.

| Kind | Runner | Command |
| --- | --- | --- |
| `*.test.ts`, `*.test.tsx` | Bun with happy-dom. The rule tester of Oxlint needs Node, so `oxlint-plugin-anti-slop` has Vitest | `bun run test` |
| `test/worker/*.test.ts` | Vitest in workerd | `bun run test:worker` |
| `*.process.test.ts` | Vitest on Node | `bun run test:process` |
| `test/browser/*.test.tsx` | Vitest in Chromium, for what only a real layout shows | `bun run test:browser` |

## Text

Write short sentences with simple words, in the active voice. Do not use em dashes or emojis. The app is only for
macOS, so do not write for other systems.
