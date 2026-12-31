# @soba/bridge

> The messages between the board of Soba and the Storybook pages in its frames.

The board shows each story in a frame. The pages have an origin of their own, so the browser runs them
in a process of their own, and a page that works never stops the canvas. The board then has no access
to a page. This package holds the messages that go between them.

## Usage

Soba puts it into each Storybook that it builds, so a project needs no line for it. A Storybook that something else builds loads
the page's side with one line in `.storybook/main.ts`:

```ts
addons: ['@soba/bridge'],
```

It works in any Storybook 10 preview, with every framework and bundler. It needs no option. In a tab of its own, in the frame of
Storybook, or in the frame of another site, it only removes the marks of the texts.

| Export | What it holds |
| --- | --- |
| `.` | The messages with their schemas, and the keys of the canvas |
| `./mark-text` | `markText`, which marks the text of a message. `markSegments` does it for a text in pieces |
| `./message-texts` | The schema of `texts.json`, and how a text splits at its variables, also for the server |
| `./page-load` | The first message of a page and the end of its load, also for Node |
| `./origins` | The rule for the two hostnames, also for the server |
| `./preset` | The options of the addon, which Storybook loads by itself |
| `./register` | The file that Node loads before a build of Soba. It gives Storybook the settings of the project with the addon in them |
| `./main-config` | Those settings. `register` loads it |
| `./preview` | The script of the page, which Storybook loads for the addon |

## The two origins

The hostname of the pages is `pages.` and the hostname of the board: `pages.localhost:6013` for
`localhost:6013`, and `pages.soba.example.com` for `soba.example.com`. So both sides know the one
origin that they trust, with no setting.

## The channel

1. The page runs, makes a `MessageChannel`, and posts `page-opened` with one port to its parent. The
   browser gives it only to the origin of the board.
2. The board takes the port only from the origin of the pages and from a frame of its own.
3. The page sends `load-end` when its story shows its state or its error. When a press of the story failed,
   `pressError` says why. The page then shows a state before the one of the story. `hasMarks` tells whether
   the page marked its messages. Only then does the board load the story once more, because a mark can slow
   a press down.
4. The board sends `mode`: Hand, Interact, Comment, Text or full screen, and whether it keeps comments. The
   page runs its endless animations and keeps its keys by both.
5. The page sends `action` for a key of the canvas and `zoom` for a pinch.
6. The page sends `input` for each own movement and `pointer` for the point under the pointer.
7. The board sends `followed` with the followers. The page then records itself with
   [rrweb](https://github.com/rrweb-io/rrweb) and sends each event as `mirror`.
8. The board of a follower sends these events to its own page as `mirror`. The page shows them over
   itself, in a frame that runs no script. `mirror-end` brings the live page back.
9. In the Comment mode the board covers the page, so the page gets no press. The board sends `scroll`
   for a turn of the wheel, and `find-anchor` with the point of a press.
10. The page answers with `anchor`: a short CSS selector of the element there, by
    [`@medv/finder`](https://github.com/antonmedv/finder), its tag, and the point as a part of its size.
    In a list or a table the anchor also has the start of the text of its row. A deleted row is then
    gone, and not the row after it. The page compares this text only in the same `lang` of its `html`.
11. The board sends `anchors` with the ones that it shows. The page answers with `anchor-points`, and
    again each time one of them moves. `show-anchor` scrolls to one.
12. The page sends `worker-lost` when the browser deleted its service worker, and so the mocked network
    of its story. The board then loads it again, once. A page that its person used, or that fills the
    window, stays as it is.
13. In the Text mode the board covers the page too, and sends `find-text` with the point under the pointer.
    The page answers with `text`: the message there, its words on the page and one box around all of them. A
    point without a message gives nothing.
14. The board sends `edits`: every new text that the page shows. The page puts each one in place of the words
    of its message, sends `text` again, and brings back every text that is no longer in the list.
15. The page sends `page-height`: its size, and how much higher it must be to show everything with nothing
    to scroll. The first one comes before `load-end`, and the next ones after a change of the size or the
    content. An app often has a fixed frame, so the page also looks at the scrolled part in its middle.
16. The board sends `take-picture` with a new ID and the anchors of the comments to a page whose `load-end` had
    `canTakePicture`, to one page at a time and while the person rests. The page waits until it rests: no change, no
    running animation, no canvas that still draws, no open request, and its fonts and pictures there. Then it draws
    itself with [`@zumer/snapdom`](https://github.com/zumerlab/snapdom), and once more when it changed under the
    drawing. It answers with `picture`: a JPEG or a PNG, its size, the messages of its texts, and where the anchors
    are in it. A JavaScript heap and the layers of a page need about 200 MB in WebKit, and a picture needs 6 MB, so the
    board keeps few pages and shows the pictures of the others.
17. The board sends `wait-for-rest` to a page that takes the place of its picture. The page answers with `rest`
    once it stops to change, and after 2 seconds in any case. An app can be empty at `load-end` and draw a
    moment later.
18. The board sends `press` with the point of a press on such a picture, once the page is there.
19. The page sends `link` with the path of a link to another page of the app, and does not go there. The board takes it
    only from a page that the person uses, and finds the page in `routes` of `soba.config.json`.

A wrong picture is worse than the memory of a page. So `picture` is `null`, and the page stays, in each of
these cases:

- The page does not come to rest in 8 seconds, it changed under each of three drawings, or a person used it.
- The page stands still for 2 seconds and still loads. It has an open `fetch` or `XMLHttpRequest`, or an element with
  `aria-busy="true"`. A story can be the state of a page that loads, with a mocked answer that never comes. Nothing
  tells it apart from a page whose answer is late, so it stays live too.
- The library warns that it left something out, such as a picture of another origin without CORS headers.
- The picture has one colour only.
- The page shows something that the library draws wrong with no warning: a native field for a date or a time, a
  `progress`, a `meter`, a video, a player of a sound, an empty canvas, or an element with a closed shadow root.

An animation without an end can be a skeleton, or only a dot that pulses. So a page with one gives its picture 2 seconds
after its last change. A file that takes longer than that behind a skeleton can put the skeleton into the picture. The
page shows again when the pointer rests on it.

A page only names a message. The board takes the message from `texts.json`, and only the board talks to the
server.

Each side reads a message with a Zod schema. Add a message in `src/messages.ts`.

## The message of a text

A page can tell which message a text on it shows. Two messages can have the same text, so the text alone
does not tell it. This works with each library for translations, in two steps.

**1. Mark each text.** Call `markText` with the text that your library gives, and the name of its message. Do so
only in the Storybook, never in the app:

```ts
import { markText } from '@soba/bridge/mark-text';

markText(text, { catalog: 'web', key });
```

Most libraries have a place for it. In i18next it is a post-processor:

```ts
i18next.use({
  name: 'soba',
  process: (text, key, { i18nResolved }) =>
    markText(text, { catalog: 'web', key: i18nResolved.exactUsedKey }),
  type: 'postProcessor',
});

i18next.init({ postProcess: 'soba', postProcessPassResolved: true });
```

In a library with one function, such as `formatMessage` of react-intl or `_` of Lingui, wrap that function. When a
component writes the parts around an element itself, `markSegments` marks all the parts of the message.

**2. Name the message files.** The addon reads them during the build. The paths start at the folder of `main.ts`:

```ts
addons: [
  {
    name: '@soba/bridge',
    options: {
      catalogs: [{ name: 'web', files: { en: '../messages/en.json', de: '../messages/de.json' } }],
    },
  },
],
```

- A file is JSON, flat or in groups. The key of a message in a group has dots, such as `cart.title`.
- A variable in one or two braces, a plural of ICU, and a tag such as `<b>` or `<0>` are placeholders. A person can move
  them, and cannot lose them.
- For another format, let your own build write `texts.json` beside `iframe.html`. `CATALOGS` in `./message-texts` is
  its schema: for each catalog the file of each locale, and for each message its texts with their paths in these files.

This is how a mark works:

1. It stands behind the text. It has 16 characters without a width, U+200C for 0 and U+200D for 1. They are a number,
   and the page keeps the message and its values under this number.
2. The same text of the same message always has the same mark. So the presses of a story still find an
   element by its message.
3. After the presses, the page takes the marks out of its texts, labels and fields and remembers the
   message of each one. It does the same with each later change, before the browser paints it.

The presses of a story see the marks, so they follow three rules:

- Name the message that the page shows. Another message with the same text has another mark.
- For a name inside a message, give the message of the name too, not its text.
- End no pattern of a text with `$`.

A mark stays in a text that leaves the page another way, such as a file that a person downloads there.

> [!IMPORTANT]
> The preview must not wait for this script. An `await` at its top level stops every story, because
> Storybook renders a story only after its preview has loaded.

## The focus of a story

A story that types needs the focus. Safari ignores `focus()` in a frame of another site until the person
presses there. So `src/allow-focus.ts` then jumps to the element, as a link to a fragment does. The jump
gives the page its focus, adds no entry to the history, and takes no key from the board. It gives the page
no other right of a press, such as a new window or the clipboard.
