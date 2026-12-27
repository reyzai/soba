// The Mac app sets the attribute before the board starts. A browser has none.
export function readAppVersion(): string | undefined {
  return document.documentElement.dataset['appVersion'];
}
