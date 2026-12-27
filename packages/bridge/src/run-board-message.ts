import type { CanvasKeyOptions } from './canvas-action.ts';
import type { MessageEdit } from './mark-message.ts';
import type { MarkedTexts } from './marked-texts.ts';
import type { BoardMessage, PageMessage } from './messages.ts';
import type { PageAnchors } from './page-anchors.ts';
import type { PageMirror } from './page-mirror.ts';
import type { PageRecorder } from './page-recorder.ts';
import type { PageTexts } from './page-texts.ts';

import { findAnchor } from './page-anchors.ts';
import { scrollPage } from './scroll-page.ts';

interface PageParts {
  readonly anchors: PageAnchors;
  readonly changeMode: (options: CanvasKeyOptions) => Promise<void>;
  readonly markedTexts: MarkedTexts;
  readonly mirror: PageMirror;
  readonly recorder: PageRecorder;
  readonly sendMessage: (message: PageMessage) => void;
  readonly texts: PageTexts;
}

type Question = Extract<BoardMessage, { type: 'find-anchor' | 'find-text' }>;

function answerQuestion(question: Question, texts: PageTexts): PageMessage {
  if (question.type === 'find-anchor') {
    const { point } = question;

    return { anchor: findAnchor(point), point, type: 'anchor' };
  }

  return { text: texts.findText(question.point), type: 'text' };
}

function isQuestion(message: BoardMessage): message is Question {
  return ['find-anchor', 'find-text'].includes(message.type);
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
  if (isQuestion(message)) {
    parts.sendMessage(answerQuestion(message, parts.texts));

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

    case 'scroll': {
      scrollPage(message.by, message.point);

      break;
    }

    case 'show-anchor': {
      parts.anchors.show(message.name);

      break;
    }

    // No default
  }
}
