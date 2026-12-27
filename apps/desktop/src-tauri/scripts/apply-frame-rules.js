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

  // A link to another site opens in the default browser.
  document.addEventListener('click', (event) => {
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    const isForeign = link instanceof HTMLAnchorElement && link.origin !== location.origin;

    if (!event.isTrusted || event.defaultPrevented || !isForeign) {
      return;
    }

    event.preventDefault();
    openWindow(link.href);
  });
}
