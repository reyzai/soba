import type { CanvasKeyOptions } from './canvas-action.ts';
import type { MessageEdit } from './marks.ts';
import type { BoardMessage } from './messages.ts';
import type { PageAnchors } from './page-anchors.ts';
import type { PageRecorder } from './page-recorder.ts';
import type { PageTexts } from './page-texts.ts';
import type { PictureSource } from './send-picture.ts';
import type { TaskQueue } from './task-queue.ts';

import { findAnchor } from './page-anchors.ts';
import { pressPage } from './press-page.ts';
import { scrollPage } from './scroll-page.ts';
import { sendPicture } from './send-picture.ts';

interface PageParts extends PictureSource {
  readonly anchors: PageAnchors;
  readonly changeMode: (options: CanvasKeyOptions) => Promise<void>;
  readonly pictureTasks: TaskQueue;
  readonly recorder: PageRecorder;
  readonly texts: PageTexts;
}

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

// Runs a message of the board in this page.
export async function runBoardMessage(message: BoardMessage, parts: PageParts): Promise<void> {
  if (isAtPoint(message)) {
    runAtPoint(message, parts);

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

    case 'followed': {
      await parts.recorder.setFollowers(message.followerIds);

      break;
    }

    case 'mirror': {
      await parts.mirror.show(message.events);

      break;
    }

    case 'mirror-end': {
      parts.mirror.end();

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

    case 'take-picture': {
      parts.pictureTasks.add(async () => {
        await sendPicture(message.id, parts);
      });

      break;
    }

    // No default
  }
}
