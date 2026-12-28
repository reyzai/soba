import { allowFocus } from './allow-focus.ts';
import { fillBackground } from './fill-background.ts';
import { watchRequests } from './open-requests.ts';
import { watchChanges } from './page-rest.ts';
import { watchStory } from './watch-story.ts';

// Changes functions of the browser, so it comes before each script of a story.
export function startPage(): void {
  allowFocus();
  watchRequests();
  watchChanges();

  // The styles of a story are there only once it shows.
  watchStory(() => {
    fillBackground(document);
  });
}
