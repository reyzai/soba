// The Mac app sets the attribute before the board starts. The `desktop-app:` variant takes the same value.
export function isDesktopApp(): boolean {
  return document.documentElement.dataset['desktopApp'] === 'macos';
}
