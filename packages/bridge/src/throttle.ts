// Sends the first value at once, and then the last one of each interval.
export class Throttle<Value> {
  readonly #intervalMs: number;
  readonly #onSend: (value: Value) => void;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #waiting: { readonly value: Value } | undefined;

  public constructor(intervalMs: number, onSend: (value: Value) => void) {
    this.#intervalMs = intervalMs;
    this.#onSend = onSend;
  }

  public send(value: Value): void {
    this.#waiting = { value };

    if (this.#timer === undefined) {
      this.#sendWaiting();
    }
  }

  // Drops the value that waits.
  public cancel(): void {
    clearTimeout(this.#timer);
    this.#timer = undefined;
    this.#waiting = undefined;
  }

  #sendWaiting(): void {
    const waiting = this.#waiting;

    this.#timer = undefined;
    this.#waiting = undefined;

    if (waiting !== undefined) {
      this.#timer = setTimeout(() => {
        this.#sendWaiting();
      }, this.#intervalMs);

      this.#onSend(waiting.value);
    }
  }
}
