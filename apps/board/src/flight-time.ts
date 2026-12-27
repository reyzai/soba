const FLIGHT_MS = 400;

// The view of a followed person comes in steps of this time.
export const STEP_MS = 100;

function readTime(ms: number): number {
  return matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : ms;
}

// The time in which the canvas moves to a new place.
export function readFlightTime(): number {
  return readTime(FLIGHT_MS);
}

// The time in which the canvas moves one step with the followed person.
export function readStepTime(): number {
  return readTime(STEP_MS);
}
