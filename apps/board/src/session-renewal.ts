import type { OpenError } from '@soba/desktop/shell';

import { ExternalStore, useExternalStore } from './external-store.ts';
import { room } from './room.ts';

type SessionRenewal = 'failed' | 'idle' | 'refused' | 'waiting';

export const RENEWAL_TEXT: Readonly<Record<SessionRenewal, string>> = {
  failed: 'The sign-in did not finish',
  idle: 'Signed out',
  refused: 'This account has no access',
  waiting: 'Continue in your browser',
};

const REQUEST_EVENT = 'renew-session';

// Null when the new session holds.
type SignInAnswer = OpenError | null;
type TakeAnswer = (answer: SignInAnswer) => void;

declare global {
  interface WindowEventMap {
    [REQUEST_EVENT]: CustomEvent<TakeAnswer>;
  }
}

const renewal = new ExternalStore<SessionRenewal>('idle');

let takeLastAnswer: TakeAnswer | null = null;

function toRenewal({ kind }: OpenError): SessionRenewal {
  if (kind === 'signedOut') {
    return 'idle';
  }

  return kind === 'accountRefused' ? 'refused' : 'failed';
}

// Asks the Mac app for another sign-in in the browser of the person. The app cancels an earlier request, so
// the end of that one says nothing. The board stays, with each text that nobody sent.
export function requestSignIn(): void {
  function takeAnswer(answer: SignInAnswer): void {
    if (answer === null) {
      renewal.update('idle');
      room.connectAgain();
    } else if (takeAnswer === takeLastAnswer) {
      renewal.update(toRenewal(answer));
    }
  }

  takeLastAnswer = takeAnswer;
  renewal.update('waiting');
  globalThis.dispatchEvent(new CustomEvent(REQUEST_EVENT, { detail: takeAnswer }));
}

export function useSessionRenewal(): SessionRenewal {
  return useExternalStore(renewal, (state) => state);
}

// The Mac app sends the event when a page of this board met the login page.
export function watchSessionEnd(): void {
  globalThis.addEventListener('session-end', () => {
    room.endSession();
  });
}
