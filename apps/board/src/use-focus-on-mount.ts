import type { RefObject } from 'react';

import { useEffect, useRef } from 'react';

// Focuses the main button of a view that takes the place of another one. The old view took the focus away with it.
export function useFocusOnMount<
  Target extends HTMLElement = HTMLButtonElement,
>(): RefObject<Target | null> {
  const target = useRef<Target>(null);

  useEffect(() => {
    target.current?.focus();
  }, []);

  return target;
}
