/**
 * Runs in an open board after its load, and after each change of the look of the app.
 *
 * @param {'dark' | 'light' | 'system'} appearance The look that the person chose.
 * @returns {void}
 */
export function writeAppearance(appearance) {
  document.documentElement.dataset['appAppearance'] = appearance;
}
