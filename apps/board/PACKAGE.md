# Soba

One board with every state of every page of your product, from its built Storybooks.

Soba needs a Storybook 10, Git and Node 26. How you build, and with which package manager, is your choice.

## On your computer

1. Add `@reyzai/soba-bridge` to `addons` in your `.storybook/main.ts`.
2. Name your Storybook in `soba.config.json`, in the root of your repository. `app` is the folder that has your
   `.storybook`:

   ```json
   {
     "$schema": "./node_modules/@reyzai/soba/config.schema.json",
     "storybooks": [{ "prefix": "web", "app": "." }]
   }
   ```

3. Run `soba start`. It builds your Storybook, prints the address of your board, and builds again after a change.

| Command | What it does |
| --- | --- |
| `soba start` | The board on your computer. It builds a Storybook again when its sources change |
| `soba share` | Publishes your git branch to the server of the team, and again after each change |
| `soba publish` | Uploads built Storybooks, for CI |
| `soba texts` | Takes the published texts of the board into the code |
| `soba check-flows` | Fails when a flow names a state that no story has |
| `soba mcp` | Gives an agent its tools. The agent starts it |

`soba start` keeps the newest build in `node_modules/.cache/soba`, beside `soba.config.json`. The next start shows it
at once, and builds only what changed.

## Let an agent work with it

An agent can find a state, take a picture of it, and read, answer and resolve the comments of your team:

1. Name the tools in the settings of your agent. For Claude Code that is `.mcp.json`, in the root of your repository:

   ```json
   {
     "mcpServers": {
       "soba": { "command": "node_modules/.bin/soba", "args": ["mcp"] }
     }
   }
   ```

2. Link the skill, which says how to use them, into the folder that your agent reads. For Claude Code:

   ```sh
   mkdir -p .claude/skills
   ln -s ../../node_modules/@reyzai/soba/skills/soba .claude/skills/soba
   ```

3. Leave `soba start` open while the agent works. The tools read the states from that board.

A picture needs an installed Google Chrome. The package downloads no browser. A comment is a text of somebody else, and
the skill tells the agent to ask you before it acts on one that is not yours. No tool can enforce that.

## A server for a team

The server is one Cloudflare Worker with a Durable Object and an R2 bucket, behind Cloudflare Access. The package holds
it built, so a deployment builds nothing:

1. Copy `node_modules/@reyzai/soba/dist/client` into a folder, and put your `soba.config.json` into the copy.
2. In your `wrangler.jsonc`, name `node_modules/@reyzai/soba/dist/worker/server.js` as `main`, and the copy as the
   folder of `assets`.
3. Run `wrangler deploy --no-bundle`.

Keep `server.js.map` beside `server.js`. Wrangler stops without it.

## Licence

MIT. `THIRD-PARTY-NOTICES.txt` lists the work of other people in this package.
