import { STORY_RENDER_PHASE_CHANGED } from 'storybook/internal/core-events';
import { addons } from 'storybook/preview-api';

// A page can start a loop at any time, and Storybook starts them again after its load.
export function watchLoops(onStart: () => void): void {
  addons.getChannel().on(STORY_RENDER_PHASE_CHANGED, onStart);
  document.addEventListener('animationstart', onStart);
}
