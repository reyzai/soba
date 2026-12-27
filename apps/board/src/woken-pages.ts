// The pages that the person worked with or got ready to work with, by the names of their states.
export class WokenPages {
  // In each one, the last name is the newest.
  readonly #touched = new Set<string>();
  readonly #untouched = new Set<string>();

  // The newest first. A page that the person changed stands before each one that still shows its story.
  public get names(): readonly string[] {
    return [...[...this.#touched].toReversed(), ...[...this.#untouched].toReversed()];
  }

  public get lastTouched(): string | undefined {
    return [...this.#touched].at(-1);
  }

  // The person points at the picture of a page, or presses it.
  public wake(name: string): void {
    if (!this.#touched.has(name)) {
      this.#untouched.delete(name);
      this.#untouched.add(name);
    }
  }

  // The person pressed, typed or scrolled in a page.
  public touch(name: string): void {
    this.drop(name);
    this.#touched.add(name);
  }

  public isTouched(name: string): boolean {
    return this.#touched.has(name);
  }

  public drop(name: string): void {
    this.#touched.delete(name);
    this.#untouched.delete(name);
  }
}
