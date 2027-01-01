# Commands of a person and of CI

> They upload built Storybooks to a board, take the new texts of a board into the code, and give an agent its tools.

Node runs it as TypeScript. In the package `@reyzai/soba` they are built, and `soba.ts` starts each one: `soba start`,
`soba share`, `soba publish`, `soba delete`, `soba texts`, `soba link`, `soba check-flows`, `soba mcp`, `soba setup` and
`soba deploy`. A person runs each as `npx -y @reyzai/soba@latest <command>`, because `soba` on npm belongs to somebody else. `commands.ts` holds the options of each one, and its help comes from there. An unknown option stops a
command before it does anything.

`share`, `publish`, `texts`, `link` and `delete` then ask the server for its version, in `server-version.ts`. With another
version there, npm installs that one into `~/.cache/soba/releases`, and it takes the place of the process. npm works outside the
project, because an `.npmrc` there could name the registry of a stranger. A server from before 0.6.0 changes nothing, because
its commands need the addon in the project.

`storybook-addon.ts` puts the addon into each build, over `NODE_OPTIONS`. A task runner passes this variable on, also Turborepo.
A Storybook gets the version of Soba into the name of its build, so a new version builds again.

`build-turn.ts` lets one build run at a time on the computer. The turn is the lock of an SQLite file in `~/.soba`, which the
system gives back when a command ends in any way. After 10 minutes a build stops waiting for it.

## The board on this computer

`bun run start`, at the root of the repo, runs `start.ts`. It serves the built client from `dist/client` and builds the
Storybooks of `soba.config.json`, now and after each change. The stream at `/builds` tells an open board about a
build. The server answers this computer alone, and only for `localhost` and `pages.localhost`. A page of somebody
else can point its own name at this computer, and gets a 403. Like the Worker, it lets no website show the board in a frame, and
only the board show a page.

It also finds what changed, with the code in `compare/`:

| Route | What it does |
| --- | --- |
| `GET /changes` | Lists the scopes that have a start here |
| `GET /changes/<scope>` | Starts the comparison, and answers what it found until now. `/builds` sends the event `changes` after each step |
| `POST /page-uses` | Takes what the pages on the board used and looked like |
| `POST /visits` | Tells when the person looks at the board, and when they stop |

- No browser opens for a comparison. The addon in `packages/bridge` gives each function of the product an ID, and writes
  `code-map.json` into a build of Soba. `code-graph.ts` reads from it which code needs which, and `code-changes.ts` goes
  from each change to its pages.
- The board loads the pages to show them. Each page then tells which functions ran, which classes it has, and a print of
  what it shows: the boxes, texts and styles of its elements. `page-uses.json` in `node_modules/.cache/soba` keeps the
  last use of each state, and its print in each build.
- A state with a use is changed when it used code that changed. Without one, the imports of its story file decide. When
  they reach more than 90% of these states, nobody knows the answer, and the state is unchecked.
- A change that reaches more than 90% of the used pages marks none of them. The prefix of the Storybook then stands in
  `changedIds`, and the board tells it once.
- Two equal prints at the same size take the mark away. A page with a part that nobody can read, such as a frame or a
  video, has no print.
- `share` keeps its own builds and uses in `node_modules/.cache/soba-share`. After each publish, it uploads the builds of
  the commits as versions that nobody published, and sends two things to the board. `PUT .../starts` names the version that
  each scope begins at. `PUT .../looks` gives each state a short name for its code. Two versions differ in the states with
  another look, so the server can also compare two versions that no computer compared, such as those of a visit.
- On a live board, the browsers send the uses to `POST .../page-uses`. The server takes the marks of equal prints away at
  once, and `share` gets the new uses once a minute.
- `moments.json` holds which build the board showed when. The hook in `.claude-plugin/plugin.json` gives the file `question`
  a new time with each question to Claude Code.
- A publish leaves `code-map.json` out, so the names in the code of a product stay on the computer.

It also keeps comments, with the routes and the rules of the Worker, under `/api/boards/this-mac/threads`. The database is
`soba/comments.sqlite` in the git folder of the worktree, or in `node_modules/.cache/soba` for a folder without Git. The
stream sends every thread first, and then each change. Nobody signs in, so the API checks where a request comes from:

- A request of another origin gets a 403. The pages of the stories are such an origin, and so is each website.
- A write that is no JSON gets a 415, because a browser sends any other type to another site without asking it first.
- A request with no header of a browser is one of an agent. It reads, answers and resolves, and does nothing else.

## Share a branch

`bun run share`, at the root of the repo, runs `share.ts`. It builds the Storybooks of
`soba.config.json` into a temporary folder, publishes them to the live board of the person and the
branch, and does so again after each change. `--server <address>` takes the place of the server in that file.

It takes one hash of the sources of each Storybook, from the hashes that Git keeps of its files. So a commit, or a
change outside of the sources, starts no build. It needs `cloudflared` and `git` on the path, and the program in `build`.

### The saved texts of your board

While `bun run share` runs, each text that somebody saves on your board goes into the message file of your checkout. The
changed file then starts the next build, as each change of yours does. It needs `texts` in `soba.config.json`.

- The command prints each text with its author. It commits nothing, so you see the texts in `git diff` too.
- It hears of a text over a socket, so a wait takes no processor time. After a start it takes the texts that people saved
  in the meantime.
- `--no-texts` leaves your files as they are. The board then says that the texts wait for you.

Nobody reviews a text before your app shows it. So the command trusts neither the board nor the server:

- Only you, with your sign-in, can open that socket for your board.
- It writes only into the message folders of the settings, it follows no link out of them, and it changes only a text that a
  Storybook of your own build has.
- It replaces a text only where the file still has the text that the person saw, and only with the same variables.
- It refuses new markup. The tags of the old text stay as they are. Another text can still mean something to your app, such as the
  address of a link.
- It writes only while the branch of the board is checked out. In the middle of a rebase it writes nothing.

The command prints each text that it left out, and the board shows the same reason. A new version of the board gives such a
text another try.

An author can change a text again, or drop it. The command then replaces its own text, or puts the original one back. When
you change or undo a text in the file yourself, yours stays.

An older server sends no texts. The command says so once, and publishes all the same. An older command takes no texts, and
the board says that they wait for you.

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

## The server of a team

`soba setup` makes these objects, in this order. Each one that only the server uses has the hostname in its name. `cloudflare/` holds one file for
each kind.

| # | Object | What a stranger reaches when the command stops here |
| --- | --- | --- |
| 1 | The login method One-time PIN, when the account has none for a person | Nothing |
| 2 | The Access policy with the people | Nothing |
| 3 | The Access application for both hostnames | Nothing. The hostnames do not exist |
| 4 | The R2 bucket, with no public address | Nothing |
| 5 | The `workers.dev` subdomain of the account, when it has none | Nothing |
| 6 | The Worker, with no address | Nothing |
| 7 | The hostnames, `pages.` first | The login page. The application is there before them |
| 8 | The service token for CI, and its policy | The login page |
| 9 | `server` in `soba.config.json` | The login page |

- The command first looks each object up, and the plan holds only what is missing. So there is no file with the state of
  an earlier run. Each step looks again before it writes.
- An object with the same name that does not fit stops the command before the first change. It deletes nothing.
- `cloudflare/prerequisites.ts` looks at what an account can miss: the active zone, the Zero Trust organization, R2 and
  the `workers.dev` subdomain. It looks at each one alone, so the list always has all of them. With a person at the
  terminal, `soba setup` prints the list and looks again after Enter. Without one, and in `soba deploy`, the list is the error.
- A person turns on Zero Trust and R2, because Cloudflare asks for a plan or a payment method there. The API has a call that
  makes a Zero Trust organization, but its docs do not say that it works before that.
- The name of the account comes from the list of accounts, or from another zone that the token sees. Cloudflare documents no
  right for that list, so it can be empty. Then the command says that it does not know the account.
- Before the plan, the command also reads the DNS records and the Worker routes of the zone. Cloudflare asks a route
  before the Worker that has the hostname, so a route such as `*.example.com/*` would send each request to another Worker.
- The login method is for the whole account. An application that names no login methods takes each one. So the command stops
  when the new one would open such an application of somebody else.
- `cloudflare/access-rules.ts` says which rule of a policy lets a stranger in. Each rule is open that is not in its list of
  closed kinds, so a new kind of Cloudflare stops the command. It reads the rule groups, but not an IP list or an email list.
- `cloudflare/check-account.ts` is the one list of what stops `soba setup` and `soba deploy` alike: a route of another
  Worker, an application for one of the hostnames that lets strangers in, a public bucket, and the settings of another
  project. The routes and the applications get a second look right before a hostname exists.
- Both commands turn `workers.dev` and the preview addresses of the Worker off, also when there is nothing to deploy.
- `cloudflare/client.ts` leaves out each `null` of an answer. So an update sends no field back that has no value.
- A program that a command starts comes from the computer, and never from `node_modules/.bin`. It gets no variable that
  starts with `CLOUDFLARE_` or `CF_`. `program-environment.ts` does both.
- A Worker is of this server when its variable `BOARD_ORIGIN` holds the address. Its version has a hash of the client, the
  Worker and the settings as its tag. With the same hash, there is nothing to deploy.
- The policy of the service token comes last. An application without it says that the secret was lost on the way, and the
  next run makes a new secret.
- Cloudflare replaces a whole object at an update. So each update sends back every rule and setting that a team changed
  in the dashboard: of a policy, of the application and of the Worker. A bucket, a login method and a hostname get no
  update. The bindings and the variables of the Worker always come from Soba, because only its code reads them.
- npm installs Wrangler into `~/.cache/soba`, and without the scripts of its dependencies. The lockfile in `wrangler/` names
  each package with its hash, so each team gets the ones that this version of Soba was tested with. The package does not
  depend on Wrangler, because only the person who deploys needs it. Wrangler gets no hostname, because without a terminal
  it takes one away from its owner.
- Wrangler starts by its path, never through `npx`. The deployment does not run below the shared folder for temporary
  files, because npm would start a program there that another person of the computer made.
- At the end, the command asks both hostnames as a stranger. Access must answer for the right application, and send the
  request to the login page of the team.
- The DNS of a computer can have an old address, for up to a day after a change of nameservers. So when that check fails,
  `cloudflare/ask-host.ts` asks `cloudflare-dns.com` for the address and sends the same requests there. The certificate must
  still be for the hostname. When this check passes and nothing answers this computer, the server is ready, and the command
  says that only this computer is late. Another answer at this computer never passes.
- `soba deploy` is the look-up of the server and the steps 6 and 7. It takes the Worker that has the hostname, by any name.
- The settings of the server are those of its default project. Both commands read the object `default-project` in the bucket,
  and stop when `soba.config.json` names another project.
- A secret of GitHub is of this command when it is not older than the service token. Another one needs the `y` of a person,
  because nobody can read the old value again.
- The API token comes from `CLOUDFLARE_API_TOKEN` or from a hidden question, in `cloudflare/read-api-token.ts` alone. No
  output, file or argument of a program holds it. Only Wrangler gets it, as a variable. Wrangler gets no other variable
  than those that `cloudflare/wrangler.ts` names, because one of them could lead the token to another place.

The tests run the built command against a stand-in of the Cloudflare API. It checks each request, each of its own answers
and the rights of the token against the schema that Cloudflare publishes. `bun run --filter @soba/board
codegen:cloudflare-api` takes the used part of that schema again.

## Link a moved repository

`soba link` runs `link.ts`. A project takes a publish of its own repository alone. After a move to another
address, a person runs the command once in the moved repository. It names the repository, the project and the server, and
changes nothing before a `y`. `soba link <address>` links another address of the repository, such as the one that CI cloned
from. The command never prints a user or a password of an address. CI cannot run it, or the CI of any repository could link itself.
[Which repository publishes a project](../README.md#which-repository-publishes-a-project) holds the rules.

## Delete the board of a branch

`soba delete --board branch:<git branch>` runs `delete.ts`, for CI after a branch is merged or closed. It needs `git` on
the path, and a clone whose `soba.config.json` names the project.
[Delete the board of a branch](../README.md#delete-the-board-of-a-branch) holds the rules.

## Tools for an agent

`mcp.ts` is an [MCP](https://modelcontextprotocol.io) server over the standard input and output. An agent starts it, and
it ends with the agent:

```json
{
  "mcpServers": {
    "soba": { "command": "node", "args": ["<the folder of your clone>/apps/board/share/mcp.ts"] }
  }
}
```

In a project with the package, the command is `node_modules/.bin/soba`, and its one argument is `mcp`.

An agent that has the server for each folder also opens projects of other people. There a version manager, or a
relative folder on the path, can take `node` from the project. So the plugin of the repo starts the server in `/`, and
`--cwd <folder>` names the project.

| Tool | What it does |
| --- | --- |
| `search_board` | Lists the pages, finds states and flows with their story files, or compares the states with the default branch |
| `take_screenshot` | A PNG of one state of any board in a theme, a language and a size, at most 1,600 pixels long, with the errors of the story |
| `show_on_board` | The link of a state, of several states together, of a flow or of a thread |
| `open_in_soba` | Opens a state, several states together, a flow or a thread in the Mac app, in front of the person |
| `list_comments` | The threads of a board, with their page, state, element, size, theme and language, and with the people and the agents that each comment mentions |
| `reply_to_comment` | An answer in a thread of the named board, under the name of the person and with the mark of an agent |
| `resolve_comment` | Resolves a thread of the named board |

- It takes `soba.config.json` and the git branch from the folder of `--cwd`, or from the one where the agent starts it.
- It can be older than the package of the project, because the Mac app starts the one of its own version. So it goes on without
  a setting that it does not know, and names it in its log. Each other command refuses the file.
- It reads the states from the board on this computer, or from the one of the server that `board` names, such as `team` or
  `branch:main`. For the first one, it looks at the ports 6013 to 6022 for the one that `bun run start`
  runs with this `soba.config.json`, because each worktree can run its own. The variable `SOBA_PORT` names another port.
- A Storybook that is not built stands in `missingStorybooks` of an answer. The others still show.
- The comments come from the board on this computer, when it runs and has an open thread, or when the settings name no server. The
  board `this-mac` asks for it by name, and `team` for the one of the server.
- On the server they come from the boards of the `project` in the settings, and first from the live board of the person and the
  branch. Without it, they come from the board of the branch in CI, and then from the one of `defaultBranch`.
- Each answer names its board, and a list says how to ask for the other one. Two boards can have a thread with the same ID, so
  an answer and a resolve take the name of the board. Without the name, they go to the only one of the two boards that has the
  thread, and fail when both have one, or when nobody can ask the server.
- For that, the tools read the database of the local comments, so they also know a thread of a board that does not run. They then
  ask for the start of that board, and never answer on the one of the team in its place.
- The sign-in is the one of [the other commands](#sign-in). An error names the command for it. No answer holds a token.
- No tool takes an address, runs a command that the agent gives, or changes a file of the product.
- `take_screenshot` asks [the Mac app](../../desktop/README.md#an-agent-in-the-app) for the picture. The app draws a page of a
  server with the sign-in of the person. While the app is closed, the installed Google Chrome draws a page of this
  computer with no window, and a page of a server needs the app. The picture shows one screen of the page in a size of
  the settings, and not what stands below it.
- `open_in_soba` starts the Mac app when it is closed. The variable `SOBA_APP_SOCKET` names another socket of the app, for the
  tests.

The rest of this page is about the command that uploads a Storybook, which CI runs.

## Command

```bash
bun run --filter @soba/board publish:stories --server https://<host> [--board <name>] [--watch] <prefix>=<folder>...
```

| Input | What it holds |
| --- | --- |
| `--server` | The address of the board, without `pages.`. It starts with `https://`, except for a server on this computer |
| `--board` | `branch:<git branch>`, for CI. The command adds the `project` of `soba.config.json`. Without it, a person publishes to their live board of the git branch of the folder. The name of their live board of another branch is refused |
| `--watch` | Publishes now, and again after each build |
| `<prefix>=<folder>` | A built Storybook, and the first part of its path on the board. A folder is relative to `apps/board` |

For CI, the client also sends the commit that is checked out in the folder. The board shows it in the settings.

The command reads the nearest `soba.config.json`, when there is one. It sends the project and the hashes of the Git remotes. The part
of the settings that the board shows goes into the version, as the file `soba.config.json`. Without the file, the version goes to the
default project of the server.

A run that publishes nothing ends with the exit code 1 and one line that tells why.

## Sign-in

- A person runs `cloudflared access login https://<host>` once per session of Cloudflare Access.
- CI sets `CF_ACCESS_CLIENT_ID` and `CF_ACCESS_CLIENT_SECRET` to a service token of Access.

The address can come from the `soba.config.json` of a stranger, so `access.ts` proves the server before it sends a sign-in:

| Check | What it stops |
| --- | --- |
| Access signs an answer for the host of the board and for the one of the pages, each with its own name in it | A host without Access, and one that shows the answer of another host |
| Both hosts have the same application | A strange host for the pages |
| The token of a person names this application and this team | A host with an Access application of a stranger, who can choose its audience |

A service token names no team. So it goes to each host that passes the first two checks, also to one of another team. No
variable names the expected team, because it would protect little: who can change the address in a run that has the secret
can also change the command or the workflow there, and read the secret.

`http:` is only for this computer, and the check of the settings and of `--server` refuses it for another host. No request
with a credential follows a redirect, because `fetch` would send the headers of Access to the next host too.

A server on this computer, with `http:`, has no Access in front. It gets only a token that it signed itself.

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
