# Commands of a person and of CI

> They upload built Storybooks to a board, and take the new texts of a board into the code.

Node runs it as TypeScript. It needs no build step.

## Share a branch

`bun run share`, at the root of the repo, runs `share.ts`. It builds the Storybooks of
`soba.config.json` into a temporary folder, publishes them to the live board of the person and the
branch, and does so again after each change. `--server <address>` takes the place of the server in that file.

It takes one hash of the sources of each Storybook, from the hashes that Git keeps of its files. So a commit, or a
change outside of the sources, starts no build. It needs `cloudflared` and `git` on the path, and the program in `build`.

## Take the published texts into the code

`bun run texts`, at the root of the repo, runs `publish-texts.ts`. It opens a pull request with
the published texts of the first board, or adds them to the one that is still open. It needs
`cloudflared` and `git` on the path, and it uses the sign-in and the git name of the person. For the pull request it
needs `gh`, the program of GitHub.
`texts` in `soba.config.json` holds its settings.

- It works in a git worktree of its own, so your branch and your unsaved work stay as they are.
- It installs the packages there, when the settings name an `install`, and runs every git hook of the repo. When
  the install fails, it changes no text and no pull request, and prints the `installHint` of the settings.
- It writes only into the message folders of the settings, and it follows no link out of them.
- It replaces a text only where the file still has the text that the person saw. It prints each text
  that it left out, and the rest goes on.
- It keeps what a review changed on the branch of an open pull request.
- Without an open pull request it starts from the newest default branch. It then replaces what a merged or
  closed pull request left on `soba/texts`.

Without `gh`, the command pushes the branch `soba/texts` and says how to go on. A person then opens the pull
request, also on another service than GitHub. The next run waits until that branch is merged or deleted, because the
command cannot see a pull request there.

The command tells the board what happened to each text. The board links a text to its pull request, or
shows why the command left it out. A text ends on the board when a new version holds it. When a review
corrected it, the new version has a text that nobody published on the board. Both then stay on the list until
a person drops the one of the board.

The rest of this page is about the command that uploads a Storybook, which CI runs.

## Command

```bash
bun run --filter @soba/board publish:stories --server https://<host> [--board <name>] [--watch] <prefix>=<folder>...
```

| Input | What it holds |
| --- | --- |
| `--server` | The address of the board, without `pages.`. It starts with `https://`, except for a server on this computer |
| `--board` | `branch:<git branch>`, for CI. Without it, a person publishes to their live board of the git branch of the folder. The name of their live board of another branch is refused |
| `--watch` | Publishes now, and again after each build |
| `<prefix>=<folder>` | A built Storybook, and the first part of its path on the board. A folder is relative to `apps/board` |

For CI, the client also sends the commit that is checked out in the folder. The board shows it in the settings.

A run that publishes nothing ends with the exit code 1 and one line that tells why.

## Sign-in

- A person runs `cloudflared access login https://<host>` once per session of Cloudflare Access.
- CI sets `CF_ACCESS_CLIENT_ID` and `CF_ACCESS_CLIENT_SECRET` to a service token of Access.

## Builds

The client learns of a new build from the time of `iframe.html`. When the files change during an
upload, it publishes nothing. In the watch mode, the next build starts a new upload.

The client cannot see that a folder is half-written when nothing changes in it. So build into a
second folder, and put it in place with a rename:

```bash
storybook build -o storybook-next
[ ! -d storybook-static ] || mv storybook-static storybook-old
mv storybook-next storybook-static
rm -rf storybook-old
```

A story that mocks the network with MSW registers its worker script from its own folder. The default
address of MSW is the root of the origin, where a board has no file:

```ts
const started = worker.start({ serviceWorker: { url: './mockServiceWorker.js' } });

const preview: Preview = {
  loaders: [
    async () => {
      await started;
    },
  ],
};
```

The loader is necessary. The board opens the next page when a story ends its load. In Safari, a page that
opens while the browser still activates the worker can wait for it without an end.
