import { findPage } from './open-page.ts';

// A new canvas gets its cards a moment after it starts. This runs before the browser paints them.
export function onPageMount(card: string, onMount: () => void): () => void {
  if (findPage(card) !== null) {
    onMount();

    return () => undefined;
  }

  const observer = new MutationObserver(() => {
    if (findPage(card) !== null) {
      observer.disconnect();
      onMount();
    }
  });

  observer.observe(document.body, { childList: true, subtree: true });

  return () => {
    observer.disconnect();
  };
}
