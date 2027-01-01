# Set up Soba in a project

Soba needs two things: a Storybook that builds, and a `soba.config.json`. The commands put the addon of Soba into each build
by themselves.

Soba brings no tool of its own choice into a project. Look first at what the project has: its package manager, how it
builds the Storybook, how it mocks the network, and how it holds its texts. Use that, and add nothing beside it.

## The packages

Install no package of Soba. `npx -y @reyzai/soba@latest` brings the newest one each time. A project that has `@reyzai/soba` or
`@reyzai/soba-bridge` already goes on to work. From 0.6.0 on, its versions need no update.

When `devEngines.packageManager` in the `package.json` of the root names only another package manager, `npx` stops with
`EBADDEVENGINES`. Write `pnpm dlx`, `yarn dlx` or `bunx` in place of `npx -y` in each command here, also in the settings of
the MCP server and in CI. The defaults of `commands` do it by themselves.

Only two projects need `@reyzai/soba-bridge` in `addons` of `.storybook/main.*`: one that marks its texts for the Text mode
([texts](https://github.com/reyzai/soba/tree/main/packages/bridge#the-message-of-a-text)), and one that publishes a Storybook
which something else than Soba built.

## Steps

1. **Storybook.** Find `.storybook/main.*`. Soba needs Storybook 10. When the project has no Storybook, stop and ask:
   it is a choice of the team, and `storybook skills setup` holds the way.
2. **Theme and language.** The stories read the globals `theme` (`light` or `dark`) and `locale` in the preview. When the
   project calls them by other names, map these two to them.
3. **Settings.** Write `soba.config.json` at the root of the project. Its `$schema` names the JSON Schema with each field,
   its meaning and its default: `https://unpkg.com/@reyzai/soba/config.schema.json`, or `packages/config/config.schema.json`
   in the clone. Read that file now, because the fields can change. Only `storybooks` is necessary. Write a field only when its default is wrong for the project.
   In each Storybook, `app` is the folder with the `.storybook`. `prefix` is a short name that you choose, such as `web`.
   The ID of each of its states starts with it, so each Storybook needs another one, and it does not change later.
   `routes` names the page of the board for each path that the links of the pages have, such as `"/orders/:id": "Shop / Order"`.
   Read the paths from the router of the project. Without them, a link on the board leads nowhere.
   When a task runner such as Turborepo runs the `build`, it must give `SBCONFIG_OUTPUT_DIR` to its task. Turborepo needs the
   name in `env` of the task.
4. **Commands.** `commands` says what the board and the tools tell a person to run. Its defaults start with `npx -y @reyzai/soba@latest`, such as
   `npx -y @reyzai/soba@latest start`, which runs the newest version. Write other ones only when the project has scripts of its
   own for them. Never write `npx soba`: that package on npm belongs to somebody else.
5. **Start.** Run the command in `commands.start` in the background, and leave it open. It prints its address, and
   builds each Storybook with the `build` of its settings, now and after each change of its sources.
6. **Tools.** When `search_board` is among your tools, go on. When it is not, add an MCP server `soba` to the settings of
   your agent, with the command `npx` and the arguments `-y @reyzai/soba@latest mcp`. For Claude Code, that is `.mcp.json` at the
   root of the project. "Let an agent work with it" in the `README.md` of `@reyzai/soba` holds the file. With the Mac app, the
   person can press "Install" in Settings, under "Agents", in place of that. An agent reads its MCP servers when it starts,
   so ask the person for a new session, and do step 7 there.
7. **Check.** Done when `search_board` without a query lists each page of the Storybook, and `take_screenshot` of one
   state has no error.

Then tell the person what the board does not have yet: missing states ([states.md](states.md)), flows
([flows.md](flows.md)), and a server for the team.

## When it does not work

| You see | Cause and next step |
| --- | --- |
| "No board of … runs" | The tools look at the ports 6013 to 6022 for the board of this folder. Another worktree has its own board, so start one here. When the board runs at another port, the person starts the agent with `SOBA_PORT=<port>` |
| `missingStorybooks` in an answer | These Storybooks have no build. The first one still runs, or it failed: read the output of the board. When it names `SBCONFIG_OUTPUT_DIR`, see step 3. Until then their states are not on the board, and they are not gone |
| A state with no picture after 20 seconds | The board shows an old build, or the `build` runs Storybook with Bun or a Node before 22.15, so it has no addon. Build again with Node |
| A picture with an error about the network | The mock of the story did not start. A service worker of a mock must load from the folder of the Storybook, not from the root of the address |
| `soba.config.json has a wrong setting` | The message names the field. Compare it with the schema. When the schema has it, the command is older than the settings: start it with `@latest` |
| "You are not signed in" | [share.md](share.md) |

## A server for a team

The comments of a team, live boards and published texts need one. A person alone comments on the board of their computer. It is a Worker in the Cloudflare account of the team, with
Cloudflare Access in front of it. `npx -y @reyzai/soba@latest setup` makes it.

It costs a decision and an account, so the person runs it. Do not run `npx -y @reyzai/soba@latest setup` or `npx -y @reyzai/soba@latest deploy` yourself, and never ask
for the API token in the chat. Do this:

1. Ask for the hostname, such as `design.example.com`, and for the email domain of the team.
2. Say what the person needs: a Cloudflare account, a payment method for it, and the sign-in at the company where the domain
   was bought. Only a Super Administrator of the account, or a member with the role API Token Provisioning, can make the API
   token. The command lists everything else that is missing, with the links, and waits for the person.
3. Give the command:
   `npx -y @reyzai/soba@latest setup --server https://<host> --allow <email domain>`. It shows its plan and asks before it changes anything.
4. When the person says that it is ready, check that `soba.config.json` has `server`, and say to commit it.
5. Offer the step for CI and the workflow of "Keep the server up to date" from the guide. The workflow gives the server each new
   version by itself. The person puts the token into the secrets.

The section "A server for a team" in the `README.md` of `@reyzai/soba` holds the costs, CI and how to remove a server.
`apps/board/PACKAGE.md` in the clone is the same file.

One server holds several projects. When the team has a server already, a new repository needs no `npx -y @reyzai/soba@latest setup`. It needs two
fields in its `soba.config.json`: `server`, with the address, and `project`, a new short ID. Ask the person for the ID,
because it never changes. "Several projects on one server" in the same `README.md` holds the rules, and the order of the
steps for a server that has boards already.
