import type { MirrorEvent } from './messages.ts';

// A replay keeps all its events, so the page starts it again after this many.
const EVENTS_PER_REPLAY = 5000;

export interface Recording {
  readonly sendWholePage: () => void;
  readonly stop: () => void;
}

// Records this page with rrweb. The recorder loads only when somebody follows.
export async function startRecording(sendEvent: (event: MirrorEvent) => void): Promise<Recording> {
  const { record } = await import('@rrweb/record');

  const stop = record({
    checkoutEveryNth: EVENTS_PER_REPLAY,
    emit: (event) => {
      sendEvent(event);
    },
    maskInputOptions: { password: true },
  });

  return {
    sendWholePage: () => {
      record.takeFullSnapshot();
    },
    stop: () => {
      stop?.();
    },
  };
}
