import { findOpenPage } from '#src/open-page.ts';

// Happy-dom has no full screen, so a test says when the browser enters and leaves it.
export function setBrowserScreen(element: Element | null): void {
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: element });
}

export function allowBrowserScreen(): void {
  Object.assign(document.documentElement, {
    requestFullscreen: async () => {
      setBrowserScreen(document.documentElement);
      await Promise.resolve();
    },
  });

  Object.assign(document, {
    exitFullscreen: async () => {
      setBrowserScreen(null);
      await Promise.resolve();
    },
  });
}

// The card whose page fills the window.
export function readFullViewCard(): string | undefined {
  return findOpenPage()?.closest<HTMLElement>('[data-card-name]')?.dataset['cardName'];
}
