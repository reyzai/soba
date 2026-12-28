import { useEffect, useRef } from 'react';

// Shorter than the way of a hand from a card to a press on it. A pointer that only passes rests less long.
const REST_MS = 150;

export interface PointerRest {
  readonly enter: (name: string) => void;
  readonly leave: () => void;
}

// Calls back once the pointer stays on a card.
export function usePointerRest(onRest: (name: string) => void): PointerRest {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  function leave(): void {
    clearTimeout(timer.current);
  }

  useEffect(
    () => (): void => {
      clearTimeout(timer.current);
    },
    [],
  );

  return {
    enter: (name) => {
      leave();

      timer.current = setTimeout(() => {
        onRest(name);
      }, REST_MS);
    },
    leave,
  };
}
