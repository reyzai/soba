import { useStoreApi } from '@xyflow/react';

interface GestureMarks {
  readonly markEnd: () => void;
  readonly markStart: () => void;
}

// Marks the canvas for CSS while it moves. The mark stands on the element and not in the state, so a
// gesture renders no card.
export function useGestureMarks(): GestureMarks {
  const store = useStoreApi();

  return {
    markEnd: () => {
      store.getState().domNode?.toggleAttribute('data-moving', false);
    },
    markStart: () => {
      store.getState().domNode?.toggleAttribute('data-moving', true);
    },
  };
}
