# Soba

One board with every state of every page of your product, from its built Storybooks.

Soba needs a Storybook 10, Git and Node 26. How you build, and with which package manager, is your choice.

## On your computer

1. Install `@reyzai/soba` and `@reyzai/soba-bridge` in your project.
2. Add `@reyzai/soba-bridge` to `addons` in your `.storybook/main.ts`.
3. Name your Storybook in `soba.config.json`, in the root of your repository. `app` is the folder that has your
   `.storybook`:

   ```json
   {
     "$schema": "./node_modules/@reyzai/soba/config.schema.json",
     "storybooks": [{ "prefix": "web", "app": "." }]
   }
   ```

4. Run `soba start`. It builds your Storybook, prints the address of your board, and builds again after a change.

| Command | What it does |
| --- | --- |
| `soba start` | The board on your computer. It builds a Storybook again when its sources change |
| `soba share` | Publishes your git branch to the server of the team, and again after each change |
| `soba publish` | Uploads built Storybooks, for CI |
| `soba delete` | Deletes the board of a branch, for CI after the branch is merged or closed |
| `soba texts` | Takes the published texts of the board into the code |
| `soba check-flows` | Fails when a flow names a state that no story has |
| `soba link` | Lets a moved repository, or another address of it, publish to its project. A person runs it once |
| `soba mcp` | Gives an agent its tools. The agent starts it |

`soba start` keeps the newest builds in `node_modules/.cache/soba`, beside `soba.config.json`. The next start shows the
last one at once. When the sources changed since then, the terminal says so, and the new build shows when it is ready.

Soba turns off the telemetry of Storybook in the builds that it starts, unless you set `STORYBOOK_DISABLE_TELEMETRY` yourself.

### When a task runner builds your Storybook

`build` in `soba.config.json` names your own command. Soba sets the variable `SBCONFIG_OUTPUT_DIR` for it, and Storybook
writes the build into that folder. A task runner can hide the variable from its tasks. In Turborepo, add it to `env` of
the task that builds the Storybook:

```json
{ "tasks": { "storybook:build": { "env": ["SBCONFIG_OUTPUT_DIR"] } } }
```

Use `env`, and not `passThroughEnv`. Each build has another folder, so with `env` Turborepo runs it. With
`passThroughEnv` it can take an earlier build from its cache, and then writes nothing into the folder. Turborepo hides
`STORYBOOK_DISABLE_TELEMETRY` too, so name it in the same way.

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

1. Install [Wrangler](https://developers.cloudflare.com/workers/wrangler/). Copy
   `node_modules/@reyzai/soba/wrangler.example.jsonc` to `wrangler.jsonc`, in the root of your project.
2. Choose the hostname of your board. The Worker needs two: that one, such as `design.example.com`, and
   `pages.design.example.com` for the stories.
3. Make one self-hosted application in Cloudflare Access with both hostnames, and say who may enter. Turn `HttpOnly` on
   in its cookie settings. It is off by default, and without it the code of a story can read the token of the person who
   looks at it.
4. Make an R2 bucket: `wrangler r2 bucket create soba-stories`.
5. Write your values into `wrangler.jsonc`: the two hostnames, the bucket and the four variables. `ACCESS_AUDIENCE` is the
   audience tag of the Access application.
6. Put the address of the board into `soba.config.json`, as `address` in `server`. Add `project`, a short fixed ID such as
   `shop`, so the server can take [a second project](#several-projects-on-one-server) later.
7. Copy the client, and put your settings into the copy. Do it again before each deployment:

   ```sh
   rm -rf soba-client
   cp -R node_modules/@reyzai/soba/dist/client soba-client
   cp soba.config.json soba-client/
   ```

8. Run `wrangler deploy --no-bundle`. Then open the board, and sign in.

Publish only stories of people that you trust: the code of a story runs in the browser of each person who opens it.

**Keep the names after the first deployment.** The comments and the boards belong to the name of the Worker, the class
`Board` and the binding `BOARDS`. With another name, the server starts with empty boards.

Keep `server.js.map` beside `server.js`. Wrangler stops without it.

## Several projects on one server

Each repository names its own project in its `soba.config.json`:

```json
{
  "name": "Press kit",
  "project": "press-kit",
  "server": { "address": "https://design.example.com" },
  "storybooks": [{ "prefix": "web", "app": "." }],
  "symbol": "newspaper"
}
```

- The first publish of a new ID makes the project. Nobody sets anything up on the server.
- `project` never changes: another ID is another project. `name` and `symbol` can change.
- The languages, sizes and icons of a project come from this file, with each publish. The server needs no deployment.
- The project in the settings of the server itself is its **default project**. Its first publish fixes that. A later change
  of the settings of the server moves no board.
- Another repository with the same ID is refused. When a repository moved, a person runs `soba link` in it once.
- CI can know the repository by another address than your clone, such as a host alias of SSH. Run
  `git remote get-url origin` in CI, and then `soba link <that address>` on your computer.
- CI deletes the board of a merged or closed branch with `soba delete --board branch:<git branch>`, in a clone with
  `soba.config.json`. A server with several projects refuses a deletion that names no project, and one of another repository.
- Everybody who can sign in to the server, and each of its service tokens, can reach all its projects. The check of the
  repository prevents mistakes, and is no border between teams. Teams that do not trust each other need two servers.

### A server that has boards already

Its boards and comments keep their names and belong to the default project. Do these steps in this order:

1. Deploy the server from the new package. Add `project` only to the copy that you deploy,
   `soba-client/soba.config.json`. Do not add it to your repository yet: the commands of the older package refuse a
   `soba.config.json` with a field that they do not know. They go on to publish to the same boards.
2. In the repository of the product, update the package and add `project` to `soba.config.json`, in one change. Use the
   same ID. The next publish lands on the same boards, with their comments. A branch without this change goes on with the
   older package.
3. When your CI deletes boards with a request of its own, let it run `soba delete` instead.
4. Wait until each person and each open branch has the change of step 2.
5. Now add the second repository, with another `project`. From then on the server refuses a deletion that names no project.

When a repository gets the new package before the server, `soba publish` and `soba share` refuse and change nothing.

### Go back to the older package

1. Take the change of step 2 out of the repository, the package and `project` together. The older commands refuse
   `project`, and the newer ones refuse a server without it.
2. Run `wrangler rollback`. A version of a Worker
   [holds its code, its client files and its settings](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/),
   so the older `soba.config.json` of the server comes back too. It changes no board and no comment.

To deploy the older package by hand instead of step 2, first take `project` and `symbol` out of
`soba-client/soba.config.json`. The older server refuses both, and then its board does not open.

The default project works as before. The older board lists the boards of the other projects, but it cannot open them. The
server keeps them, and they open again with the newer package.

[The guide of the board](https://github.com/reyzai/soba/tree/main/apps/board#several-projects-on-one-server) holds the
rules, and how to change the default branch.

## Licence

MIT. `THIRD-PARTY-NOTICES.txt` lists the work of other people in this package.
