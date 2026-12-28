import { allowFocus } from './allow-focus.ts';
import { watchRequests } from './open-requests.ts';
import { watchChanges } from './page-rest.ts';

// Changes functions of the browser, so it comes before each script of a story.
export function startPage(): void {
  allowFocus();
  watchRequests();
  watchChanges();
}
