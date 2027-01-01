# Soba

One board that shows every state of every page, live, from the built Storybooks that `soba.config.json`
names. A new story shows on the board with no other step.

Run `bun run start` from the root of the repo. It builds the client and the stories of the example, starts the
board and prints its address. In your own project the command is `npx -y @reyzai/soba@latest start`. After a change of the sources it
builds that Storybook again, and an open board shows the new screens by itself.

- One small Node server serves the files. It holds none of them, so it needs about 35 MB and no processor time at
  rest. Vite needs about 380 MB for the same board.
- The newest builds stay in `node_modules/.cache/soba`, beside `soba.config.json`. The next start shows the last one
  at once. When the sources changed since then, the terminal says so, and the new build shows when it is ready.
- A Storybook that does not build keeps its last build on the board, and the others still build.
- A build waits until the files rest for 3 seconds, and runs at the lowest priority.
- After a build, the next one waits as long as the last one took, at most 30 seconds. While an agent saves all the time,
  the computer still rests half of the time.
- To work on the code of the board itself, run `bun run dev`. Vite then loads each change of the client by itself. It
  shows the `storybook-static` that `bun run example` builds.

The states of a page stand on a canvas, as in Figma:

- In the Hand mode, drag or scroll to pan. Pinch, or hold Cmd or Ctrl and scroll, to zoom.
- In the Interact mode, each page is live: press, type and scroll in it. Pinch still zooms the canvas.
- Press H for Hand, V for Interact, C for Comment and T for Text. Escape goes back to Hand. Hold Space for Hand.
- Press F to show the page under the pointer in the full view. Its header has the way back, the state before
  and after, the size, the theme and the language. F, Escape and the arrow keys work too. A card that shows a picture
  fills the window with it at once, and a line says that the live page loads. The page takes the place of its picture
  as soon as it is ready.
- After a press in the page, Escape goes to the page first. The full view stays when the page used the key, for
  example to close its own menu. A menu that the browser itself closes counts as not used. The button in the
  header always goes back.
- A press on a link of a story goes to the page that [`routes`](#the-links-of-the-pages) in `soba.config.json` names
  for its path. A link that the app of the story handles itself, as a router does, works as always.
- Escape does one step at a time: it closes a menu or a dialog, then an open comment, then ends the Comment or
  the Text mode, then the full view, then the states side by side.
  An older Safari or Firefox keeps Escape for itself. The first press there also ends the full screen of
  the browser, and the page then fills the window.
- Press `+` and `-` to zoom, Shift+1 to see all states and Shift+0 for 100 %.
- Press ⌘K, or Ctrl+K, to search the flows, the pages and the states. Enter goes there. A page with a search of
  its own keeps the key while you work in it. The sidebar and the toolbar then open the search of the board.
- The board follows the light or dark look of the system, until you pick one in Settings. The screens follow
  the system too, until you use the switch in the header. The switch is for the screens only, and the browser
  keeps its choice.
- Drag the edge of the sidebar to change its width, or use the arrow keys on it. A double click gives the
  first width back. The browser keeps the width.
- Press a state in the sidebar, or double-click its card in the Hand mode, to fly to it.
- The two icons in the middle of the foot of the sidebar show the list of the screens or the list of the
  flows. A sideways swipe over the list does the same. The canvas stays as it is.

A second branch's board takes the next free port, so two designs show side by side in two tabs.

A board without stories tells what to run. When the stories do not load, it says why: no answer, a problem
of the server, an ended sign-in or a deleted board.

## The size of a page

The header has the configured sizes: Desktop, Tablet and Phone. Each card then has the real viewport of that
size.

- Drag the right edge, the bottom edge or the corner of a card for a size of your own. A label shows the size.
  The page takes a configured width or height when the edge comes near to it. A double click goes back.
- With the keyboard, go to an edge and press the arrow keys. Home and End give the smallest and the largest
  size. A page has 320 to 2,560 pixels in width, and 320 to 6,000 in height.
- Only the card that you hold changes while you drag. The others follow when you let go. No page loads again.
- With **Full height** (⇧H), each card grows to the end of its page. A page with a part as high as its window has no
  end. Such a card stops after three growths, and the page scrolls in it. A list that loads more at its end
  grows its card up to 6,000 pixels.
  The header of the full view has no such toggle, because the page fills the window there.
- The size is always in the address, so a copied link opens the same one for each person. The browser keeps
  it too.

## Settings and shortcuts

The gear at the foot of the sidebar opens the settings, and so do the menu under your own face and ⌘, in the
Mac app. The browser keeps each setting, and no server gets it.

| Pane | What it holds |
| --- | --- |
| Account | Your name and email address, the end of your sign-in, and which board is open. Nothing here can be edited. |
| Appearance | The light or dark look, the app color and its tint. **Neutral** brings the greys of macOS back. |
| Board | The cursors and the comments of the team, or your comments on the board of your computer, a reset of the sidebar and the view, and the licenses of third-party software. |
| Shortcuts | Each key of the board. |

The app color goes to the window, the panel and the accent. The screens keep their own colours.

The account comes from the token of your sign-in, and the server sends it to you alone. A fact that the server
does not know has no row:

- The token does not say how you signed in.
- Only a board that CI published has a commit. Your live board shows saves that no commit holds yet.
- Only the Mac app has a version.

The Account pane and the menu under your face have **Sign out**. It also deletes the pictures of the pages from the
browser. In a browser, a sign-out of Cloudflare Access
ends the session of every application of the team. In the Mac app it ends the session of the app alone, and the
browser stays signed in.

## Share your branch

Each person has a live board for each git branch. The team opens it in the browser, with no repo.

1. Install `cloudflared` once: `brew install cloudflared`. It must be 2026.8.0 or later.
2. Run `bun run share` in your worktree, on your branch.
3. Sign in, in the page that opens. The command opens it only when your sign-in ended.
4. Send the address that the command prints.

The command runs until you press Ctrl+C. After each change it waits until the files rest for 10
seconds. A file that git ignores is no change. Then it builds each Storybook whose sources changed and publishes it. An open board shows the new version
by itself, and the page, the picked state and the zoom stay. Each story in view loads again, so a text
that somebody typed in a story goes.

| One save of a page of a large app, on an M-series Mac | Cost |
| --- | --- |
| From the save to the board of a teammate | 22 s, or 33 s on a busy Mac, with the 10 s of rest |
| Processor time of the build | 13 s, at the lowest priority |
| Peak memory of the build | 2.6 GB, for 6 s |
| Between two changes | 0 % of the processor, about 100 MB |

The computer builds one Storybook at a time, over all worktrees, projects and commands. So `bun run start` and two
worktrees that share at once take turns. Each command keeps its builds in a folder of its own, and copies a build of the
same sources that another command of the worktree has. The builds stay in `node_modules/.cache` for the next start, and each command removes its old ones.

When the server gives no answer, the command tries again for about 2.5 minutes. After that, your next save
tries again.

The branch in the header, before the name of the page, opens the list of all branches. A row has the face of the person,
the branch, how many states are new, the time of the last publish and the number of open comments.

- Press a row to open the same page on that branch. The open board stays on the screen until the next one is here.
- Your first visit to a branch shows only what the whole branch changed. **Show all** ends that.
- A blue dot marks a branch that you did not open yet in this browser, in the list and on the switch. Your own branches
  have none, and it goes away 14 days after the last publish.
- **In use** marks a board that somebody has open, up to a minute late.
- The board reads the list again when you come back to its window.

The server counts the new states at each publish of a branch, and keeps their IDs. A publish of `main` takes the
states away that `main` has now. So a merged branch goes down to no new states, and nobody publishes it again. A
branch that nobody published since the server counts has no number until its next publish.

A state that `main` does not have carries the mark **New**. The board of `main` is compared with the version
that it showed before.

- Press the icon at the left of the foot of the sidebar, and pick since when a state counts as changed. The screens and the
  flows then show those states alone. A line over the list names your pick, and **Show all** ends it. Only there, the
  tree has the states that are gone, with the mark **Removed**. Such a state opens its page from before.
- The board compares the IDs of the stories. So a renamed state is a new one, and the old name is gone.
- Press the three dots beside the name of a state and pick **Versions**. The page before and the page now then stand next
  to each other. A comment goes on the page now.
- A line under the tree says so when the comparison did not load.

| Pick | Compares with | Where |
| --- | --- | --- |
| **Whole branch** | The commit where the branch left `main`. On a branch that CI publishes, the last version of `main` | Everywhere |
| **Since the last version** | The version before | The board of `main` on a server |
| **Since my last visit** | What the board showed when you last looked at it, at least 10 minutes ago | Everywhere |
| **Uncommitted** | The last commit | On your computer, and on a live board |
| **Last commit** | The commit before it. Your files that are not committed do not count | On your computer, and on a live board |
| **Since my last question** | What the board showed when you last wrote to Claude Code, with the plugin of Soba. On a live board, it is the question of the person who shares it | On your computer, and on a live board |

The mark **Changed** stands at a state whose code or style changed. The computer that builds the pages finds them. So your
own board has the mark, and so has each live board while its person runs `bun run share`. A board that CI publishes knows
only new and removed states.

- The comparison reads the code of the two builds and opens no browser. It takes about a second, also for hundreds of
  pages.
- The board loads each page to show it. The page then tells which functions it ran, and what it looked like. So a change
  of a function that a page never runs gives that page no mark.
- A page that looks the same before and now loses its mark. For that, somebody opens both: pick **Versions** beside the
  name of the state. A page with a clock or a frame of another site keeps its mark.
- Code that more than 90% of the pages use marks none of them. A line over the list tells it once. A product with fewer
  than 20 states has the mark at each of them.
- Most pages import the router, and the router imports every page. So nobody knows if a page that the board never showed
  runs the changed code. Such a page carries the mark **Not compared** until somebody opens it.
- A build knows its code when Soba built it and its Storybook uses Vite. The pages of any other build carry the mark
  **Not compared**, until somebody opens both versions of them.
- A commit that the board never showed builds first, in a checkout of its own. `texts.install` in `soba.config.json` holds
  the command that installs the packages there. This build is the slow part, and the board says that it prepares the
  comparison.
- `bun run share` publishes first and compares after it, so nobody waits. It also publishes the pages of the commits, for
  the look at a page before and now. A new save does not stop a comparison: it runs to its end, and the newest version
  follows. Until then the board shows the changes of the earlier version, and says so.
- On a live board, the pages that anybody opens count for all. The command asks for them once a minute.
- The board says when the comparison failed, or when the computer that shares is gone.

### Two people on one design

1. Split the design by page, or by state of a page. Two people then edit no story file together.
2. Each person works on a branch and a worktree of their own, and runs `bun run share` there.
3. Each opens the branch of the other from the header. Comments and follow work there.
4. To build on the work of the other, merge their branch into yours with git. Your board then shows both.
5. Each branch reaches `main` through its own pull request. CI then publishes the board of `main`.

Only you publish to your boards. Nobody edits the code of another person through a board.

### The end of a live board

- A live board goes at the latest 30 days after its last publish or the end of its last visit, with its files and
  comments. Its link then says that the board was deleted.
- A merge alone changes nothing on it. Its comments stay on it, and none moves to the board of `main`. Resolve
  the open ones before the merge.
- You can delete your own live board at any time, with its comments: open it, press the name of the branch in the header,
  and then **Delete this board…**. `soba delete --branch <git branch>` does the same, also when Git has the branch no more.
  A `bun run share` that still runs for the branch publishes the board again with your next save.
- The board of a branch that is gone goes by itself. `bun run share` and `bun run start` look for it when they start. They
  delete only a board that this clone published, when no remote has the branch any more. A branch that is checked out, or
  that you never pushed, counts as gone only after you delete it in the clone. A board with open comments stays, and the
  command prints how to delete it. So does one that somebody has open.
- A renamed branch gets a new board. The old one is then the board of a branch that is gone.
- A board from before each branch had its own is named `live:<person ID>`. It opens, and nobody
  publishes to it. Its person deletes it with `soba delete --board live:<person ID>`. Its 30 days start when somebody next opens any board.

## Flows

A flow shows the way of a person through several states, such as a sign-in. Press the **Flows**
icon at the foot of the sidebar, and then its name. The states then stand from left to right, and each arrow says what the person does.

A flow is a hand-written list of steps in a file `flows.json`. The file stands beside the `index.json` of a
built Storybook, so it reaches every board with the stories. A Storybook without the file has no flows.

```json
[
  {
    "name": "Sign in",
    "steps": [
      {
        "from": "app/sign-in-sign-in--email-step",
        "action": "Enter the email",
        "to": "app/sign-in-sign-in--code-step"
      }
    ]
  }
]
```

- A state has the ID `<prefix>/<story ID>`. So one flow can go through several Storybooks.
- Put the main way first. It becomes the top row, and each branch goes under it. The presentation follows the
  same order.
- Two steps from one state make a branch. A step to a state on the left makes a way back.
- A state that no story has stands in the flow with a red dashed border and its ID. The rest still shows.
- Two steps between the same two states share one arrow, which says both actions.
- `bun run verify:flows` fails when a flow names a state that no story has, or when two flows have
  one name. The path of the file is `flows` in `soba.config.json`.
- A label has the room between two cards, so two or three words read best. It hides while the canvas is too
  small for it, and shows again as you zoom in.
- The main way starts with the first step, and takes the first step out of each state that it reaches. Its
  arrows are stronger than those of the other steps.
- Point at a card to see its arrows, or at an arrow to see its two cards.
- Each name of a flow must be different, because its address holds the name.

## Selected states

An agent can show you several states together, from one page or from many. Ask for it, for example "show me each state
that you changed". The canvas then has only those states, under the name **Selected states**. The link holds their IDs, so
it opens the same states for everybody with the board. A state that no longer exists is not on the canvas.

## Side by side

Press the three dots beside the name of a state, and pick Languages, Themes or Screen sizes. The canvas then
shows that one state in each of them. Its address is a link, and a person who follows you goes there too.

- The arrow before the name in the header goes back to all states, at the card that you came from. Escape does the same
  in the Hand mode. The name of the page and the state in the sidebar go back too.
- The states of the page give their places up, so only the pages side by side are loaded. The bound of ten
  pages holds here too: more than ten load from the middle of the canvas outwards, as below.
- Each page starts at the first state of its story. The presses of a person in the card are not there.
- A comment is on the page with its own theme, language or size, and on no other one.

## Presentation

Press the play button in the toolbar. The states of the page then fill the window, one after the other.

- The right arrow key shows the next state, and the left one the state before. F or Escape ends it.
- To show only some states, press the three dots beside a name and pick In the presentation. The board
  forgets the choice when you go to another page.
- People who follow you see the same state.
- A press in a page gives it the keys. A part of the page that uses the arrow keys, such as a field or a
  list of tabs, then keeps them.
- The states before and after the open one load early. A story with presses takes the focus while it loads,
  so it loads only when you go to it. A state with a picture shows it while its page loads. Without one, the open state
  stays and a line says which one loads. Escape ends that wait too.
- It works side by side too, and then shows the same state in each language, theme or size.

## Memory

Each page is a whole app, and one large page takes about 220 MB in WebKit. So the board keeps few pages. At the first
visit the pages show live, as soon as they can. While you rest for a second, one page after the other gives a picture of
itself, and the picture takes its place on the card.

- In the Interact mode a card is as good as live. The page loads when the pointer rests on its card, and it
  takes the press that woke it. Until the page is there, the picture stays.
- Three pages at most stay beside the pictures, in this order. Only the first group can be larger:
  1. the page in the full view, the picked state, the page with the open comment, the page with the focus, the page
     that you used last, the one that you pressed or pointed at last, a page with a comment or a text that is not
     saved, and a page that a follow needs
  2. the pages that you used, and those that you pointed at. The one that nobody used goes first, and then the one
     that you used longest ago
  3. the pages in view, when the zoom makes them clearly larger than their pictures. A picture has one pixel for
     each pixel of the page
- Two pages load at the same time, from the middle of the canvas outwards, and one more when a person waits for it.
  No page draws its picture while another one loads, while you move the canvas or type, or in the full view.
- In WebKit the pages share one thread with the board. So no page starts to load while you scroll, type, press or move
  the pointer, and none loads or draws while a comment or a text that you write is not sent. The pages
  go on once you rest. A page that you wait for loads at once.
- Ten pages at most show live before the first one draws. After that, a canvas with more cards loads two pages, and
  the next ones wait until those gave their pictures.
- A page goes only while no other page loads or draws. The service worker of a new page can ask another page for its
  mocked answers, and a page that is gone never answers.
- A page that nobody can draw right stays live, such as one with a video, or a story whose mocked answer never comes. The
  [bridge](../../packages/bridge#the-channel) says which. The board asks each page two times at most. The board
  then holds ten pages at most, and a line on the canvas says how many pages in view are empty.
- A picture is right for one version, size, language and theme, and for the new texts of the team. When a text
  changes, only the pages with that text load again.
- After a new build, all pages load again. An app puts its shared code in files that most stories load, so a change
  of one component gives nearly every page new files. Each card keeps its old picture until its new page rests, and
  turns a small wheel beside its name.
- A picture also holds where the elements of the comments are in it, so each pin stands at its element without the
  page. At the full height, it holds the height of the page.
- A page that you pressed, typed or scrolled in counts as used, also with an open dialog. It goes only when another page
  needs its place, and the one that you used longest ago goes first. It then stands at its first state when it loads
  again, and what you did in it is gone. The card does not say so.
- Behind other windows and in a tab in the background, no page starts to load, because the browser slows the stories
  there. The pictures show there too. After a minute, only the pages that a person changed or uses stay. A page that
  gave no picture yet goes too, and loads again when the board shows.

### The painter of the Mac app

In a browser, a page has to load on the board before it can give its picture. The Mac app has a painter: a second web
view that nobody sees, with its own process, its own thread and its own memory. So the board does not wait for a page
that loads, however many cards the canvas has.

- The board asks the painter for the pictures of the cards that are at most one window away, from the middle of the
  window outwards. The painter loads two pages at the same time, each at its own size, and a story with presses alone.
- WebKit keeps a part of the memory of each page that is gone. So the app opens a new painter after every two loads, and
  closes the last one two seconds after the last picture. The process then ends, and macOS gets all of its memory back.
- On the board, a page loads only when you press or scroll on its card, comment on it, or make it larger than its
  picture. The pointer alone loads no page.
- A page that gives no picture two times shows live on the board. The board then holds four pages at most.
- When two painters one after the other stay silent for 45 seconds, the board goes on as in a browser until it loads
  again.

### Where the pictures are

The window keeps up to 50 MB of them. With a server, the browser also keeps up to 200 MB for the next visit, in the
Cache API of the board's own address. A page has one picture for each size, language and theme, so the picture of a new
version takes the place of the old one. Above the limit, the oldest picture goes first. No server gets a picture.

A picture shows a page of your product, so it is private to one person. Each person has a cache of their own. A
sign-in of another person deletes the one before, and **Sign out** deletes all of them. A session that only runs out
deletes nothing. The projects of a server share the 200 MB of a person, and no project shows a picture of another one.
When somebody removes a board, its pictures stay until the limit or the sign-out. The files of the pages are in the browser's own HTTP cache as before, and a sign-out leaves them
there.

A board without a server keeps the pictures in the window alone, because its pages change with each build.

### What it needs

These are the numbers of a product with large pages: ten cards of 1440 x 1000 on a Retina screen, in WebKit, with
all processes of the window together.

| Case | Memory |
| --- | --- |
| Ten live pages, before the board had pictures | 2.6 to 4.1 GB, with a peak of 3.6 to 4.7 GB |
| The first visit, while the pages load and draw | a peak of 3.5 to 5.7 GB, for 15 to 18 seconds |
| Pictures only, right after the first visit | 0.5 to 2.0 GB |
| Nine pictures and one story that loads without an end, right after the first visit | 1.5 to 3.3 GB |
| A new build, while the pages load again | a peak of 3.5 GB |
| The first visit to 39 cards, all in view | a peak of 6 GB, for about one minute |
| Pictures only, in the next visit | 0.4 GB |
| Nine pictures and one story that loads without an end, in the next visit | 1.0 GB |
| One live page, two, and three | 0.9 to 1.1 GB, 1.4 GB, and 1.6 GB |

These are the numbers of the Mac app on another day, with 42 cards of one screen at their full height. A person scrolled
from second 4 to second 16, and the board stood open for 50 seconds.

| | Without the painter | With the painter |
| --- | --- | --- |
| The board does not answer, all moments together | 11.1 s | 0.8 s |
| The longest of these moments | 0.4 s | 0.2 s |
| Peak memory of the board | 2.7 GB | 1.1 GB |
| Peak memory of the painter | - | 1.4 GB, and nothing after its end |

One of the cards shows a page that loads without an end, so its page stayed live on the board. It took about 0.35 GB.

At the first visit the first pages of ten show after 2 seconds, and the last one after 7 to 10, as before the board had
pictures. The last picture is there after 15 to 18 seconds. The first visit takes 32 seconds of processor time, and 25
without the pictures. The next visit shows all cards after 0.3 seconds, and takes 1 second of processor time in place of
19. These times are from a busy Mac. More loads at the same time are not faster, because all pages share
one thread in WebKit. One page draws its picture in 0.2 to 0.4 seconds, after 0.3 seconds of rest.

A known limit: WebKit does not give the memory of a page back when the page goes. Of ten pages that the board had
removed, some were still there after 30 seconds, and their memory went only with the next clean-up of WebKit. So the
memory after a first visit, or after many changes of the screen, can be 1 GB higher than the pages in use need. It does
not grow without an end: a walk through ten pages stayed between 1.0 and 1.3 GB.

## Working together

The server of the board joins the people who have the same board open. Without it, the board works for
one person and shows no faces.

- The header shows a face for each person. Point at it for the name and the page. Press it to follow.
- Each person has a cursor with a name, on the same point of the page or the canvas at any zoom. It stays at its
  last point while the pointer rests. While the pointer is in the sidebar or the header, it stands at the edge of the canvas.
- While you follow, your view goes where theirs goes. Any press, key or scroll of your own ends it. The
  screens then go back to your own size, theme and language.
- The megaphone asks the others to follow you. Each of them can take or refuse it.
- While you follow a person who works in a page, that page shows a mirror of theirs: the typing, the
  menus and the scroll. You cannot press in it. Your own page comes back when you stop.

> [!NOTE]
> The mirror shows all that the person types, except in a password field. A page records only while
> somebody follows. Give an element the class `rr-block` to leave it out, or `rr-mask` to hide its text.

## Comments

- Press C, or the bubble in the toolbar, for the Comment mode. A press on a page places a pin there, and
  the page does not get the press. Escape goes back to Hand.
- With the keyboard, move the mark with the arrow keys, or faster with Shift, and press Enter.
- Enter sends a comment, and Shift+Enter starts a line. A text stays until the server has it, also after
  you close the comment. The browser asks before it closes a board with such a text.
- When a person deletes a comment while you write in it, the board gives your text back to copy.
- A pin stands at its element at each size, theme and language. When the element is gone, the comment
  says so.
- The Comments button (⇧C) opens the list of every comment. A press there goes to its state. A comment whose
  state is gone opens in the list.
- In a narrow window the list takes room from the sidebar, and in a smaller one the sidebar goes away. It comes
  back when the list closes. The button of the sidebar brings it back too, and closes the list.
- The sidebar shows how many open comments each state, page and folder has.

### Mentions

- Type @ in a comment for the list of the people. The arrow keys move in it, Enter or Tab picks, and Escape closes only
  the list. One Backspace takes a mention away as a whole.
- The list has the people who opened a board of the project in the last 90 days, with the ones of the thread first. A
  person who lost access also stays in it for that long, because Access tells the server nothing about it. An email
  address stands there only when two people have one name.
- "Mentions" in the list of the comments shows only the threads that mention you.
- The Mac app also lists the agents that it can start: Udon, Claude Code and Codex. It starts the one that you mention
  in a new comment or reply. An edit starts none. The thread then shows its steps to you, and to the others only
  its name and that it works. `src/agent-run-requests.ts` holds what the page and the app tell each other.
- After a question of your agent, the reply starts with its mention.
- A browser and an older app start no agent, and the list says so for a name such as @claude.

### Inbox

The third list at the foot of the sidebar shows what waits for you, on every branch and in every project of the server: a
mention, a reply in a thread where you wrote, and a comment on your own live board. The number on its icon counts the
threads. A thread also has a dot on its pin until you open it, and the menu of the projects counts them for each project.

- Press a row to open the comment on its page, also on another branch. The look at it takes it out of the Inbox. Its row
  stays while the comment is open.
- The page asks `GET /api/inbox` when it opens, when you come back to its window and once a minute. The boards save
  the unread threads some seconds after a change, so another branch can be about a minute late.
- It shows the 20 newest threads of a board, on 40 boards at most.
- The Mac app also shows a notification for a mention and a reply. Soba sends no email.

### On your computer

The board of your computer has the same comments, for you alone. It has no cursors, no other people and no new texts.

- A mention there can name only your agents, in the Mac app.
- Nobody signs in there. The author is the `user.name` of Git, or else the name of your user on the computer.
- The comments are in the git folder of the worktree, in `soba/comments.sqlite`. So no commit has them, a new install leaves
  them, and each worktree has its own. They go when you remove the worktree.
- With a server, the board of the team is the place for feedback. The board of your computer is for work that nobody else
  sees yet, and for a project without a server. No comment moves from one to the other.
- Every open window shows a change at once. Two boards that run from one worktree have the same comments, and each shows a
  change of the other after a reload.

## New texts

A person can change a text of a page on the board, with no repo.

1. Press T, or the pen in the toolbar, for the Text mode. A line shows which text the pointer is on.
2. Press the text. The editor shows it in each language, and each form of it, such as the plural.
3. Write the new text. Enter saves it, and Shift+Enter starts a line. Everybody on the board sees each
   saved text at once, on every page that uses the message.

From there, a text goes into the code on one of two ways:

- **On the main board**, press Publish. A saved text is for the board only until then. Somebody with the repo runs
  `bun run texts`, which opens a pull request with the published texts.
  [`share/README.md`](share/README.md#take-the-published-texts-into-the-code) holds its rules.
- **On the live board of a person**, a saved text goes into the message file on the computer of that person by itself, while
  they share the board. Nobody presses Publish.
  [`share/README.md`](share/README.md#the-saved-texts-of-your-board) holds its rules.

The bar of a live board says where the texts are:

| The bar says | What it means |
| --- | --- |
| Saved | The share of the board runs, and takes the text now |
| In the code | The message file has the text. It goes off the list with the next version of the pages |
| Waits for Alice Adams | Alice does not share now. The text goes into the code when she shares the board again |
| 1 not in the code | The list says why, such as another text in the file |

It has these rules:

- A variable such as `{count}` is one block, because the code fills it in. A text without one of its
  variables cannot be saved. The editor offers a lost one to put back.
- One person at a time changes a message. The others see who does it, and can take it over. The lock ends
  with the editor, or when another person opens the text after a minute without a key. A second page of the
  same person takes the lock without a question.
- Your own unsaved text stays, also after a lost lock or in a closed editor. The bar counts these texts. When
  a teammate saved a newer text, the editor shows it beside yours before you save.
- **Drop** takes a new text away, also a published one. Once a pull request holds the text, **Remove** only
  takes it off the list. On a live board, **Drop** also puts the old text back into the message file.
- A text goes off the list by itself when a new version of the pages has it.
- When the code got another text in the meantime, the list says so. Write the text again, or drop it.
- The list names who changed and who published a text. It also says why a command left a text out of the
  code. To try it again on a live board, save the text again.
- The board that CI publishes for a branch has no Publish, because the pull request takes its texts from the main board. No
  person shares it, so its texts stay on the board.
- With the keyboard, move the mark with the arrow keys, or faster with Shift, and press Enter.
- A text that a page draws into a picture, or that no message holds, such as the name of a person, does not
  change here. There is no Text mode in the full view.
- A board has at most 1,000 new texts, of 4,000 characters each.

The server takes a new text only from a person at the board. A page cannot write, lock or publish one.

`texts` in `soba.config.json` turns the mode on. Without it, the board has no Text mode. Soba needs no library for
translations: mark the texts with one function, and name the message files, as
[`@soba/bridge`](../../packages/bridge#the-message-of-a-text) says. A Storybook without marks has no text to change.

## A team, on this computer

`bun run start:worker` starts the board as it runs for a team: the built client on the real Worker, in
the local runtime of Wrangler. It prints one address per person:

| Address                       | Person      |
| ----------------------------- | ----------- |
| `http://alice.localhost:6020` | Alice Adams |
| `http://bob.localhost:6020`   | Bob Brown   |
| `http://carol.localhost:6020` | Carol Clark |

Open two addresses in two tabs, and two people look at the board. A cookie belongs to a hostname and
not to a tab, so the person is in the hostname.

- It publishes the built stories to `branch:main`, and as Alice to her live board of the branch
  `feat/new-charts`, and again after each build. A change of the client or of the Worker is there after a reload of the page.
- It publishes a second project, `press-kit`, with the settings in
  [`examples/press-kit`](../../examples/press-kit/soba.config.json).
- The boards and their comments stay in `apps/board/.wrangler/state`. Remove the folder to start empty.
- A second one needs another port: `bun run start:worker -- --port 6021`.

It is for one computer only. `dev/` makes a key at each start and signs the people in with it. The key
stays in memory, and the addresses answer on this computer alone. A deployed Worker holds no part of
`dev/` and refuses its tokens: it reads the keys of a real Access team, and checks the issuer and the
audience.

## A server for a team

`npx -y @reyzai/soba@latest setup` makes the server in the Cloudflare account of a team, and `npx -y @reyzai/soba@latest deploy` brings a new version to it.
[The guide of the package](PACKAGE.md#a-server-for-a-team) says what a team needs, what it costs and how to remove a server.
[`share/README.md`](share/README.md#the-server-of-a-team) says how the commands work. They deploy the built Worker, which
only the package holds. So in this repo, run `bun run pack` first, and then `node dist/soba/commands/soba.js deploy`.

`wrangler.jsonc` holds only the values of the tests, and `wrangler.example.jsonc` those of a deployment.

The server has these limits:

- A story can set a cookie for the parent domain of the two hostnames. Publish only stories of
  people that you trust.
- The code of a story runs in the board of each person who opens it. It cannot reach another page, the
  server or a text of a person. It can still do this:
  - Take the focus of the window, and then run the actions of the canvas.
  - Move and zoom the canvas while the pointer is on its page.
  - Report a false error, or a false end of its load.
  - Give false places for the pins on its page, and hide the cursor over it.
  - Name another message for a text on its page. The editor then opens that message, and shows all its texts.
  - Send false mirror events of its page to the people who follow.
- A file of a version has 25 MiB at most, as a static file of Cloudflare has.
- The list of the files of a version has 1 MiB at most.
- A board knows its 1,000 newest requests for a comment, for 24 hours. An older one that comes twice
  makes a second comment.
- A comment has 4,000 characters and 20 mentions at most. The list of the people of a project has the 1,000 newest.
- The list of boards holds 2,000 boards at most. Each board above that still opens at its address.

## From the browser into the Mac app

With `appDownloadUrl` in `soba.config.json`, a browser that opens a board of a server shows a small page: the name of the
project, "Open in Soba" and "Get Soba". "Open in Soba" opens the same view in the app. `src/start.ts` loads that page or the
board, so the small page loads no code of the board and asks for no data. Access asks for the sign-in before both.

- It is off without the address. Then a browser shows the board, as before.
- The address is the one in the config of the deployment, for every project. The one that a project publishes changes
  nothing, so no publisher can send people to another download.
- The board on a computer has no TLS and always stays in the browser.
- The switch is for the way into the app, and guards nothing. A person who signed in could always read the data at the
  addresses of the server. The page also holds the settings of the board, such as the languages and the sizes.

## Several projects on one server

One server holds the boards of many projects. Each repository names its project in its `soba.config.json`:

| Setting | What it is |
| --- | --- |
| `project` | The fixed ID, such as `press-kit`. Another ID is another project |
| `name` | The name that people see. It can change. Without it, the ID |
| `symbol` | The SF Symbol of the project. Without it, or in a browser, the first letter of the name |

The open project and its server stand at the top of the sidebar, and in the header path while the sidebar is hidden. The
server has the `name` of the `server` setting, or its host. The board of a computer says "This Mac" and "No sign-in" there.

- On a server, a press opens the menu of the projects, also while there is only one. Its row "Add Project…" opens the
  steps for the next one. In the Mac app its last row, "Servers", opens the menu of the servers.
- On the board of a computer, a press opens the menu of the servers at once. In a browser and in an older app the row is no
  button.
- The app draws the menu of the servers. The board only asks for it, and learns nothing about the other servers.
  `apps/desktop/README.md` describes how.

⌘K searches the open project, and finds the other projects by name. The browser keeps the size, the language, the theme and the last place for each project
apart. Every person of the server sees all its projects.

### Add a project

"Add Project…" takes a name and an ID, and gives a prompt for an agent or the steps to do by hand. It runs no command and
makes nothing on the server: the first publish makes the project. After a copy it asks for the list every 5 seconds, and
whenever the window gets the focus, until the first board is there. It asks nothing while it is closed.

`GET /api/projects/<ID>/availability` says before the publish whether that would work. Only a person on the page of the board
may ask it. `refusal` is null, or one of these:

- `PROJECT_EXISTS`: a project has the ID. That can be one that no menu shows, because its first publish failed. The answer says
  no more about it. Its own repository can still publish to it.
- `NO_DEFAULT_PROJECT`: the settings of the server name no project, so it takes no second one.

### What a project owns

- Its boards. Their names start with the ID, such as `press-kit:branch:main`, and so do their files in R2.
- Its baseline: the board of its own `defaultBranch`.
- Its languages, sizes and page icons. Each version holds the ones that it was published with. When a version has none, or
  wrong ones, the board shows the ones of the server.
- Its name, symbol, default branch and the commands that the board tells people to run. Only a publish of the default
  branch changes them. Before its first publish, a new project has the commands and the default branch of the server. CI
  sets both with its first publish to the board of `defaultBranch`. A person cannot set them, because a person publishes
  only their own live board.

### The default project

Boards from before the projects have names without an ID, such as `branch:main`. A Durable Object cannot get another name, so
they keep it. They belong to the **default project**: the `project` in the `soba.config.json` of the deployment. The
first publish that names a project fixes it, as `default-project` in R2.

### Which repository publishes a project

The first publish of an ID binds the project to its repository. A publish of another repository is refused, because it would
replace the pages of the first one.

This check prevents mistakes, and is no border between teams. Everybody who can sign in to the server, and each of its service
tokens, can reach all its projects. Teams that do not trust each other need two servers.

- The address of a repository is the host and the path of its Git remote, `origin` first. HTTPS and SSH give the same one.
- The user, the password, the port and `.git` do not count, and neither do capital letters. So a self-hosted Git server with
  a port gives the same address over HTTPS and SSH. Two repositories that differ only in the port or in a capital letter are taken for one.
- The server gets a SHA-256 of the address. That keeps the address out of its storage and its logs. It is no secret:
  anybody can compute the hash of a public address.
- Every remote of the clone counts. So a person who has the first repository as `upstream` can publish from a fork. The CI
  of the fork has its own address alone, and is refused.
- Without a remote, the first commit of the history stands for the repository. A shallow clone does not have that commit, so
  it is refused, with the text how to add a remote.
- When a repository moved, a person runs `npx -y @reyzai/soba@latest link` in it once. It names the repository, the project and the server, and asks first. A service token cannot link.
- Some hosts have two addresses for one repository, such as `ssh.github.com`, a host alias of SSH, Azure DevOps and Bitbucket
  Server. Link the one that is missing, with `npx -y @reyzai/soba@latest link <address>`. For CI that is the output of `git remote get-url origin` there.

### Delete the board of a branch

`npx -y @reyzai/soba@latest delete --board branch:<git branch>` deletes a board with every version and comment, for CI after the branch is merged
or closed. A person deletes their own live board with `--branch <git branch>`, and nobody deletes the live board of somebody else. It sends the project and the repository, as a publish does. The server refuses another project, and a
repository that is not the one of the project.

An older CI sends `DELETE /api/boards/branch:<git branch>` alone. The server takes that for the default project, and only
while it has no other project. From the second project on it answers `PROJECT_REQUIRED`, because each repository
has a `branch:main` and the request does not say whose it means.

### Change the default branch

The board takes the new default branch only from the old one, so no other branch can take the project over.

1. Change `defaultBranch` in `soba.config.json`.
2. Publish once to the board of the **old** branch, in CI: `npx -y @reyzai/soba@latest publish --board branch:master <prefix>=<folder>`.
3. Rename the branch. From now on CI publishes to `branch:main`.

When the old branch is gone already, step 2 still works from the new one. The same steps correct a default branch that is
wrong. `firstBoard` in `https://<your server>/api/projects` names the board of the stored one, for step 2. For the default project, change
`BASELINE_BOARD` and `defaultBranch` in the config of the deployment instead, and deploy the server.

### The end of a project

A project stays when its last board is gone. Its page then says so, with the command for a new board and **Remove
project…**. Any person can remove it, for everybody. The server refuses when somebody published a board meanwhile. A
removed ID is free again, also for another repository.

### An existing server

[The guide of the package](PACKAGE.md#a-server-that-has-boards-already) holds the order of the steps and the way back.

| | Server from before the projects | Server with projects |
| --- | --- | --- |
| Command from before the projects | As before | Publishes to the default project |
| New command, without `project` | As before | Publishes to the default project |
| New command, with the default `project` | Refused: deploy the newest server | Publishes to the same boards as before |
| New command, with another `project` | Refused: deploy the newest server | Makes or updates that project |

## In the Mac app

The Mac app shows this board on the sidebar material of its window. It sets `data-desktop-app="macos"` on `<html>`,
and the size of the title bar in `--titlebar-area-x` and `--titlebar-area-height`. A browser sets none of
them, so nothing changes there.

- `src/desktop-app.css` holds how much the dark material is dimmed, and the sizes of the title bar. The
  colours are those of the browser, from `src/theme.css` and `@soba/theme`.
- A selected row, the search field and a button lie raised on what is under them. Each has a thin,
  translucent fill, so it takes the colour and the brightness of its ground.
  [`@soba/theme`](../../packages/theme) holds that look, also for the start page of the app.
  `capsuleVariants` holds the shape and the states of the buttons.
- The app gives each SF Symbol as a mask in `--symbol-<name>` on `<html>`, with a dash for each dot.
  `BoardIcon` shows it. The symbols never enter this repo, because their licence allows them only on the
  systems of Apple.
- `src/browser-icons.css` sets the same variables to the icons of `src/icons`, for a browser. They are
  copies from [Lucide](https://lucide.dev) 1.96.0. The symbols of the app win
  over them.
- Each icon of `src/icons` has the view box `-3 -3 30 30` in place of `0 0 24 24`. So it takes the same part of its
  box as a symbol of the app, and one size of `BoardIcon` fits both. Beside text of 12 px, `size-3.5` is about as
  high as the capitals. In a round button of 28 px, the default size leaves air on each side.
- A new symbol of the board itself also goes into the list of the app, in `symbols.rs`, and its Lucide icon into
  `browser-icons.css`. An app that is older than the board shows the Lucide icon.
- The icons of the pages stand in `pageIcons` in `soba.config.json`, as the title of a page and the name of
  any SF Symbol. The board asks the app for them when it starts, so the app needs no change. A page without
  a name, or with one that macOS does not have or that Apple restricts to one product, shows a window.
- The text of the board is in SF Pro and SF Mono, from `@soba/theme`. A page on the canvas has its
  own document, so it keeps the font of the product.
- An element of the board itself takes the classes of the `desktop-app:` variant.
- The menu bar of the app sends the event `menu-command` to the window, with `{ command, size? }` in its
  `detail`. `useMenuCommand` reads it. A page on the canvas has another origin, so it cannot
  send the event to the window of the board. Under an open dialog the items do nothing.
- The menu has its sizes from `viewports` in `soba.config.json`. The build of the app takes them from there, so a
  new size needs a new app.
- The app stays open for days, so its page can be older than the server. When the page cannot read a message,
  it asks the person to reload. It never reloads by itself, because a comment can wait in it.
- The app holds the appearance, and writes it in `data-app-appearance` on `<html>`. The settings show it, and
  ask for another one with the event `change-appearance`. `src/app-appearance.ts` holds both.
- The app sets its version in `data-app-version` on `<html>`, and the Account pane shows it.
- The app keeps the session. **Sign in** beside the faces and **Sign out** ask for a change with the
  events `renew-session` and `sign-out`, each with a function for the answer in its `detail`. The app sends
  `session-end` when it meets the login page of Access. The board stays at each of them until a sign-out, so a
  comment that nobody sent keeps its text. `src/session-renewal.ts` and `src/sign-out.ts` hold them.
- In the full screen of macOS the window has no traffic lights. The app then sets both sizes to 0, and the
  rows close up by that alone. The app also sets `data-full-screen`, and the board does not need it.

## What stands over the board

Popups, pages in the full view and dialogs are in the top layer of the browser, which knows no `z-index`.
`src/layers.ts` holds their order in one list, from below: a page in the full view, its header, the notes about
whom a person follows, comments and the editor of a text, menus and hints, dialogs. Each popup of `@soba/ui`
joins its layer by itself. While a dialog is open, everything under it is `inert`. Escape closes the top layer
only.

## The motion of the sidebar

A new width lays out the canvas and each page on it, and WebKit is slow as soon as the layout moves a page. So
`src/sidebar-motion.css` moves the panel only with a `translate`. While the sidebar opens, closes or changes its
width, the panel keeps the size that it has beside a closed sidebar. The canvas gets its new width once.

- `data-sidebar-motion` on the wrapper names the motion: `animation` or `drag`.
- `data-panel-align` keeps an element at its place in the part of the panel that shows. Set it on a new
  element at the right or in the middle of the panel.
- Put no `fixed` element into the panel. The panel would carry it along and cut it off.
- The time comes from `--transition-duration-sidebar` of `@soba/ui`, as for the sidebar itself.
- The board sends its place to the people who follow only after the motion, so their zoom stays.

## Configuration

`soba.config.json` holds everything that is of your team. No source file names a team, a host or a page. This is
the smallest file:

```json
{
  "storybooks": [{ "prefix": "shop", "app": "apps/shop" }]
}
```

A Storybook has these fields. Every path starts at `app`:

| Field | What it holds | Without it |
| --- | --- | --- |
| `prefix` | The first part of the path of its pages | Required |
| `app` | The folder that has the `.storybook` | Required |
| `build` | The program and its arguments that build it, for `npx -y @reyzai/soba@latest start` and `npx -y @reyzai/soba@latest share` | `["storybook", "build"]` |
| `sources` | What a build reads, as path patterns of Git | Each file of the repository |

- `build` can be a script of your package manager or a task runner. It runs in `app`, and finds the programs in the
  `node_modules/.bin` there and above. Soba sets `SBCONFIG_OUTPUT_DIR` to the folder for the result.
  Storybook reads this variable itself, so your command needs no change. Soba also turns off the telemetry of Storybook in
  these builds, unless you set `STORYBOOK_DISABLE_TELEMETRY` yourself. A build that writes nothing there fails. A task
  runner can hide the variable from its tasks. In Turborepo, add it to `env` of the task, and not to `passThroughEnv`:
  a task from the cache writes nothing.
- Soba builds a Storybook only when its sources have another content. In a repository with several apps,
  name the sources, so that a change of one app does not build the others:
  `"sources": [".", "../../packages", ":!*.md"]`.

Each other field has a default or turns a part of Soba on:

| Field | What it holds | Without it |
| --- | --- | --- |
| `server` | The `address` where the team shares its boards, and the `name` in the Mac app, or else its host | Each board is only on its computer |
| `texts` | The `messageFolders` that may get new texts, and how to open the pull request | No Text mode |
| `flows` | The file with the flows, for `verify:flows` | The check of the flows finds nothing to check |
| `locales` | The language codes of the pages. The first one opens first | `en` alone, and no language menu |
| `appDownloadUrl` | Where people get the Mac app. A browser then shows the way into the app, and no board. The one of the deployment counts for every project | A browser shows the board |
| `viewports` | The sizes of a screen. The first one opens first | Desktop, Tablet and Phone |
| `routes` | The page of the board for each path that the links of the pages name | A line says that the board does not have the page |
| `pageIcons` | The SF Symbol of a page, by the title of its stories | A window for each page |
| `properNames` | The words that keep their capitals in the names of the pages | Only the first letter is a capital |
| `defaultBranch` | The git branch whose board opens first, and that new texts go into | `main` |
| `name` | The name of the project, and the title of the window | The ID of the `project`, or else `Soba` |
| `commands` | What the board tells a person to run | `npx -y @reyzai/soba@latest share`, `npx -y @reyzai/soba@latest start` and `npx -y @reyzai/soba@latest texts` |

- An editor shows each field and its values. `$schema` names the JSON Schema of
  [`@soba/config`](../../packages/config), which also holds the check and the defaults.
- A wrong field stops the build, the board and the commands, and the message names the field.
- `npx -y @reyzai/soba@latest start` reads the file again after each save, also a corrected `build` and a new Storybook. The board shows them
  after a reload. `npx -y @reyzai/soba@latest share` reads the Storybooks again too.
- `vite build` puts the file beside the built client, which names no team. The Worker writes into the page what the
  board shows, so the first paint has it. It serves neither the file nor the server, the folders and the install
  command in it. The commands and the build of the Mac app read the same file.
- When you rename a story, rename its entries in `pageIcons` and `routes` too.
- With one language or one size, the board offers no menu and no comparison of them.
- When `devEngines.packageManager` in the `package.json` beside the file names another package manager than npm, `npx`
  stops there. The commands then start with `pnpm dlx`, `yarn dlx` or `bunx` in place of `npx -y`.
- The file stands in the root of the repo, or in a folder above the one where a command starts. Its paths start at
  its own folder.
- The Worker has the same values in its variables: `BOARD_ORIGIN` is the `address` of `server`, and `BASELINE_BOARD` is
  the board of `defaultBranch`. The two `ACCESS_` values stand only there, because the Mac app reads its sign-in from
  Access itself.

### The links of the pages

A story shows one page alone, so the Storybook has no file at the path of another page. `routes` tells the board where a
link leads:

```json
{
  "routes": {
    "/orders": "Shop / Orders",
    "/orders/:id": "web/shop-order--paid",
    "/help/*": "Help / Articles"
  }
}
```

- The value is the title of a page, as the sidebar shows it, or the ID of a state. A title leads to the first state of
  the page.
- `:id` stands for one part of the path, and `*` at the end for all the others. An exact path wins over them, and then the
  first one in the file. The board leaves out what stands after a `?`.
- A path can also be the part after `#`, such as `#cabin`. A link to a section of the page itself scrolls there, as always.
- In the full view, the next page fills the window too.
- Without an entry, the page stays where it is, and a line names the path for `routes`.
- A script or a form can go to another address too. Where the browser tells of it before, the board treats it as a link.
  In an older one, the page starts again and a line says why.
- A link to another website opens in the browser of the person.

The board has the neutral greys of macOS, in `src/theme.css` and `@soba/theme`. To show another Storybook:

1. Add it to `storybooks`.
2. When it marks its texts, add `'@soba/bridge'` to `addons` in its `.storybook/main.ts`. Soba adds it to any other one by itself.
3. Give its stories the globals `theme` and `locale`.

The sidebar takes its folders from the titles of the stories, so from the folders of the story files, and
its order from `storySort` in the preview.

## Two hostnames

The board runs on `localhost`, and its pages run on `pages.localhost` on the same port. The browser then
gives the pages a process of their own, and the canvas moves while a page loads or works. The two talk
through [`@soba/bridge`](../../packages/bridge). Open the board on `localhost`, not on
`127.0.0.1`.

The path of a page writes `:` for a `/` in the name of a git branch: the pages of `branch:feat/x` are at
`/boards/branch%3Afeat%3Ax/`. A browser runs no service worker under a path with `%2F`, and the mocked
network of a story is one.
