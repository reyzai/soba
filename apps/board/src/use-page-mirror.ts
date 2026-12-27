import type { MirrorEvent } from '@soba/bridge';

import { useEffect, useState } from 'react';

import type { MirroredPage } from './mirror-frame.ts';
import type { PageMessageEvent } from './page-messages.ts';

import { toMirrorKey } from './mirror-frame.ts';
import { sendToPage } from './page-messages.ts';
import { findLeaderId } from './room-state.ts';
import { room, useRoom } from './room.ts';

// Shares the page of this person with their followers, and shows the page of the person whom they
// follow over it. Returns whether the frame shows a mirror.
export function usePageMirror(page: MirroredPage, frame: HTMLIFrameElement | undefined): boolean {
  const { canvas, card, viewport } = page;
  const followerIds = useRoom((shown) => shown.followerIds);
  const leaderId = useRoom(findLeaderId);
  const [isMirror, setIsMirror] = useState(false);

  useEffect(() => {
    if (frame !== undefined) {
      sendToPage(frame, { followerIds: [...followerIds], type: 'followed' });
    }
  }, [followerIds, frame]);

  useEffect(() => {
    if (frame === undefined) {
      return undefined;
    }

    const untilUnmount = new AbortController();

    function sendMirror({ message }: PageMessageEvent): void {
      if (message.type === 'mirror') {
        room.sendMirrorFrame({ canvas, card, event: message.event, viewport });
      }
    }

    frame.addEventListener('page-message', sendMirror, { signal: untilUnmount.signal });

    return (): void => {
      untilUnmount.abort();
    };
  }, [canvas, card, frame, viewport]);

  useEffect(() => {
    if (frame === undefined || leaderId === null) {
      return undefined;
    }

    const stop = room.watchMirror(
      toMirrorKey({ canvas, card, viewport }),
      (events: readonly MirrorEvent[]) => {
        setIsMirror(true);
        sendToPage(frame, { events: [...events], type: 'mirror' });
      },
    );

    return (): void => {
      stop();
      setIsMirror(false);
      sendToPage(frame, { type: 'mirror-end' });
    };
  }, [canvas, card, frame, leaderId, viewport]);

  return isMirror;
}
