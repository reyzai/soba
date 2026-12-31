import type { AppFailure, AppPicture, PageView } from './mac-app.ts';
import type { StateBoard } from './state-board.ts';

import { AppError, takeAppPicture } from './mac-app.ts';

const FAILURES: Readonly<Record<AppFailure, string>> = {
  badRequest: 'The app does not know this request. The person updates the app.',
  closed: 'Open the Mac app of Soba first. It draws the pages of a server with the sign-in there.',
  notShown: 'The app gave no picture of the page.',
  signedOut: 'The person signs in to the server in the Mac app of Soba first.',
  unknownServer: 'The person adds the server of the board in the Mac app of Soba first.',
  unreachable: 'The Mac app of Soba gets no answer from the server of the board.',
};

async function drawInChrome(view: PageView, boardAddress: string): Promise<AppPicture> {
  // Playwright holds 56 MB, and most agents take no picture.
  const { takeScreenshot } = await import('./take-screenshot.ts');
  const { height, page: pageAddress, width } = view;
  const { errors, picture } = await takeScreenshot({ boardAddress, height, pageAddress, width });

  return { ...errors, picture };
}

// The app draws the page as the board shows it. Chrome has no sign-in, so it draws only a page of this computer.
export async function drawPage(
  view: PageView,
  localAddress: StateBoard['localAddress'],
): Promise<AppPicture> {
  try {
    return await takeAppPicture(view);
  } catch (error) {
    if (!(error instanceof AppError)) {
      throw error;
    }

    if (localAddress !== null) {
      return drawInChrome(view, localAddress);
    }

    throw new Error(FAILURES[error.reason], { cause: error });
  }
}
