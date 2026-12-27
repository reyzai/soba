import type { MirrorEvent } from './messages.ts';
import type { Recording, startRecording } from './start-recording.ts';

interface PageRecorderOptions {
  readonly sendEvent: (event: MirrorEvent) => void;
  readonly startRecording: typeof startRecording;
}

// Records this page only while somebody follows its person, and only after the person has used it:
// every other page looks the same on both boards.
export class PageRecorder {
  #followerIds: ReadonlySet<string> = new Set();
  #isUsed = false;
  readonly #options: PageRecorderOptions;
  #recording: Recording | undefined;

  public constructor(options: PageRecorderOptions) {
    this.#options = options;
  }

  public async markUsed(): Promise<void> {
    if (!this.#isUsed) {
      this.#isUsed = true;

      await this.#update();
    }
  }

  public async setFollowers(ids: readonly string[]): Promise<void> {
    const hasNewFollower = ids.some((id) => !this.#followerIds.has(id));

    this.#followerIds = new Set(ids);

    // The events of a page mean nothing to a follower who has not the page itself.
    if (hasNewFollower) {
      this.#recording?.sendWholePage();
    }

    await this.#update();
  }

  async #update(): Promise<void> {
    const isWanted = this.#isUsed && this.#followerIds.size > 0;

    if (isWanted && this.#recording === undefined) {
      const { sendEvent, startRecording } = this.#options;

      this.#recording = await startRecording(sendEvent);
    } else if (!isWanted) {
      this.#recording?.stop();
      this.#recording = undefined;
    }
  }
}
