import type { CanvasKeyOptions } from './canvas-action.ts';
import type { PageMessage } from './messages.ts';

import { allowFocus } from './allow-focus.ts';
import { holdFocus } from './hold-focus.ts';
import { MarkedTexts } from './marked-texts.ts';
import { hasMarkedMessages } from './marks.ts';
import { BOARD_MESSAGE, PAGE_OPENED } from './messages.ts';
import { findBoardOrigin } from './origins.ts';
import { PageAnchors } from './page-anchors.ts';
import { PageHeightWatch } from './page-height.ts';
import { PageMirror } from './page-mirror.ts';
import { PageRecorder } from './page-recorder.ts';
import { PageTexts } from './page-texts.ts';
import { runBoardMessage } from './run-board-message.ts';
import { sendCanvasInput } from './send-canvas-input.ts';
import { sendPersonInput } from './send-person-input.ts';
import { setLoopsRunning } from './set-loops-running.ts';
import { startRecording } from './start-recording.ts';
import { TaskQueue } from './task-queue.ts';
import { watchLoops } from './watch-loops.ts';
import { watchLostWorker } from './watch-lost-worker.ts';
import { watchStory } from './watch-story.ts';

const markedTexts = new MarkedTexts();

// A picture waits for the page to rest, and a press or a new text does not wait for that.
const pictureTasks = new TaskQueue();

function connectToBoard(boardOrigin: string): void {
  const { port1: port, port2: boardPort } = new MessageChannel();
  let keyOptions: CanvasKeyOptions = { hasComments: false, mode: 'hand' };

  function sendMessage(message: PageMessage): void {
    port.postMessage(message);
  }

  const anchors = new PageAnchors((points) => {
    sendMessage({ points: [...points], type: 'anchor-points' });
  });

  const height = new PageHeightWatch((pageHeight) => {
    sendMessage({ ...pageHeight, type: 'page-height' });
  });

  const mirror = new PageMirror();
  const tasks = new TaskQueue();
  const texts = new PageTexts(markedTexts);
  const untilUse = new AbortController();

  const recorder = new PageRecorder({
    startRecording,
    sendEvent: (event): void => {
      sendMessage({ event, type: 'mirror' });
    },
  });

  function updateLoops(): void {
    const { mode } = keyOptions;

    setLoopsRunning(mode === 'interact' || mode === 'full-screen');
  }

  async function changeMode({ hasComments, mode }: CanvasKeyOptions): Promise<void> {
    keyOptions = { hasComments, mode };
    updateLoops();

    // A page in full screen has the size of its person's window, so it looks different elsewhere.
    if (mode === 'full-screen') {
      await recorder.markUsed();
    }
  }

  // The browser gives the port to a parent of this origin only.
  globalThis.parent.postMessage(PAGE_OPENED, boardOrigin, [boardPort]);

  watchLostWorker(() => {
    sendMessage({ type: 'worker-lost' });
  }, untilUse.signal);

  // The presses of a story are keys too, so the canvas gets no key before they end.
  watchStory((storyErrors) => {
    holdFocus();
    sendCanvasInput({ sendMessage, readKeyOptions: () => keyOptions });

    sendPersonInput({
      mirror,
      onInput: () => {
        untilUse.abort();

        tasks.add(async () => {
          await recorder.markUsed();
        });
      },
      sendMessage,
    });

    port.addEventListener('message', ({ data }) => {
      const message = BOARD_MESSAGE.parse(data);

      tasks.add(async () => {
        await runBoardMessage(message, {
          anchors,
          changeMode,
          isUsed: () => untilUse.signal.aborted,
          markedTexts,
          mirror,
          pictureTasks,
          recorder,
          sendMessage,
          texts,
        });
      });
    });

    port.start();

    watchLoops(updateLoops);
    height.start();

    sendMessage({
      ...storyErrors,
      canTakePicture: true,
      hasMarks: hasMarkedMessages(),
      type: 'load-end',
    });
  });
}

// The presses of a story find their elements by the messages, so the marks stay until they end.
watchStory(() => {
  markedTexts.watch(document);
});

const boardOrigin = findBoardOrigin(location.origin);

// A page in a tab of its own has no board.
if (boardOrigin !== undefined && globalThis.parent !== globalThis.window) {
  allowFocus();
  connectToBoard(boardOrigin);
}
