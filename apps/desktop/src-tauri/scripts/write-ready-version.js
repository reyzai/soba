/**
 * Runs in an open board after its load, and when an update of the app is ready or gone.
 *
 * @param {string | null} version The version that a restart installs.
 * @returns {void}
 */
export function writeReadyVersion(version) {
  const { dataset } = document.documentElement;

  if (version === null) {
    delete dataset['readyVersion'];
  } else {
    dataset['readyVersion'] = version;
  }
}
