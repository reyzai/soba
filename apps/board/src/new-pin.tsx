import type { AnchorPoint } from '@soba/bridge';
import type { JSX, RefObject } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { Popover } from '@soba/ui/components/ui/popover';
import { useRef } from 'react';

import type { PinDraft } from './open-comment.ts';

import { CommentForm } from './comment-form.tsx';
import {
  changeOpenPin,
  dropNewPin,
  finishNewPin,
  NEW_PIN,
  useOpenComment,
} from './open-comment.ts';
import { PagePopover } from './page-popover.tsx';
import { PinPlace } from './pin-place.tsx';
import { PinTrigger } from './pin-trigger.tsx';
import { useThreadActions } from './use-thread-actions.ts';

interface NewPinProps {
  readonly at: AnchorPoint['at'] | undefined;
  // Takes the focus when the form ends without a comment.
  readonly cover: RefObject<HTMLElement | null>;
  readonly isFullView: boolean;
  readonly pin: PinDraft;
}

export function NewPin({ at, cover, isFullView, pin }: NewPinProps): JSX.Element {
  const { createThread } = useThreadActions();
  const field = useRef<HTMLDivElement>(null);
  const isOpen = useOpenComment(({ openPinName }) => openPinName === NEW_PIN);

  return (
    <PinPlace at={at?.point} page={pin.page} point={pin.point}>
      <Popover
        onOpenChange={(isNowOpen, { event }) => {
          changeOpenPin(NEW_PIN, isNowOpen, event);
        }}
        open={isOpen}
      >
        <PinTrigger label="Your new comment">
          <span className="flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <BoardIcon symbol="plus" />
          </span>
        </PinTrigger>

        <PagePopover
          label="New comment"
          className="w-80 p-2"
          finalFocus={cover}
          initialFocus={field}
          isFullView={isFullView}
          side="right"
        >
          <CommentForm
            cancelLabel="Discard"
            field={field}
            draftName={NEW_PIN}
            label="Add a comment"
            onCancel={dropNewPin}
            sendLabel="Send comment"
            onSend={async (comment, requestId) => {
              const answer = await createThread(pin, { ...comment, requestId });

              if ('thread' in answer && answer.thread !== null) {
                finishNewPin(answer.thread.id);
              }

              return answer;
            }}
          />
        </PagePopover>
      </Popover>
    </PinPlace>
  );
}
