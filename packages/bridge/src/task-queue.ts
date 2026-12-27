// Runs one task after the other, so the end of a follow finds the recording that its start made.
export class TaskQueue {
  #last = Promise.resolve();

  public add(task: () => Promise<void>): void {
    this.#last = this.#run(this.#last, task);
  }

  async #run(earlier: Promise<void>, task: () => Promise<void>): Promise<void> {
    await earlier;

    try {
      await task();
    } catch (error) {
      reportError(error);
    }
  }
}
