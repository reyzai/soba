import type { LoadOptions } from './load-states.ts';

import { closeLoadingLayer } from './loading-layer.ts';

const LONGEST_DRAW_MS = 15_000;

interface PageDraw {
  readonly frame: HTMLIFrameElement;
  readonly name: string;
  readonly page: HTMLElement | null;
  readonly startedAt: number;
}

// The pages that ended their load and still draw their pictures. The browser stops a page out of view, so such a
// page stays in the loading layer until it answers. A page in view shows at once.
export class PageDraws {
  readonly #draws = new Map<string, PageDraw>();
  readonly #measureCanvas: LoadOptions['measureCanvas'];

  public constructor(measureCanvas: LoadOptions['measureCanvas']) {
    this.#measureCanvas = measureCanvas;
  }

  public get count(): number {
    return this.#draws.size;
  }

  public has(name: string): boolean {
    return this.#draws.has(name);
  }

  public start({ frame, name, page }: Omit<PageDraw, 'startedAt'>): void {
    this.#draws.set(name, { frame, name, page, startedAt: performance.now() });
    this.check();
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
    const canvas = this.#measureCanvas();

    return (
      card === undefined ||
      (card.right > canvas.left &&
        card.left < canvas.right &&
        card.bottom > canvas.top &&
        card.top < canvas.bottom)
    );
  }
}
