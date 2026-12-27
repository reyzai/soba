import { onTestFinished } from 'vitest';

// A spinner turns without an end, so it is no motion to hold.
function listMotions(): readonly Animation[] {
  return document
    .getAnimations()
    .filter(({ effect }) => Number.isFinite(effect?.getComputedTiming().endTime));
}

function stopHalfway(): void {
  for (const motion of listMotions()) {
    motion.pause();
    motion.currentTime = Number(motion.effect?.getComputedTiming().endTime) / 2;
  }
}

// Stops each motion of the board in its middle, as soon as it starts. So no assertion depends on the
// speed of the machine.
export function holdMotion(): void {
  document.addEventListener('transitionrun', stopHalfway);

  onTestFinished(() => {
    document.removeEventListener('transitionrun', stopHalfway);
  });
}

export function finishMotion(): void {
  for (const motion of listMotions()) {
    motion.finish();
  }
}
