// Only a page that loads or fills the window is a popover.
export function findOpenPage(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-card-name] [popover]:not([data-loading])');
}

// The part of a card that holds its page. It is there also while the page has nothing to show.
export function findPage(card: string): HTMLElement | null {
  const frame = document.querySelector(`[data-card-name="${CSS.escape(card)}"] iframe`);

  return frame?.parentElement ?? null;
}

export function isFullView(): boolean {
  return findOpenPage() !== null;
}

// Gives the keys to the page that fills the window.
export function focusOpenPage(): void {
  findOpenPage()?.querySelector('iframe')?.contentWindow?.focus();
}
