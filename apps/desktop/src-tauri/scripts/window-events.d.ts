import type { OpenError } from '#src/shell.gen.ts';

declare global {
  // The events that need an answer of the app. The `detail` takes it.
  interface WindowEventMap {
    'renew-session': CustomEvent<(answer: OpenError | null) => void>;
    'sign-out': CustomEvent<(hasEnded: boolean) => void>;
  }
}
