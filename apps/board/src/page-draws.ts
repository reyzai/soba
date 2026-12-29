import type { LoadOptions } from './load-states.ts';

import { closeLoadingLayer, openLoadingLayer } from './loading-layer.ts';

const LONGEST_DRAW_MS = 15_000;

type DrawOptions = Pick<LoadOptions, 'measureCanvas' | 'onDrawChange'>;

interface PageDraw {
  readonly name: string;
  readonly page: HTMLElement | null;
  readonly startedAt: number;
}

// The pages that draw their pictures now. The browser stops a page out of view, so such a page stands in the loading
// layer until it answers.
export class PageDraws {
  readonly #draws = new Map<string, PageDraw>();
  readonly #options: DrawOptions;
  #turnCount = 0;

  public constructor(options: DrawOptions) {
    this.#options = options;
  }

  public get count(): number {
    return this.#draws.size;
  }

  public has(name: string): boolean {
    return this.#draws.has(name);
  }

  public start(name: string, page: HTMLElement | null): void {
    this.#draws.set(name, { name, page, startedAt: performance.now() });

    if (!this.#isInView(page)) {
      openLoadingLayer(page);
    }

    this.#turnCount += 1;
    this.#options.onDrawChange(name, this.#turnCount);
  }

  public check(): void {
    for (const { name, page, startedAt } of this.#draws.values()) {
      if (performance.now() - startedAt > LONGEST_DRAW_MS) {
        this.end(name);
      } else if (this.#isInView(page)) {
        closeLoadingLayer(page);
      }
    }
  }

  public end(name: string | undefined): void {
    const draw = name === undefined ? undefined : this.#draws.get(name);

    if (draw !== undefined) {
      this.#draws.delete(draw.name);
      closeLoadingLayer(draw.page);
      this.#options.onDrawChange(draw.name, null);
    }
  }

  public endAll(): void {
    for (const name of this.#draws.keys()) {
      this.end(name);
    }
  }

  // The page itself is in the loading layer, so its card says where it stands.
  #isInView(page: HTMLElement | null): boolean {
    const card = page?.closest('[data-card-name]')?.getBoundingClientRect();
    const canvas = this.#options.measureCanvas();

    return (
      card === undefined ||
      (card.right > canvas.left &&
        card.left < canvas.right &&
        card.bottom > canvas.top &&
        card.top < canvas.bottom)
    );
  }
}
