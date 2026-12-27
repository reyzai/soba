/**
 * Runs in the page of the window before the page's own code. It tells the page that it stands on
 * the material of a window, and how much of its top left corner the traffic lights take.
 *
 * @returns {void}
 */
export function describeTitleBar() {
  const TITLE_BAR_HEIGHT = 52;
  const TRAFFIC_LIGHTS_WIDTH = 88;

  const root = document.documentElement;

  // The names come from the Window Controls Overlay specification, and a hidden title bar takes no
  // room there either. The app sets both attributes, because the page can read neither state.
  function writeTitleBarArea() {
    const zoom = Number(root.dataset['pageZoom'] ?? 1);
    const isShown = root.dataset['fullScreen'] === undefined ? 1 : 0;

    root.style.setProperty('--titlebar-area-x', `${(isShown * TRAFFIC_LIGHTS_WIDTH) / zoom}px`);
    root.style.setProperty('--titlebar-area-height', `${(isShown * TITLE_BAR_HEIGHT) / zoom}px`);
  }

  root.dataset['desktopApp'] = 'macos';
  writeTitleBarArea();

  new MutationObserver(writeTitleBarArea).observe(root, {
    attributeFilter: ['data-full-screen', 'data-page-zoom'],
  });
}
