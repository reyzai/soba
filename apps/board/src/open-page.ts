// Only a page that loads or fills the window is a popover.
export function findOpenPage(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-card-name] [popover]:not([data-loading])');
}

export function isFullView(): boolean {
  return findOpenPage() !== null;
}

// Gives the keys to the page that fills the window.
export function focusOpenPage(): void {
  findOpenPage()?.querySelector('iframe')?.contentWindow?.focus();
}
