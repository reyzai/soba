# Set up Soba in a project

Soba needs three things: a Storybook that builds, the addon of Soba in it, and a `soba.config.json`.

Soba brings no tool of its own choice into a project. Look first at what the project has: its package manager, how it
builds the Storybook, how it mocks the network, and how it holds its texts. Use that, and add nothing beside it.

## What is true today

Soba has no release. No package of it is published, and no `soba` command is installed. It runs from a clone of its
repository. So a project outside that clone cannot install `@soba/bridge` yet. When the person wants Soba in such a
project, say this first, and ask how to go on. A Storybook inside the clone, such as `examples/shop`, works today.

## Steps

1. **Storybook.** Find `.storybook/main.*`. Soba needs Storybook 10. When the project has no Storybook, stop and ask:
   it is a choice of the team, and `storybook skills setup` holds the way.
2. **Addon.** Add `'@soba/bridge'` to `addons` in `.storybook/main.*`. It takes no option.
3. **Theme and language.** The stories read the globals `theme` (`light` or `dark`) and `locale` in the preview. When the
   project calls them by other names, map these two to them.
4. **Settings.** Write `soba.config.json` at the root of the project. Its `$schema` names the JSON Schema with each field,
   its meaning and its default: `packages/config/config.schema.json` of the Soba repository. Read that file now, because
   the fields can change. Only `storybooks` is necessary. Write a field only when its default is wrong for the project.
5. **Commands.** Each command that `commands` names must be a script that the project has. The tools show these to
   people.
6. **Start.** Build the Storybook, and run the command in `commands.start` in the background. It prints its address.
7. **Check.** Done when `search_board` without a query lists each page of the Storybook, and `take_screenshot` of one
   state has no error.

Then tell the person what the board does not have yet: missing states ([states.md](states.md)), flows
([flows.md](flows.md)), and a server for the team.

## When it does not work

| You see | Cause and next step |
| --- | --- |
| "No board of … runs" | The tools look at the ports 6013 to 6022 for the board of this folder. Another worktree has its own board, so start one here. When the board runs at another port, the person starts the agent with `SOBA_PORT=<port>` |
| `missingStorybooks` in an answer | These Storybooks have no build. Build them. Until then their states are not on the board, and they are not gone |
| A state with no picture after 20 seconds | The addon is not in this Storybook, or the board shows an old build. Build again |
| A picture with an error about the network | The mock of the story did not start. A service worker of a mock must load from the folder of the Storybook, not from the root of the address |
| `soba.config.json has a wrong setting` | The message names the field. Compare it with the schema |
| "You are not signed in" | [share.md](share.md) |

## A server for a team

Comments, live boards and published texts need one. It is a Worker in the Cloudflare account of the team, with
Cloudflare Access in front of it. It costs a decision and an account, so the person sets it up.
`apps/board/README.md` of the Soba repository says how.
