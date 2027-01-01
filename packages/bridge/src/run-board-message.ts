import type { CanvasKeyOptions } from './canvas-action.ts';
import type { MessageEdit } from './marks.ts';
import type { BoardMessage } from './messages.ts';
import type { PageRecorder } from './page-recorder.ts';
import type { PageTexts } from './page-texts.ts';
import type { PictureSource } from './send-picture.ts';
import type { TaskQueue } from './task-queue.ts';

import { findAnchor } from './page-anchors.ts';
import { waitForRest } from './page-rest.ts';
import { pressPage } from './press-page.ts';
import { scrollPage } from './scroll-page.ts';
import { sendPageUse, sendPicture } from './send-picture.ts';

// A person waits for the page.
const LONGEST_WAIT_MS = 2000;

interface PageParts extends PictureSource {
  readonly changeMode: (options: CanvasKeyOptions) => Promise<void>;
  readonly pictureTasks: TaskQueue;
  readonly recorder: PageRecorder;
  readonly texts: PageTexts;
}

type FollowMessage = Extract<BoardMessage, { type: 'followed' | 'mirror' | 'mirror-end' }>;

type PictureMessage = Extract<BoardMessage, { type: 'take-picture' | 'wait-for-rest' }>;

type PointMessage = Extract<
  BoardMessage,
  { type: 'find-anchor' | 'find-text' | 'press' | 'scroll' }
>;

function isAtPoint(message: BoardMessage): message is PointMessage {
  return ['find-anchor', 'find-text', 'press', 'scroll'].includes(message.type);
}

function runAtPoint(message: PointMessage, { sendMessage, texts }: PageParts): void {
  const { point } = message;

  switch (message.type) {
    case 'find-anchor': {
      sendMessage({ anchor: findAnchor(point), point, type: 'anchor' });

      break;
    }

    case 'find-text': {
      sendMessage({ text: texts.findText(point), type: 'text' });

      break;
    }

    case 'press': {
      pressPage(point);

      break;
    }

    case 'scroll': {
      scrollPage(message.by, point);

      break;
    }

    // No default
  }
}

// A new text has another size, so the board gets its box again.
function showEdits(
  edits: readonly MessageEdit[],
  { markedTexts, sendMessage, texts }: PageParts,
): void {
  markedTexts.showEdits(edits);
  sendMessage({ text: texts.readFound(), type: 'text' });
}

function isFollowMessage(message: BoardMessage): message is FollowMessage {
  return ['followed', 'mirror', 'mirror-end'].includes(message.type);
}

async function runFollowMessage(
  message: FollowMessage,
  { mirror, recorder }: PageParts,
): Promise<void> {
  switch (message.type) {
    case 'followed': {
      await recorder.setFollowers(message.followerIds);

      break;
    }

    case 'mirror': {
      await mirror.show(message.events);

      break;
    }

    case 'mirror-end': {
      mirror.end();

      break;
    }

    // No default
  }
}

function isPictureMessage(message: BoardMessage): message is PictureMessage {
  return ['take-picture', 'wait-for-rest'].includes(message.type);
}

// Both wait for the page to rest, and the messages after them do not.
function addPictureTask(message: PictureMessage, parts: PageParts): void {
  parts.pictureTasks.add(async () => {
    if (message.type === 'take-picture') {
      await sendPicture(message, parts);
    } else {
      const isAtRest = await waitForRest({ longestWaitMs: LONGEST_WAIT_MS, loopRestMs: 0 });

      await sendPageUse(parts, isAtRest);
      parts.sendMessage({ type: 'rest' });
    }
  });
}

// Runs a message of the board in this page.
export async function runBoardMessage(message: BoardMessage, parts: PageParts): Promise<void> {
  if (isAtPoint(message)) {
    runAtPoint(message, parts);

    return;
  }

  if (isFollowMessage(message)) {
    await runFollowMessage(message, parts);

    return;
  }

  if (isPictureMessage(message)) {
    addPictureTask(message, parts);

    return;
  }

  switch (message.type) {
    case 'anchors': {
      parts.anchors.watch(message.anchors);

      break;
    }

    case 'edits': {
      showEdits(message.edits, parts);

      break;
    }

    case 'mode': {
      await parts.changeMode(message);

      break;
    }

    case 'show-anchor': {
      parts.anchors.show(message.name);

      break;
    }

    // No default
  }
}
