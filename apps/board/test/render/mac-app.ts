import type { OpenError } from '@soba/desktop/shell';

import { addSymbols } from '@soba/desktop/scripts/add-symbols';
import { describeTitleBar } from '@soba/desktop/scripts/describe-title-bar';
import { forwardAppearance } from '@soba/desktop/scripts/forward-appearance';
import { forwardSession } from '@soba/desktop/scripts/forward-session';
import { act } from '@testing-library/react';
import { onTestFinished } from 'vitest';

type AppCall =
  | { readonly appearance: unknown; readonly command: 'set_appearance' }
  | { readonly command: 'draw_symbol'; readonly name: string }
  | { readonly command: 'renew_session' | 'sign_out' };

// How the app ends a call.
interface AppAnswer<Answer> {
  readonly onAnswer: (answer: Answer) => void;
  readonly onFail: () => void;
}

let calls: AppCall[] = [];
let signIn: AppAnswer<OpenError | null> | null = null;
let signOut: AppAnswer<boolean> | null = null;

// These are the scripts of the app itself, so an event with another name on one side reaches nobody here.
forwardSession(
  (onAnswer, onFail) => {
    calls.push({ command: 'renew_session' });

    // The app cancels the sign-in before.
    signIn?.onAnswer({ kind: 'signedOut' });
    signIn = { onAnswer, onFail };
  },
  (onAnswer, onFail) => {
    calls.push({ command: 'sign_out' });
    signOut = { onAnswer, onFail };
  },
);

forwardAppearance((appearance) => {
  calls.push({ appearance, command: 'set_appearance' });
});

addSymbols(':root{}', (name) => {
  calls.push({ command: 'draw_symbol', name });
});

// Runs the board in a window of the Mac app until the end of the test. It keeps the calls of the board.
export function watchApp(): readonly AppCall[] {
  const { dataset } = document.documentElement;

  calls = [];
  describeTitleBar();

  onTestFinished(() => {
    delete dataset['appAppearance'];
    delete dataset['desktopApp'];
  });

  return calls;
}

// The app answers the last request for a sign-in.
export function answerSignIn(answer: OpenError | null): void {
  act(() => {
    signIn?.onAnswer(answer);
    signIn = null;
  });
}

// The last request for a sign-in does not reach the app.
export function failSignIn(): void {
  act(() => {
    signIn?.onFail();
    signIn = null;
  });
}

// The app answers the last request for a sign-out.
export function answerSignOut(hasEnded: boolean): void {
  act(() => {
    signOut?.onAnswer(hasEnded);
  });
}

// The last request for a sign-out does not reach the app.
export function failSignOut(): void {
  act(() => {
    signOut?.onFail();
  });
}
