// Runs in each frame before the page's own code. It is only a second line: the page's code runs in
// the same world, and can put back or fake each part of it. The rules that hold are in
// `navigation.rs` and `window.rs`.
export function applyFrameRules() {
  const openWindow = globalThis.open.bind(globalThis);

  // F fills the window of the app. The web view would start the full screen of macOS.
  for (const name of ['requestFullscreen', 'webkitRequestFullscreen', 'webkitRequestFullScreen']) {
    Object.defineProperty(Element.prototype, name, {
      value: async () => {
        await Promise.reject(new TypeError('The page fills the window of the app.'));
      },
    });
  }

  // The app turns each new window into a page of the default browser.
  globalThis.open = (...parameters) =>
    navigator.userActivation.isActive ? openWindow(...parameters) : null;

  // A link to another site opens in the default browser. A link to the parent opens nothing, because the board would
  // go. Storybook writes `<base target="_parent">` into its pages, so each link of a story without a target is one. The
  // page itself first tells the board of a link, on `document`.
  globalThis.addEventListener('click', (event) => {
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;

    if (!event.isTrusted || event.defaultPrevented || !(link instanceof HTMLAnchorElement)) {
      return;
    }

    const target = link.target || document.querySelector('base[target]')?.getAttribute('target');
    const isForeign = link.origin !== location.origin;

    if (isForeign || ['_parent', '_top'].includes(target?.toLowerCase() ?? '')) {
      event.preventDefault();
    }

    if (isForeign) {
      openWindow(link.href);
    }
  });

  // The web view loads a link from another app in place of the board, wherever it drops. A field takes it as text, and
  // a page that handles its drops has cancelled the event. The effect stays `none`, so the drag ends as it does without
  // this rule.
  /** @type {readonly ['dragover', 'drop']} */
  const dropEvents = ['dragover', 'drop'];

  for (const name of dropEvents) {
    globalThis.addEventListener(name, (event) => {
      const isInField =
        event.target instanceof Element &&
        event.target.closest('input, textarea, [contenteditable]') !== null;

      if (isInField || event.defaultPrevented) {
        return;
      }

      event.preventDefault();

      if (event.dataTransfer !== null) {
        event.dataTransfer.dropEffect = 'none';
      }
    });
  }
}
