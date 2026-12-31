# Soba

This is the macOS app of [Soba](../board/README.md), the board of the page states. It shows the board
of each server in a native window of its own. The board's web client holds each feature of the board, so a new board
needs no new app.

## Run it

You need macOS 14 or later, the Xcode Command Line Tools, [rustup](https://rustup.rs) and
[mise](https://mise.jdx.dev). rustup installs the Rust version of the repo by itself, and mise installs Go and
fetches the sign-in tool. Run each command from the root of the repo:

1. `bun install` installs the packages.
2. `bun run start` starts a board on this Mac, with the night trains of `examples/night-train`. Keep it running. A hosted board needs no such step.
3. `bun run --filter @soba/desktop start` starts the app. The first build takes minutes.
4. Select a server on the start page. The app opens that board again at the next start, unless you close it.

`bun run --filter @soba/desktop bundle:debug` writes `target/debug/bundle/macos/Soba.app`,
which starts with a double-click. It has no Developer ID signature, so it is for the Mac that built
it. The workflow `release` builds the app that people get, with the signature, the notarization and the updates.
[`docs/release.md`](../../docs/release.md) says how.

A build of the app needs `--config` for `src-tauri/tauri.bundle.conf.json` and `src-tauri/gen/team.conf.json`, as
the scripts above have it. The first file puts the sign-in tool and the credits into the app, and the second one
the board of this Mac and the screen sizes. A release adds `src-tauri/tauri.release.conf.json`, with the address and the
public key of the updates. The checks and the tests of the crate run without the tool.

## The windows

The start page has a small window of its own, as the welcome window of Xcode has. A board loads in a hidden
window behind it. When it loaded, the two windows change places, so no empty page shows between them.

One board is open at a time. Another server takes its place, from the menu of the servers, from File > Open Server or from
the start page. File > Show All Servers opens the start page again, and the open board stays. A server that is open
already comes to the front as it is. File > Add Server… opens the start page with an empty form.

- `src-tauri/tauri.conf.json` describes both. `start` has a fixed width, and its height follows the number of
  servers, up to the height of the display. Then the list scrolls. `board` is the template of each board window,
  and not the label of one.
- The label of a board window is `board-<id>`. The ID is random, and `servers.json` keeps it for the next start.
  A server that a person removes and adds again gets a new ID, so no right and no web data of the old one reaches it.
- The menu bar belongs to the window with the focus. The zoom belongs to the board of a server, and the appearance to the
  app.
- With two displays of different scales, a window can open at a wrong place. That is
  [an open bug of the window library](https://github.com/tauri-apps/tao/issues/816), and the app does not work
  around it.
- The app saves one place and one size for all boards. When the display is gone or smaller at the next start,
  `src-tauri/src/window_frame.rs` moves the window back into view.
- A board that opens by itself at the start shows no start page, unless it takes longer than about a second.

A person who closes the board, with the red button or with Command-W, goes back to the start page. The app goes on.
`src-tauri/src/closing.rs` does this:

- When the board holds a text that nobody sent, a sheet asks first. "Cancel" keeps the board.
- The next start of the app shows the start page then. After a quit with an open board, it opens that board.
- Without an open board, the start page is the last window. Its close ends the app.
- A quit, a restart to update and a switch close no window this way, so they bring no start page.

A switch looks like one window that changes its content, but the app uses two. `WebKit` binds a web view to its data store
for good, and each server has a store of its own. So the next board loads in a new hidden window, which takes the frame of
the open one, shows, and closes the old one. `src-tauri/src/server_switch.rs` does this:

- The open board stays until the next one loaded. When that fails, the start page says why over the open board. It also
  shows after 5 seconds, and says which server opens.
- When the open board holds a text that nobody sent, a sheet asks once the next board is ready. "Cancel" keeps the board.
- Neither window has the open and close animation of macOS during the switch. A first open and a close by the person keep
  it.
- In full screen, the next window fills the same display. macOS gives it a Space of its own and slides there. The old
  window closes after that, because macOS can refuse the slide while another such window closes.
- Tauri can put many web views into one window, but only with its `unstable` feature. Command-C and Command-V then
  [do not reach the page](https://github.com/tauri-apps/tao/issues/1405).

The log is `~/Library/Logs/ai.reyz.soba/Soba.log`. It names each navigation and link that the app
refused. The servers, the last board of each one, the appearance and the place of the board window are in
`~/Library/Application Support/ai.reyz.soba`.

## The servers

The app is the same for each team, so no build names a server. A person adds the server of the team with its address,
and the board of this Mac is there from the first start. `src-tauri/src/server_list.rs` keeps the list in
`servers.json`, in the order of the person. No secret stands in it. `src-tauri/src/server_file.rs` writes the file as a
whole and then puts it in the place of the old one, so a stop in the middle leaves the old list.

1. **Add Server** takes an address such as `design.example.com`, and always asks it over `https`.
   `src-tauri/src/access_metadata.rs` reads who signs the people in, and `src-tauri/src/new_server.rs` keeps the answer.
2. The app shows the host of the team, and saves the server only after a press on "Add".
3. The sign-in starts. After it, the app asks `GET /api/server` for the name of the server. An older server has no such
   route and still lists its boards at `GET /api/boards`, so it stays under the name of its host. A new website with
   neither of them is not Soba, and goes out of the list again. The app never takes out a server that the person had
   before.

- An address with a `*` or another sign of a pattern is refused, because a right for it would open to every host that
  fits. The app skips such an address in `servers.json`, and so an entry that it cannot read or that stands twice. It
  then keeps the old file as `servers.backup-<time>.json` beside it, because the ID and the address in an entry lead to
  the web data and the token.
- A name loses each sign without a picture and each one that changes the direction of the text, so it cannot look like
  another name. The list shows the end of a long host, and "Add Server" shows the whole one.
- The menu of a row has Rename, Move Up, Move Down and Remove. A drag moves a row too: its place in the list stays empty
  until the drop, and a drag to the edge scrolls a long list. The order is the one of File > Open Server, where
  Command-1 to Command-9 open the first nine. A new name is for this Mac only.
- The app asks for the name of the team again at each load of a board. A board opens without that answer, and a server that
  gives none keeps its earlier name. A name that the person gave always wins, and so does "This Mac". An open board that only
  comes to the front asks nothing.
- When the same team makes a new application in Access, its audience tag changes. The next sign-in saves the new one. When
  the address belongs to another team, the app stops and asks the person to remove the server and to add it again.
  Without any Access in front of it, the app opens nothing.
- **Remove** closes the window, and deletes the token, the last board, the web data and then the entry. The token goes
  before the row, so a server that comes back at once needs a new sign-in.
  `src-tauri/src/removal.rs` goes on at the next start when the app ends in the middle. The boards and the comments stay
  on the server.

## Links and invitations

An invitation is the web address of a server, such as `https://design.example.com/`. It holds no secret, and Cloudflare
Access still decides who gets in. "Copy Invitation Link" stands in the File menu and in the menu of a row. The board of
this Mac has none. The person opens the address in a browser, signs in, and the page there leads to the app.

`soba://<host>/` opens a server in the app, with the view behind it: `soba://design.example.com/?board=main#screen=Cart`.
macOS starts the app for it, by the scheme in `src-tauri/Info.plist`. `src-tauri/src/deep_link.rs` reads it:

- A server of the list opens at that view, or at its last view when the link names none. An open board that holds a
  comment that nobody sent keeps its page.
- Any other host opens "Add Server" with the address filled in. No request goes out before a press on Continue. The view
  opens after the first sign-in.
- Any website can hold such a link. So it names a host alone, with a dot in it: no port, no path, no account, no
  `localhost` and no IP address. The app drops every other link, and only comes to the front. The log says so.
- macOS can start a second copy of the app for a link, and gives the link only after the setup. So a copy that finds
  another one waits up to two seconds for a link, in `src-tauri/src/second_copy.rs`. It leaves the link in
  `waiting-link.txt` in the data folder and ends, and the first copy opens it.

macOS binds the scheme to an app that it knows, so a link reaches a built app, and not `bun run start` in this folder.

## Notifications

While the app runs, it asks each server except the board of this Mac for `GET /api/inbox` once a minute, with the token of
the person. `src-tauri/src/inbox.rs` shows a notification of macOS for each new mention and each new reply. It has the name of
the author and the start of the comment.

- A press on it opens the comment. An open board shows it with no load of the page, and one with a text that nobody sent
  stays as it is.
- The first answer after a start and after a sign-in shows none, because the comments from before stand in the Inbox of the
  board. A comment on the person's own board is there too, and brings no notification.
- One answer brings 10 notifications at most.
- macOS asks for the permission at the first notification. System Settings > Notifications changes it later.
- A notification leaves the notification centre after a day. After a quit, a press on an earlier one only starts the app.
- A build without a bundle, as `bun run start` makes it, shows none, because macOS knows no such app.

## Updates

A release looks for a newer version 20 seconds after its start and then once an hour, by the clock of the Mac.
Without a network it tries again after 15 minutes, then after 30, and so on up to a day. `src-tauri/src/updates.rs`
holds it, on top of `tauri-plugin-updater`, and `update_schedule.rs` the times. The address and the public key are the
section `plugins.updater` of the config, and only a release has it. Every other build has no menu item for it and sends
no request.

- The app loads the new version by itself and checks its signature. It shows no sheet then. The open board shows a card
  over the foot of its sidebar: "Soba 0.2.0 is ready", with "What’s New" and "Restart". The card stays until the restart.
  While the sidebar is closed, the button that opens it has a blue dot.
- The item in the app menu reads "Restart to Update…" meanwhile. So the person also finds the update on the start page, and
  on the board of an older server, which does not know the card.
- After a press on "Restart", the app asks the open board whether it holds a text that nobody sent. When it does, a
  sheet warns first. A board that gives no answer in a second counts as one that does.
- The app then reads the manifest once more. It drops the file when the release does not offer it any more, and
  installs nothing without a network. A newer release takes the place of the one that waits.
- "Check for Updates…" in the app menu checks at once, and answers each time with a sheet: "Restart Now" or "Later" for
  a new version. It ends a check that the app runs by itself. The sheet asks the person to send each comment first.
- The restart opens the board that the person used last, at its last view and in its last place.
- When an update does not install, a sheet tells why. The card then takes another press.
- The app updates itself only in `/Applications`. macOS runs an app from a disk image or from Downloads in a folder that
  nobody can change. The check then sends no request, and the app says what to do.
- By itself, the app shows a sheet for two faults only: it is not in `/Applications`, or the signature is wrong. It tells of each
  once in each of its versions, and `updates.json` in the data folder keeps that. The log has every other fault.
- macOS asks for the password of an admin when the person may not change `/Applications`.
- An update can wait for days, so its file does not stay in memory. It lies on the disk without a name, so nothing is
  left of it when the app ends. The updater plugin checks its signature again at the install. A download stops at 200 MB
  or after 30 minutes.

`GET /api/server` names the `lowestAppVersion` that a server needs. An older app shows no board of it, and asks the
person to update. The board loads behind the start page before that answer is there. When the answer comes after the board
shows, the board stays, because it can hold a comment that nobody sent, and the next load asks for the update. So a
server can drop an old route once `LOWEST_APP_VERSION` in `apps/board/server/server-api.ts` is higher than the last app
that used it. Raise it only after that app is out. Until then each change only adds: a new field or a new route.

## Change the name, the icon or the sizes

The board of this Mac and the screen sizes come from `soba.config.json` in the root. `write:config` puts them into the
section `plugins.boards` of `src-tauri/gen/team.conf.json`, and `start` and `bundle:debug` run it first:

- `thisMac` is the board on this Mac, with `commands.start` as the command that starts it.
- `viewports` lists the screen sizes of the Board menu.

`scripts/team.conf.fixture.json` is such a file for the tests. `to-app-config.test.ts` checks that the script writes
it, and the tests of the crate check that the app reads it. So a field that gets a new name on one side fails a test.

`src-tauri/tauri.conf.json` holds the rest:

- `productName` is the name in the window, the menu bar, the start page and the app file.
- `identifier` is the bundle ID.

`src-tauri/Credits.html` names the maker of Soba in the About window. macOS reads it from the app file, so
`bun run start` in this folder shows the window without that line.

Help > Acknowledgements opens `THIRD-PARTY-NOTICES.txt` in the resources of the app. The item is off in an app without the
file.

The icon's source is `src-tauri/icons/AppIcon.icon`. After a change, run
`bun run --filter @soba/desktop icons`, which needs Xcode 26 or later.

A server serves its board at its own host, and the product pages at `pages.<host>`. It lists its
boards at `GET /api/boards`, so the app can tell that a board was deleted. `GET /api/server` gives its name and the
oldest version of the app that it works with.

## How the board knows the app

`src-tauri/scripts/` holds each script that the app runs in a page, and so each name that the two sides share.
The tests of the board load these files, with `apps/board/test/render/mac-app.ts` in the place of the app. So a
name that changes on one side fails there.

The app adds these to `<html>` before the page's own code runs. A browser has none of them.

| What                                   | Meaning                                                       |
| -------------------------------------- | ------------------------------------------------------------- |
| `data-desktop-app="macos"`             | The page lies on the material of a window, and paints no solid body. |
| `--titlebar-area-x`                    | The room that the traffic lights take from the left.          |
| `--titlebar-area-height`               | The height of the title bar row. Center its content.          |
| `data-full-screen`                     | The window fills the screen. Both sizes are 0.                |
| `data-page-zoom`                       | The zoom of the page. Both sizes already follow it.           |
| `data-tauri-drag-region="deep"` (page) | The page sets it on each area that moves the window.          |
| `data-app-appearance`                  | The look that the person chose: `system`, `light` or `dark`.  |
| `data-ready-version`                   | The version that a restart installs, while an update waits.   |
| `--symbol-chevron-right` and others    | An SF Symbol.                                                 |
| `data-server-menu`                     | The app shows the menu of the servers. Only a board gets it, and then has the buttons for it. |
| `data-painter`                         | The app can draw the pictures of the pages. Only a board gets it. |
| `data-agents`                          | The agents that the app can change: `udon claudeCode codex`. A board shows only the rows of these. |
| `data-agent-server-command`            | The command that starts the MCP server. Only a board gets it, and then shows the agents in its settings. |
| `data-agent-runs`                      | The app can start an agent for a mention. Only a board gets it. |

The start page and the boards get them, but `data-ready-version` goes to the boards alone, after each load. A product page gets no symbol and no size, in a frame or alone in
the window.

The person sets System, Light or Dark in View > Appearance, or in the settings of the board. A board asks for
it with the event `change-appearance` on `window`, and the look in its `detail`. The app then calls
`set_appearance`, which takes only these three values. The boards alone have the right to it, so no page in a
frame can call it.

The window, its material and the menus follow the choice, and a page reads it with `prefers-color-scheme`. A frame has the `color-scheme` of its own
`<iframe>` element, so the theme of a story and the look of the app do not touch each other.

### The painter

A board asks for its painter with the event `change-painter` on `window`, and lets it go with the same event. The `detail`
is `true` or `false`. `src-tauri/src/painter.rs` then opens a second web view behind the board, or ends it. The page of
the painter is the address of the board with `?painter`, and the two talk over a `BroadcastChannel`. The
[README of the board](../board/README.md#the-painter-of-the-mac-app) says what it draws.

- The painter shares the cookies and the storage of the board. It has no script of the app, so it can call no command.
- It has the rules of the board for navigations. It opens no window, saves no download, and gets no camera.
- It stands in the window of the board, because a web view in a hidden window gets no animation frames. It is fully
  transparent, and VoiceOver does not see it.
- It has a process of its own. The process ends with the painter, with its window, and when the board leaves its page.

### The menu of the servers

A board asks for the menu with the event `show-server-menu` on `window`, and the place in its `detail`: `x` and `y` in CSS
pixels. `src-tauri/src/server_menu.rs` shows a native menu there, with the servers in the order of File > Open Server, a
check mark at the server of the window, "Add Server…" and "Show All Servers".

- The page gets no answer. So it learns no name and no address of another server, no name that the person gave, and not
  what the person chose.
- The menu opens only after a press of the person, as "The press of the person" says. `forward-server-menu.js` asks for a
  window with an address of the app. The app reads the place from the address and opens no window.
- The address holds a key that is new for each window of a board. A page in a frame gets no key, so it cannot ask for the
  menu.
- One menu is open at a time. The app keeps its place inside the window, whatever the page names.
- An older app sets no `data-server-menu`, and the board then shows no button for the menu. An older board never asks.

### A view of a link or a notification

For a view on another branch, the app sends the event `open-view` on `window`, with the address in its `detail`. A board
that shows the view by itself cancels the event. Else the app loads the page of the address, as for an older board. A page
gains nothing from this event, because it can go to each address of its own server without it.

### The session

A board asks for another sign-in with the event `renew-session` on `window`, and signs the person out with
`sign-out`. The `detail` of each is a function that takes the answer:

- `renew-session` answers with `null` once the new sign-in holds, or with `{ kind }`, a kind of `OpenError` in
  `src/shell.gen.ts`. A page can send the event with no press of the person, so the app asks first, in a sheet on the
  window of the board. The browser opens only after a press on its "Sign In" button. The kind is `signedOut` after
  "Cancel" and while a sheet is open. A call that does not reach the app answers with `signInFailed`.
- `sign-out` answers with `false` when the person is still signed in. Else the board closes with no answer. A start
  page that is open stays as it is, so a page cannot end the sign-in to another server.
- The app sends `session-end` on `window` when a page of the open board met the sign-in page of Access, and the
  server then refused the token. The board stays, so it keeps a comment that nobody sent. The app asks the server
  once in 10 seconds at most, because a page can navigate without end.

### The update

A board asks for the restart into the update that waits with the event `restart-to-update` on `window`. The event names
no version, no address and no file. Its `detail` is a function that takes `false` when the app goes on: no update waits,
the person pressed "Cancel", or the update did not install. The app also answers `false` while a question of this board
is open. The whole restart counts as one question of the page, also with the sheet that tells why an update did not
install. So the pause of "The questions of the app" follows it.

A page can send the event with no press of the person. The worst that follows is a restart into an update that the app
checked itself, and a text that nobody sent still brings the warning.

"What’s New" is a link of the board to the release on GitHub, so it needs no right.

### The questions of the app

A page can cause a sheet for a restart or a new sign-in at any time, also while the person types. So no key answers a question at once: Return does
nothing, Escape cancels, and the button that says yes takes no press in the first second. Tab and Space reach the
buttons when the keyboard navigation of macOS is on. Between two sheets are 3 seconds, so the person can close a page
that asks without end. A window that closes takes its question along.

### The agents

"Agents" in the settings of a board installs Soba in Udon, Claude Code and Codex. The page sends one of three events on
`window`, and can name only one of these agents:

- `get-agents` answers with the state of each agent. A call that does not reach the app answers with `null`.
- `install-plugin` also updates the plugin, and `remove-plugin` removes it. The `detail` has `agent` and `takeAnswer`.
  The answer is `false` when the agent refused the change, or when the person pressed nothing.

One press makes the change, with no question of the app. The app runs the program of the agent with fixed arguments and
without a shell. It looks for the program only in the folders of `agent_program.rs`.

A page must not change an agent alone:

- The app makes a change only after a press, as "The press of the person" says. So a hostile server can wait for the next
  press in its board, and use it to install or remove this plugin. It gains no code of its own on the Mac, and a new press
  takes the change back.
- The right to the change holds only at the origin of a server that the person added, and in the main frame.
- The page names an agent and nothing else. The app installs its own fixed plugin, and removes no other one.
- Each board also reads the states, so its server can learn which of the agents this Mac has.

A board of an earlier version works as before, and gets the states at once. An earlier app still shows its sheets. It
answers `get-agents` with `null` until the person agreed, and a board then offers "Install", which leads to the sheet.

The app keeps no state of an agent, and asks its program each time. A read ends after 10 seconds, and a change after 60,
with all processes of the program. `codex mcp list` contacts each MCP server of the person, so the app asks for the one
server `soba` with `codex mcp get`. `codex plugin list` waits up to 30 seconds for the server of Codex, so the app asks for
the list without the remote plugins of Codex. When Soba comes from there, the app does not see it.

#### Claude Code and Codex

The plugin is in `~/.soba/plugin`, with a marketplace `soba-app` of its own, because both agents take a plugin only from
one. Codex gives no list at all while the folder of a marketplace is gone, so the app writes this folder again when the
settings of an agent name it. The folder goes away with the last agent that uses it. It holds
`skills/soba` and starts the MCP server with `npx`, from the npm package. A plugin, a marketplace or an MCP server of
somebody else stays as it is.

#### Udon

Udon has no plugins. `udon.rs` gives it the MCP server with `udon mcp add` and the skill with `udon skill add`, and writes
no file of it. Udon copies the skill into its own home, so it does not need `~/.soba/plugin`.

- An Udon without these commands takes `udon mcp list` for a message and starts to work. So the app first runs
  `udon help mcp`, which such an Udon refuses. The row then says "Update Udon first".
- A server `soba` is the one of this app when it starts the package in the way of the app. Another one, or a skill `soba`
  without the server, stays as it is.
- Udon still asks the person before the agent does something with the server, as its mode says.
- An older app sets no `data-agents`, and the board then has no row for Udon. An older board shows the other two.

#### The command of the server

Claude Code and Codex start the server in the folder of the open project, and that project can come from somebody else. There `npx`
obeys the project: its `.npmrc` names the registry and options for Node, and a program in `node_modules/.bin` runs in
place of the package, of `node` or of `sh`. The option `--prefix` of `npx` does not close the last two. So the command
goes to `/` first, where only an administrator can put a file, and hands the project over as an argument:

```sh
/bin/sh -c 'cd / && exec npx -y @reyzai/soba@0.1.0 mcp --cwd "$OLDPWD"'
```

Udon starts the server outside of the project, and names the project in `UDON_PROJECT_DIR`. There this variable takes the
place of `$OLDPWD`.

A test in `agent_plugin.rs` runs it with the real `npx` in such projects. The plugin of the repo starts `node` in the
same way.

The command names the version of the app, because a release has one version for both. So an older app starts no newer
package. After an update of the app, the pane offers the update of the plugin, and the agent keeps the older package
until then. It offers the update also for a plugin that starts the server with another command. The app gives the
command to the board in `data-agent-server-command` on `<html>`, so "Another agent" shows the same one.

### An agent in the app

An agent looks at the board through the app, and needs no web browser. The app listens at the socket `agents.sock` in its data
folder. The MCP server of `@reyzai/soba` sends one line of JSON there, and gets one back:

| Request | What the app does |
| --- | --- |
| `open` with the address of a view | Shows the view, and comes to the front |
| `takePicture` with the address of a page, a size and a theme | Gives a PNG of the page, with the errors of its story |

- Only the programs of the person can open the socket. Each of them can get the picture of a page that the person can see. No answer
  holds a token.
- The app knows only the servers in its list. For the pictures it also takes a board of this Mac at another port, because each
  worktree can run its own.
- `src/page_picture.rs` draws the page in a window that nobody sees and that takes no press. It has the data store of the
  server and the rules of the painter. One page loads at a time, for 20 seconds at most.
- A server behind Access gets the token from the Keychain as a cookie. The app takes it back after the picture, unless
  the board of the server is open.

### The runs of the agents

A mention of `@udon`, `@claude` or `@codex` starts that agent on the Mac of the author. The types and the order of the calls are in
[`agent-run-requests.ts`](../board/src/agent-run-requests.ts), with a page that loads again and two windows. In short:

1. The board claims the agents in the press on **Send**, with the text of the comment. The app fixes that text.
2. The board sends the comment, and starts the claim with the thread that the server gave it. A claim counts once, within 60
   seconds, and for the page that made it.
3. The app finds the folder, waits for its turn there and starts the program. Each board of that server gets the list of the runs
   after each change.
4. The app posts the last message of the agent as a comment, with the sign-in of the person. The same request ID makes no second
   comment, so **Try Again** only sends the answer again when it did not arrive. When the server refuses the answer, such as for a
   full thread, the person can copy it.

| File | What it does |
| --- | --- |
| `agent_runs.rs`, `agent_runs/work.rs` | The claims, the list, the queue of each folder, stop and start |
| `agent_run.rs`, `agent_run/` | One program: its options, its lines and its end |
| `checkout.rs` | The checkout of a branch, the hosts of the remotes, and the refs before and after |
| `project_folder.rs` | The folder that the person allowed, and the question for it |
| `agent_access.rs` | The two switches of a project |
| `mention.rs` | The prompt, and the answer without the folders of the Mac |
| `thread_answer.rs` | The comment with the answer |

**The folder.** On the board of this Mac, it is the repository of the project that runs. For a server, it is the worktree that has
the branch of the board. No folder with that branch is a fault, and the app makes no worktree. A project gets a folder only from the
person: the app offers the project that runs here when its `soba.config.json` names the server and the project, else it asks. The
question names the top of the repository, because the agent gets all of it. After a wait, the app looks again whether the folder still
has the branch.

All boards of this Mac have one server, and each folder numbers its threads from 1. So a run on this Mac keeps the folder that
`settings-folder.json` named at its start. While the server shows another folder, its board gets no such run, and no answer goes out.

**The limits.** The app gives each agent these options, and starts none that does not know them. The pane then says that it needs an
update.

| | Udon | Claude Code | Codex |
| --- | --- | --- | --- |
| Commands | `--sandbox in-place` | its sandbox, with no way out | `workspace-write` |
| Questions | `--mode auto` | `--permission-mode auto`, and a question gets a no | `approval_policy="never"` |
| Repository | read only | `.git` and the common folder closed, for the file tools too | read only |
| Internet off | no `--allow-internet` | an empty list of hosts, no web tools | no network, no web search |
| Internet on | `--deny-host` for each remote | the hosts of the remotes stay closed, for the web tool too | a proxy that refuses these hosts |
| MCP servers off | `--no-services` | an empty list of servers | each server off by its name, and no plugin |

- The app also takes the sign-in for Git out of the environment, and no agent gets the browser of the person.
- With Internet on, Claude Code opens a host when a command names it in advance. The auto mode judges each one.
- An MCP server that the person turned on, and a hook in the settings of the agent, work outside of these limits.
- After the run, the app compares `HEAD`, the branches and the tags with the ones from before. A difference is a warning in the
  thread. It also shows when the person commits in another folder of the same repository at that time.
- The app also compares each Git repository inside of the folder: its settings, its hooks and the link to it. An agent can make a
  repository in the temporary folder and move it into the project. An editor opens such a repository by itself, and its settings can
  start a program outside of the limits. A new or a changed one is a warning that names the folder, also when the run fails or the
  person stops it. No write rule can close this: Codex has none for a pattern, and one for Claude Code would also break each test
  that makes a repository. An editor that has the folder open can be faster than the warning.

**The conversation.** A second mention in a thread goes on with the conversation of the first. Else Claude Code makes a copy of the
newest session that is open in exactly this folder. The app waits while one is busy. After **Start Now**, a busy one gives no copy. Udon
and Codex do not tell which sessions are open. **Continue** goes on with the conversation, and sends the comment again when the run
stopped before its agent began.

**The data.** The other comments of the thread go into a file in a new folder that only the person can read, and the prompt calls them
data. `agent-projects.json` and `agent-runs.json` in the folder of the app hold the folders, the switches and the last runs. Both lose
the entries of a server that the person removes. A sign-out stops the runs of the server and deletes them with their conversations,
because the next person there can be another one. A sign-in of another person with no sign-out before it does the same. The app compares
the `sub` claim of the old and the new token, the ID that the server itself knows the person by. When one of them names nobody, it counts
as another person. The folders stay. An answer has 4,000 characters at most, and the folders of the Mac are not in it.

The Mac stays awake during a run, but a closed lid still lets it sleep. A quit stops each run, and the thread then offers
**Continue**. It speaks of changes only when the files of the folder differ from the ones before the run. After a crash of the app,
the program of an agent can go on until it ends by itself.

### The menu bar

Settings, the Board menu and Help > Keyboard Shortcuts belong to the board. The app sends each press to the
page as the event `menu-command` on `window`, with `{ command, size? }` in its `detail`. The page answers
nothing, so no item of the board has a check mark. The items are off on the start page. `src-tauri/src/board_menu.rs` holds them.

### Symbols

macOS draws each SF Symbol while the app runs. Apple licenses the symbols for apps on its own platforms only,
so no file of the repo and no server holds one. The name of the variable is the name of the symbol, with
dashes for dots. The picture has a side of 20 points, with the symbol at 13 points in the middle, and it
stays sharp at each zoom of the page:

```css
.icon {
  width: 20px;
  height: 20px;
  background: currentcolor;
  mask: var(--symbol-chevron-right) center / contain no-repeat;
}
```

- `src-tauri/src/symbols.rs` lists the symbols of the board itself and of the start page. They are there
  before the first picture of the page. A test fails when macOS does not have one of them.
- A board gets any other symbol with the event `add-symbols` on `window`, and a list of names in its
  `detail`. The app calls `draw_symbol` for each name, and adds the variable. One symbol took about 4 ms in a
  debug build, and a board asks once per load. So the app keeps no picture. A page gets 500 symbols at most.
- A name has letters, digits and dots, and 200 characters at most. A name that macOS does not have gets no
  variable, so give `var()` a fallback.
- Apple allows some symbols only for one product, such as `iphone` and `icloud`. A board gets no variable for them.
  The app reads their names from the `CoreGlyphs.bundle` of macOS, and without that file it draws only its own list.
- The SF Symbols app shows since which macOS a symbol exists, and which ones Apple restricts.

## What a page may do

`src-tauri/src/window.rs` gives each server sixteen rights, at its exact origin and in its own window: move the window,
zoom it, change the look of the app to one of three, get the picture of a symbol, restart the app into the update that
the app checked, renew the session, sign out, read the state of the agents, and install or remove the plugin in one of
them after a press. Six are for the runs: read which agents can work and the list of the runs, claim and start one for a mention,
change one, and ask for the sheet with the switches. No answer of the app has a switch, a folder or a session of an agent. The session is the one of that board alone, and no answer holds a token. A page in a frame has no right.
No page can start a download, use the camera, or leave the two origins of its server. A pressed link to another
site opens in the default browser.

A board can also ask for the menu of the servers, after a press of the person. It is no right of Tauri, because Tauri
does not know about the press. "The menu of the servers" describes it.

Two servers share nothing. Each window has a data store of its own, so the cookies, the storage and the service
workers of one server never reach the other.

A page can open a link or a window only after a press of the person, and the default browser shows it. The rules that hold
against hostile code are in `navigation.rs`, `press.rs` and `window.rs`. The page script `apply-frame-rules.js` is a second
line, because a page can fake each part of it.

### The press of the person

Four things need a press: a change of an agent, the start of a run, the menu of the servers, and each link or window that opens
in the default browser. `press.rs` decides for all of them, from the events that macOS gave to the app. No script can make one. To
stop a run needs none.

- A click with the left or the middle button counts, and so do Return, Enter and Space. The window of the event must be
  the one of the board. An item of the context menu counts for the board under it. A press in a sheet, in another window
  or on the menu bar counts for no board.
- The press must be less than 2 seconds old by the time of its event, and it counts for one thing alone.
- `WebKit` also asks for a press before a page opens a window, but it is no witness. It takes each script that the app runs
  in a board for a press, and the page can react inside of that script.
- While VoiceOver or Switch Control runs, the count of `WebKit` is enough for the menu and the links, because these tools
  can press without an event. To install or remove the plugin of an agent, or to start a run with VoiceOver, press Return or
  Space, because its own press, Control-Option-Space, can give the app no event.
- A story that opens a window at another key, when the button goes down, or more than 2 seconds after the press opens none.

The app cannot see what the press was on. So a page can wait for the next press in its window, and use it for one of the
four.

### The window stays with the board

A window shows a board and nothing else. A product page in its place would have no button and no key back. `WebKit`
loads one there for a link to the parent, for a script with `top.location` and for a link that drops onto the window.
Storybook writes `<base target="_parent">` into its pages, so each link of a story without a target is such a link.

1. The board gives its frames a `sandbox` without `allow-top-navigation`. A server from before that has none.
2. `apply-frame-rules.js` stops the press and the drop. A press on such a link does nothing, and the story stays. A
   drop into a text field and into a drop zone of a story works as before.
3. Tauri asks about a navigation without the frame of it, so `decide_policy` cannot refuse the page of the window alone.
   But it tells which page the window loads. When that is not the address of a board, `leave_page` in `opening.rs` goes
   back to the last view that the app saved. The second time in ten seconds closes the board and shows the list of the
   servers, so no story makes a loop.

**Reload** and a server in the list or in File > Open Server do not trust the page that is there. When it is not a
board, they load the board again.

## Sign-in

Cloudflare Access protects a hosted server. The app runs `cloudflared access login`, which signs in
through the default browser, because Google refuses a sign-in inside an embedded web view. The tool is inside
the app, so nobody installs it.

One copy of the app runs at a time. A second one, also with `open -n`, shows the window of the first and ends. It
would else delete the files of a sign-in that runs, and not know of a sign-out. `bun run start` in this folder is the same app
to macOS, so quit an installed Soba before it. `tauri-plugin-single-instance` does this with the socket
`/tmp/ai_reyz_soba_si.sock`.

- Before each sign-in the app asks both hosts of the server for the signed answer of Access, as the tool itself does. It
  names the team and the audience of the application. When the team is not the known one, no sign-in starts.
  `src-tauri/src/access_metadata.rs` holds the checks.
- The app asks the same before each request with a token: at an open, at a reload, for each row of the list and after a
  sign-in. So none of these steps gives a token to a host that went to another owner. An open board has no such check:
  its session cookie goes to the host until a reload or until the board closes. The check took about 0.4 seconds on
  one Mac, and it replaced a request without a token of 0.2 seconds. Each step waits 8 seconds at most. When no answer
  comes or Cloudflare fails, the server counts as not reachable, and an open board stays as it is until a reload.
- Access signs its answer again for each request. The app takes one that is 10 minutes old at most, so nobody can use an
  answer from an earlier owner of the host. The clock of the Mac can be 10 minutes fast or 5 minutes slow.
- The app takes the token from the output of the tool, and saves it in the login keychain. The item has the
  bundle ID as its name, and the address of the server as its account.
- The tool writes its tokens to files, and one of them opens each application of the team. So it gets a home
  folder of its own, `~/Library/Application Support/ai.reyz.soba/cloudflared`. The app deletes that folder when
  the sign-in ends, and again at each start. It never reads or changes `~/.cloudflared`.
- The app gives the token to the web view as a session cookie, so `WebKit` keeps it in memory only. The web
  view holds the main thread until a cookie is there, for one second at most. A cookie took 2.6 ms in a debug
  build.
- A token goes only to an `https` server, only when its `aud` claim names that server, and only until its end.
- When a server refuses the account, the start page says so. The browser can pick the same account by itself at
  the next sign-in. To use another one, open `https://<team host>/cdn-cgi/access/logout` in the browser first.
- When the token ends, an open board stays as it is and offers a new sign-in.
- One sign-in runs at a time, and a new one takes the place of the one before. A sign-in belongs to the window that
  asked for it: the start page or a board. It ends when that window closes, and no other window can cancel it.
- A sign-out deletes the item of the Keychain and the cookies, and closes the board. The browser stays signed in,
  so the next sign-in can pass with no question. Other Macs stay signed in too.
- A sign-in or a reload that still runs at a sign-out cannot bring the session back. Each write of a token and
  each sign-out wait for the same lock, and a write drops a token from before a sign-out. When a delete
  fails, the board stays and says so.
- macOS can ask once for the Keychain after a new build without a Developer ID signature, because each such
  build is another app to it.

### The sign-in tool

`mise.toml` in this folder pins the version of `cloudflared`, and `mise.lock` holds the SHA-256 of the official
release for each architecture. The build fetches the release, and stops when the hash is another one. After a
version change, run `mise lock --platform macos-arm64,macos-x64` from this folder. `mise install-into` installs a
tool also when the lock has no hash, so the script runs `mise lock --check` first.

Cloudflare supports a version for one year. The tool starts Sentry at each run, and no option turns it off. In
2026.12.2 only the `tunnel` commands and the updater report an error to it, and `access login` reports none. A login
that fails, watched through a proxy, called the address of the server alone. A login that works also asks
`login.cloudflareaccess.org` for the token. Look for `sentry.` in
`cmd/cloudflared/access` and `token` of a new version.

### The notices of the other parts

The app ships the licence of each part that somebody else wrote, as `Contents/Resources/THIRD-PARTY-NOTICES.txt`. The
build writes it from the files of the window, from `Cargo.lock`, from the page of `rustc` about the standard library and
from the released `cloudflared`, and stops at a part with an unknown licence.
[`@soba/notices`](../../packages/notices) says what to do then.

- `cargo-about` reads the crates with `about.toml`. `mise.toml` pins it, for a Mac with an Apple chip.
- Go lists the modules inside `cloudflared` and downloads their sources. Google's `licenseclassifier` finds the name of
  each licence, because a Go module names it nowhere. `go-licenses` reads the source of a program, not a finished one.
  It would need a clone of `cloudflared`, and could then list other modules than the ones in the release.
- It takes about 10 seconds. `bun run start` in this folder writes the file only when it is missing.
