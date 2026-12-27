// Alone, these do nothing.
const MODIFIER_KEYS = new Set(['Alt', 'Control', 'Meta', 'Shift']);

// Hears each press, key and turn of the wheel of the person in this window.
export function onPersonInput(
  onInput: () => void,
  options: Pick<AddEventListenerOptions, 'signal'> = {},
): void {
  function readInput(event: Event): void {
    if (!(event instanceof KeyboardEvent && MODIFIER_KEYS.has(event.key))) {
      onInput();
    }
  }

  for (const type of ['keydown', 'pointerdown', 'wheel']) {
    globalThis.addEventListener(type, readInput, {
      ...options,
      capture: true,
      passive: true,
    });
  }
}
