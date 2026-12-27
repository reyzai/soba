import {
  CONFIG_ERROR,
  PLAY_FUNCTION_THREW_EXCEPTION,
  STORY_ERRORED,
  STORY_MISSING,
  STORY_RENDER_PHASE_CHANGED,
  STORY_THREW_EXCEPTION,
} from 'storybook/internal/core-events';
import { addons } from 'storybook/preview-api';

const LOAD_EVENTS = [
  CONFIG_ERROR,
  STORY_ERRORED,
  STORY_MISSING,
  STORY_RENDER_PHASE_CHANGED,
  STORY_THREW_EXCEPTION,
];

// The presses end before `completing`. Storybook then waits up to 5 s for the page's animations.
const READY_PHASES = new Set(['aborted', 'completed', 'completing', 'finished', 'played']);

export interface StoryErrors {
  // The story shows no state.
  readonly error: string | null;
  // The story shows the state before the press that failed.
  readonly pressError: string | null;
}

// Calls `onReady` once, when the story shows its state or its error.
export function watchStory(onReady: (errors: StoryErrors) => void): void {
  const channel = addons.getChannel();
  let isReady = false;
  let pressError: string | null = null;

  // A story that throws goes on to the phase `finished`, so only Storybook's error page tells it.
  // Storybook shows that page right after the event.
  function readStory(event?: { readonly newPhase?: string }): void {
    queueMicrotask(() => {
      const error = document.querySelector('.sb-show-errordisplay #error-message');

      if (!isReady && (error !== null || READY_PHASES.has(event?.newPhase ?? ''))) {
        isReady = true;
        onReady({ error: error?.textContent ?? null, pressError });
      }
    });
  }

  // Storybook goes on to the phase `finished` after this too.
  channel.on(PLAY_FUNCTION_THREW_EXCEPTION, ({ message }: { readonly message: string }) => {
    pressError = message;
  });

  for (const type of LOAD_EVENTS) {
    channel.on(type, readStory);
  }
}
