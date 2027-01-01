# Soba

A team's board of every product screen, on one Cloudflare Worker. Cloudflare Access signs each
person in. The Worker serves the client, holds the uploaded stories and the comments, and connects
the people who look at one board. It starts no trace yet. A person can also run a board on their own computer, without the
Worker.

The Worker answers on two hostnames: one for the board with its API, and `pages.` plus that one for
the uploaded files alone.
An uploaded story runs code, so it runs on an origin that can do nothing in the name of its viewer.

The values of one team are in `soba.config.json` and in the variables of its Worker alone. No other code names a
team, hostname, product or Storybook.

## Language

**Board**:
One set of product screens under a name: `branch:<git branch>` or
`live:<person ID>:<hash of the git branch>`, with the ID of its project in front. One Durable Object holds it. A board shows one version at a time.
_Avoid_: project, which has many boards; canvas, which names the surface that the client draws

**Project**:
The work of one repository on a server: its boards, its baseline, its name, languages and sizes. `project` in
`soba.config.json` is its fixed ID. The first publish makes it, and it stays when its boards are gone. "Add Project…"
gives a person the steps up to that publish, and makes nothing itself.
_Avoid_: product; app, which is a part of a Storybook path; workspace, tenant, team

**Default project**:
The project of a server whose boards have names without an ID, as each board had before there were projects. The
settings of the deployment name it, and its first publish fixes it.
_Avoid_: main project, first project, legacy project

**Link**:
To let a repository publish to its project from another address too. Only a person does it, with `npx -y @reyzai/soba@latest link`.
_Avoid_: claim, transfer, connect

**Server**:
One installation of Soba at one address, with one sign-in and its own projects. The app on a Mac lists the servers that
its person added. Its name is the `server.name` of `soba.config.json`, or else its host. The app reads it at
`GET /api/server`.
_Avoid_: team, which is the people; project, of which a server has many; workspace

**Server menu**:
The native menu of the Mac app over a board, with the servers of the person, "Add Server…" and "Show All Servers". The
board asks for it, and the app draws it.
_Avoid_: server switcher, server list, which is the start page

**Local board**:
The board that `soba start` runs on a computer, for the person at it alone. It shows the builds of one worktree, and keeps the
threads in its git folder. It has no version, no room and no sign-in. A tool names it `this-mac`, and the board of the team
`team`. The name of each other board has a colon, so none can have these two.
_Avoid_: live board, which is on the server

**Live board**:
The board of one person's work on one git branch. The ID in its name is the `sub` claim of the
person's Access token. The name stands in addresses, and logs keep those. So it holds no email, no name
of a person and only a hash of the branch. Only that person publishes to it. CI publishes to the boards of
the branches. It goes 30 days after its last use.
_Avoid_: personal board, draft

**Branches**:
The boards of a project without the one of the default branch: the live boards, and the boards that CI publishes for
a branch. The section of this name in the sidebar shows the ones that somebody published last, and the switch in the
header lists every board.
_Avoid_: drafts, previews, other boards

**In use**:
Said of a board that somebody has open now. The board marks it with an empty object in R2, at most a
minute late, so the list of boards wakes no board to ask.
_Avoid_: occupied, active, has people

**Last use**:
The last publish of a live board, or the end of the last visit.
_Avoid_: last activity

**Title**:
The git branch of a live board, as people read it. The list of boards holds it beside the owner.
_Avoid_: board name, which is the name in the address

**Version**:
One upload of the built stories: a fixed list of files, with one or more Storybooks, each under its
own path prefix. The server reads the prefixes only to count the new states. The ID of a version is the hash of its
manifest, so the same files give the same version. Its address never changes, so a browser keeps
its files. The current version of a board stays. An old one goes 30 days after the next one took its
place.
_Avoid_: build, deployment, revision

**Manifest**:
The path of each file of a version and the SHA-256 of its content. The upload client sends it first,
and the board answers which files it misses.
_Avoid_: index, file list

**Publish**:
To make a version the one that its board shows. The board takes it only with every file. An open
page keeps the files of the version it opened.
_Avoid_: deploy, release

**Share**:
To publish a branch to its live board, and again after each change, with `bun run share`.
The command that publishes built stories once is `publish:stories`.
_Avoid_: sync, stream

**Running share**:
A share that runs now, and has a socket to the new texts of its live board. It writes each saved text into the message
files of its branch. It is no participant.
_Avoid_: watcher, agent

**New state**:
A state that the baseline does not have, by the ID of its story. The board marks it as New. The server saves the IDs
at each publish of a branch, and a publish of the default branch drops the ones that it has now.
_Avoid_: added, changed

**Changed state**:
A state that is in both versions and whose own code or style is another one now. The computer that builds the pages finds
it, and a shared branch tells its board. The board marks it as Changed, until somebody saw the same look in both versions.
_Avoid_: updated, modified, different

**Scope of the changes**:
Since when a state counts as new, changed or removed: the whole branch, the last commit, or a moment such as the last visit.
_Avoid_: range, period, filter

**Look**:
A short name for how a state looks in one version. Two versions with the same look of a state show no difference.
_Avoid_: snapshot, fingerprint

**Removed state**:
A state that only the baseline has, by the ID of its story. The board shows its page from before.
_Avoid_: deleted, missing

**Upload client**:
The command that uploads built Storybooks and publishes them as one version: `share/publish.ts`. A
person runs it for their live board, once or after each build. CI runs it for the board of a branch.
_Avoid_: uploader, CLI

**Prefix**:
The first part of the path of each file of one Storybook in a version. The upload client writes the
prefixes of a version to its `storybooks.json`.
_Avoid_: app name, namespace

**Delete**:
To remove a board with every version, file and thread. CI does it for a branch that is merged or closed, with
`npx -y @reyzai/soba@latest delete`. A person does it for their own live board, and a share or a start for the one of a branch that is gone. A live board also does it itself, 30 days after its last use. The board closes its sockets with the code 4410, and a page then does not connect again.
_Avoid_: archive, remove

**Room**:
The participants of one board and what they send each other. It stores nothing after they leave.
_Avoid_: session, channel

**Participant**:
One open page of a board, with its person, colour and place. A person with two pages is two
participants.
_Avoid_: user, client, visitor

**Place**:
What a participant looks at, in the client's own form. The board passes it on and never reads it.
_Avoid_: viewport, location

**Cursor**:
Where a participant points: a screen, and a position in that screen's own pixels.
_Avoid_: pointer, mouse

**Follow**:
To see what one other participant sees. The followed page sends its mirror events while it has a
follower.
_Avoid_: spectate, observe

**Invite**:
To ask everyone else on the board to follow you. Each of them accepts or passes over it. The board
sends one invitation of a person in ten seconds, and drops the ones between.
_Avoid_: summon, spotlight, present

**Mirror events**:
The rrweb events of a followed page: a snapshot first, then each change. The board relays them to
the followers as they are, and stores none.
_Avoid_: recording, replay

**Thread**:
Comments on one point of one place of a board. It is open or resolved. It belongs to the board and
not to a version, so it stays when a version expires. It can hold an anchor: a text of the client
that finds the element again after a change of the layout.
_Avoid_: discussion, conversation, pin

**Pin**:
The mark of a thread on its page. It stands at the element of the anchor. Without that element, it
stands at the same part of the page as when the thread began.
_Avoid_: marker, bubble

**Comment**:
A plain text of one author in a thread. The first one opens the thread, and the thread goes with it.
_Avoid_: message, note

**People of a project**:
Everybody who opened a board of a project in the last 90 days. A comment can mention only them. The list has a name,
a photo and, for two people with one name, the email address. A mention stays when its person leaves the list.
_Avoid_: members, users, team

**Unread mention**:
A thread with a mention of a person, or with an answer of their own agent, that this person has not opened since. The
server keeps it for each person and thread. The menu of the projects counts them.
_Avoid_: notification, alert

**Request ID**:
A UUID that the client makes for one new thread or reply, and sends again when it tries again. The
board answers a known one with the thread that it already made or changed. It keeps the ID for 24
hours, for each author apart, and only the 1,000 newest of a board.
_Avoid_: trace ID, which names a request in the logs

**State**:
One story of a Storybook in a version, under the name `<prefix>/<story ID>`.
_Avoid_: screen, snapshot

**Flow**:
The way of a person through several states, such as a sign-in. It is a hand-written list of steps under a
name, and it can branch. Its states may come from several screens and Storybooks.
_Avoid_: journey, user flow, path

**Selection**:
Some states of one or more screens on a canvas of their own. An agent picks them, and their IDs stand in the address.
_Avoid_: collection, group; flow, which has an order and a file

**Step**:
One thing that a person does in a flow, with the state before it and the state after it. The canvas draws it
as an arrow with its action as the label.
_Avoid_: transition, edge, connection

**Catalog**:
The messages of one app or package, with their file in each locale. A Storybook brings its catalogs in
`texts.json`. The settings of its addon give a catalog its name, such as `shop`.
_Avoid_: namespace, dictionary, bundle

**Placeholder**:
The place of a variable or a tag in a message, such as `{count}` or `<b>`. The code fills it in, so a new
text keeps each one. The board calls it a variable, because the people there write no code.
_Avoid_: token, parameter

**Text edit**:
A new text for one place of a message file, with the text that it replaces and the people who wrote it. The
place is the catalog, the key, the locale and the path in the file. A place has at most a published text
edit and a later one.
_Avoid_: change, translation, override

**Draft**:
What a person wrote in the editor and did not save. Only their own page holds it.
_Avoid_: text edit, which the board holds

**Text lock**:
The right of one participant to edit one message in every locale. It ends with the editor, or when another
person asks for the message after a minute without a key. A take-over ends it at once.
_Avoid_: reservation, claim

**Published text**:
A text edit that a person gave free for the code. The command of the pull request takes only these. Only the
main board has them.
_Avoid_: approved text, released text

**Refusal**:
Why a command left a new text out of the code, such as another text in the file. The command of the pull request
refuses published texts, and a running share refuses saved ones.
_Avoid_: error, rejection

**Card**:
One page on the canvas with its name and comments. It shows a state in one language, theme and
size. Side by side, several cards show the same state, and each one has the name of what differs.
_Avoid_: tile, frame

**Picture**:
An image of a loaded page that stands in its card while the page itself is not there. It belongs to one version,
screen size, language and theme. An old picture shows an earlier version, or a text that changed since. It stays until
the new page is there.
_Avoid_: screenshot, which a person or a tool takes, thumbnail, snapshot

**Live page**:
A page that runs in its card, so a person can use it. A card shows its live page or a picture.
_Avoid_: real page, active page

**Screen size**:
The viewport of the pages on the canvas: a configured one, such as Tablet, or a free size that a person
gave with the handles of a card.
_Avoid_: resolution, breakpoint

**Full height**:
Said of a card that is as high as the whole content of its page, up to 6,000 pixels.
_Avoid_: full page, which sounds like full screen, long page

**App color**:
The hue that a person gives to the window, the panel and the accent of the board. The pages never take it.
Without one the app is neutral: the greys of macOS.
_Avoid_: theme, which is the light or dark look

**Tint**:
How strongly the app color goes into the window, from 0% to 100%.
_Avoid_: intensity, strength

**Side by side**:
One state of a screen in each language, theme or screen size, or in the baseline and now, on a canvas of
its own.
_Avoid_: comparison, which names two versions

**Full view**:
One page of a canvas that fills the window under a header. The header holds the way back to the canvas.
_Avoid_: full screen, which is the state of a macOS window or a browser

**Presentation**:
The cards of a canvas in the full view, one after the other. A person can put only some of them into it.
_Avoid_: slideshow, demo

**Slide**:
One card of a presentation.
_Avoid_: page, step

**Baseline**:
The version that another version is compared with: the current version of the board of the
default branch in the same project. `BASELINE_BOARD` names it for the default project. For that board itself, it is the version before.
_Avoid_: reference, golden

**Resolve**:
To mark a thread as done. A person can reopen it.
_Avoid_: close, archive

**Agent**:
A tool that reads, answers and resolves threads with the Access token of its person. On the local board it has no
token: a request without a header of a browser is one of an agent. Its comments
carry the mark `isAgent`. The mark is a hint: the holder of a token can hide the tool.
_Avoid_: bot, assistant

**Mention**:
A person or an agent that a comment names with `@`. A mention of an agent starts a run in the Mac app of the author.
_Avoid_: tag, ping

**Run**:
The work of one agent for one mention, from the press on **Send** to its answer. It takes place on the Mac of the person who wrote
the mention, and only that person sees its steps.
_Avoid_: job, task

**Checkout**:
The folder on the Mac that has the branch of the board. The agent works there. One runs there at a time.
_Avoid_: clone, copy
