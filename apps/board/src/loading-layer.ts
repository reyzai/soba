// The browser stops the animation frames of a page out of view when the page has another origin, and a
// story then never reaches its state. So a page loads in the top layer, unseen and at its own size.
export function openLoadingLayer(page: HTMLElement | null): void {
  // A page in the full view is in view.
  if (page === null || page.hasAttribute('popover')) {
    return;
  }

  page.style.height = `${page.offsetHeight}px`;
  page.style.width = `${page.offsetWidth}px`;
  page.dataset['loading'] = '';
  page.setAttribute('popover', 'manual');
  page.showPopover();
}

// Puts a loaded page back in its card. A popover stays where it is in the document, so the page never
// loads again.
export function closeLoadingLayer(page: HTMLElement | null): void {
  if (page?.dataset['loading'] === undefined) {
    return;
  }

  page.hidePopover();
  page.removeAttribute('popover');
  delete page.dataset['loading'];
  page.removeAttribute('style');
}
