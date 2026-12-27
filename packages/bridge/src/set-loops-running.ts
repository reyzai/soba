// Skeletons and spinners loop without an end. On a canvas of many pages they cost frames.
export function setLoopsRunning(isRunning: boolean): void {
  for (const animation of document.getAnimations()) {
    if (animation.effect?.getComputedTiming().iterations === Number.POSITIVE_INFINITY) {
      if (isRunning) {
        animation.play();
      } else {
        animation.pause();
      }
    }
  }
}
