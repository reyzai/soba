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

4. Run `npx @reyzai/soba start`. It builds your Storybook, prints the address of your board, and builds again after a change.

| Command | What it does |
| --- | --- |
| `npx @reyzai/soba start` | The board on your computer. It builds a Storybook again when its sources change |
| `npx @reyzai/soba share` | Publishes your git branch to the server of the team, and again after each change |
| `npx @reyzai/soba publish` | Uploads built Storybooks, for CI |
| `npx @reyzai/soba delete` | Deletes the board of a branch, for CI after the branch is merged or closed |
| `npx @reyzai/soba texts` | Takes the published texts of the board into the code |
| `npx @reyzai/soba check-flows` | Fails when a flow names a state that no story has |
| `npx @reyzai/soba link` | Lets a moved repository, or another address of it, publish to its project. A person runs it once |
| `npx @reyzai/soba mcp` | Gives an agent its tools. The agent starts it |
| `npx @reyzai/soba setup` | Makes the server of the team in your Cloudflare account |
| `npx @reyzai/soba deploy` | Brings this version of Soba and your settings to the server of the team |

`npx @reyzai/soba <command> --help` shows the options of a command.

`npx` comes with Node.js, and takes the package that you installed in your project. Write the whole name: `soba` alone is
another package on npm, of somebody else. The package manager of your project can start the same command, such as
`pnpm exec soba start`. `commands` in `soba.config.json` holds what the board tells people to run.

`npx @reyzai/soba start` keeps the newest builds in `node_modules/.cache/soba`, beside `soba.config.json`. The next start shows the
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

An agent can find a state, take a picture of it, and read, answer and resolve your comments and those of your team:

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

3. Leave `npx @reyzai/soba start` open while the agent works. The tools read the states from that board.

You can comment on that board too, without a server. Such a comment stays on your computer. It is for work that nobody else
sees yet, or for a project without a server. With a server, the board of the team is the place for feedback. The agent takes
the comments on your computer first, when one of them is open. Its answer names the board, and you can ask for the other one.

In the Mac app, you can also mention `@udon`, `@claude` or `@codex` in a comment. Your agent then works in your checkout and
answers in the thread. [The page of Soba](https://github.com/reyzai/soba#mention-an-agent-in-a-comment) says what it may do.

A picture needs an installed Google Chrome. The package downloads no browser. A comment is a text of somebody else, and
the skill tells the agent to ask you before it acts on one that is not yours. No tool can enforce that.

## A server for a team

The server is one Cloudflare Worker with a Durable Object and an R2 bucket, behind Cloudflare Access. One person of the
team makes it once, with one command. It stands in your own Cloudflare account, and no part of it is at Soba.

### What you need

| What | Why |
| --- | --- |
| A Cloudflare account. [Signing up](https://dash.cloudflare.com/sign-up) is free | The server stands in it. You need the role Super Administrator or API Token Provisioning, which the person who signs up has |
| A payment method for this account | Cloudflare asks for one before it turns on Zero Trust and R2, also when you pay nothing |
| A domain, and the sign-in at the company where you bought it | The server gets a hostname on it. A domain that is new at Cloudflare needs other nameservers, and that can take up to 24 hours |

You need not prepare anything else. The command looks at the account and lists every part that is missing, with the link and
what to do there.

### Make the server

1. Choose a hostname on your domain, such as `design.example.com`. The server takes a second one for the stories:
   `pages.design.example.com`. Everybody can read both names in the public certificate logs, so put no secret into them.
2. Run this command in your project, with the email domain of your team:

   ```sh
   npx @reyzai/soba setup --server https://design.example.com --allow example.com
   ```

3. Open the link that it prints. It selects the rights. Press "Review token" and "Create token", and paste the token into
   the terminal.
4. When a part is missing, do what the list says in your browser, and press Enter. The command looks again. It keeps the
   token until it ends.
5. Read the plan, and answer `y`.
6. Commit `soba.config.json`, and send the address to your team.

- A token of the wrong account changes nothing. The command names the account when Cloudflare tells it, and takes
  another token in the same run.
- Cloudflare takes no Worker without a `workers.dev` subdomain. When the account has none, the plan names the one that the
  command makes. You turn on Zero Trust and R2 yourself, because you choose a plan and give a payment method there.
- Without a terminal, such as in CI, the command prints the list once and ends with an error.
- At the end, the command asks both hostnames as a stranger. When this computer does not reach them, it asks
  `cloudflare-dns.com` for their public address and checks the server there. So it can say that the server is ready, and that
  only your computer still has an old address.
- `--allow` takes an email domain or one address. Give it again for more. The next run with `--allow` replaces the list.
  A public mail domain such as `gmail.com` is refused, because everybody can get an address there.
- A person signs in with a code from an email of Cloudflare. You can add Google, Okta or another login in the Zero Trust
  dashboard, under "Integrations", "Identity providers".
- This login method, One-time PIN, is for the whole Cloudflare account. Each Access application that names no login methods
  offers it too. When one of them has a rule such as "Everyone", the command stops and names it, because the new login would
  open it to each person with an email address.
- The command can stop at any time. Run it again, and it goes on where it stopped. A run with nothing to do changes nothing.
- Until Cloudflare Access guards both hostnames, neither of them exists. Access stands in front of the server, and the
  Worker checks each sign-in again.
- You can change the policies, the application and the Worker in the dashboard, such as a required country or a limit.
  A later run keeps that. It stops with the reason at a rule that it cannot keep, and at one that lets strangers in: a
  public mail domain, everyone, a country, a login method, a wide network or the action Bypass. An IP list and an email list
  are yours to check, because the command does not read them.
- The command deletes nothing. It stops at a Worker, a bucket, a hostname or an Access application with the same name that
  is not its own. It also stops at a Worker route that covers a hostname, such as `*.example.com/*`, because Cloudflare asks
  a route first.
- One server holds several projects. Add a `project` to `soba.config.json` before you make the server, such as
  `"project": "shop"`. [Several projects on one server](#several-projects-on-one-server) says what it does.
- `npx @reyzai/soba deploy` makes the same checks of the account before it changes anything, also of a bucket that somebody made public.
- The API token stays in the memory of the command. Delete it at Cloudflare when the server is ready.

### Sign in from the terminal

`npx @reyzai/soba share`, `npx @reyzai/soba texts`, `npx @reyzai/soba link` and the comments of your team in the tools of an agent need
`cloudflared` 2026.8.0 or later, the program of Cloudflare for a sign-in. Each person installs it once:

```sh
brew install cloudflared
```

[Cloudflare has it for other computers too](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/).
`cloudflared --version` prints your version. The command opens the page for the sign-in itself. An agent cannot, so it tells you
what to run: `cloudflared access login https://design.example.com`.

When `CF_ACCESS_CLIENT_ID` and `CF_ACCESS_CLIENT_SECRET` are both in your shell, each command and the tools of your agent
sign in as CI, also while you are signed in yourself. An answer to a comment then comes from "CI" and not from you, and
`npx @reyzai/soba share` stops, because CI has no live board. So leave both in the secrets of your CI. To take them out of a
shell, run `unset CF_ACCESS_CLIENT_ID CF_ACCESS_CLIENT_SECRET`.

An older version can give your sign-in to a website that only says that it is your server. Soba asks Cloudflare Access who
guards both hostnames of the address, and sends no sign-in when the signed answer names another server.

Publish only stories of people that you trust: the code of a story runs in the browser of each person who opens it.

### Publish from CI

`npx @reyzai/soba setup` makes a service token for CI. When you are signed in to GitHub with `gh`, its two values go into the secrets
of your repository. When secrets with these names are there already, the plan says that it replaces them. With
`--print-secret` the command prints the values once in place of that, for another CI. The token ends after one year. This
step of GitHub Actions publishes a built Storybook:

```yaml
- run: npx @reyzai/soba publish --server https://design.example.com --board "branch:$GITHUB_REF_NAME" web=storybook-static
  env:
    CF_ACCESS_CLIENT_ID: ${{ secrets.CF_ACCESS_CLIENT_ID }}
    CF_ACCESS_CLIENT_SECRET: ${{ secrets.CF_ACCESS_CLIENT_SECRET }}
```

Run it on a `push` to a branch that only your team can change, or on a `pull_request` of the same repository, with
`$GITHUB_HEAD_REF` as the branch. Never run it on `pull_request_target` with the code of the pull request, and keep "Send
secrets to workflows from pull requests" off for the forks of a private repository: that code could read the secrets.

### Bring a new version to the server

Install the new version of `@reyzai/soba`, and run `npx @reyzai/soba deploy`. Run it too after a change of `soba.config.json`, because
the server shows the sizes, the languages and the name in it. It changes only the Worker, and asks nothing but the API
token. In CI, put a token into the variable `CLOUDFLARE_API_TOKEN`. `npx @reyzai/soba deploy` prints a link with its rights when the
variable is missing or empty. They are fewer than those of `npx @reyzai/soba setup`.

The server belongs to the `project` that published to it first. Run `npx @reyzai/soba deploy` in the repository of that project. In
another one it stops, because that project needs only `npx @reyzai/soba share` and `npx @reyzai/soba publish`.

Both commands need npm, which comes with Node.js. It puts Wrangler, the tool of Cloudflare for a deployment, into
`~/.cache/soba`. That takes about 300 MB, and you can delete the folder at any time.

### What it costs

Soba costs nothing. Cloudflare has free amounts, and these are its prices from 28 December 2026:

| Part | Free | Above it |
| --- | --- | --- |
| [Zero Trust](https://developers.cloudflare.com/cloudflare-one/setup/) | 50 people, on the Free plan | A paid plan for each person |
| [Workers](https://developers.cloudflare.com/workers/platform/pricing/) | 100,000 requests a day, with 10 ms of processor time each | The Paid plan, from $5 a month, with 10 million requests |
| [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/) | 100,000 requests a day, 13,000 GB-s a day and 5 GB | On the Paid plan: 1 million requests, 400,000 GB-s and 5 GB are included |
| [R2](https://developers.cloudflare.com/r2/pricing/) | 10 GB, 1 million writes and 10 million reads a month | $0.015 for a GB and month, and $0.0185 from January 2027 |

On the Free plan of Workers, the server stops at the limit of a day, and answers again on the next one.

### Remove the server

This deletes every board and comment. Keep the order, so no part ever stands open:

1. **Hostnames.** In "Workers & Pages", open the Worker, then "Domains". Remove both hostnames.
2. **Worker.** Delete it at the foot of the same page. The boards and the comments go with it.
3. **Bucket.** [Empty the bucket and delete it](https://developers.cloudflare.com/r2/buckets/delete-buckets/).
4. **Access.** In the Zero Trust dashboard, delete the application, then its two policies, then its service token.
5. **The rest.** Delete the two certificates under "SSL/TLS", "Edge Certificates". Delete the two secrets of your CI, the
   API token, and `server` in `soba.config.json`.

Everything of the server has its hostname in its name: `soba-design-example-com` or `Soba design.example.com`.

### Without the command

You can make each part by hand, and give it a name of your own. `npx @reyzai/soba deploy` then finds the Worker by its hostname:

1. Make one self-hosted application in Cloudflare Access with both hostnames, and say who may enter. Then set its
   [cookies](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/):

   | Setting | Value | Why |
   | --- | --- | --- |
   | HTTP Only | On. It is off by default | Without it, the code of a story can read the token of the person who looks at it |
   | SameSite Attribute | `Lax` or `Strict`. The default is `None` | With `None`, another website can send requests in the name of the person. `Lax` still lets a link in a chat open the board |
   | Binding Cookie | Off | Access then takes the token only together with this second cookie, and the Mac app gives it the token alone |
2. Make an R2 bucket without a public address.
3. Copy `node_modules/@reyzai/soba/wrangler.example.jsonc` to `wrangler.jsonc`, and write your values into it.
   `ACCESS_AUDIENCE` is the audience tag of the Access application.
4. Put the address of the board into `soba.config.json`, as `address` in `server`.
5. Copy `node_modules/@reyzai/soba/dist/client` to `soba-client`, and `soba.config.json` into that copy.
6. Run `wrangler deploy --no-bundle`. From then on, `npx @reyzai/soba deploy` is enough.

**Keep the names after the first deployment.** The comments and the boards belong to the name of the Worker, the class
`Board` and the binding `BOARDS`. With another name, the server starts with empty boards.

Keep `server.js.map` beside `server.js`. Wrangler stops without it.

## Several projects on one server

**Add Project…** in the menu of the projects gives you the steps for the next repository, with the address of your server in
them. You copy one prompt for Udon, Claude Code or Codex, or do four steps by hand. The window shows when the first board
arrives.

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
- Another repository with the same ID is refused. When a repository moved, a person runs `npx @reyzai/soba link` in it once.
- CI can know the repository by another address than your clone, such as a host alias of SSH. Run
  `git remote get-url origin` in CI, and then `npx @reyzai/soba link <that address>` on your computer.
- CI deletes the board of a merged or closed branch with `npx @reyzai/soba delete --board branch:<git branch>`, in a clone with
  `soba.config.json`. A server with several projects refuses a deletion that names no project, and one of another repository.
- Everybody who can sign in to the server, and each of its service tokens, can reach all its projects. The check of the
  repository prevents mistakes, and is no border between teams. Teams that do not trust each other need two servers.

### A server that has boards already

Its boards and comments keep their names and belong to the default project. Do these steps in this order:

1. Install the new package on your computer, add `project` to `soba.config.json`, and run `npx @reyzai/soba deploy`. It says to which
   project the boards belong. Do not commit both changes yet: the commands of the older package refuse a `soba.config.json`
   with a field that they do not know. They go on to publish to the same boards without it. Only the tools of an agent take the file as it is. When you deploy by hand, add `project` only
   to `soba-client/soba.config.json`.
2. In the repository of the product, commit both changes together: the new package, and `project` with the same ID. The next publish lands on the same boards, with their comments. A branch without this change goes on with the
   older package.
3. When your CI deletes boards with a request of its own, let it run `npx @reyzai/soba delete` instead.
4. Wait until each person and each open branch has the change of step 2.
5. Now add the second repository, with another `project`. From then on the server refuses a deletion that names no project.

When a repository gets the new package before the server, `npx @reyzai/soba publish` and `npx @reyzai/soba share` refuse and change nothing.

### Go back to the older package

1. Take the change of step 2 out of the repository, the package and `project` together. The older commands refuse
   `project`, and the newer ones refuse a server without it.
2. Run `npx wrangler rollback --name <the name of the Worker>`. A version of a Worker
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
