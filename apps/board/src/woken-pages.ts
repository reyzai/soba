// The pages that the person worked with or got ready to work with, by the names of their states.
export class WokenPages {
  // In each one, the last name is the newest.
  readonly #touched = new Set<string>();
  readonly #untouched = new Set<string>();
  #last: string | undefined;

  // The newest first. A page that the person changed stands before each one that still shows its story.
  public get names(): readonly string[] {
    return [...[...this.#touched].toReversed(), ...[...this.#untouched].toReversed()];
  }

  // The page that the person used, pressed or pointed at last.
  public get last(): string | undefined {
    return this.#last;
  }

  public get lastTouched(): string | undefined {
    return [...this.#touched].at(-1);
  }

  // The person points at the picture of a page.
  public wake(name: string): void {
    this.#last = name;

    if (!this.#touched.has(name)) {
      this.#untouched.delete(name);
      this.#untouched.add(name);
    }
  }

  // The person pressed, typed or scrolled in a page, or pressed its picture.
  public touch(name: string): void {
    this.drop(name);
    this.#touched.add(name);
    this.#last = name;
  }

  public isTouched(name: string): boolean {
    return this.#touched.has(name);
  }

  public drop(name: string): void {
    this.#touched.delete(name);
    this.#untouched.delete(name);
    this.#last = this.#last === name ? undefined : this.#last;
  }
}
