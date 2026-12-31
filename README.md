<div align="center">

<img src="packages/theme/app-icon/light.png" width="128" alt="The icon of Soba">

# Soba

**Every state of every page of your product, live on one canvas.**

Soba is a Mac app for designers and developers. It reads the Storybooks that you already have,
and puts each story on one board, where your team can press, comment and present.

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![macOS 14 or later](https://img.shields.io/badge/macOS-14%2B-black)
![Storybook 10](https://img.shields.io/badge/Storybook-10-FF4785)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/board-dark.png">
  <img src="docs/screenshots/board-light.png" alt="The board with the five states of the search page of Dormer, a booking app for night trains. The sidebar lists the pages, and its foot leads to the flows and the Inbox. Two people have their cursor on the board, and a comment is open" width="100%">
</picture>

</div>

## Start

**[Download Soba for the Mac](https://github.com/reyzai/soba/releases/latest)**. Take the `aarch64` disk image for a Mac with
Apple silicon, or the `x64` one for a Mac with Intel. Soba needs macOS 14 or later, and updates itself.

Or install it with [Homebrew](https://brew.sh):

```bash
brew install --cask reyzai/soba/soba
```

Then [connect your own product](#your-own-product), or look at the example first. Dormer is a booking app for night trains, in
[`examples/night-train`](examples/night-train). It needs [Bun](https://bun.com) 1.5 and [Node](https://nodejs.org) 26:

```bash
git clone https://github.com/reyzai/soba.git
cd soba
bun install
bun run start
```

Leave the command open, and choose **This Mac** in the app. A browser shows the same board at `http://localhost:6013`.

## Why Soba

- **You show your work before it merges.** One command puts your branch on the board, and your team opens it without the repo.
- **You see the states that are hard to reach.** The empty list, the loading page and the refused card stand beside the
  normal page.
- **The pages are real.** Each one is your own code from your Storybook. You can press, type and scroll in it.
- **There is nothing to draw again.** A new story is on the board after the next build.
- **Everybody looks at the same thing.** Comments, cursors and new texts stand on the page itself.
- **It runs where you choose.** The board runs on your own computer. A team puts it on a server in its own Cloudflare account.

## The film

Eighty-three seconds about the name, and why a design belongs in the code.

<a href="https://youtu.be/wq37GH6tIhc"><img src="docs/media/film.jpg" alt="Watch the film on YouTube, with sound. The picture shows a soba shop on a snowy night" width="100%"></a>

## Features

### Branches of your team

<img src="docs/screenshots/branches.png" alt="The branch of a teammate, open on the ticket page. Two states carry the mark New, and the menu lists the four branches with their new states and comments" width="100%">

- Run `npx -y @reyzai/soba@latest share` on your branch. It publishes the branch to [the server of your team](#for-a-team), and again after
  each change.
- Press the branch in the header to see the others. Each row has the person, the number of new states, the time and the open
  comments. A blue dot marks a branch that you did not open yet.
- Pick one to see the same page on it. The board stays on the screen meanwhile.
- The board marks each state that is new against `main`, and shows a page before and after the change side by side.

### Each page in each size

<img src="docs/screenshots/sizes.png" alt="The ticket of a train that is boarding, on a desktop, a tablet and a phone, side by side" width="100%">

- Switch all pages between Desktop, Tablet and Phone, or name sizes of your own.
- Drag the edge of a page for any size between. **Full height** shows a long page to its end.
- Put one state side by side in all its sizes, in its languages, or in light and dark.

### Flows between the pages

<img src="docs/screenshots/flows.png" alt="The flow of a late train on a phone, from the ticket over the delay to the night on board, with the action on each arrow" width="100%">

- Show how a person gets from one page to the next, with the errors on the way. You write a flow in
  [one JSON file](apps/board#flows).
- Present a page or a comparison in the full window, and go from state to state with the arrow keys.

### Comments on the page

<img src="docs/screenshots/comments.png" alt="The list of the comments beside the page with the night trains. The first one mentions Alice Adams, and the cursor of Carol Clark is on the page" width="100%">

- Press <kbd>C</kbd> and then a place on a page. The pin stays at its element in each size, theme and language.
- Type `@` to mention a person who opened the project. They get a notification from the Mac app, and find the
  comment in their **Inbox**, at the foot of the sidebar.
- The Inbox has the mentions, the replies to you and the comments on your branches, from every branch and project.
- See the cursor of each person. Press a face to follow that person, or ask the others to follow you.
- While you follow somebody who works in a page, you see what they type and open there. A password field stays out.

<img src="docs/screenshots/inbox.png" alt="The Inbox in place of the list of the pages, with a mention and a reply. The reply is open on its page, on the branch of a teammate" width="100%">

### New texts without the code

<img src="docs/screenshots/texts.png" alt="The editor of a text on the German ticket, with a field for German, one for English and one for Japanese" width="100%">

- Press <kbd>T</kbd> and then a text. Write it in each language, and see it on the page at once.
- Publish the new texts. A developer runs one command, which opens a pull request with them.
- On the board that somebody shares from their branch, a saved text goes into their message files by itself.
- It works with the texts that your code marks. [One function](packages/bridge#the-message-of-a-text) does that, with any
  library for translations.

You can also comment on the board that runs on your computer. Those comments stay there, for you and your agent. They are for
work that nobody else sees yet, or for a project without a server. The place for the feedback of your team is
[a server](#for-a-team). Cursors and new texts need one too. To try them on your computer with three example people, run
`bun run start:worker`.

### Keys

| Key | What it does |
| --- | --- |
| <kbd>H</kbd> | Move the canvas |
| <kbd>V</kbd> | Work in the pages |
| <kbd>C</kbd> | Comment |
| <kbd>T</kbd> | Change a text |
| <kbd>F</kbd> | Fill the window with the page under the pointer |
| <kbd>⌘</kbd><kbd>K</kbd> | Search the pages, the states and the flows |

## Your own product

Soba needs a Storybook 10 and Git. Your framework, your bundler and your package manager are your choice.

There is nothing to install in it, and nothing to update later.

**1. Name your Storybook** in `soba.config.json`, in the root of your repository. `app` is the folder that has your `.storybook`:

```json
{
  "storybooks": [{ "prefix": "web", "app": "." }]
}
```

**2. Start the board.** It builds your Storybook, prints its address, and builds again after a change:

```bash
npx -y @reyzai/soba@latest start
```

Soba puts its addon into each Storybook that it builds, and changes no file of yours. Keep `@reyzai/` in each command. The npm
package `soba` belongs to somebody else.

The switches for the theme and the language set the globals `theme` and `locale` of your Storybook.
[The configuration](apps/board#configuration) has every other setting, such as sizes, languages and icons.

## For a team

<img src="docs/screenshots/projects.png" alt="The menu with the two projects on the server of a team, and Add Project below them" width="100%">

The server is one Cloudflare Worker in your own account, behind the sign-in of Cloudflare Access. One person makes it, with one
command in your product. It shows a plan, and changes nothing before you agree:

```bash
npx -y @reyzai/soba@latest setup --server https://design.example.com --allow example.com
```

`--allow` names the email domain of the people who may sign in. [One workflow](apps/board/PACKAGE.md#keep-the-server-up-to-date)
gives the server each new version by itself. The commands of your team and your CI then run with the version of the server, so
nobody updates anything. [The guide](apps/board/PACKAGE.md#a-server-for-a-team) says what you do by hand first, and how to
remove the server.

- `share` and the comments of an agent sign you in with `cloudflared` 2026.8.0 or later. Install it with
  `brew install cloudflared`.
- **Copy Invitation Link** in the File menu gives you the address for a teammate. It holds no secret: the sign-in still decides
  who gets in.
- One server holds [several projects](apps/board/PACKAGE.md#several-projects-on-one-server), each with its own boards, languages
  and sizes. **Add Project…** in the menu of the projects gives you the prompt or the steps for the next one.

> [!IMPORTANT]
> Everybody who can sign in sees all projects of the server. The code of a story runs in the browser of each person who
> opens it, so publish only stories of people that you trust.

## For agents

<img src="docs/screenshots/agents.png" alt="A comment on the page of a refused card, with an answer from the agent of Alice Adams" width="100%">

An agent can find a state, take a picture of it, and read, answer and resolve your comments and those of your team. It gets
six tools from an [MCP](https://modelcontextprotocol.io) server, and [a skill](skills/soba/SKILL.md) that says how to use them.

The Mac app installs both in [Udon](https://github.com/reyzai/udon), Claude Code and Codex. Open **Settings**, then **Agents**,
on a board, and press **Install**. The same pane has the command for another agent. For Claude Code, you can also install both
from your clone, after `bun install`:

```bash
claude plugin marketplace add <the folder of your clone>
claude plugin install soba@soba
```

- Start the agent in the folder of your product, and leave `soba start` open. The tools read the states from that board.
- A reply of the agent says that it comes from an agent, and for whom. The comments of your team need the server, `cloudflared`
  and your sign-in. Those on your computer need none of them.
- The skill tells the agent to ask you before it acts on a comment of somebody else. No tool can enforce that.
- A picture needs the open Mac app, or Google Chrome for a board of this computer.

### Mention an agent in a comment

<img src="docs/screenshots/mentions.png" alt="A thread with a mention of Claude Code and its answer. Below, Udon works on the next mention. The thread shows its step and a Stop button" width="100%">

In the Mac app, write `@udon`, `@claude` or `@codex` in a comment. Your agent does the work in your checkout of that branch, and
its answer is the next comment of the thread. The agent of the person who writes the mention does the work, with the sign-in of
that person and on their Mac.

- The first time, the app shows the folder and asks you. The agent can change the files there and run the commands of the project.
  Its commands cannot commit or push, so you decide what goes to the branch.
- Internet and your MCP servers are off at the start. To turn them on for a project, press **Change…** in **Settings**, then
  **Agents**.
- Claude Code goes on from the conversation that you have open in that folder, as a copy. When it is busy there, the run waits.
  **Start Now** starts it at once, without that conversation. Udon and Codex start a new one.
- A later mention in the same thread goes on with the conversation of the first.
- You see each step of the run in the thread, and can stop it. The team sees that the agent works, and its answer.
- Runs in the same folder wait for each other.

> [!IMPORTANT]
> The agent can read your other files on this Mac, your open conversation and its memory of the project. Its answer goes to
> everybody on the board. So allow it only for a server that you trust.

[The tools](apps/board/share#tools-for-an-agent) and the setup
[in a project](apps/board/PACKAGE.md#let-an-agent-work-with-it) have pages of their own.

## What it needs and costs

| | You need | It costs |
| --- | --- | --- |
| On your computer | A Mac with macOS 14 or later, Node 26, Git and a Storybook 10 | Nothing. Soba is free, with the MIT license |
| For a team | A Cloudflare account with a payment method, and a domain in it | Nothing within the free amounts of Cloudflare |

A server uses Workers, Durable Objects, R2 and Zero Trust of Cloudflare. Above a free amount, the server stops until the next day
or you pay Cloudflare. [The guide](apps/board/PACKAGE.md#what-it-costs) has each amount and price.

Each page on the board is a whole app. So a page that nobody uses turns into a picture, and loads again when you work in it.
Ten large pages take 0.4 to 2.0 GB of memory as pictures. The first visit takes up to 5.7 GB for up to 18 seconds, while the
pages draw. The Mac app draws them away from the board, so the board stays smooth and takes less memory. [The guide](apps/board#what-it-needs) has each number.

## Privacy

- **No telemetry.** Soba sends no usage data. It also turns off the telemetry of Storybook in the builds that it starts.
- **Your computer.** `soba start` answers this computer only. Your settings of the board stay in the app or the browser. The
  comments on that board stay in the `.git` folder of your repository, and Git commits none of them.
- **Your pictures.** The pictures of the pages stay on your computer. No server gets one, and a sign-out deletes them.
- **Your server.** It is in your own Cloudflare account. It gets the built Storybook, the comments, the new texts and a hash of
  the address of your repository. It knows each person by the name and the email address of the sign-in. For the list
  of the mentions, it keeps who opened each project until 90 days after the last visit.
- **Your agents.** The steps of a run stay in the Mac app. The server learns that your agent works or waits, and gets its answer
  without the folders of your Mac. What the agent reads goes to its own provider, as in your terminal.
- **Your sign-in.** The Mac app keeps it in the Keychain, and a sign-out deletes it.
- **Updates.** A release of the Mac app asks GitHub for a newer version once an hour. It checks the signature, then
  shows a card in the sidebar. It restarts only when you press **Restart**.

[`SECURITY.md`](SECURITY.md) says how to report a vulnerability.

## How it works

```mermaid
flowchart LR
  product[Your product] -->|build| stories[Built Storybook]
  stories -->|soba start| local[Board on your Mac]
  stories -->|soba share| server[Server of your team]
  local --> you[You and your agent]
  server --> team[Your team, with comments]
```

The Mac app and a browser both show the two boards. The pages run at an address of their own, beside the one of the board, so
a slow page does not stop the canvas. A small addon, which Soba adds to the build of your Storybook, talks with the board.
[`apps/board`](apps/board) says how each part works.

## Work on Soba

[`CONTRIBUTING.md`](CONTRIBUTING.md) says how to send a change. [`AGENTS.md`](AGENTS.md) holds the commands, the folders and
the rules, for people too.

Soba stands on [Storybook](https://storybook.js.org), [React Flow](https://reactflow.dev), [Tauri](https://tauri.app) and
[rrweb](https://github.com/rrweb-io/rrweb).

## License

[MIT](LICENSE). [The notices of the copied components](packages/ui/third-party-notices.json) and
[of the lint rules](packages/oxlint-plugin-anti-slop/LICENSE) stay with their code.

<div align="center">

Brought to you by [reyz.ai](https://reyz.ai)

</div>
